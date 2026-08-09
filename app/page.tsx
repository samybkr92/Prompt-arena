import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  Coins,
  Columns3,
  KeyRound,
  Layers,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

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

const FEATURES = [
  {
    icon: Columns3,
    title: 'Eight models, one prompt',
    body: 'The same prompt, system message and temperature go to every provider simultaneously. No tab-switching, no copy-paste, no drift between runs.',
  },
  {
    icon: Zap,
    title: 'Real streaming, not polling',
    body: 'A single Server-Sent Events connection multiplexes every response. Tokens appear as they are generated, exactly as each provider emits them.',
  },
  {
    icon: Clock,
    title: 'Latency you can trust',
    body: 'Time-to-first-token and total duration are measured server-side per provider, so the comparison reflects the model rather than your network.',
  },
  {
    icon: Coins,
    title: 'Token and cost telemetry',
    body: 'Prompt and output tokens come from each provider’s own usage payload, priced against current list rates. See what a prompt actually costs before you ship it.',
  },
  {
    icon: Sparkles,
    title: 'Prompt refiner',
    body: 'Turn a rough idea into a structured prompt — role, context, requirements, output format — then benchmark the improved version against the original.',
  },
  {
    icon: Layers,
    title: 'One key unlocks ChatGPT + Claude',
    body: 'OpenAI and Anthropic have no free tier. Paste a single OpenRouter key and both panes start working instead of needing two separate paid accounts.',
  },
];

const STEPS = [
  {
    n: '01',
    title: 'Add your keys',
    body: 'Paste a key per provider — four of the eight are free. They are written to your browser’s localStorage and sent only with your own requests.',
  },
  {
    n: '02',
    title: 'Write one prompt',
    body: 'Set an optional system message and temperature. Both apply identically to every selected model so the test stays fair.',
  },
  {
    n: '03',
    title: 'Compare and keep',
    body: 'Watch them all stream in parallel, then copy, download, or reload any past run from history.',
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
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

        {/* ------------------------------ Features ----------------------------- */}
        <section id="features" className="scroll-mt-20 py-14 sm:py-20">
          <h2 className="text-center text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
            What you get
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-center text-[14px] text-muted-foreground">
            Every number on screen is measured, not estimated.
          </p>

          <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <article key={title} className="pane glass-flat glass-edge relative p-5 text-center">
                <Icon className="mx-auto size-4 text-foreground/70" />
                <h3 className="mt-3.5 text-[14px] font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ------------------------------ How it works -------------------------- */}
        <section className="py-14 sm:py-20">
          <h2 className="text-center text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
            How it works
          </h2>

          <ol className="mt-12 grid gap-3 md:grid-cols-3">
            {STEPS.map(({ n, title, body }) => (
              <li key={n} className="pane glass-flat glass-edge relative p-5 text-center">
                <span className="font-mono text-[11px] text-muted-foreground">{n}</span>
                <h3 className="mt-2 text-[14px] font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* -------------------------------- Privacy ---------------------------- */}
        <section className="py-14 sm:py-20">
          <div className="pane glass-flat glass-edge relative mx-auto max-w-3xl p-7 text-center sm:p-10">
            <ShieldCheck className="mx-auto size-5 text-foreground/70" />
            <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em] sm:text-2xl">
              Your keys stay in your browser
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-[13px] leading-relaxed text-muted-foreground">
              Keys are held in your browser&apos;s localStorage and attached only to your own
              benchmark requests, which proxy straight through to each provider. They are never
              logged, never persisted server-side, and are stripped from any error message before
              it reaches the screen.
            </p>
            <Link
              href="/arena"
              className="mt-7 inline-flex h-10 items-center gap-2 rounded-lg border border-border px-5 text-[13px] font-medium transition-colors hover:bg-accent"
            >
              <KeyRound className="size-3.5" />
              Add your keys and run
            </Link>
          </div>
        </section>
      </main>

      {/* ------------------------------- Footer ------------------------------- */}
      <footer className="safe-x safe-b border-t border-border/60 text-center">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 px-4 py-8 text-[12px] text-muted-foreground sm:flex-row">
          <span>
            <span className="brand-gradient font-semibold">PromptArena</span>
          </span>
          <div className="flex items-center gap-5">
            <Link href="/arena" className="transition-colors hover:text-foreground">
              Arena
            </Link>
            <a href="#features" className="transition-colors hover:text-foreground">
              Features
            </a>
            <Link href="/arena" className="transition-colors hover:text-foreground">
              Get started
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
