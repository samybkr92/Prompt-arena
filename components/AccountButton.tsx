'use client';

import * as React from 'react';
import { LogIn, User } from 'lucide-react';

import { AccountDialog } from '@/components/AccountDialog';
import { useAccount } from '@/hooks/useAccount';
import { cn } from '@/lib/utils';

/**
 * Sign-in entry point for the landing page.
 *
 * The landing page is a static server component so it ships no JS; this is the
 * one island that needs it, keeping the rest of the page inert.
 */
interface AccountButtonProps {
  /**
   * `hero` is the prominent call to action beside "Open the arena"; `nav` is
   * the quiet header link. Same dialog either way — the hero placement exists
   * because a sign-in tucked into the header goes unnoticed.
   */
  variant?: 'nav' | 'hero';
}

export function AccountButton({ variant = 'nav' }: AccountButtonProps) {
  const [open, setOpen] = React.useState(false);
  const { email, name, signedIn, signOut } = useAccount();

  const hero = variant === 'hero';

  return (
    <>
      {signedIn ? (
        <button
          type="button"
          onClick={signOut}
          title={`${name} (${email}) — sign out, which also removes these keys from this device`}
          className={
            hero
              ? 'inline-flex h-11 max-w-[16rem] min-w-0 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-border px-6 text-sm font-medium transition-colors hover:bg-accent'
              : 'inline-flex h-9 max-w-[11rem] min-w-0 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:px-3'
          }
        >
          <span
            className={cn(
              'relative flex shrink-0 items-center justify-center rounded-full bg-secondary',
              hero ? 'size-6' : 'size-5',
            )}
          >
            <User className={hero ? 'size-3.5' : 'size-3'} />
          </span>
          <span className="truncate">{hero ? `Sign out (${name})` : name}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={
            hero
              ? 'inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-border px-6 text-sm font-medium transition-colors hover:bg-accent'
              : 'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:px-3'
          }
        >
          <LogIn className={hero ? 'size-4 shrink-0' : 'size-3.5 shrink-0'} />
          {hero ? 'Sign in' : 'Sign in'}
        </button>
      )}

      <AccountDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
