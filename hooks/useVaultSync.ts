'use client';

import { useEffect, useRef } from 'react';

import { readPassphrase, useAccount } from '@/hooks/useAccount';
import { useApiKeyStore } from '@/hooks/useApiKeyStore';
import { seal } from '@/lib/vaultCrypto';
import type { CustomEndpoint, ProviderKey } from '@/types';

/**
 * Keeps the account in step with the keys on this device.
 *
 * Without this the vault is a snapshot frozen at the moment it was created:
 * add a provider key afterwards, sign out, sign back in, and that key is
 * simply gone — signing in overwrites the device with the older set.
 */

interface VaultPayload extends Record<string, unknown> {
  keys: Partial<Record<ProviderKey, string>>;
  endpoints: Partial<Record<ProviderKey, CustomEndpoint>>;
  profile: { name: string };
}

/**
 * Latest state to upload, kept at module scope so `flushVault` can reach it.
 *
 * Sign-out wipes local keys and reloads immediately, which would otherwise
 * outrun the debounce below and lose whatever changed last.
 */
let pending: { email: string; passphrase: string; payload: VaultPayload } | null = null;
let uploading: Promise<void> | null = null;

async function upload(email: string, passphrase: string, payload: VaultPayload) {
  const sealed = await seal(payload, email, passphrase);
  const res = await fetch('/api/vault', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, ...sealed }),
  });
  if (!res.ok) throw new Error(`vault upload failed: ${res.status}`);
}

/**
 * Writes anything still pending, and waits for it.
 *
 * Call before signing out. Never throws: a failed flush must not block someone
 * from signing out, and their keys are still on the device either way.
 */
export async function flushVault(): Promise<void> {
  try {
    if (uploading) await uploading;
    if (!pending) return;
    const { email, passphrase, payload } = pending;
    pending = null;
    await upload(email, passphrase, payload);
  } catch {
    /* offline, or the server is down — signing out still proceeds */
  }
}

export function useVaultSync() {
  const { account } = useAccount();
  const { keys, endpoints } = useApiKeyStore();

  // What was last successfully uploaded, so an unchanged payload is a no-op.
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    if (!account) return;

    const passphrase = readPassphrase();
    if (!passphrase) return;

    const payload: VaultPayload = { keys, endpoints, profile: { name: account.name } };
    const serialised = JSON.stringify(payload);
    if (serialised === lastSent.current) return;

    pending = { email: account.email, passphrase, payload };

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    /*
      Retries while an upload is in flight rather than returning.
      Dropping the change was the bug behind "my Groq key disappears": each
      upload is a full re-encrypt, so a key typed while one was running had its
      change discarded and never retried, and the vault kept the older set —
      which signing in then wrote back over the device.
    */
    const attempt = () => {
      if (cancelled) return;
      if (uploading) {
        timer = setTimeout(attempt, 250);
        return;
      }

      uploading = (async () => {
        try {
          await upload(account.email, passphrase, payload);
          if (!cancelled) lastSent.current = serialised;
          pending = null;
        } catch {
          // Offline or server down — the keys are safe locally, and the next
          // change (or the flush on sign-out) retries.
        } finally {
          uploading = null;
        }
      })();
    };

    // Debounced: keys save on every keystroke, and each upload re-encrypts
    // with PBKDF2 at 310k iterations.
    timer = setTimeout(attempt, 900);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [account, keys, endpoints]);
}
