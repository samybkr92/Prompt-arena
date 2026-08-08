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

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

/**
 * OpenAI and Anthropic are the only two providers here with no free tier of
 * their own — creating an account with either means adding billing before a
 * single token streams. One OpenRouter key removes that: it's a single signup
 * (a free key, no card required to create one) that can drive both slots.
 *
 * ChatGPT's slot gets a genuinely free OpenRouter model, so that pane costs
 * nothing. Claude has no free equivalent anywhere — OpenRouter included — so
 * its slot defaults to the real model, billed through OpenRouter's
 * pay-as-you-go credits instead of a separate Anthropic account.
 *
 * These are starting points, not guarantees: once the key is saved, the live
 * catalog (`/api/models`) fetches OpenRouter's actual list, so a renamed or
 * retired id here just falls back gracefully rather than breaking anything.
 */
export const OPENROUTER_QUICK_MODELS: Partial<Record<ProviderKey, { model: string; free: boolean }>> =
  {
    openai: { model: 'openai/gpt-oss-20b:free', free: true },
    anthropic: { model: 'anthropic/claude-haiku-4.5', free: false },
  };

/**
 * Substitute models for running all four panes at zero cost.
 *
 * OpenAI publishes open-weights models, so the ChatGPT pane can run a real
 * OpenAI model for free. Anthropic publishes none and has no free API tier —
 * OpenRouter lists no free Claude, and neither does anywhere else — so that
 * pane genuinely cannot be free. The honest option is a strong open model in
 * its place, surfaced as a substitution rather than passed off as Claude.
 */
export const OPENROUTER_FREE_MODELS: Partial<Record<ProviderKey, string>> = {
  openai: 'openai/gpt-oss-20b:free',
  anthropic: 'nvidia/nemotron-3-ultra-550b-a55b:free',
};

/**
 * Retired OpenRouter slugs, mapped to their current replacement.
 *
 * Quick Setup writes its model id into localStorage, so a browser that ran it
 * before a slug was retired keeps sending the dead id forever and every run
 * fails with a 404 — changing the constant above alone would fix new users
 * and leave existing ones broken. These rewrites are applied when the store
 * loads, so a stale saved endpoint heals itself.
 *
 * `openai/gpt-oss-120b:free` lost its free variant (the paid `-120b` remains,
 * but a silent switch to a billed model is not something to do behind the
 * user's back — the free 20b keeps that pane genuinely free). Every
 * `claude-3.x` slug is gone from OpenRouter outright.
 */
export const RETIRED_OPENROUTER_MODELS: Record<string, string> = {
  'openai/gpt-oss-120b:free': 'openai/gpt-oss-20b:free',
  'anthropic/claude-3.5-sonnet': 'anthropic/claude-haiku-4.5',
  'anthropic/claude-3.7-sonnet': 'anthropic/claude-haiku-4.5',
  'anthropic/claude-3-5-sonnet': 'anthropic/claude-haiku-4.5',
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
