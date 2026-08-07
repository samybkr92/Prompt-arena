import { NextRequest, NextResponse } from 'next/server';

import { PROVIDER_ENV_VAR } from '@/lib/telemetry';
import {
  PROVIDERS,
  type ModelListResponse,
  type ModelOption,
  type ProviderKey,
} from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Live model discovery.
 *
 * A hardcoded model list is stale the moment a provider ships something new,
 * so the picker asks each provider what it actually serves. Every provider here
 * exposes a list endpoint; we normalise the four different response shapes into
 * one, and fall back to the seed catalog if anything goes wrong.
 */

/** Drop embeddings, TTS, moderation, image models — this app only streams chat. */
const CHAT_MODEL_DENYLIST =
  /(embed|moderation|tts|whisper|audio|transcribe|dall-e|image|vision-preview|realtime|search-preview|guard|codestral-embed)/i;

const prettify = (id: string) =>
  id
    .split('/')
    .pop()!
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bGpt\b/g, 'GPT')
    .replace(/\bOss\b/g, 'OSS');

/** OpenAI-compatible `GET {base}/models` — OpenAI, Groq, OpenRouter, Ollama… */
async function listOpenAICompatible(
  baseUrl: string,
  apiKey: string,
  signal: AbortSignal,
): Promise<ModelOption[]> {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/models`, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    signal,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);

  const payload = (await res.json()) as {
    data?: { id: string; pricing?: { prompt?: string; completion?: string } }[];
  };

  return (payload.data ?? [])
    .filter((m) => m.id && !CHAT_MODEL_DENYLIST.test(m.id))
    .map((m) => ({
      id: m.id,
      label: prettify(m.id),
      // OpenRouter reports per-token pricing; "0" means a genuinely free model.
      free:
        m.id.endsWith(':free') ||
        (m.pricing ? Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0 : undefined),
    }));
}

/** Anthropic `GET /v1/models`. */
async function listAnthropic(apiKey: string, signal: AbortSignal): Promise<ModelOption[]> {
  const res = await fetch('https://api.anthropic.com/v1/models?limit=100', {
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    signal,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);

  const payload = (await res.json()) as { data?: { id: string; display_name?: string }[] };
  return (payload.data ?? []).map((m) => ({
    id: m.id,
    label: m.display_name ?? prettify(m.id),
  }));
}

/** Google `GET /v1beta/models` — filter to models that can actually stream text. */
async function listGoogle(apiKey: string, signal: AbortSignal): Promise<ModelOption[]> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(apiKey)}`,
    { signal, cache: 'no-store' },
  );
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);

  const payload = (await res.json()) as {
    models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[];
  };

  return (payload.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('streamGenerateContent'))
    .map((m) => {
      const id = m.name.replace(/^models\//, '');
      return { id, label: m.displayName ?? prettify(id), free: true };
    })
    .filter((m) => !CHAT_MODEL_DENYLIST.test(m.id));
}

/** Newest-looking ids first, so the current generation is what you see. */
function sortModels(models: ModelOption[]): ModelOption[] {
  return [...models].sort((a, b) => {
    const version = (id: string) => {
      const match = id.match(/(\d+)[.-](\d+)/);
      return match ? Number(match[1]) * 100 + Number(match[2]) : 0;
    };
    const delta = version(b.id) - version(a.id);
    return delta !== 0 ? delta : a.id.localeCompare(b.id);
  });
}

export async function GET(req: NextRequest) {
  const provider = req.nextUrl.searchParams.get('provider') as ProviderKey | null;

  if (!provider || !(provider in PROVIDERS)) {
    return NextResponse.json({ error: 'Unknown provider.' }, { status: 400 });
  }

  const meta = PROVIDERS[provider];
  const fallback: ModelListResponse = { provider, models: meta.models, live: false };

  const apiKey = (
    req.headers.get('x-provider-key') ||
    process.env[PROVIDER_ENV_VAR[provider]] ||
    ''
  ).trim();
  const baseUrl = req.headers.get('x-provider-base-url')?.trim() ?? '';

  // A custom endpoint may not need a key at all (Ollama, LM Studio).
  if (!apiKey && !baseUrl) {
    return NextResponse.json({ ...fallback, message: 'Add a key to load the live model list.' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    let models: ModelOption[];

    if (baseUrl) {
      models = await listOpenAICompatible(baseUrl, apiKey, controller.signal);
    } else if (provider === 'anthropic') {
      models = await listAnthropic(apiKey, controller.signal);
    } else if (provider === 'google') {
      models = await listGoogle(apiKey, controller.signal);
    } else {
      const nativeBase =
        provider === 'groq' ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1';
      models = await listOpenAICompatible(nativeBase, apiKey, controller.signal);
    }

    if (models.length === 0) return NextResponse.json(fallback);

    return NextResponse.json({
      provider,
      models: sortModels(models),
      live: true,
    } satisfies ModelListResponse);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not load models';
    return NextResponse.json({
      ...fallback,
      message: `Live list unavailable (${message}) — showing built-in defaults.`,
    });
  } finally {
    clearTimeout(timeout);
  }
}
