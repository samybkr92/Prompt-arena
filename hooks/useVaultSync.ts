'use client';

import { useEffect, useRef } from 'react';

import { readPassphrase, useAccount } from '@/hooks/useAccount';
import { useApiKeyStore } from '@/hooks/useApiKeyStore';
import { seal } from '@/lib/vaultCrypto';

/**
 * Keeps the account in step with the keys on this device.
 *
 * Without this the vault is a snapshot frozen at the moment it was created:
 * add a provider key afterwards, sign in on another device, and that key is
 * simply missing — which reads as "my key will not stay saved", because
 * signing in overwrites the device with the older set.
 *
 * Runs only while signed in and only when the sealed payload actually differs
 * from what was last uploaded, so idle tabs never write. If the passphrase is
 * gone (a fresh tab, since it is deliberately session-scoped) syncing pauses
 * until the next sign-in rather than nagging — the keys are still on the
 * device and still work.
 */
export function useVaultSync() {
  const { account } = useAccount();
  const { keys, endpoints } = useApiKeyStore();

  // What was last successfully uploaded, so an unchanged payload is a no-op.
  const lastSent = useRef<string | null>(null);
  // Uploads never overlap: each one re-encrypts and writes, and firing a
  // second before the first returns was enough to time out the connection.
  const inFlight = useRef(false);

  useEffect(() => {
    if (!account) return;

    const passphrase = readPassphrase();
    if (!passphrase) return;

    const payload = JSON.stringify({ keys, endpoints, profile: { name: account.name } });
    if (payload === lastSent.current) return;

    // Debounced: keys save on every keystroke, and each upload is a full
    // re-encrypt (PBKDF2 at 310k iterations), so typing one out would
    // otherwise fire dozens of them.
    const timer = setTimeout(() => {
      if (inFlight.current) return;
      inFlight.current = true;
      void (async () => {
        try {
          const sealed = await seal(
            { keys, endpoints, profile: { name: account.name } },
            account.email,
            passphrase,
          );
          const res = await fetch('/api/vault', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: account.email, ...sealed }),
          });
          if (res.ok) lastSent.current = payload;
        } catch {
          // Offline or the server is down — the keys are safe locally and the
          // next change retries. Nothing to tell the user about.
        } finally {
          inFlight.current = false;
        }
      })();
    }, 1200);

    return () => clearTimeout(timer);
  }, [account, keys, endpoints]);
}
