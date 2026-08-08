import type { ProviderKey } from '@/types';

/**
 * Public list prices in USD per 1M tokens, as published by each provider.
 * These move — treat the cost readout as an estimate and refresh this table
 * when you care about the absolute number rather than relative comparison.
 */
export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  // Verified Anthropic list prices only. Models absent from this table render
  // their cost as "—" rather than a wrong number; latency, tokens and tok/s
  // still measure correctly. Add rows as you confirm each provider's pricing.
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  // Sonnet 5 is on introductory pricing ($2/$10) through 2026-08-31;
  // it reverts to $3/$15 on 2026-09-01 — update this row then.
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-haiku-4-5': { input: 1, output: 5 },
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
  'gemini-2.5-pro': { input: 1.25, output: 10 },
  'gemini-2.5-flash-lite': { input: 0.1, output: 0.4 },
  // DeepSeek publishes cache-miss pricing; these are the standard rates.
  'deepseek-chat': { input: 0.28, output: 0.42 },
  'deepseek-reasoner': { input: 0.28, output: 0.42 },
  // Perplexity bills per-token plus a per-request search fee not modelled here,
  // so Sonar's real cost runs slightly above what this table reports.
  sonar: { input: 1, output: 1 },
  'sonar-pro': { input: 3, output: 15 },
  'sonar-reasoning-pro': { input: 2, output: 8 },
  'mistral-large-latest': { input: 2, output: 6 },
  'mistral-small-latest': { input: 0.1, output: 0.3 },
  'open-mistral-nemo': { input: 0.15, output: 0.15 },
  'command-a-03-2025': { input: 2.5, output: 10 },
  'command-r-plus-08-2024': { input: 2.5, output: 10 },
  'command-r7b-12-2024': { input: 0.0375, output: 0.15 },
  // Groq's free tier — listed at zero so the cost column reads 0, not "—".
  'openai/gpt-oss-120b': { input: 0, output: 0 },
  'llama-3.3-70b-versatile': { input: 0, output: 0 },
  'llama-3.1-8b-instant': { input: 0, output: 0 },
  'groq/compound': { input: 0, output: 0 },
};

/** Estimated USD cost of a single model response. */
export function estimateCost(
  modelName: string | null,
  promptTokens: number,
  outputTokens: number,
): number | null {
  if (!modelName) return null;
  const price = MODEL_PRICING[modelName];
  if (!price) return null;
  return (promptTokens / 1_000_000) * price.input + (outputTokens / 1_000_000) * price.output;
}

export function formatCost(cost: number | null): string {
  if (cost === null) return '—';
  if (cost === 0) return '$0';
  if (cost < 0.01) return `$${cost.toFixed(5)}`;
  return `$${cost.toFixed(4)}`;
}

/** `1240` -> `1.24s`, `420` -> `420ms`. */
export function formatDuration(ms: number | null): string {
  if (ms === null || Number.isNaN(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatTtft(ms: number | null): string {
  if (ms === null || Number.isNaN(ms)) return '—';
  return `${Math.round(ms)}ms`;
}

/**
 * Output tokens per second, measured from first token to completion so that
 * queueing/TTFT does not distort the throughput figure.
 */
export function tokensPerSecond(
  outputTokens: number,
  ttftMs: number | null,
  durationMs: number | null,
): number | null {
  if (!outputTokens || durationMs === null) return null;
  const generationMs = durationMs - (ttftMs ?? 0);
  if (generationMs <= 0) return null;
  return outputTokens / (generationMs / 1000);
}

export function formatTps(tps: number | null): string {
  if (tps === null) return '—';
  return `${tps.toFixed(1)} tok/s`;
}

export function formatTokens(n: number): string {
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(1)}k`;
}

/**
 * Rough token estimate for prompts we never sent to a tokenizer.
 * Only used as a fallback when a provider omits usage from its stream.
 */
export function approximateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.round(text.length / 4));
}

/** Short human title for a session, derived from the prompt. */
export function deriveSessionTitle(prompt: string): string {
  const flat = prompt.replace(/\s+/g, ' ').trim();
  if (!flat) return 'Untitled run';
  return flat.length <= 60 ? flat : `${flat.slice(0, 57)}…`;
}

export const PROVIDER_ENV_VAR: Record<ProviderKey, string> = {
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  perplexity: 'PERPLEXITY_API_KEY',
  google: 'GEMINI_API_KEY',
  mistral: 'MISTRAL_API_KEY',
  cohere: 'COHERE_API_KEY',
  groq: 'GROQ_API_KEY',
};
