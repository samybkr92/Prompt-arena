/**
 * Shared contracts between the SSE engine (server) and the arena UI (client).
 */

export type ProviderKey = 'openai' | 'anthropic' | 'google' | 'groq';

export const PROVIDER_KEYS: ProviderKey[] = ['openai', 'anthropic', 'google', 'groq'];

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
}

/**
 * Points one pane at any OpenAI-compatible server instead of its native SDK.
 *
 * This is what makes a no-cost four-way run possible: OpenAI and Anthropic have
 * no free tier, so their panes can be aimed at OpenRouter's free models or a
 * local Ollama, which speak the same wire format.
 */
export interface CustomEndpoint {
  /** Base URL ending in /v1, e.g. https://openrouter.ai/api/v1 */
  baseUrl: string;
  /** Model id exactly as that endpoint names it. */
  model: string;
}

export interface EndpointPreset {
  label: string;
  baseUrl: string;
  /** A known-good free model on that endpoint, prefilled for convenience. */
  sampleModel: string;
  /** Whether the endpoint needs a key at all. */
  needsKey: boolean;
  hint: string;
}

export const ENDPOINT_PRESETS: EndpointPreset[] = [
  {
    label: 'OpenRouter (free models)',
    baseUrl: 'https://openrouter.ai/api/v1',
    sampleModel: 'meta-llama/llama-3.3-70b-instruct:free',
    needsKey: true,
    hint: 'Free API key, no billing. Any model id ending in ":free" costs nothing.',
  },
  {
    label: 'Ollama (local, no key)',
    baseUrl: 'http://localhost:11434/v1',
    sampleModel: 'llama3.2',
    needsKey: false,
    hint: 'Runs on your machine. Install Ollama, then `ollama pull llama3.2`.',
  },
  {
    label: 'LM Studio (local, no key)',
    baseUrl: 'http://localhost:1234/v1',
    sampleModel: 'local-model',
    needsKey: false,
    hint: 'Start LM Studio’s local server, then use the model name it shows.',
  },
];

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
  },
  anthropic: {
    key: 'anthropic',
    label: 'Claude',
    vendor: 'Anthropic',
    // The spec's claude-3-7-sonnet / claude-3-5-sonnet are both retired and
    // return 404 — these are their current-generation replacements.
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
  },
  groq: {
    key: 'groq',
    label: 'Groq',
    vendor: 'Groq',
    models: [
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B', free: true },
      { id: 'groq/compound', label: 'Compound', free: true },
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', free: true },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B', free: true },
    ],
    defaultModel: 'openai/gpt-oss-120b',
    storageKey: 'groq_key',
    baseUrlKey: 'groq_base_url',
    customModelKey: 'groq_custom_model',
    accent: '0 84% 60%',
  },
};

/** Per-provider live state of a benchmark run. */
export interface ProviderState {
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
