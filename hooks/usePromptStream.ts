'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { saveLocalSession } from '@/lib/localHistory';
import {
  emptyProviderState,
  PROVIDER_KEYS,
  type ChatTurn,
  type CustomEndpoint,
  type ProviderKey,
  type ProviderState,
  type StoredSession,
} from '@/types';

export type StreamMap = Record<ProviderKey, ProviderState>;

export interface StartStreamOptions {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  selectedProviders: ProviderKey[];
  selectedModels?: Partial<Record<ProviderKey, string>>;
  customApiKeys?: Partial<Record<ProviderKey, string>>;
  customEndpoints?: Partial<Record<ProviderKey, CustomEndpoint>>;
}

const initialStreams = (): StreamMap =>
  PROVIDER_KEYS.reduce((acc, key) => {
    acc[key] = emptyProviderState();
    return acc;
  }, {} as StreamMap);

/**
 * Consumes the multiplexed SSE feed from `/api/stream-compare`.
 *
 * Chunks land far faster than React should re-render, so events are applied to
 * a mutable ref and flushed to state once per animation frame. Four models
 * streaming at once stays smooth instead of thrashing the reconciler.
 */
export const usePromptStream = () => {
  const [streams, setStreams] = useState<StreamMap>(initialStreams);
  const [isRunning, setIsRunning] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const stateRef = useRef<StreamMap>(streams);
  const frameRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const flushNow = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    setStreams({ ...stateRef.current });
  }, []);

  const scheduleFlush = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      setStreams({ ...stateRef.current });
    });
  }, []);

  const patch = useCallback(
    (provider: ProviderKey, updater: (prev: ProviderState) => ProviderState) => {
      const prev = stateRef.current[provider];
      if (!prev) return;
      stateRef.current = { ...stateRef.current, [provider]: updater(prev) };
      scheduleFlush();
    },
    [scheduleFlush],
  );

  const setAll = useCallback(
    (updater: (prev: ProviderState) => ProviderState) => {
      const next = { ...stateRef.current };
      for (const key of PROVIDER_KEYS) next[key] = updater(next[key]);
      stateRef.current = next;
      flushNow();
    },
    [flushNow],
  );

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      abortControllerRef.current?.abort();
    },
    [],
  );

  const handleEvent = useCallback(
    (eventName: string, data: Record<string, unknown>) => {
      if (eventName === 'session') {
        setSessionId((data.sessionId as string | null) ?? null);
        return;
      }
      if (eventName === 'done') return;

      const provider = data.provider as ProviderKey | undefined;
      if (!provider || !PROVIDER_KEYS.includes(provider)) return;

      switch (eventName) {
        case 'start':
          patch(provider, (s) => ({
            ...s,
            modelName: (data.modelName as string) ?? s.modelName,
          }));
          break;
        case 'telemetry':
          patch(provider, (s) => ({ ...s, ttft: data.ttft as number }));
          break;
        case 'chunk':
          patch(provider, (s) => ({ ...s, text: s.text + (data.text as string) }));
          break;
        case 'usage':
          patch(provider, (s) => ({
            ...s,
            promptTokens: (data.promptTokens as number) ?? s.promptTokens,
            outputTokens: (data.outputTokens as number) ?? s.outputTokens,
          }));
          break;
        case 'completion':
          patch(provider, (s) => ({
            ...s,
            isStreaming: false,
            durationMs: data.durationMs as number,
          }));
          break;
        case 'error':
          patch(provider, (s) => ({
            ...s,
            isStreaming: false,
            error: (data.message as string) ?? 'Stream error',
          }));
          break;
        default:
          break;
      }
    },
    [patch],
  );

  /**
   * Prior turns per pane, so a run continues rather than starting over.
   *
   * A ref, not state: it is read when a run starts and written when one ends,
   * and nothing renders from it — holding it in state would re-render every
   * pane on each completed turn for no visible gain.
   */
  const historiesRef = useRef<Partial<Record<ProviderKey, ChatTurn[]>>>({});

  const startStream = useCallback(
    async ({
      prompt,
      systemPrompt = '',
      temperature = 0.7,
      selectedProviders,
      selectedModels = {},
      customApiKeys = {},
      customEndpoints = {},
    }: StartStreamOptions) => {
      if (!prompt.trim() || selectedProviders.length === 0) return;

      // Reset only the panes taking part in this run; deselected providers keep
      // their previous output visible for comparison.
      const next = { ...stateRef.current };
      for (const provider of selectedProviders) {
        next[provider] = {
          ...emptyProviderState(),
          // The transcript survives the run — only the streaming answer and
          // its telemetry reset, or a follow-up would erase the conversation.
          turns: next[provider]?.turns ?? [],
          isStreaming: true,
          modelName: selectedModels[provider] ?? null,
        };
      }
      stateRef.current = next;
      flushNow();

      setSessionId(null);
      setIsRunning(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch('/api/stream-compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            histories: historiesRef.current,
            systemPrompt,
            temperature,
            selectedProviders,
            selectedModels,
            customApiKeys,
            customEndpoints,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          let message = `Request failed (${res.status})`;
          try {
            const payload = await res.json();
            if (payload?.error) message = payload.error;
          } catch {
            /* non-JSON error body */
          }
          for (const provider of selectedProviders) {
            patch(provider, (s) => ({ ...s, isStreaming: false, error: message }));
          }
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            let eventName = 'message';
            const dataLines: string[] = [];

            for (const line of block.split(/\r?\n/)) {
              if (!line || line.startsWith(':')) continue; // keep-alive comment
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
            }

            if (dataLines.length === 0) continue;

            try {
              handleEvent(eventName, JSON.parse(dataLines.join('\n')));
            } catch {
              // A malformed frame should not tear down a run in progress.
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          const message = (err as Error)?.message ?? 'Stream error';
          for (const provider of selectedProviders) {
            patch(provider, (s) => ({ ...s, isStreaming: false, error: message }));
          }
        }
      } finally {
        setAll((s) => (s.isStreaming ? { ...s, isStreaming: false } : s));

        /*
          Append the turn per pane, so the next run continues the thread.
          Only panes that actually produced text are recorded — appending a
          failed turn would leave a user message with no reply, which some
          providers reject outright on the following request.
        */
        for (const provider of selectedProviders) {
          const answer = stateRef.current[provider]?.text?.trim();
          if (!answer) continue;
          const turn: ChatTurn[] = [
            { role: 'user', content: prompt },
            { role: 'assistant', content: answer },
          ];
          historiesRef.current[provider] = [
            ...(historiesRef.current[provider] ?? []),
            ...turn,
          ];
          // Move the finished answer into the transcript and clear the live
          // buffer, so the pane renders one continuous conversation.
          stateRef.current[provider] = {
            ...stateRef.current[provider],
            turns: [...(stateRef.current[provider].turns ?? []), ...turn],
            text: '',
          };
        }
        flushNow();

        setIsRunning(false);
        abortControllerRef.current = null;
        // Mirror every finished run into localStorage so the drawer still has
        // something to show on deployments with no DATABASE_URL.
        saveLocalSession({
          prompt,
          systemPrompt,
          temperature,
          streams: stateRef.current,
        });
      }
    },
    [flushNow, handleEvent, patch, setAll],
  );

  const stopStream = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setAll((s) => (s.isStreaming ? { ...s, isStreaming: false } : s));
    setIsRunning(false);
  }, [setAll]);

  /** New chat: clears the panes and the conversation behind them. */
  const resetStreams = useCallback(() => {
    stateRef.current = initialStreams();
    historiesRef.current = {};
    flushNow();
    setSessionId(null);
  }, [flushNow]);

  /** Rehydrate the arena from a persisted run so history is directly comparable. */
  const loadSession = useCallback(
    (session: StoredSession) => {
      historiesRef.current = {};
      const next = initialStreams();
      for (const response of session.responses) {
        if (!PROVIDER_KEYS.includes(response.provider)) continue;
        next[response.provider] = {
          turns: [],
          text: response.outputText,
          ttft: response.ttftMs,
          durationMs: response.durationMs,
          isStreaming: false,
          error: null,
          promptTokens: response.promptTokens,
          outputTokens: response.outputTokens,
          modelName: response.modelName,
        };
      }
      stateRef.current = next;
      flushNow();
      setSessionId(session.id);
    },
    [flushNow],
  );

  const turnCount = () => Object.values(historiesRef.current)[0]?.length ?? 0;

  return {
    streams,
    isRunning,
    sessionId,
    startStream,
    stopStream,
    resetStreams,
    loadSession,
    turnCount,
  };
};
