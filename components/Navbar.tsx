'use client';

import { KeyRound, LogIn, LogOut, Menu, User } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { useAccount } from '@/hooks/useAccount';
import { cn } from '@/lib/utils';
import { PROVIDER_KEYS, PROVIDERS, type ProviderKey } from '@/types';

interface NavbarProps {
  selectedProviders: ProviderKey[];
  onToggleProvider: (provider: ProviderKey) => void;
  providersWithUserKey: ProviderKey[];
  onOpenApiKeys: () => void;
  onOpenHistory: () => void;
  onOpenAccount: () => void;
  disabled?: boolean;
}

export function Navbar({
  selectedProviders,
  onToggleProvider,
  providersWithUserKey,
  onOpenApiKeys,
  onOpenHistory,
  onOpenAccount,
  disabled = false,
}: NavbarProps) {
  const { email, name, signedIn, signOut } = useAccount();

  return (
    /*
      No opaque fill: the arena's starfield sits behind everything, and a
      `bg-background/60` strip painted a flat band across the top of it with a
      hard seam where the header ended. The blur alone lifts the bar off
      whatever scrolls under it.
    */
    <header className="sticky top-0 z-30 border-b border-border/40 backdrop-blur-xl">
      {/*
        Phone: brand + actions on one row, provider pills wrap to a second.
        sm+: everything on a single row.
      */}
      <div className="app-container safe-x flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 px-3 py-1.5 xl:h-14 xl:flex-nowrap xl:justify-start xl:gap-4 xl:py-0">
        <h1 className="shrink-0 select-none text-[15px] font-semibold tracking-[-0.02em] sm:text-[16px]">
          <span className="brand-gradient">PromptArena</span>
          <span className="ml-1.5 hidden text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground xs:inline sm:inline">
            AI
          </span>
        </h1>

        <div
          role="group"
          aria-label="Active models"
          /*
            Wraps on phones rather than scrolling sideways. With eight
            providers, a single scrolling row left five of them off-screen with
            nothing to suggest they existed — so most of the arena, and the
            toggles for it, were undiscoverable on a phone. Wrapping shows all
            eight at once; the horizontal scroll stays from `sm` up, where the
            row is wide enough to need it only rarely.

            The breakpoint is `xl`, not `sm`: eight chips need roughly 730px on
            their own, and with the brand and action buttons beside them a
            single row does not fit until about 1050px. At `sm` the row simply
            scrolled again, hiding chips on tablets exactly as it did on phones.

            `justify-center` because wrapped rows are ragged by default: with
            eight chips over three lines the last one held a single pill hard
            against the left edge with ~300px of space beside it.
          */
          className="order-3 flex w-full min-w-0 flex-wrap items-center justify-center gap-1 xl:order-none xl:w-auto xl:flex-1 xl:flex-nowrap xl:justify-start xl:overflow-x-auto xl:pb-0 scrollbar-thin"
        >
          {PROVIDER_KEYS.map((provider) => {
            const meta = PROVIDERS[provider];
            const active = selectedProviders.includes(provider);

            return (
              <button
                key={provider}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => onToggleProvider(provider)}
                title={`${active ? 'Hide' : 'Show'} ${meta.label}`}
                className={cn(
                  'flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[11px] sm:gap-1.5 sm:px-2.5 sm:text-xs',
                  'transition-all duration-200 hover:-translate-y-px',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  active
                    ? 'glass-flat relative border-white/20 font-medium text-foreground'
                    : 'border-border/60 text-muted-foreground hover:border-border hover:text-foreground',
                )}
              >
                <span
                  className="size-1.5 shrink-0 rounded-full transition-all"
                  style={{
                    backgroundColor: `hsl(${meta.accent})`,
                    opacity: active ? 1 : 0.4,
                    boxShadow: active ? `0 0 8px hsl(${meta.accent} / 0.9)` : 'none',
                  }}
                />
                {meta.label}
                {providersWithUserKey.includes(provider) && (
                  <KeyRound className="hidden size-2.5 opacity-50 sm:inline" aria-label="Key saved" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 xl:ml-auto">
          <ThemeSwitcher />
          {/* A hamburger, not a clock: this opens the chat list, and every
              other assistant uses the same glyph for it. */}
          <Button variant="ghost" size="icon" onClick={onOpenHistory} title="Chats">
            <Menu className="size-4" />
            <span className="sr-only">Chats</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={onOpenApiKeys} title="API keys">
            <KeyRound className="size-4" />
            <span className="sr-only">API keys</span>
          </Button>

          {/* Signed in shows the address, so it is obvious whose keys are
              loaded on a shared machine. */}
          {signedIn ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={signOut}
              title={`${name} (${email}) — sign out, which also removes these keys from this device`}
              className="group max-w-[10rem] min-w-0 gap-1.5"
            >
              {/* Avatar swaps to the sign-out glyph on hover, so the button's
                  effect is visible before it is clicked. */}
              <span className="relative flex size-4 shrink-0 items-center justify-center rounded-full bg-secondary">
                <User className="size-2.5 group-hover:opacity-0" />
                <LogOut className="absolute size-2.5 opacity-0 group-hover:opacity-100" />
              </span>
              <span className="truncate">{name}</span>
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={onOpenAccount} title="Sign in">
              <LogIn className="size-3.5 shrink-0" />
              Sign in
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
