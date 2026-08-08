import { PROVIDER_KEYS, type ProviderKey, type ProviderState, type StoredSession } from '@/types';

/**
 * Browser-side run history.
 *
 * The Postgres-backed `/api/sessions` route only works when the deployment has
 * a `DATABASE_URL`. Without one the drawer used to be permanently empty, which
 * reads as broken rather than unconfigured — so runs are mirrored here and the
 * drawer falls back to them whenever the server reports history unavailable.
 */
const STORAGE_KEY = 'promptarena_history';
const MAX_ENTRIES = 50;

const read = (): StoredSession[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const write = (sessions: StoredSession[]) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_ENTRIES)));
  } catch {
    // Quota exceeded or storage blocked — history is best-effort, never fatal.
  }
};

export const listLocalSessions = (): StoredSession[] => read();

export const deleteLocalSession = (id: string) => {
  write(read().filter((s) => s.id !== id));
};

export const saveLocalSession = (input: {
  prompt: string;
  systemPrompt: string;
  temperature: number;
  streams: Record<ProviderKey, ProviderState>;
}): StoredSession | null => {
  const responses = PROVIDER_KEYS.filter(
    (p) => input.streams[p]?.text && !input.streams[p].error,
  ).map((provider) => {
    const s = input.streams[provider];
    return {
      id: `${provider}-${Date.now()}`,
      provider,
      modelName: s.modelName ?? '',
      outputText: s.text,
      ttftMs: s.ttft,
      durationMs: s.durationMs,
      promptTokens: s.promptTokens,
      outputTokens: s.outputTokens,
    };
  });

  if (responses.length === 0) return null;

  const session: StoredSession = {
    id: `local-${Date.now()}`,
    title: input.prompt.slice(0, 120) || 'Untitled run',
    systemInstruction: input.systemPrompt || null,
    userPrompt: input.prompt,
    temperature: input.temperature,
    createdAt: new Date().toISOString(),
    responses,
  };

  write([session, ...read()]);
  return session;
};
