/**
 * Shared contracts between the SSE engine (server) and the arena UI (client).
 */

export type ProviderKey =
  | 'openai'
  | 'anthropic'
  | 'deepseek'
  | 'perplexity'
  | 'google'
  | 'mistral'
  | 'cohere'
  | 'groq';

export const PROVIDER_KEYS: ProviderKey[] = [
  'openai',
  'anthropic',
  'deepseek',
  'perplexity',
  'google',
  'mistral',
  'cohere',
  'groq',
];

/**
 * Which wire protocol a provider speaks.
 *
 * Six of the eight expose an OpenAI-compatible chat-completions endpoint, so
 * they need no bespoke client at all — only a base URL. Anthropic and Google
 * ship their own request/response shapes and keep their native SDKs.
 */
export type ApiStyle = 'openai' | 'anthropic' | 'google';

/** How a provider's own key is billed, before any OpenRouter routing. */
export type CostTier =
  /** Free key, no card. */
  | 'free'
  /** Free tier exists but is rate-limited or trial-grade. */
  | 'free-tier'
  /** No free tier — the key requires billing. */
  | 'paid';

export interface ModelOption {
  /** Exact model id sent to the provider SDK. */
  id: string;
  /** Short label rendered in the model selector. */
  label: string;
  /** True when the provider offers this model on a no-cost tier. */
  free?: boolean;
}

export interface ProviderMeta {
  key: ProviderKey;
  /** Product name users recognise ("ChatGPT"). */
  label: string;
  /** Company behind the product ("OpenAI"). */
  vendor: string;
  models: ModelOption[];
  defaultModel: string;
  /** localStorage slot for a user-supplied key. */
  storageKey: string;
  /** localStorage slot for an OpenAI-compatible base URL override. */
  baseUrlKey: string;
  /** localStorage slot for the model id to use with that override. */
  customModelKey: string;
  /** Base hue used for the card accent, as raw HSL channels. */
  accent: string;
  /** Wire protocol, which decides how the stream route talks to it. */
  apiStyle: ApiStyle;
  /** Base URL for `apiStyle: 'openai'` providers. Unused by the other two. */
  nativeBaseUrl?: string;
  /** What this provider's own key costs. */
  cost: CostTier;
  /** Vendor namespace on an aggregator such as OpenRouter. */
  vendorPrefix: string;
  /** Where to create a key. */
  consoleUrl: string;
  /**
   * Whether the endpoint understands `stream_options: { include_usage: true }`.
   *
   * OpenAI's own API and OpenRouter do. Several compatibility layers do not,
   * and a server that rejects or ignores an unknown streaming option can fall
   * back to answering in one piece — which looks like the model being very
   * slow rather than like an error. Token counts fall back to estimates.
   */
  streamUsage?: boolean;
  /**
   * Restricts the picker to models whose id contains this.
   *
   * For providers whose free tier is one model family rather than the whole
   * account, listing everything invites a click that silently starts billing.
   */
  freeModelFilter?: string;
  /**
   * What a 429 from this provider usually means, in its own terms.
   *
   * "You hit your quota" is true of every 429 and useful for none of them.
   * Where a provider's free tier has a specific, fixable cause, saying so is
   * the difference between a dead pane and a thirty-second fix.
   */
  rateLimitHint?: string;
}

/**
 * Points one pane at any OpenAI-compatible server instead of its native SDK.
 *
 * This is what makes ChatGPT and Claude usable without their own paid
 * accounts: "Quick Setup" in the API keys modal writes this for both panes
 * from a single OpenRouter key, since OpenRouter speaks the same wire format.
 */
export interface CustomEndpoint {
  /** Base URL ending in /v1, e.g. https://openrouter.ai/api/v1 */
  baseUrl: string;
  /** Model id exactly as that endpoint names it. */
  model: string;
}

/**
 * The ChatGPT pane's free route: a real OpenAI model, hosted by Groq.
 *
 * OpenAI charges for its own key, so this pane needs somewhere else to run an
 * OpenAI model for nothing. OpenRouter's only free one is gpt-oss-20b, which
 * is small and slow. Groq serves the 120B of the same family free on its own
 * inference hardware — six times the parameters and the fastest first token
 * of anything here — so the free route points there instead.
 *
 * Both are genuine OpenAI open-weights models; only the host differs, and the
 * pane says so rather than implying it is GPT-5.
 */
export const FREE_OPENAI_ROUTE = {
  baseUrl: 'https://api.groq.com/openai/v1',
  model: 'openai/gpt-oss-120b',
  /** Whose key it needs — already in the registry, so it is reused, not re-asked. */
  borrowsKeyFrom: 'groq' as const,
};

/**
 * Models that no longer exist, and what replaced them.
 *
 * A base-URL override stores its model id in localStorage, so a browser set up
 * months ago keeps asking for a slug the provider has since deleted and 404s
 * on every run. These are the ones seen in the wild; the live catalogue
 * handles the rest.
 */
export const RETIRED_MODELS: Record<string, string> = {
  'openai/gpt-oss-120b:free': 'openai/gpt-oss-20b:free',
  'anthropic/claude-3.5-sonnet': 'anthropic/claude-haiku-4.5',
  'anthropic/claude-3.7-sonnet': 'anthropic/claude-haiku-4.5',
  'anthropic/claude-3-5-sonnet': 'anthropic/claude-haiku-4.5',
  // The stand-in that briefly filled the Claude pane. Now that the pane states
  // plainly that Claude costs money, it runs the real model again.
  'nvidia/nemotron-3-ultra-550b-a55b:free': 'anthropic/claude-haiku-4.5',
  // Groq shut both of these off on 16 Aug 2026 for free and developer tiers,
  // and named these replacements itself.
  'llama-3.3-70b-versatile': 'openai/gpt-oss-120b',
  'llama-3.1-8b-instant': 'openai/gpt-oss-20b',
  // Mistral retired Nemo on 31 Jul 2026.
  'open-mistral-nemo': 'mistral-small-latest',
};

/**
 * Seed catalog — shown before a key is saved, and used as the fallback when a
 * provider's model endpoint can't be reached.
 *
 * These ids go stale as providers ship new models, so they are NOT the source
 * of truth: once a key is present the picker replaces them with the live list
 * from `/api/models`. Treat anything here as a starting point, not a promise.
 */
export const PROVIDERS: Record<ProviderKey, ProviderMeta> = {
  openai: {
    key: 'openai',
    label: 'ChatGPT',
    vendor: 'OpenAI',
    models: [
      { id: 'gpt-5.6', label: 'GPT-5.6 Sol' },
      { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
      { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna' },
    ],
    defaultModel: 'gpt-5.6',
    storageKey: 'openai_key',
    baseUrlKey: 'openai_base_url',
    customModelKey: 'openai_custom_model',
    accent: '158 64% 52%',
    apiStyle: 'openai',
    nativeBaseUrl: 'https://api.openai.com/v1',
    streamUsage: true,
    cost: 'paid',
    vendorPrefix: 'openai/',
    consoleUrl: 'https://platform.openai.com/api-keys',
  },
  anthropic: {
    key: 'anthropic',
    label: 'Claude',
    vendor: 'Anthropic',
    models: [
      { id: 'claude-sonnet-5', label: 'Claude Sonnet 5' },
      { id: 'claude-opus-5', label: 'Claude Opus 5' },
      { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5' },
    ],
    defaultModel: 'claude-sonnet-5',
    storageKey: 'anthropic_key',
    baseUrlKey: 'anthropic_base_url',
    customModelKey: 'anthropic_custom_model',
    accent: '24 94% 58%',
    apiStyle: 'anthropic',
    cost: 'paid',
    vendorPrefix: 'anthropic/',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
  },
  deepseek: {
    key: 'deepseek',
    label: 'DeepSeek',
    vendor: 'DeepSeek',
    models: [
      { id: 'deepseek-chat', label: 'DeepSeek V3' },
      { id: 'deepseek-reasoner', label: 'DeepSeek R1' },
    ],
    defaultModel: 'deepseek-chat',
    storageKey: 'deepseek_key',
    baseUrlKey: 'deepseek_base_url',
    customModelKey: 'deepseek_custom_model',
    accent: '250 84% 66%',
    apiStyle: 'openai',
    nativeBaseUrl: 'https://api.deepseek.com/v1',
    cost: 'paid',
    vendorPrefix: 'deepseek/',
    consoleUrl: 'https://platform.deepseek.com/api_keys',
  },
  perplexity: {
    key: 'perplexity',
    label: 'Perplexity',
    vendor: 'Perplexity',
    models: [
      { id: 'sonar', label: 'Sonar' },
      { id: 'sonar-pro', label: 'Sonar Pro' },
      { id: 'sonar-reasoning-pro', label: 'Sonar Reasoning Pro' },
    ],
    defaultModel: 'sonar',
    storageKey: 'perplexity_key',
    baseUrlKey: 'perplexity_base_url',
    customModelKey: 'perplexity_custom_model',
    accent: '187 72% 48%',
    apiStyle: 'openai',
    nativeBaseUrl: 'https://api.perplexity.ai',
    cost: 'paid',
    vendorPrefix: 'perplexity/',
    consoleUrl: 'https://www.perplexity.ai/settings/api',
  },
  google: {
    key: 'google',
    label: 'Gemini',
    vendor: 'Google AI Studio',
    models: [
      { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', free: true },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', free: true },
    ],
    defaultModel: 'gemini-3.6-flash',
    storageKey: 'google_key',
    baseUrlKey: 'google_base_url',
    customModelKey: 'google_custom_model',
    accent: '217 91% 60%',
    // Google publishes an OpenAI-compatible endpoint, and using it removes the
    // last bespoke streaming client besides Anthropic's. The dedicated SDK was
    // also failing mid-stream with "Failed to parse stream" — it could not read
    // the newer response format, aborting runs that had already produced text.
    apiStyle: 'openai',
    nativeBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    streamUsage: true,
    cost: 'free',
    vendorPrefix: 'google/',
    consoleUrl: 'https://aistudio.google.com/app/apikey',
  },
  mistral: {
    key: 'mistral',
    label: 'Mistral',
    vendor: 'Mistral AI',
    // Aliases rather than pinned versions, so a point release does not retire
    // this list out from under us. open-mistral-nemo used to sit here and was
    // retired on 31 Jul 2026.
    models: [
      { id: 'mistral-small-latest', label: 'Mistral Small', free: true },
      { id: 'mistral-medium-latest', label: 'Mistral Medium' },
      { id: 'mistral-large-latest', label: 'Mistral Large' },
    ],
    defaultModel: 'mistral-small-latest',
    storageKey: 'mistral_key',
    baseUrlKey: 'mistral_base_url',
    customModelKey: 'mistral_custom_model',
    accent: '40 96% 55%',
    apiStyle: 'openai',
    nativeBaseUrl: 'https://api.mistral.ai/v1',
    cost: 'free-tier',
    vendorPrefix: 'mistralai/',
    consoleUrl: 'https://console.mistral.ai/api-keys',
    // A Mistral key issued before the workspace is activated answers every
    // request with 429, immediately and forever — which reads as "busy" when
    // it actually means "not switched on yet".
    rateLimitHint:
      'A brand-new Mistral key does this until you activate the free Experiment plan — console.mistral.ai → Billing, which needs a phone number. Once active the limit is about one request per second.',
  },
  cohere: {
    key: 'cohere',
    label: 'Cohere',
    vendor: 'Cohere',
    models: [
      { id: 'command-a-03-2025', label: 'Command A', free: true },
      { id: 'command-r-plus-08-2024', label: 'Command R+', free: true },
      { id: 'command-r7b-12-2024', label: 'Command R7B', free: true },
    ],
    defaultModel: 'command-a-03-2025',
    storageKey: 'cohere_key',
    baseUrlKey: 'cohere_base_url',
    customModelKey: 'cohere_custom_model',
    accent: '335 78% 60%',
    apiStyle: 'openai',
    // Cohere's own API is not OpenAI-shaped; this is their compatibility layer.
    nativeBaseUrl: 'https://api.cohere.ai/compatibility/v1',
    cost: 'free-tier',
    vendorPrefix: 'cohere/',
    consoleUrl: 'https://dashboard.cohere.com/api-keys',
  },
  groq: {
    key: 'groq',
    label: 'Groq',
    vendor: 'Groq',
    // Groq runs open models on its own inference hardware, so the whole
    // catalogue is free-tier and unusually fast — nothing here can bill.
    // Groq retired both Llama models on 16 Aug 2026 for free and developer
    // tiers, which is what made this pane 404. Their own replacements are
    // gpt-oss-120b/20b and qwen3.6-27b.
    models: [
      { id: 'qwen/qwen3.6-27b', label: 'Qwen 3.6 27B', free: true },
      { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B', free: true },
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B', free: true },
      { id: 'groq/compound', label: 'Compound', free: true },
    ],
    // Not gpt-oss-120b: the ChatGPT pane's free route already runs that on
    // Groq, and two panes streaming the same model on the same host compares
    // nothing. Qwen is a different house's model, so the pane earns its place.
    defaultModel: 'qwen/qwen3.6-27b',
    storageKey: 'groq_key',
    baseUrlKey: 'groq_base_url',
    customModelKey: 'groq_custom_model',
    accent: '0 84% 60%',
    apiStyle: 'openai',
    nativeBaseUrl: 'https://api.groq.com/openai/v1',
    cost: 'free-tier',
    vendorPrefix: 'groq/',
    consoleUrl: 'https://console.groq.com/keys',
    // Groq reports usage on the stream, under its own `x_groq` envelope.
    streamUsage: true,
  },
};

/** Per-provider live state of a benchmark run. */
/** One turn of a pane's conversation. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ProviderState {
  /**
   * Turns already completed in this pane's conversation.
   *
   * Held per pane alongside the live `text` so the transcript stays on screen
   * between runs — the model was already being sent the history, but the pane
   * only ever showed the newest answer, so a follow-up looked like it had wiped
   * the conversation.
   */
  turns: ChatTurn[];
  /** The answer currently streaming in, appended to `turns` when it finishes. */
  text: string;
  ttft: number | null;
  durationMs: number | null;
  isStreaming: boolean;
  error: string | null;
  promptTokens: number;
  outputTokens: number;
  /** Model actually used for this run, echoed back by the server. */
  modelName: string | null;
}

export const emptyProviderState = (): ProviderState => ({
  turns: [],
  text: '',
  ttft: null,
  durationMs: null,
  isStreaming: false,
  error: null,
  promptTokens: 0,
  outputTokens: 0,
  modelName: null,
});

/* -------------------------------------------------------------------------- */
/*                                 SSE events                                  */
/* -------------------------------------------------------------------------- */

export type SseEventName =
  | 'start'
  | 'telemetry'
  | 'chunk'
  | 'usage'
  | 'completion'
  | 'error'
  | 'session'
  | 'done';

export interface StartEvent {
  provider: ProviderKey;
  modelName: string;
}
export interface TelemetryEvent {
  provider: ProviderKey;
  ttft: number;
}
export interface ChunkEvent {
  provider: ProviderKey;
  text: string;
}
export interface UsageEvent {
  provider: ProviderKey;
  promptTokens: number;
  outputTokens: number;
}
export interface CompletionEvent {
  provider: ProviderKey;
  durationMs: number;
}
export interface ErrorEvent {
  provider: ProviderKey;
  message: string;
}
export interface SessionEvent {
  sessionId: string | null;
  persisted: boolean;
}

/* -------------------------------------------------------------------------- */
/*                              Request payloads                               */
/* -------------------------------------------------------------------------- */

export interface StreamCompareRequest {
  prompt: string;
  /**
   * Prior turns per pane, so a run continues the conversation.
   *
   * Kept per provider rather than as one shared transcript because each model
   * wrote its own replies — feeding Claude's answer to Gemini as if Gemini had
   * said it would corrupt the comparison. The user turns are common; the
   * assistant turns are not.
   */
  histories?: Partial<Record<ProviderKey, ChatTurn[]>>;
  systemPrompt?: string;
  temperature?: number;
  selectedProviders?: ProviderKey[];
  /** Provider -> model id override. Falls back to `PROVIDERS[p].defaultModel`. */
  selectedModels?: Partial<Record<ProviderKey, string>>;
  customApiKeys?: Partial<Record<ProviderKey, string>>;
  /** Per-pane OpenAI-compatible endpoint overrides. */
  customEndpoints?: Partial<Record<ProviderKey, CustomEndpoint>>;
  /** When false the run is not written to Postgres. */
  persist?: boolean;
}

/** Response shape of `GET /api/models`. */
export interface ModelListResponse {
  provider: ProviderKey;
  models: ModelOption[];
  /** False when we fell back to the seed catalog above. */
  live: boolean;
  message?: string;
}

/* -------------------------------------------------------------------------- */
/*                              History payloads                               */
/* -------------------------------------------------------------------------- */

export interface StoredModelResponse {
  id: string;
  provider: ProviderKey;
  modelName: string;
  outputText: string;
  ttftMs: number | null;
  durationMs: number | null;
  promptTokens: number;
  outputTokens: number;
}

export interface StoredSession {
  id: string;
  title: string;
  systemInstruction: string | null;
  userPrompt: string;
  temperature: number;
  createdAt: string;
  responses: StoredModelResponse[];
}
