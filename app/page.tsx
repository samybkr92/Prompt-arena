import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Columns3 } from 'lucide-react';

import { AccountButton } from '@/components/AccountButton';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { PROVIDER_KEYS, PROVIDERS } from '@/types';

export const metadata: Metadata = {
  title: 'PromptArena — Compare ChatGPT, Claude, DeepSeek, Gemini and more side by side',
  description:
    'Run one prompt against eight frontier models at once. Watch every answer stream in parallel with live time-to-first-token, throughput, token counts and cost. Bring your own keys — nothing is stored on our servers.',
  alternates: { canonical: '/' },
};

/* Static server component — no client JS, so the landing page is fully
   indexable and ships nothing to the browser but markup and CSS. */

/*
 * A single screen that does not scroll.
 *
 * The page carried ~3400px of sections below the fold, so it moved under the
 * thumb on a phone. The arena is what this exists to open, and everything
 * needed to do that now fits above the fold.
 */
export default function LandingPage() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* ------------------------------- Header ------------------------------ */}
      <header className="sticky top-0 z-30 border-b border-border/60 backdrop-blur-md">
        <nav className="safe-x mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4">
          <span className="shrink-0 select-none text-[15px] font-semibold tracking-[-0.02em]">
            <span className="brand-gradient">PromptArena</span>
          </span>

          {/* Every item is `shrink-0` and non-wrapping: allowed to shrink, the
              labels broke onto two lines and the CTA clipped its own text at
              phone widths. The arena label shortens instead of wrapping. */}
          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
            <ThemeSwitcher />
            <a
              href="#features"
              className="hidden h-9 shrink-0 items-center whitespace-nowrap rounded-md px-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              Features
            </a>
            <AccountButton />
            <Link
              href="/arena"
              className="sheen inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:px-4"
            >
              <span className="hidden sm:inline">Open the arena</span>
              <span className="sm:hidden">Arena</span>
              <ArrowRight className="size-3.5 shrink-0" />
            </Link>
          </div>
        </nav>
      </header>

      <main className="safe-x mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
        {/* -------------------------------- Hero ------------------------------- */}
        {/*
          Sized to one screen rather than a fixed pad, so the headline, both
          calls to action and the provider list are all visible without
          scrolling — `100dvh` minus the header, which is what `3.5rem` is.
          The type steps down on short screens instead of pushing content off
          the bottom.
        */}
        <section className="flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center py-8 text-center">
          {/* No status dot: a pinging green light reads as "service is up",
              which is not what this says — and it was the only saturated
              colour left on a page whose whole surface is one ink. */}
          <span className="glass-flat relative mb-5 inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] text-muted-foreground">
            <Columns3 className="size-3 shrink-0 opacity-70" />
            Eight providers, streamed in parallel
          </span>

          <h1 className="max-w-4xl text-balance text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-6xl lg:text-7xl">
            Eight models. <span className="brand-gradient">One prompt.</span>
          </h1>

          <p className="mt-5 max-w-xl text-pretty text-[14px] leading-relaxed text-muted-foreground sm:text-[15px]">
            Send one prompt to ChatGPT, Claude, DeepSeek, Gemini, Mistral and more at once and
            watch them stream side by side — with the latency, token counts and cost of each.
          </p>

          <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row">
            <Link
              href="/arena"
              className="sheen inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              Open the arena
              <ArrowRight className="size-4" />
            </Link>
            <AccountButton variant="hero" />
          </div>

          {/* Provider strip */}
          <div className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
            {PROVIDER_KEYS.map((key) => {
              const meta = PROVIDERS[key];
              return (
                <span
                  key={key}
                  className="glass-flat relative inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] font-medium"
                >
                  <span
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: `hsl(${meta.accent})` }}
                  />
                  {meta.label}
                  <span className="text-[10px] text-muted-foreground">{meta.vendor}</span>
                </span>
              );
            })}
          </div>
        </section>

      </main>
    </div>
  );
}
