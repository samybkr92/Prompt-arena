'use client';

import { Moon, Sun } from 'lucide-react';

import { useTheme, type ThemeMode } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

const THEMES: { value: ThemeMode; icon: typeof Moon; label: string }[] = [
  { value: 'dark', icon: Moon, label: 'Black glass' },
  // Sun against the moon reads instantly as light/dark; a bare circle
  // said nothing about what the mode does.
  { value: 'grey', icon: Sun, label: 'Frosted grey' },
];

/**
 * Segmented switch; the active pill is itself a small glass lozenge.
 *
 * Its own component rather than living inside the navbar, because the landing
 * page needs it too — that page is a server component, and a client island
 * imported into it is the supported way to add interactivity.
 */
export function ThemeSwitcher() {
  const { mode, setMode } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="glass-flat relative flex items-center gap-0.5 rounded-full border border-border/60 p-0.5"
    >
      {THEMES.map(({ value, icon: Icon, label }) => {
        const active = mode === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            title={`${label} mode`}
            onClick={() => setMode(value)}
            className={cn(
              'relative flex size-8 items-center justify-center rounded-full transition-all duration-200 sm:size-6',
              active
                ? 'bg-foreground/10 text-foreground shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.25)]'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-3.5" />
            <span className="sr-only">{label} mode</span>
          </button>
        );
      })}
    </div>
  );
}
