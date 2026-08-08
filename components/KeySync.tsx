'use client';

import * as React from 'react';
import { Check, CloudDownload, CloudUpload, Loader2, Lock } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useApiKeyStore } from '@/hooks/useApiKeyStore';
import { open as openVault, seal } from '@/lib/vaultCrypto';
import { cn } from '@/lib/utils';
import { PROVIDER_KEYS, PROVIDERS, type ProviderKey } from '@/types';

const inputClass = cn(
  'h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2.5 text-[11px]',
  'outline-none transition-colors placeholder:text-muted-foreground/60',
  'focus-visible:ring-1 focus-visible:ring-ring',
);

type Status = { kind: 'idle' | 'busy' | 'ok' | 'error'; message?: string };

/**
 * Carries keys between devices without the server being able to read them.
 *
 * Keys are encrypted in the browser under a passphrase before upload, so the
 * stored blob is useless to anyone holding the database — the site keeps the
 * "your keys stay yours" promise it makes on the landing page while still
 * sparing users from re-entering eight keys per device.
 */
export function KeySync() {
  const { keys, endpoints, setKey, setEndpoint } = useApiKeyStore();

  // Seeded lazily rather than in an effect: reading localStorage during the
  // initialiser avoids a second render, and this component only mounts inside
  // an already-open dialog, so there is no hydration mismatch to worry about.
  const [email, setEmail] = React.useState(() => {
    try {
      return window.localStorage.getItem('promptarena_sync_email') ?? '';
    } catch {
      return '';
    }
  });
  const [passphrase, setPassphrase] = React.useState('');
  const [status, setStatus] = React.useState<Status>({ kind: 'idle' });
  const [available, setAvailable] = React.useState<boolean | null>(null);

  // Remember the address only — never the passphrase, which would defeat it.
  // Whether the deployment has a database at all; the panel hides without one.
  React.useEffect(() => {
    fetch('/api/vault?email=')
      .then((r) => r.json())
      .then((d: { available?: boolean }) => setAvailable(Boolean(d.available)))
      .catch(() => setAvailable(false));
  }, []);

  const ready = email.trim().length > 3 && passphrase.length >= 8;

  const remember = () =>
    window.localStorage.setItem('promptarena_sync_email', email.trim().toLowerCase());

  const save = async () => {
    setStatus({ kind: 'busy' });
    try {
      // Endpoint overrides travel too, or a synced device would hold the keys
      // but not know a pane was pointed somewhere else.
      const payload = { keys, endpoints };
      const sealed = await seal(payload, email, passphrase);
      const res = await fetch('/api/vault', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), ...sealed }),
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus({ kind: 'error', message: data.error ?? data.message ?? 'Could not save.' });
        return;
      }
      remember();
      setStatus({ kind: 'ok', message: 'Saved. Use the same email and passphrase elsewhere.' });
    } catch {
      setStatus({ kind: 'error', message: 'Could not reach the server.' });
    }
  };

  const load = async () => {
    setStatus({ kind: 'busy' });
    try {
      const res = await fetch(`/api/vault?email=${encodeURIComponent(email.trim().toLowerCase())}`);
      const data = await res.json();

      if (!data.available) {
        setStatus({ kind: 'error', message: data.message ?? 'Key sync is unavailable.' });
        return;
      }
      if (!data.found) {
        setStatus({ kind: 'error', message: 'Nothing saved for that email yet.' });
        return;
      }

      const payload = await openVault(data, email, passphrase);
      if (!payload) {
        setStatus({ kind: 'error', message: 'Wrong passphrase for this email.' });
        return;
      }

      const restored = payload as unknown as {
        keys?: Partial<Record<ProviderKey, string>>;
        endpoints?: Partial<Record<ProviderKey, { baseUrl: string; model: string }>>;
      };

      let count = 0;
      for (const provider of PROVIDER_KEYS) {
        const key = restored.keys?.[provider];
        if (key) {
          setKey(provider, key);
          count += 1;
        }
        const endpoint = restored.endpoints?.[provider];
        if (endpoint?.baseUrl) setEndpoint(provider, endpoint);
      }

      remember();
      setStatus({
        kind: 'ok',
        message: `Restored ${count} key${count === 1 ? '' : 's'} to this device.`,
      });
    } catch {
      setStatus({ kind: 'error', message: 'Could not reach the server.' });
    }
  };

  const savedCount = PROVIDER_KEYS.filter((p) => keys[p]).length;

  if (available === false) return null;

  return (
    <div className="space-y-2 rounded-lg border border-border bg-secondary/30 p-2.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <Lock className="size-3.5 shrink-0 text-foreground" />
        <span className="text-[11px] font-semibold">Sync keys to your other devices</span>
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Your keys are encrypted in this browser under a passphrase before they are sent, so the
        server stores something it cannot read. Enter the same email and passphrase on another
        device to bring {savedCount > 0 ? `all ${savedCount}` : 'them'} across.
      </p>

      <div className="flex min-w-0 items-center gap-1.5">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          className={inputClass}
        />
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        <input
          type="password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          placeholder="Passphrase (8+ characters)"
          autoComplete="current-password"
          className={inputClass}
        />
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          size="sm"
          onClick={save}
          disabled={!ready || status.kind === 'busy'}
          className="min-w-0 flex-1"
        >
          {status.kind === 'busy' ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <CloudUpload className="size-3.5" />
          )}
          Save
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={load}
          disabled={!ready || status.kind === 'busy'}
          className="min-w-0 flex-1"
        >
          <CloudDownload className="size-3.5" />
          Restore
        </Button>
      </div>

      {status.message && (
        <p
          className={cn(
            'flex items-start gap-1 text-[10px] leading-relaxed',
            status.kind === 'error' ? 'text-destructive' : 'text-emerald-500',
          )}
        >
          {status.kind === 'ok' && <Check className="mt-0.5 size-3 shrink-0" />}
          <span>{status.message}</span>
        </p>
      )}

      <p className="text-[10px] leading-relaxed text-muted-foreground/80">
        Nobody — including this site — can recover a forgotten passphrase. Losing it means
        re-entering your keys, nothing worse.
      </p>
    </div>
  );
}

/** Kept beside the component that renders it, so the label list cannot drift. */
export const SYNCED_PROVIDER_LABELS = PROVIDER_KEYS.map((p) => PROVIDERS[p].label);
