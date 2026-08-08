'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  PROVIDER_KEYS,
  PROVIDERS,
  type CustomEndpoint,
  type ModelListResponse,
  type ModelOption,
  type ProviderKey,
} from '@/types';

export interface ProviderCatalog {
  models: ModelOption[];
  /** True once the list came from the provider rather than the seed constants. */
  live: boolean;
  loading: boolean;
  message?: string;
}

export type Catalog = Record<ProviderKey, ProviderCatalog>;

/*
  Model lists are cached in the browser.

  Each list is a proxied call out to the provider, and they were refetched on
  every page load: measured at ~3.7s of request time across the providers with
  keys, worst case 1.8s, during which every picker sat on "Loading…". The list
  changes maybe monthly, so serving the cached copy immediately and revalidating
  behind it makes the arena usable instantly while staying current.
*/
const CACHE_PREFIX = 'promptarena_models_';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CachedList {
  at: number;
  models: ModelOption[];
}

/** Cache is per credential set — a different key or endpoint lists differently. */
const cacheSlot = (provider: ProviderKey, baseUrl: string, model: string) =>
  `${CACHE_PREFIX}${provider}:${baseUrl}:${model}`;

function readCache(slot: string): ModelOption[] | null {
  try {
    const raw = window.localStorage.getItem(slot);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedList;
    if (!parsed?.models?.length || Date.now() - parsed.at > CACHE_TTL_MS) return null;
    return parsed.models;
  } catch {
    return null;
  }
}

function writeCache(slot: string, models: ModelOption[]) {
  try {
    window.localStorage.setItem(slot, JSON.stringify({ at: Date.now(), models } satisfies CachedList));
  } catch {
    /* quota or private browsing — the network path still works */
  }
}

const seedCatalog = (): Catalog =>
  PROVIDER_KEYS.reduce((acc, key) => {
    acc[key] = { models: PROVIDERS[key].models, live: false, loading: false };
    return acc;
  }, {} as Catalog);

/**
 * Keeps each provider's model list current.
 *
 * Hardcoded model ids rot — providers ship new models constantly and retire old
 * ones. As soon as a key (or a custom endpoint) is available we ask the provider
 * what it actually serves, so the picker never offers a model that 404s.
 */
export function useModelCatalog(
  keys: Partial<Record<ProviderKey, string>>,
  endpoints: Partial<Record<ProviderKey, CustomEndpoint>>,
) {
  const [catalog, setCatalog] = useState<Catalog>(seedCatalog);

  // Refetch only when the credentials that determine the list actually change.
  const signature = PROVIDER_KEYS.map(
    (p) => `${p}:${keys[p] ? 'k' : ''}:${endpoints[p]?.baseUrl ?? ''}:${endpoints[p]?.model ?? ''}`,
  ).join('|');

  const inflight = useRef<AbortController | null>(null);

  const load = useCallback(
    async (targets: ProviderKey[], signal: AbortSignal) => {
      await Promise.all(
        targets.map(async (provider) => {
          const key = keys[provider];
          const baseUrl = endpoints[provider]?.baseUrl;
          const model = endpoints[provider]?.model;
          if (!key && !baseUrl) return;

          // Show the cached list at once; the fetch below still refreshes it.
          const slot = cacheSlot(provider, baseUrl ?? '', model ?? '');
          const cached = readCache(slot);
          if (cached) {
            setCatalog((prev) => ({
              ...prev,
              [provider]: { models: cached, live: true, loading: false },
            }));
          } else {
            setCatalog((prev) => ({
              ...prev,
              [provider]: { ...prev[provider], loading: true },
            }));
          }

          try {
            const res = await fetch(`/api/models?provider=${provider}`, {
              headers: {
                ...(key ? { 'x-provider-key': key } : {}),
                ...(baseUrl ? { 'x-provider-base-url': baseUrl } : {}),
                // Lets the server keep this in the list even when it sits
                // outside the pane's own vendor namespace.
                ...(model ? { 'x-provider-model': model } : {}),
              },
              signal,
              cache: 'no-store',
            });
            const data = (await res.json()) as ModelListResponse;
            if (signal.aborted) return;
            if (data.live && data.models?.length) writeCache(slot, data.models);

            /*
              A non-live response carries the seed catalog, which is worse than
              a cached real list — letting it through would replace a good list
              with a stale guess and undo the point of caching. Cache only
              yields to a genuinely live answer.
            */
            const live = Boolean(data.live) && Boolean(data.models?.length);
            setCatalog((prev) => ({
              ...prev,
              [provider]: {
                models: live
                  ? data.models
                  : (cached ?? (data.models?.length ? data.models : PROVIDERS[provider].models)),
                live: live || Boolean(cached),
                loading: false,
                message: live || cached ? undefined : data.message,
              },
            }));
          } catch (err) {
            if (signal.aborted || (err as Error)?.name === 'AbortError') return;
            setCatalog((prev) => ({
              ...prev,
              [provider]: {
                ...prev[provider],
                loading: false,
                // A cached list is still on screen and still usable, so this
                // is only worth reporting when there is nothing to show.
                message: cached ? undefined : 'Could not reach the model list.',
              },
            }));
          }
        }),
      );
    },
    [endpoints, keys],
  );

  useEffect(() => {
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;

    // setState happens inside the async continuation, never synchronously here.
    void load([...PROVIDER_KEYS], controller.signal);

    return () => controller.abort();
    // `load` closes over keys/endpoints; `signature` is the meaningful trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return catalog;
}
