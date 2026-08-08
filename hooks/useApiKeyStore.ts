'use client';

import { useCallback, useSyncExternalStore } from 'react';

import {
  PROVIDER_KEYS,
  PROVIDERS,
  RETIRED_OPENROUTER_MODELS,
  type CustomEndpoint,
  type ProviderKey,
} from '@/types';

export type ApiKeyMap = Partial<Record<ProviderKey, string>>;
export type EndpointMap = Partial<Record<ProviderKey, CustomEndpoint>>;

interface StoreState {
  keys: ApiKeyMap;
  endpoints: EndpointMap;
}

/**
 * A small external store instead of a state library.
 *
 * Keys live in localStorage (`openai_key`, `anthropic_key`, …) alongside
 * optional per-provider endpoint overrides. Nothing is sent anywhere except as
 * request fields on the user's own benchmark runs.
 */
const EMPTY: StoreState = Object.freeze({ keys: {}, endpoints: {} });

let snapshot: StoreState = EMPTY;
let hydrated = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

const read = (slot: string) => {
  try {
    return window.localStorage.getItem(slot) ?? '';
  } catch {
    return '';
  }
};

const write = (slot: string, value: string) => {
  try {
    if (value) window.localStorage.setItem(slot, value);
    else window.localStorage.removeItem(slot);
  } catch {
    /* private browsing — in-memory only for this session */
  }
};

function readStorage(): StoreState {
  const keys: ApiKeyMap = {};
  const endpoints: EndpointMap = {};

  for (const provider of PROVIDER_KEYS) {
    const meta = PROVIDERS[provider];
    const key = read(meta.storageKey);
    if (key) keys[provider] = key;

    const baseUrl = read(meta.baseUrlKey);
    if (baseUrl) {
      const stored = read(meta.customModelKey);
      // Heal a slug the provider has since retired, so a browser that ran
      // Quick Setup months ago stops 404-ing on every run.
      const current = RETIRED_OPENROUTER_MODELS[stored];
      if (current) write(meta.customModelKey, current);
      endpoints[provider] = { baseUrl, model: current ?? stored };
    }
  }

  return { keys, endpoints };
}

function hydrate() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  snapshot = readStorage();
}

function subscribe(listener: () => void) {
  hydrate();
  listeners.add(listener);

  const watched = new Set(
    PROVIDER_KEYS.flatMap((p) => [
      PROVIDERS[p].storageKey,
      PROVIDERS[p].baseUrlKey,
      PROVIDERS[p].customModelKey,
    ]),
  );

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || watched.has(event.key)) {
      snapshot = readStorage();
      emit();
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

const getSnapshot = () => snapshot;
const getServerSnapshot = () => EMPTY;

export function useApiKeyStore() {
  const { keys, endpoints } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setKey = useCallback((provider: ProviderKey, value: string) => {
    write(PROVIDERS[provider].storageKey, value.trim());
    snapshot = readStorage();
    emit();
  }, []);

  const setEndpoint = useCallback(
    (provider: ProviderKey, endpoint: Partial<CustomEndpoint>) => {
      const meta = PROVIDERS[provider];
      if (endpoint.baseUrl !== undefined) write(meta.baseUrlKey, endpoint.baseUrl.trim());
      if (endpoint.model !== undefined) write(meta.customModelKey, endpoint.model.trim());
      snapshot = readStorage();
      emit();
    },
    [],
  );

  const clearEndpoint = useCallback((provider: ProviderKey) => {
    const meta = PROVIDERS[provider];
    write(meta.baseUrlKey, '');
    write(meta.customModelKey, '');
    snapshot = readStorage();
    emit();
  }, []);

  const clearAll = useCallback(() => {
    for (const provider of PROVIDER_KEYS) {
      const meta = PROVIDERS[provider];
      write(meta.storageKey, '');
      write(meta.baseUrlKey, '');
      write(meta.customModelKey, '');
    }
    snapshot = EMPTY;
    emit();
  }, []);

  return { keys, endpoints, setKey, setEndpoint, clearEndpoint, clearAll };
}
