'use client';

import { KeyRound, Menu } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { cn } from '@/lib/utils';
import { PROVIDER_KEYS, PROVIDERS, type ProviderKey } from '@/types';

interface NavbarProps {
  selectedProviders: ProviderKey[];
  onToggleProvider: (provider: ProviderKey) => void;
  providersWithUserKey: ProviderKey[];
  onOpenApiKeys: () => void;
  onOpenHistory: () => void;
  disabled?: boolean;
}

export function Navbar({
  selectedProviders,
  onToggleProvider,
  providersWithUserKey,
  onOpenApiKeys,
  onOpenHistory,
  disabled = false,
}: NavbarProps) {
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
      <div className="app-container safe-x px-3 py-1.5">
        {/*
          Three columns rather than a flex row: the brand is centred against
          the viewport, not against whatever the controls beside it happen to
          measure, so it stays put as they change width.
        */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex items-center gap-1 justify-self-start">
            <Button variant="ghost" size="icon" onClick={onOpenHistory} title="Chats">
              <Menu className="size-4" />
              <span className="sr-only">Chats</span>
            </Button>
            <Button variant="ghost" size="icon" onClick={onOpenApiKeys} title="API keys">
              <KeyRound className="size-4" />
              <span className="sr-only">API keys</span>
            </Button>
          </div>

          <h1 className="select-none whitespace-nowrap text-center text-[15px] font-semibold tracking-[-0.02em] sm:text-[16px]">
            <span className="brand-gradient">PromptArena</span>
          </h1>

          <div className="justify-self-end">
            <ThemeSwitcher />
          </div>
        </div>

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
          className="mt-1.5 flex w-full min-w-0 flex-wrap items-center justify-center gap-1 scrollbar-thin"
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

      </div>
    </header>
  );
}
