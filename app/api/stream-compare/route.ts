import { NextRequest } from 'next/server';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';

import { getPrisma, isDatabaseConfigured } from '@/lib/prisma';
import { approximateTokens, deriveSessionTitle, PROVIDER_ENV_VAR } from '@/lib/telemetry';
import { PROVIDER_KEYS, PROVIDERS, type ProviderKey, type StreamCompareRequest } from '@/types';

/**
 * Ceiling on generated tokens, applied to every provider.
 *
 * Without it an OpenAI-compatible endpoint assumes the model's whole context
 * window is fair game, and OpenRouter reserves credit for that up front —
 * a low-balance account is refused with "you requested up to 65536 tokens but
 * can only afford N" before a single token is produced. Answers in a
 * side-by-side comparison are short; this is far above what they need.
 */
const MAX_OUTPUT_TOKENS = 4096;

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/*
  60s is the Hobby ceiling. It used to ask for 300, which is a Pro-only value:
  once the plan was Hobby, Vercel could not provision a function that wanted it
  and every deploy died at "Resource provisioning failed" before the build even
  started — no logs, nothing to read. Eight models answering a short prompt
  finish well inside a minute; raise this only alongside the plan that allows it.
*/
export const maxDuration = 60;

/** What each provider handler reports back for persistence. */
interface RunResult {
  provider: ProviderKey;
  modelName: string;
  outputText: string;
  ttftMs: number | null;
  durationMs: number | null;
  promptTokens: number;
  outputTokens: number;
  errored: boolean;
}

const clampTemperature = (value: unknown) => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0.7;
  return Math.min(1, Math.max(0, n));
};

/** Never leak a key back to the browser through an SDK error string. */
const sanitize = (message: string, keys: string[]) => {
  let out = message;
  for (const key of keys) {
    if (key && key.length > 8) out = out.split(key).join('sk-***redacted***');
  }
  return out;
};

/**
 * Says what a rejected credential actually means.
 *
 * "401 Invalid API Key" reads as a fault in the app rather than in the key,
 * and gives no idea what to do next — so a working key that had simply been
 * revoked looked like the pane being broken. Rate limits get the same
 * treatment: a 429 on a free tier is a quota, not a failure to fix.
 */
function explain(message: string, provider: ProviderKey): string {
  const meta = PROVIDERS[provider];

  if (/\b401\b|invalid api key|incorrect api key|unauthor/i.test(message)) {
    return `${meta.vendor} rejected this key. Check it at ${meta.consoleUrl} — keys can be revoked, and a stray space or a partial copy will fail the same way. (${message})`;
  }
  if (/\b429\b|rate limit|quota/i.test(message)) {
    const hint = meta.rateLimitHint ?? 'Wait a moment and run it again.';
    return `${meta.vendor} is rate-limiting this key. ${hint} (${message})`;
  }
  // Providers retire models constantly, and the raw text ("does not exist or
  // you do not have access to it") leaves you guessing which of those two it
  // is. It is nearly always the first, and the fix is one dropdown away.
  if (/\b404\b|does not exist|model_not_found|decommissioned|unknown model/i.test(message)) {
    return `${meta.vendor} no longer serves this model — it has been retired. Pick another from this pane's dropdown; with a key saved, that list comes live from ${meta.vendor}. (${message})`;
  }
  if (/\b402\b|insufficient|credit|balance|billing/i.test(message)) {
    return `${meta.vendor} needs credit on this account before it will answer. (${message})`;
  }
  return message;
}

export async function POST(req: NextRequest) {
  let body: StreamCompareRequest;
  try {
    body = (await req.json()) as StreamCompareRequest;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const {
    prompt,
    histories = {},
    systemPrompt,
    temperature: rawTemperature = 0.7,
    selectedProviders = [...PROVIDER_KEYS],
    selectedModels = {},
    customApiKeys = {},
    customEndpoints = {},
    persist = true,
  } = body;

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return new Response(JSON.stringify({ error: 'A non-empty `prompt` is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const temperature = clampTemperature(rawTemperature);
  const system = systemPrompt?.trim() ? systemPrompt.trim() : undefined;

  /**
   * The conversation a pane sees: its own prior turns, then the new prompt.
   * Trimmed to the most recent turns so a long thread cannot outgrow the
   * context window or quietly inflate every request's cost.
   */
  const MAX_HISTORY_TURNS = 20;
  const conversationFor = (p: ProviderKey) => {
    const prior = (histories[p] ?? [])
      .filter((t) => t && typeof t.content === 'string' && t.content.trim())
      .slice(-MAX_HISTORY_TURNS)
      .map((t) => ({ role: t.role, content: t.content }));
    return [...prior, { role: 'user' as const, content: prompt }];
  };

  const providers = selectedProviders.filter(
    (p): p is ProviderKey => p in PROVIDERS,
  );

  if (providers.length === 0) {
    return new Response(JSON.stringify({ error: 'No valid providers selected.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  /** A pane with a base URL is driven by that server instead of its native SDK. */
  const endpointFor = (p: ProviderKey) => {
    const endpoint = customEndpoints[p];
    return endpoint?.baseUrl?.trim() ? endpoint : null;
  };

  // Model ids now come from the provider's live catalog rather than a fixed
  // list, so anything non-empty is accepted; the provider rejects bad ids.
  const modelFor = (p: ProviderKey) => {
    const endpoint = endpointFor(p);
    if (endpoint) return endpoint.model?.trim() || PROVIDERS[p].defaultModel;
    return selectedModels[p]?.trim() || PROVIDERS[p].defaultModel;
  };

  const keyFor = (p: ProviderKey) =>
    (customApiKeys[p] || process.env[PROVIDER_ENV_VAR[p]] || '').trim();

  const allKeys = providers.map(keyFor).filter(Boolean);

  const encoder = new TextEncoder();

  // Merges "client went away" and "stream was cancelled" into one signal that
  // every provider handler watches, so we stop paying for tokens nobody reads.
  const abortController = new AbortController();
  const abort = () => {
    if (!abortController.signal.aborted) abortController.abort();
  };
  req.signal.addEventListener('abort', abort);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const write = (payload: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(payload));
        } catch {
          closed = true;
        }
      };

      const sendEvent = (event: string, data: object) => {
        write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      // Comment frames keep proxies and load balancers from idling the
      // connection out while a slow model is still thinking.
      const heartbeat = setInterval(() => write(`: keep-alive\n\n`), 15_000);

      const results: RunResult[] = [];

      /** Shared bookkeeping so each handler stays focused on its SDK. */
      const runProvider = async (
        provider: ProviderKey,
        exec: (ctx: {
          model: string;
          apiKey: string;
          onFirstToken: () => void;
          onText: (text: string) => void;
          setUsage: (promptTokens: number, outputTokens: number) => void;
        }) => Promise<void>,
      ) => {
        const model = modelFor(provider);
        const apiKey = keyFor(provider);
        const start = performance.now();

        let ttft: number | null = null;
        let text = '';
        let promptTokens = 0;
        let outputTokens = 0;

        sendEvent('start', { provider, modelName: model });

        // Local endpoints (Ollama, LM Studio) authenticate nothing.
        if (!apiKey && !endpointFor(provider)) {
          const noFreeTier = provider === 'openai' || provider === 'anthropic';
          sendEvent('error', {
            provider,
            message: noFreeTier
              ? `No API key. Open API keys → ${PROVIDERS[provider].label} to add one (ChatGPT has a free OpenRouter route there), or set ${PROVIDER_ENV_VAR[provider]} in .env.`
              : `No API key. Open API keys and add one, or set ${PROVIDER_ENV_VAR[provider]} in .env.`,
          });
          results.push({
            provider,
            modelName: model,
            outputText: '',
            ttftMs: null,
            durationMs: null,
            promptTokens: 0,
            outputTokens: 0,
            errored: true,
          });
          return;
        }

        try {
          await exec({
            model,
            apiKey,
            onFirstToken: () => {
              if (ttft === null) {
                ttft = Math.round(performance.now() - start);
                sendEvent('telemetry', { provider, ttft });
              }
            },
            onText: (chunkText) => {
              text += chunkText;
              sendEvent('chunk', { provider, text: chunkText });
            },
            setUsage: (p, o) => {
              promptTokens = p || promptTokens;
              outputTokens = o || outputTokens;
            },
          });

          if (!promptTokens) {
            promptTokens = approximateTokens(`${system ?? ''}\n${prompt}`);
          }
          if (!outputTokens) outputTokens = approximateTokens(text);

          const durationMs = Math.round(performance.now() - start);
          sendEvent('usage', { provider, promptTokens, outputTokens });
          sendEvent('completion', { provider, durationMs });

          results.push({
            provider,
            modelName: model,
            outputText: text,
            ttftMs: ttft,
            durationMs,
            promptTokens,
            outputTokens,
            errored: false,
          });
        } catch (err) {
          const raw =
            err instanceof Error ? err.message : `${PROVIDERS[provider].label} stream error`;
          const message = abortController.signal.aborted
            ? 'Generation stopped.'
            : explain(sanitize(raw, allKeys), provider);

          sendEvent('error', { provider, message });
          results.push({
            provider,
            modelName: model,
            outputText: text,
            ttftMs: ttft,
            durationMs: Math.round(performance.now() - start),
            promptTokens,
            outputTokens: outputTokens || approximateTokens(text),
            errored: true,
          });
        }
      };

      /* ---------------- OpenAI-compatible (native + overrides) --------------- */
      /**
       * Shared by the OpenAI SDK and by every OpenAI-compatible endpoint —
       * OpenRouter, Ollama, LM Studio, vLLM all speak this same wire format.
       */
      const streamOpenAICompatible = (provider: ProviderKey, baseURL?: string) =>
        runProvider(provider, async ({ model, apiKey, onFirstToken, onText, setUsage }) => {
          const openai = new OpenAI({
            // Some local servers reject an empty key outright; any value works.
            apiKey: apiKey || 'not-needed',
            ...(baseURL ? { baseURL } : {}),
          });

          // Sent only where it is known to be understood — see `streamUsage`.
          // A routed pane goes through OpenRouter, which supports it.
          const wantsUsage = Boolean(PROVIDERS[provider].streamUsage) || Boolean(baseURL);

          const res = await openai.chat.completions.create(
            {
              model,
              temperature,
              messages: [
                ...(system ? [{ role: 'system' as const, content: system }] : []),
                ...conversationFor(provider),
              ],
              stream: true,
              max_tokens: MAX_OUTPUT_TOKENS,
              ...(wantsUsage ? { stream_options: { include_usage: true as const } } : {}),
            },
            { signal: abortController.signal },
          );

          for await (const chunk of res) {
            if (abortController.signal.aborted) break;
            const usage =
              (chunk as { x_groq?: { usage?: Record<string, number> } }).x_groq?.usage ??
              chunk.usage;
            if (usage) {
              setUsage(usage.prompt_tokens ?? 0, usage.completion_tokens ?? 0);
            }
            const text = chunk.choices[0]?.delta?.content;
            if (text) {
              onFirstToken();
              onText(text);
            }
          }
        });

      /* ------------------------------ 1. OpenAI ----------------------------- */
      const streamOpenAI = () =>
        runProvider('openai', async ({ model, apiKey, onFirstToken, onText, setUsage }) => {
          const openai = new OpenAI({ apiKey });
          const provider: ProviderKey = 'openai';
          const res = await openai.chat.completions.create(
            {
              model,
              temperature,
              messages: [
                ...(system ? [{ role: 'system' as const, content: system }] : []),
                ...conversationFor(provider),
              ],
              stream: true,
              max_tokens: MAX_OUTPUT_TOKENS,
              stream_options: { include_usage: true },
            },
            { signal: abortController.signal },
          );

          for await (const chunk of res) {
            if (abortController.signal.aborted) break;
            if (chunk.usage) {
              setUsage(chunk.usage.prompt_tokens ?? 0, chunk.usage.completion_tokens ?? 0);
            }
            const text = chunk.choices[0]?.delta?.content;
            if (text) {
              onFirstToken();
              onText(text);
            }
          }
        });

      /* ----------------------------- 2. Anthropic --------------------------- */
      const streamAnthropic = () =>
        runProvider('anthropic', async ({ model, apiKey, onFirstToken, onText, setUsage }) => {
          const anthropic = new Anthropic({ apiKey });
          const res = anthropic.messages.stream(
            {
              model,
              // Claude 5 models think adaptively by default, and max_tokens caps
              // thinking + answer together. Thinking is disabled here so TTFT
              // measures the same thing it does for every other provider —
              // otherwise Claude's first *text* token lands after a reasoning
              // pass and the side-by-side latency read is meaningless.
              // (Valid at the default `high` effort; xhigh/max would reject it.)
              thinking: { type: 'disabled' },
              max_tokens: 4096,
              temperature,
              ...(system ? { system } : {}),
              messages: conversationFor('anthropic'),
            },
            { signal: abortController.signal },
          );

          res.on('text', (text) => {
            onFirstToken();
            onText(text);
          });

          const final = await res.finalMessage();
          setUsage(final.usage?.input_tokens ?? 0, final.usage?.output_tokens ?? 0);
        });

      /*
        Every provider but Anthropic — including Gemini — exposes an
        OpenAI-compatible chat-completions endpoint, so they need no client of
        their own. Only the host differs, which the registry supplies.
      */
      const tasks = providers.map((provider) => {
        const endpoint = endpointFor(provider);
        // An override wins over the provider's own API for that pane.
        if (endpoint) return streamOpenAICompatible(provider, endpoint.baseUrl.trim());

        switch (PROVIDERS[provider].apiStyle) {
          case 'anthropic':
            return streamAnthropic();
          default:
            return provider === 'openai'
              ? streamOpenAI()
              : streamOpenAICompatible(provider, PROVIDERS[provider].nativeBaseUrl!);
        }
      });

      await Promise.allSettled(tasks);
      clearInterval(heartbeat);

      /* ---------------------------- Persistence ----------------------------- */
      let sessionId: string | null = null;
      const shouldPersist =
        persist &&
        isDatabaseConfigured() &&
        !abortController.signal.aborted &&
        results.some((r) => r.outputText.length > 0);

      if (shouldPersist) {
        try {
          const session = await getPrisma().promptSession.create({
            data: {
              title: deriveSessionTitle(prompt),
              systemInstruction: system ?? null,
              userPrompt: prompt,
              temperature,
              responses: {
                create: results
                  .filter((r) => r.outputText.length > 0)
                  .map((r) => ({
                    provider: r.provider,
                    modelName: r.modelName,
                    outputText: r.outputText,
                    ttftMs: r.ttftMs,
                    durationMs: r.durationMs,
                    promptTokens: r.promptTokens,
                    outputTokens: r.outputTokens,
                  })),
              },
            },
            select: { id: true },
          });
          sessionId = session.id;
        } catch (err) {
          // History is a convenience, never a reason to fail a completed run.
          console.error('[stream-compare] failed to persist session:', err);
        }
      }

      sendEvent('session', { sessionId, persisted: Boolean(sessionId) });
      sendEvent('done', { status: 'complete' });

      req.signal.removeEventListener('abort', abort);
      if (!closed) {
        closed = true;
        controller.close();
      }
    },

    cancel() {
      abort();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Disables response buffering on nginx-style proxies (incl. Vercel edge).
      'X-Accel-Buffering': 'no',
    },
  });
}
