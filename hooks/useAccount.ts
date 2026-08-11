'use client';

import { useCallback, useSyncExternalStore } from 'react';

import { PROVIDER_KEYS, PROVIDERS } from '@/types';

/**
 * Who is signed in on this device.
 *
 * The account is an encrypted blob a passphrase unlocks, so "signed in" means
 * only: this browser holds keys that came from an account, plus the name and
 * address to show for them.
 *
 * The passphrase lives in `sessionStorage`, not `localStorage` — it is needed
 * to re-seal the vault whenever a key changes, without which the account
 * silently freezes as a snapshot of whatever was saved the day it was made
 * (add a key later, sign in elsewhere, and it is missing). Session storage
 * dies with the tab. It is no weaker than what sits beside it: the API keys
 * themselves are already in plain `localStorage`, so anything able to read the
 * passphrase could read the keys directly and skip the vault entirely.
 */
const EMAIL_SLOT = 'promptarena_account_email';
const NAME_SLOT = 'promptarena_account_name';
const PASS_SLOT = 'promptarena_account_pass';

export interface Account {
  email: string;
  name: string;
}

const listeners = new Set<() => void>();
let snapshot: Account | null = null;
let hydrated = false;

const emit = () => listeners.forEach((l) => l());

function read(): Account | null {
  try {
    const email = window.localStorage.getItem(EMAIL_SLOT);
    if (!email) return null;
    return { email, name: window.localStorage.getItem(NAME_SLOT) || email.split('@')[0] };
  } catch {
    return null;
  }
}

/** Cached only for the tab's lifetime, so the vault can be kept in step. */
export function readPassphrase(): string | null {
  try {
    return window.sessionStorage.getItem(PASS_SLOT);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  if (!hydrated && typeof window !== 'undefined') {
    hydrated = true;
    snapshot = read();
  }
  listeners.add(listener);

  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === EMAIL_SLOT || e.key === NAME_SLOT) {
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
  const account = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null,
  );

  const signIn = useCallback((email: string, name: string, passphrase: string) => {
    try {
      const address = email.trim().toLowerCase();
      window.localStorage.setItem(EMAIL_SLOT, address);
      window.localStorage.setItem(NAME_SLOT, name.trim() || address.split('@')[0]);
      window.sessionStorage.setItem(PASS_SLOT, passphrase);
    } catch {
      /* private browsing — in-memory for this session */
    }
    snapshot = read();
    emit();
  }, []);

  /**
   * Clears the keys as well as the session.
   *
   * Signing out while leaving the keys behind would be a trap on a shared
   * machine — the next person gets working credentials for an account they
   * were never in. They are one sign-in away for the owner.
   */
  const signOut = useCallback(async () => {
    // Push anything still queued before the keys are wiped — sign-out clears
    // local storage and reloads, which outruns the sync's debounce and was
    // losing whatever had changed last.
    const { flushVault } = await import('@/hooks/useVaultSync');
    await flushVault();

    try {
      window.localStorage.removeItem(EMAIL_SLOT);
      window.localStorage.removeItem(NAME_SLOT);
      window.sessionStorage.removeItem(PASS_SLOT);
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
    // The key store and model catalogue both read localStorage on load; a
    // reload is the honest way back to a signed-out state.
    window.location.reload();
  }, []);

  return {
    account,
    email: account?.email ?? null,
    name: account?.name ?? null,
    signedIn: Boolean(account),
    signIn,
    signOut,
  };
}
