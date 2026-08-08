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

          setCatalog((prev) => ({
            ...prev,
            [provider]: { ...prev[provider], loading: true },
          }));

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

            setCatalog((prev) => ({
              ...prev,
              [provider]: {
                models: data.models?.length ? data.models : PROVIDERS[provider].models,
                live: Boolean(data.live),
                loading: false,
                message: data.message,
              },
            }));
          } catch (err) {
            if (signal.aborted || (err as Error)?.name === 'AbortError') return;
            setCatalog((prev) => ({
              ...prev,
              [provider]: {
                ...prev[provider],
                loading: false,
                message: 'Could not reach the model list.',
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
