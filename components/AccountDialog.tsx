'use client';

import * as React from 'react';
import { Check, Loader2, Lock, LogIn, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAccount } from '@/hooks/useAccount';
import { useApiKeyStore } from '@/hooks/useApiKeyStore';
import { open as openVault, seal } from '@/lib/vaultCrypto';
import { cn } from '@/lib/utils';
import { PROVIDER_KEYS, type ProviderKey } from '@/types';

const inputClass = cn(
  'h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-[12px]',
  'outline-none transition-colors placeholder:text-muted-foreground/60',
  'focus-visible:ring-1 focus-visible:ring-ring',
);

type Mode = 'signin' | 'signup';
type Status = { kind: 'idle' | 'busy' | 'ok' | 'error'; message?: string };

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Sign in / create account, backed by the encrypted vault.
 *
 * There is no password on a server anywhere. Creating an account seals this
 * device's keys under a passphrase and uploads the ciphertext; signing in
 * fetches that blob and unseals it locally. The passphrase never leaves the
 * browser, which is precisely why the server cannot read what it stores — and
 * why nobody, including us, can reset it.
 */
export function AccountDialog({ open, onOpenChange }: AccountDialogProps) {
  const router = useRouter();
  const { keys, endpoints, setKey, setEndpoint } = useApiKeyStore();
  const { email: accountEmail, signIn } = useAccount();

  const [mode, setMode] = React.useState<Mode>('signin');
  const [email, setEmail] = React.useState(accountEmail ?? '');
  const [name, setName] = React.useState('');
  const [passphrase, setPassphrase] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [status, setStatus] = React.useState<Status>({ kind: 'idle' });
  const [available, setAvailable] = React.useState<boolean | null>(null);

  React.useEffect(() => {
    if (!open) return;
    fetch('/api/vault?email=')
      .then((r) => r.json())
      .then((d: { available?: boolean }) => setAvailable(Boolean(d.available)))
      .catch(() => setAvailable(false));
  }, [open]);

  const savedCount = PROVIDER_KEYS.filter((p) => keys[p]).length;

  const ready =
    email.trim().length > 3 &&
    passphrase.length >= 8 &&
    (mode === 'signin' || passphrase === confirm);

  const create = async () => {
    setStatus({ kind: 'busy' });
    try {
      const sealed = await seal({ keys, endpoints, profile: { name } }, email, passphrase);
      const res = await fetch('/api/vault', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), ...sealed }),
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus({
          kind: 'error',
          message: data.error ?? data.message ?? 'Could not create the account.',
        });
        return;
      }

      signIn(email, name, passphrase);
      setStatus({
        kind: 'ok',
        message: `Account created. ${savedCount} key${savedCount === 1 ? '' : 's'} saved — opening the arena…`,
      });
      goToArena();
    } catch {
      setStatus({ kind: 'error', message: 'Could not reach the server.' });
    }
  };

  const restore = async () => {
    setStatus({ kind: 'busy' });
    try {
      const res = await fetch(`/api/vault?email=${encodeURIComponent(email.trim().toLowerCase())}`);
      const data = await res.json();

      if (!data.available) {
        setStatus({ kind: 'error', message: data.message ?? 'Accounts are unavailable.' });
        return;
      }
      if (!data.found) {
        setStatus({
          kind: 'error',
          message: 'No account for that email. Use “Create account” instead.',
        });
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
        profile?: { name?: string };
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

      signIn(email, restored.profile?.name ?? '', passphrase);
      setStatus({
        kind: 'ok',
        message: `Signed in. ${count} key${count === 1 ? '' : 's'} restored — opening the arena…`,
      });
      goToArena();
    } catch {
      setStatus({ kind: 'error', message: 'Could not reach the server.' });
    }
  };

  /** Long enough to read the confirmation, short enough not to feel stuck. */
  const goToArena = () => {
    setTimeout(() => {
      onOpenChange(false);
      router.push('/arena');
    }, 900);
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setStatus({ kind: 'idle' });
    setConfirm('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            {mode === 'signin'
              ? 'Bring your API keys to this device.'
              : 'Save your keys so any device can pick them up.'}
          </DialogDescription>
        </DialogHeader>

        {available === false ? (
          <p className="rounded-lg border border-border bg-secondary/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
            Accounts are turned off on this deployment. Keys still work — they are kept in this
            browser.
          </p>
        ) : (
          <>
            {/* Two modes rather than one ambiguous button: "Save" and "Restore"
                never said which one a newcomer should press. */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1">
              {(
                [
                  { value: 'signin', label: 'Sign in', icon: LogIn },
                  { value: 'signup', label: 'Create account', icon: UserPlus },
                ] as const
              ).map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => switchMode(value)}
                  className={cn(
                    'flex min-w-0 items-center justify-center gap-1.5 truncate rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors',
                    mode === value
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className={inputClass}
              />
              {mode === 'signup' && (
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                  className={inputClass}
                />
              )}
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Passphrase (8+ characters)"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                className={inputClass}
              />
              {mode === 'signup' && (
                <input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Confirm passphrase"
                  autoComplete="new-password"
                  className={inputClass}
                />
              )}
              {mode === 'signup' && confirm.length > 0 && passphrase !== confirm && (
                <p className="text-[10px] text-destructive">Passphrases do not match.</p>
              )}
            </div>

            <Button
              onClick={mode === 'signin' ? restore : create}
              disabled={!ready || status.kind === 'busy'}
              className="w-full"
            >
              {status.kind === 'busy' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : mode === 'signin' ? (
                <LogIn className="size-3.5" />
              ) : (
                <UserPlus className="size-3.5" />
              )}
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </Button>

            {/* Spelled out rather than folded into the button label, which read
                as jargon — "with 2 keys" gave no clue it meant the API keys
                already in this browser. */}
            {mode === 'signup' && (
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                {savedCount > 0
                  ? `This uploads the ${savedCount} API key${savedCount === 1 ? '' : 's'} you have entered in this browser, encrypted. Sign in on your phone or another computer to get ${savedCount === 1 ? 'it' : 'them'} back.`
                  : 'You have no API keys saved yet. You can create the account now and add keys later — sign in again afterwards to upload them.'}
              </p>
            )}

            {status.message && (
              <p
                className={cn(
                  'flex items-start gap-1 text-[11px] leading-relaxed',
                  status.kind === 'error' ? 'text-destructive' : 'text-emerald-500',
                )}
              >
                {status.kind === 'ok' && <Check className="mt-0.5 size-3 shrink-0" />}
                <span>{status.message}</span>
              </p>
            )}

            <p className="flex items-start gap-1.5 rounded-lg border border-border bg-secondary/30 p-2.5 text-[10px] leading-relaxed text-muted-foreground">
              <Lock className="mt-0.5 size-3 shrink-0" />
              <span>
                Your keys are encrypted in this browser before they are sent, so the server
                stores something it cannot read. Nobody — including this site — can recover a
                forgotten passphrase; losing it means re-entering your keys, nothing worse.
              </span>
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
