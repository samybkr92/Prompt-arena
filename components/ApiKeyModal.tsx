'use client';

import * as React from 'react';
import { Check, ExternalLink, Eye, EyeOff, Sparkles, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiKeyStore } from '@/hooks/useApiKeyStore';
import { PROVIDER_ENV_VAR } from '@/lib/telemetry';
import { cn } from '@/lib/utils';
import {
  OPENROUTER_BASE_URL,
  OPENROUTER_FREE_MODELS,
  OPENROUTER_QUICK_MODELS,
  PROVIDER_KEYS,
  PROVIDERS,
  type ProviderKey,
} from '@/types';

/**
 * What each pane actually costs, and how to get it running.
 *
 * The four providers differ in ways that matter before anyone pastes a key —
 * two are free on their own, one is free only through an open-weights model,
 * and one cannot be free at all. Showing all of that at once was noise, so
 * each tab now states only its own situation.
 */
type Cost = 'free' | 'free-via' | 'paid';

const PROVIDER_INFO: Record<
  ProviderKey,
  {
    cost: Cost;
    badge: string;
    summary: string;
    howTo: string;
    consoleUrl: string;
    consoleLabel: string;
  }
> = {
  openai: {
    cost: 'free-via',
    badge: 'Free via OpenRouter',
    summary:
      'OpenAI has no free tier — a key from their own console requires billing before the first token.',
    howTo:
      'Use the OpenRouter key above instead. This pane then runs gpt-oss-20b, a real OpenAI open-weights model, at no cost.',
    consoleUrl: 'https://platform.openai.com/api-keys',
    consoleLabel: 'OpenAI console (paid)',
  },
  anthropic: {
    cost: 'paid',
    badge: 'No free tier exists',
    summary:
      'Anthropic has no free tier and publishes no open model. Of the 17 free models on OpenRouter, none are Claude — this is the one pane that cannot be free.',
    howTo:
      'Either add OpenRouter credits to run real Claude Haiku 4.5, or pick "All four free" above to run a free open model here instead — shown as a substitute, never labelled as Claude.',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    consoleLabel: 'Anthropic console (paid)',
  },
  google: {
    cost: 'free',
    badge: 'Free',
    summary:
      'Google AI Studio issues a genuinely free key with a daily quota. No card, no OpenRouter needed.',
    howTo: 'Create a key at AI Studio and paste it below — this pane is free to run.',
    consoleUrl: 'https://aistudio.google.com/app/apikey',
    consoleLabel: 'Get a free key',
  },
  groq: {
    cost: 'free',
    badge: 'Free',
    summary:
      "Groq's free tier covers every model listed here, rate-limited but with no card required.",
    howTo: 'Create a key at the Groq console and paste it below — this pane is free to run.',
    consoleUrl: 'https://console.groq.com/keys',
    consoleLabel: 'Get a free key',
  },
};

const BADGE_STYLE: Record<Cost, string> = {
  free: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
  'free-via': 'border-sky-500/30 bg-sky-500/10 text-sky-500',
  paid: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
};

// `min-w-0 flex-1` (not `w-full`) because every usage sits in a flex row next
// to a fixed-width button. `width: 100%` still lets a text input's own
// min-content size win the flex layout's shrink negotiation — the same
// "child won't shrink below its content" trap as everywhere else in this
// file — where `flex-1` paired with `min-w-0` actually yields the space.
const inputClass = cn(
  'h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2.5 font-mono text-[11px]',
  'outline-none transition-colors placeholder:font-sans placeholder:text-muted-foreground/60',
  'focus-visible:ring-1 focus-visible:ring-ring',
);

function ProviderPanel({ provider }: { provider: ProviderKey }) {
  const { keys, endpoints, setKey, clearEndpoint } = useApiKeyStore();
  const meta = PROVIDERS[provider];
  const info = PROVIDER_INFO[provider];
  const endpoint = endpoints[provider];

  const [keyDraft, setKeyDraft] = React.useState(keys[provider] ?? '');
  const [revealed, setRevealed] = React.useState(false);
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 1600);
    return () => clearTimeout(t);
  }, [saved]);

  const save = () => {
    setKey(provider, keyDraft);
    setSaved(true);
  };

  return (
    <div className="space-y-3 pt-3">
      {/* Cost up front — the first thing anyone wants to know per provider. */}
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: `hsl(${meta.accent})` }}
        />
        <span className="text-[12px] font-semibold">{meta.label}</span>
        <span className="truncate text-[11px] text-muted-foreground">{meta.vendor}</span>
        <span
          className={cn(
            'ml-auto shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide',
            BADGE_STYLE[info.cost],
          )}
        >
          {info.badge}
        </span>
      </div>

      <div className="space-y-1.5 rounded-lg border border-border bg-secondary/30 p-2.5">
        <p className="text-[11px] leading-relaxed text-muted-foreground">{info.summary}</p>
        <p className="text-[11px] leading-relaxed text-foreground/90">{info.howTo}</p>
      </div>

      <div className="space-y-1.5">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <label htmlFor={`key-${provider}`} className="text-[11px] font-medium">
            {meta.vendor} key
            <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
          </label>
          <a
            href={info.consoleUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            {info.consoleLabel}
            <ExternalLink className="size-2.5" />
          </a>
        </div>

        <div className="flex min-w-0 items-center gap-1.5">
          <input
            id={`key-${provider}`}
            type={revealed ? 'text' : 'password'}
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.target.value)}
            placeholder={`Paste your ${meta.vendor} key`}
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setRevealed((v) => !v)}
            title={revealed ? 'Hide' : 'Show'}
          >
            {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            <span className="sr-only">{revealed ? 'Hide' : 'Show'} key</span>
          </Button>
        </div>

        <p className="text-[11px] text-muted-foreground">
          Blank falls back to <code className="font-mono">{PROVIDER_ENV_VAR[provider]}</code> on
          the server.
        </p>
      </div>

      {/* Status line for a Quick Setup override — no manual endpoint editing
          here any more, just visibility into what's routing this pane and a
          way to undo it. */}
      {endpoint && (
        <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-border bg-secondary/30 px-2.5 py-2 text-[11px]">
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            Running <span className="font-mono text-foreground">{endpoint.model}</span> via
            OpenRouter
          </span>
          <button
            type="button"
            onClick={() => clearEndpoint(provider)}
            className="flex shrink-0 items-center gap-0.5 text-muted-foreground hover:text-foreground"
            title={`Stop routing ${meta.label} through this endpoint`}
          >
            <X className="size-3" /> remove
          </button>
        </div>
      )}

      <Button size="sm" onClick={save} className="w-full">
        {saved ? (
          <>
            <Check className="size-3.5" /> Saved
          </>
        ) : (
          'Save'
        )}
      </Button>
    </div>
  );
}

/**
 * Collapses "two separate paid signups" into "one key, mostly free."
 *
 * OpenAI and Anthropic are the only providers here with no free tier — either
 * one means adding billing before a single token streams. One OpenRouter key
 * (free to create, no card needed) can drive both slots instead.
 */
function QuickSetup({ onApplied }: { onApplied: () => void }) {
  const { setKey, setEndpoint } = useApiKeyStore();
  const [key, setKeyDraft] = React.useState('');
  const [applied, setApplied] = React.useState(false);
  // Defaults to the free path: the common case is someone who wants all four
  // panes streaming without adding a card.
  const [freeOnly, setFreeOnly] = React.useState(true);

  React.useEffect(() => {
    if (!applied) return;
    const t = setTimeout(() => setApplied(false), 2200);
    return () => clearTimeout(t);
  }, [applied]);

  const apply = () => {
    const trimmed = key.trim();
    if (!trimmed) return;

    for (const [provider, quick] of Object.entries(OPENROUTER_QUICK_MODELS) as [
      ProviderKey,
      { model: string; free: boolean },
    ][]) {
      const model = freeOnly ? (OPENROUTER_FREE_MODELS[provider] ?? quick.model) : quick.model;
      setKey(provider, trimmed);
      setEndpoint(provider, { baseUrl: OPENROUTER_BASE_URL, model });
    }

    setApplied(true);
    onApplied();
  };

  return (
    <div className="space-y-2.5 rounded-lg border border-border bg-secondary/30 p-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <Sparkles className="size-3.5 shrink-0 text-foreground" />
        <span className="text-[12px] font-semibold">Start here — one key, all four panes</span>
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Gemini and Groq are free on their own. ChatGPT and Claude are not — one{' '}
        <a
          href="https://openrouter.ai/keys"
          target="_blank"
          rel="noreferrer noopener"
          className="underline underline-offset-2 hover:text-foreground"
        >
          OpenRouter key
        </a>{' '}
        (free to create, no card) covers both.
      </p>

      <div className="space-y-1.5">
        {(
          [
            {
              value: true,
              title: 'All four free',
              body: 'ChatGPT runs a real free OpenAI model. Anthropic has no free model anywhere, so this pane runs a free open model instead — shown as a substitute, not as Claude.',
            },
            {
              value: false,
              title: 'Real Claude — needs credits',
              body: 'Claude Haiku 4.5, the cheapest current Claude, billed to your OpenRouter credits. ChatGPT stays free.',
            },
          ] as const
        ).map((opt) => (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => setFreeOnly(opt.value)}
            className={cn(
              'flex w-full items-start gap-2 rounded-md border p-2 text-left transition-colors',
              freeOnly === opt.value
                ? 'border-foreground/30 bg-background/60'
                : 'border-border hover:border-foreground/20',
            )}
          >
            <span
              className={cn(
                'mt-0.5 size-3 shrink-0 rounded-full border-2',
                freeOnly === opt.value ? 'border-foreground bg-foreground' : 'border-border',
              )}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-medium">{opt.title}</span>
              <span className="mt-0.5 block text-[10px] leading-relaxed text-muted-foreground">
                {opt.body}
              </span>
            </span>
          </button>
        ))}
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        <input
          value={key}
          onChange={(e) => setKeyDraft(e.target.value)}
          placeholder="Paste your OpenRouter key"
          autoComplete="off"
          spellCheck={false}
          className={inputClass}
        />
        <Button size="sm" onClick={apply} disabled={!key.trim()} className="shrink-0">
          {applied ? (
            <>
              <Check className="size-3.5" /> Applied
            </>
          ) : (
            'Apply'
          )}
        </Button>
      </div>
    </div>
  );
}

interface ApiKeyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ApiKeyModal({ open, onOpenChange }: ApiKeyModalProps) {
  // Bumped after Quick Setup writes to the store, so an already-open ChatGPT
  // or Claude tab remounts and re-seeds its local drafts from the new values
  // instead of silently showing stale fields until the user switches away.
  const [refreshToken, setRefreshToken] = React.useState(0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">API keys</DialogTitle>
          <DialogDescription className="text-[12px]">
            Stored in this browser only, and sent solely with your own runs.
          </DialogDescription>
        </DialogHeader>

        <QuickSetup onApplied={() => setRefreshToken((n) => n + 1)} />

        <Tabs defaultValue="openai">
          <TabsList className="grid w-full grid-cols-4">
            {PROVIDER_KEYS.map((provider) => (
              <TabsTrigger key={provider} value={provider}>
                {/* `shrink-0` or this collapses to zero width: a flex item
                    shrinks before its siblings overflow, and on a phone the
                    label alone already exceeds the quarter-width tab, so the
                    accent dot was the first thing sacrificed. */}
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: `hsl(${PROVIDERS[provider].accent})` }}
                />
                {PROVIDERS[provider].label}
              </TabsTrigger>
            ))}
          </TabsList>

          {PROVIDER_KEYS.map((provider) => (
            // Remounts per tab so drafts always seed from current storage.
            <TabsContent key={provider} value={provider}>
              <ProviderPanel key={`${provider}-${refreshToken}`} provider={provider} />
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
