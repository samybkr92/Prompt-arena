'use client';

import { useCallback, useSyncExternalStore } from 'react';

import { PROVIDER_KEYS, PROVIDERS } from '@/types';

/**
 * Who is signed in on this device.
 *
 * There is no session token and nothing to validate — the account exists only
 * as an encrypted blob the passphrase unlocks, so "signed in" means no more
 * than: this browser holds keys that came from an account, and here is the
 * address to prefill next time. The passphrase is never stored; that is what
 * keeps the server unable to read the vault.
 */
const SLOT = 'promptarena_account_email';

const listeners = new Set<() => void>();
let snapshot: string | null = null;
let hydrated = false;

const emit = () => listeners.forEach((l) => l());

const read = () => {
  try {
    return window.localStorage.getItem(SLOT);
  } catch {
    return null;
  }
};

function subscribe(listener: () => void) {
  if (!hydrated && typeof window !== 'undefined') {
    hydrated = true;
    snapshot = read();
  }
  listeners.add(listener);

  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === SLOT) {
      snapshot = read();
      emit();
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useAccount() {
  const email = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null,
  );

  const signIn = useCallback((address: string) => {
    try {
      window.localStorage.setItem(SLOT, address.trim().toLowerCase());
    } catch {
      /* private browsing — in-memory for this session */
    }
    snapshot = read();
    emit();
  }, []);

  /**
   * Clears the keys as well as the session.
   *
   * Signing out of an account while leaving its keys behind would be a trap on
   * a shared machine — the next person gets working credentials from an
   * account they were never in. They are one restore away for the owner.
   */
  const signOut = useCallback(() => {
    try {
      window.localStorage.removeItem(SLOT);
      for (const provider of PROVIDER_KEYS) {
        const meta = PROVIDERS[provider];
        window.localStorage.removeItem(meta.storageKey);
        window.localStorage.removeItem(meta.baseUrlKey);
        window.localStorage.removeItem(meta.customModelKey);
      }
    } catch {
      /* nothing to clear */
    }
    snapshot = null;
    emit();
    // The key store and model catalogue both read from localStorage on load;
    // a reload is the honest way to get every pane back to a signed-out state.
    window.location.reload();
  }, []);

  return { email, signedIn: Boolean(email), signIn, signOut };
}
