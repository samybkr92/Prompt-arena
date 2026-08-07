'use client';

import * as React from 'react';
import { Check, Eye, EyeOff, Plug, X } from 'lucide-react';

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
import { ENDPOINT_PRESETS, PROVIDER_KEYS, PROVIDERS, type ProviderKey } from '@/types';

const CONSOLE_URL: Record<ProviderKey, string> = {
  openai: 'https://platform.openai.com/api-keys',
  anthropic: 'https://console.anthropic.com/settings/keys',
  google: 'https://aistudio.google.com/app/apikey',
  groq: 'https://console.groq.com/keys',
};

const FREE_TIER: Partial<Record<ProviderKey, boolean>> = { google: true, groq: true };

const inputClass = cn(
  'h-8 w-full rounded-md border border-input bg-background px-2.5 font-mono text-[11px]',
  'outline-none transition-colors placeholder:font-sans placeholder:text-muted-foreground/60',
  'focus-visible:ring-1 focus-visible:ring-ring',
);

function ProviderPanel({ provider }: { provider: ProviderKey }) {
  const { keys, endpoints, setKey, setEndpoint, clearEndpoint } = useApiKeyStore();
  const meta = PROVIDERS[provider];

  const [keyDraft, setKeyDraft] = React.useState(keys[provider] ?? '');
  const [revealed, setRevealed] = React.useState(false);
  const [baseUrl, setBaseUrl] = React.useState(endpoints[provider]?.baseUrl ?? '');
  const [model, setModel] = React.useState(endpoints[provider]?.model ?? '');
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 1600);
    return () => clearTimeout(t);
  }, [saved]);

  const save = () => {
    setKey(provider, keyDraft);
    if (baseUrl.trim()) setEndpoint(provider, { baseUrl, model });
    else clearEndpoint(provider);
    setSaved(true);
  };

  return (
    <div className="space-y-4 pt-3">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <label htmlFor={`key-${provider}`} className="text-[11px] font-medium">
            {meta.vendor} API key
          </label>
          <a
            href={CONSOLE_URL[provider]}
            target="_blank"
            rel="noreferrer noopener"
            className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Get a key{FREE_TIER[provider] ? ' — free tier' : ''}
          </a>
        </div>

        <div className="flex items-center gap-1.5">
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

      {/* Endpoint override — how a paid pane gets driven by a free model. */}
      <div className="space-y-1.5 rounded-lg border border-border bg-secondary/30 p-2.5">
        <div className="flex items-center gap-1.5">
          <Plug className="size-3 text-muted-foreground" />
          <span className="text-[11px] font-medium">Custom endpoint</span>
          {baseUrl && (
            <button
              type="button"
              onClick={() => {
                setBaseUrl('');
                setModel('');
                clearEndpoint(provider);
              }}
              className="ml-auto flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" /> remove
            </button>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Point this pane at any OpenAI-compatible server instead of {meta.vendor}. Use it to run
          this slot on free models.
        </p>

        <div className="flex flex-wrap gap-1 pt-0.5">
          {ENDPOINT_PRESETS.map((preset) => (
            <button
              key={preset.baseUrl}
              type="button"
              title={preset.hint}
              onClick={() => {
                setBaseUrl(preset.baseUrl);
                setModel(preset.sampleModel);
              }}
              className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] transition-colors hover:border-foreground/30"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <input
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="https://openrouter.ai/api/v1"
          spellCheck={false}
          className={cn(inputClass, 'mt-1')}
        />
        <input
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="model id, e.g. meta-llama/llama-3.3-70b-instruct:free"
          spellCheck={false}
          className={inputClass}
        />
      </div>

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

interface ApiKeyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ApiKeyModal({ open, onOpenChange }: ApiKeyModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">API keys</DialogTitle>
          <DialogDescription className="text-[12px]">
            Stored in this browser only, and sent solely with your own runs.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="openai">
          <TabsList className="grid w-full grid-cols-4">
            {PROVIDER_KEYS.map((provider) => (
              <TabsTrigger key={provider} value={provider}>
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: `hsl(${PROVIDERS[provider].accent})` }}
                />
                {PROVIDERS[provider].label}
              </TabsTrigger>
            ))}
          </TabsList>

          {PROVIDER_KEYS.map((provider) => (
            // Remounts per tab so drafts always seed from current storage.
            <TabsContent key={provider} value={provider}>
              <ProviderPanel provider={provider} />
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
