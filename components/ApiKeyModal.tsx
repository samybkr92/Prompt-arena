'use client';

import * as React from 'react';
import { Check, ExternalLink, Eye, EyeOff, Sparkles, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { KeySync } from '@/components/KeySync';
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
  FREE_OPENAI_ROUTE,
  PROVIDER_KEYS,
  PROVIDERS,
  type ProviderKey,
} from '@/types';

/**
 * Per-provider answer to: is this key free, and if not, what does it cost?
 *
 * Every pane uses its own provider's key. ChatGPT is the single exception,
 * and only because OpenAI publishes open weights — so that option lives in
 * the ChatGPT tab rather than at the top of the dialog, where it read as if
 * it applied to everything.
 */
type Cost = 'free' | 'free-via' | 'paid';

const PROVIDER_INFO: Record<ProviderKey, { cost: Cost; badge: string; note: string }> = {
  openai: {
    cost: 'free-via',
    badge: 'Free option',
    note: "OpenAI's own key requires billing. It is the only provider here that also publishes open weights, so a free route exists below.",
  },
  anthropic: {
    cost: 'paid',
    badge: 'Paid only',
    note: 'Anthropic has no free tier and publishes no open model, so this pane needs a paid key. Haiku 4.5 is the cheapest current Claude.',
  },
  deepseek: {
    cost: 'paid',
    badge: 'Paid — very cheap',
    note: 'No free tier, but among the cheapest models anywhere at about $0.28 per million input tokens. A dollar of credit goes a long way.',
  },
  perplexity: {
    cost: 'paid',
    badge: 'Paid only',
    note: 'No free API tier; Pro subscribers get a monthly API credit. Sonar answers from live web search, so it also bills a per-request search fee.',
  },
  google: {
    cost: 'free',
    badge: 'Free',
    note: 'Google AI Studio issues a genuinely free key with a daily quota. No card needed.',
  },
  mistral: {
    cost: 'free',
    badge: 'Free tier',
    note: "Mistral's free experiment tier covers the API with rate limits. No card needed to start.",
  },
  cohere: {
    cost: 'free',
    badge: 'Free tier',
    note: 'Cohere trial keys are free and rate-limited — fine for comparing here, not for production traffic.',
  },
  groq: {
    cost: 'free',
    badge: 'Free',
    note: 'Groq serves open models on its own hardware — free, no card, and by a wide margin the fastest first token here. Rate-limited per minute rather than billed.',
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

/**
 * Which providers the deployment already holds a key for.
 *
 * Fetched once per page, so a site that configures its own keys can tell every
 * visitor they need not enter anything — rather than showing all eight tabs as
 * if each one still needed setting up.
 */
let serverKeysPromise: Promise<ProviderKey[]> | null = null;

function useServerKeys(): ProviderKey[] {
  const [serverKeys, setServerKeys] = React.useState<ProviderKey[]>([]);

  React.useEffect(() => {
    serverKeysPromise ??= fetch('/api/config')
      .then((r) => r.json())
      .then((d: { serverKeys?: ProviderKey[] }) => d.serverKeys ?? [])
      .catch(() => []);

    let alive = true;
    void serverKeysPromise.then((k) => alive && setServerKeys(k));
    return () => {
      alive = false;
    };
  }, []);

  return serverKeys;
}

/**
 * ChatGPT's free route, and only ChatGPT's.
 *
 * Points this pane at a real OpenAI model hosted by Groq. When a Groq key is
 * already saved it is reused on one click — the same key already works for
 * both panes, so asking for it twice would be busywork.
 */
function FreeOpenAIRoute({ onApplied }: { onApplied: (key: string) => void }) {
  const { keys, setKey, setEndpoint } = useApiKeyStore();
  const existing = keys[FREE_OPENAI_ROUTE.borrowsKeyFrom] ?? '';
  const [draft, setDraft] = React.useState('');
  const [applied, setApplied] = React.useState(false);

  React.useEffect(() => {
    if (!applied) return;
    const t = setTimeout(() => setApplied(false), 2200);
    return () => clearTimeout(t);
  }, [applied]);

  const apply = (rawKey: string) => {
    const key = rawKey.trim();
    if (!key) return;
    setKey(FREE_OPENAI_ROUTE.borrowsKeyFrom, key);
    setKey('openai', key);
    setEndpoint('openai', {
      baseUrl: FREE_OPENAI_ROUTE.baseUrl,
      model: FREE_OPENAI_ROUTE.model,
    });
    setApplied(true);
    onApplied(key);
  };

  return (
    <div className="space-y-2 rounded-lg border border-border bg-secondary/30 p-2.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <Sparkles className="size-3.5 shrink-0 text-foreground" />
        <span className="text-[11px] font-semibold">Run this pane free</span>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Runs <span className="font-mono text-foreground">gpt-oss-120b</span> — a real OpenAI
        model — free on{' '}
        <a
          href="https://console.groq.com/keys"
          target="_blank"
          rel="noreferrer noopener"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Groq
        </a>
        , the fastest host here. Not GPT-5, but far stronger than any free OpenAI model on an
        aggregator.
      </p>

      {existing ? (
        <Button size="sm" onClick={() => apply(existing)} className="w-full">
          {applied ? (
            <>
              <Check className="size-3.5" /> Applied
            </>
          ) : (
            'Use my Groq key'
          )}
        </Button>
      ) : (
        <div className="flex min-w-0 items-center gap-1.5">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Paste your Groq key"
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
          />
          <Button
            size="sm"
            onClick={() => apply(draft)}
            disabled={!draft.trim()}
            className="shrink-0"
          >
            {applied ? (
              <>
                <Check className="size-3.5" /> Applied
              </>
            ) : (
              'Use'
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

function ProviderPanel({ provider, onServer }: { provider: ProviderKey; onServer: boolean }) {
  const { keys, endpoints, setKey, clearEndpoint } = useApiKeyStore();
  const meta = PROVIDERS[provider];
  const info = PROVIDER_INFO[provider];
  const endpoint = endpoints[provider];

  const stored = keys[provider] ?? '';
  const [keyDraft, setKeyDraft] = React.useState(stored);
  const [revealed, setRevealed] = React.useState(false);

  /*
    Keys save themselves, on every keystroke.

    There used to be a Save button, and a key typed but not saved was silently
    thrown away — switching tabs inside this dialog unmounts the panel, so
    entering a key and glancing at another provider lost it.

    Writing straight through on change rather than debouncing is deliberate.
    A debounce has to be flushed when the panel unmounts, and that flush needs
    the latest value, which a cleanup closure does not have — refs synced in an
    effect are still stale if the tab switch lands in the same tick as the
    keystroke. Keys are a few dozen characters, so there is nothing to save by
    batching, and this way persistence has no window in which it can lose.
  */
  const isSaved = keyDraft.trim().length > 0 && keyDraft === stored;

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
            onServer ? BADGE_STYLE.free : BADGE_STYLE[info.cost],
          )}
        >
          {onServer ? 'Ready' : info.badge}
        </span>
      </div>

      {onServer ? (
        <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-foreground">
          This site already supplies a key for {meta.label}. You do not need to enter anything —
          add your own below only to use your own account instead.
        </p>
      ) : (
        <p className="text-[11px] leading-relaxed text-muted-foreground">{info.note}</p>
      )}

      {/* Only OpenAI has a free route through an aggregator, so only OpenAI
          shows one. */}
      {provider === 'openai' && <FreeOpenAIRoute onApplied={setKeyDraft} />}

      <div className="space-y-1.5">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <label htmlFor={`key-${provider}`} className="text-[11px] font-medium">
            {provider === 'openai' ? 'Or your own OpenAI key' : `${meta.vendor} key`}
          </label>
          <a
            href={meta.consoleUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            {meta.cost === 'paid' ? 'Get a key' : 'Get a free key'}
            <ExternalLink className="size-2.5" />
          </a>
        </div>

        <div className="flex min-w-0 items-center gap-1.5">
          <input
            id={`key-${provider}`}
            type={revealed ? 'text' : 'password'}
            value={keyDraft}
            onChange={(e) => {
              setKeyDraft(e.target.value);
              setKey(provider, e.target.value);
            }}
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

        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
          {isSaved ? (
            <>
              <Check className="size-3 shrink-0 text-emerald-500" />
              <span>Saved to this browser — you only enter it once.</span>
            </>
          ) : (
            <span>
              Blank falls back to{' '}
              <code className="font-mono">{PROVIDER_ENV_VAR[provider]}</code> on the server.
            </span>
          )}
        </p>
      </div>

      {/* Visibility into what is routing this pane, and a way to undo it. */}
      {endpoint && (
        <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-border bg-secondary/30 px-2.5 py-2 text-[11px]">
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            Running <span className="font-mono text-foreground">{endpoint.model}</span>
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
    </div>
  );
}

interface ApiKeyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ApiKeyModal({ open, onOpenChange }: ApiKeyModalProps) {
  const serverKeys = useServerKeys();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">API keys</DialogTitle>
          <DialogDescription className="text-[12px]">
            {serverKeys.length === PROVIDER_KEYS.length
              ? 'This site supplies every key — nothing to set up.'
              : serverKeys.length > 0
                ? `This site supplies ${serverKeys.length} of ${PROVIDER_KEYS.length} keys. The rest are stored in this browser only.`
                : 'Entered once and kept in this browser, sent solely with your own runs.'}
          </DialogDescription>
        </DialogHeader>

        <KeySync />

        <Tabs defaultValue="openai">
          <TabsList className="grid h-auto w-full grid-cols-4 gap-0.5">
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
              <ProviderPanel provider={provider} onServer={serverKeys.includes(provider)} />
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
