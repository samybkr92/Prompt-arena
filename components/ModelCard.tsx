'use client';

import * as React from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { AlertTriangle, Check, ChevronDown, Copy, Download, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { ProviderCatalog } from '@/hooks/useModelCatalog';
import {
  estimateCost,
  formatCost,
  formatDuration,
  formatTokens,
  formatTps,
  formatTtft,
  tokensPerSecond,
} from '@/lib/telemetry';
import { cn } from '@/lib/utils';
import { PROVIDERS, type ProviderKey, type ProviderState } from '@/types';

interface ModelCardProps {
  provider: ProviderKey;
  state: ProviderState;
  catalog: ProviderCatalog;
  selectedModel: string;
  onModelChange: (modelId: string) => void;
  disabled?: boolean;
}

/** Stable component map — recreating this every frame would remount the tree. */
const markdownComponents: Components = {
  // SyntaxHighlighter renders its own <pre>, so this one steps aside.
  pre: ({ children }) => <>{children}</>,
  code({ className, children, ...props }) {
    const raw = String(children ?? '').replace(/\n$/, '');
    const match = /language-(\w+)/.exec(className ?? '');
    const isBlock = Boolean(match) || raw.includes('\n');

    if (!isBlock) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }

    return (
      <SyntaxHighlighter
        language={match?.[1] ?? 'text'}
        style={oneDark}
        PreTag="pre"
        customStyle={{
          margin: 0,
          background: 'hsl(var(--muted))',
          fontSize: '0.75rem',
          lineHeight: 1.6,
          padding: '0.7rem 0.8rem',
        }}
        codeTagProps={{ style: { fontFamily: 'var(--font-mono)' } }}
      >
        {raw}
      </SyntaxHighlighter>
    );
  },
};

function Stat({ label, value, title }: { label: string; value: string; title: string }) {
  return (
    <span title={title} className="whitespace-nowrap">
      <span className="opacity-55">{label}</span>{' '}
      <span className="text-foreground/75">{value}</span>
    </span>
  );
}

/**
 * Rewrites LaTeX bracket delimiters into the dollar form `remark-math` parses.
 *
 * Models are split on which they emit — OpenAI and Mistral favour `\(x\)` and
 * `\[x\]`, others use `$x$`. `remark-math` only understands the dollar form,
 * so half the providers rendered raw backslashes and the comparison was
 * unreadable for anything mathematical. Fenced code is masked out first, so a
 * code sample containing brackets is left exactly as written.
 */
function normaliseMath(text: string): string {
  const blocks: string[] = [];
  const masked = text.replace(/```[\s\S]*?```|`[^`\n]*`/g, (m) => {
    blocks.push(m);
    return `\u0000${blocks.length - 1}\u0000`;
  });

  const converted = masked
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, body) => `$$${body}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, body) => `$${body}$`);

  return converted.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
}

export function ModelCard({
  provider,
  state,
  catalog,
  selectedModel,
  onModelChange,
  disabled = false,
}: ModelCardProps) {
  const meta = PROVIDERS[provider];

  const [copied, setCopied] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  // Auto-follow the stream, but yield the moment the user scrolls up to read.
  const pinnedRef = React.useRef(true);

  const handleScroll = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  }, []);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el || !state.isStreaming || !pinnedRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [state.text, state.turns, state.isStreaming]);

  React.useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  /** The full conversation, so copying mid-thread does not lose everything above. */
  const transcript = React.useMemo(() => {
    const parts = state.turns.map((t) =>
      t.role === 'user' ? `## ${t.content}` : t.content,
    );
    if (state.text) parts.push(state.text);
    return parts.join('\n\n');
  }, [state.turns, state.text]);

  const handleCopy = async () => {
    if (!transcript) return;
    try {
      await navigator.clipboard.writeText(transcript);
      setCopied(true);
    } catch {
      // Clipboard API needs a secure context; fall back to a manual selection.
      const el = scrollRef.current;
      if (!el) return;
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  };

  const handleDownload = () => {
    if (!transcript) return;
    const blob = new Blob([transcript], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${provider}-${selectedModel.replace(/[/:]/g, '-')}-${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const modelId = state.modelName ?? selectedModel;
  const cost = estimateCost(modelId, state.promptTokens, state.outputTokens);
  const tps = tokensPerSecond(state.outputTokens, state.ttft, state.durationMs);
  const hasTelemetry = state.ttft !== null || state.durationMs !== null;
  const isIdle = !state.isStreaming && !state.text && !state.error && state.turns.length === 0;

  // The live list may not contain the currently-selected id (seed default, or a
  // custom endpoint model) — keep it selectable so the value never silently changes.
  const options = catalog.models.some((m) => m.id === selectedModel)
    ? catalog.models
    : [{ id: selectedModel, label: selectedModel }, ...catalog.models];

  return (
    <section
      // `glass-flat`, matching the landing page. The blurred `.glass` averages
      // the background motif into flat colour, so the panes read as opaque
      // cards; the flat sheet lets the arcs and lattice stay legible straight
      // through the pane, which is what makes it read as glass at all.
      className="pane glass-flat glass-edge relative flex min-h-0 flex-col overflow-hidden"
      style={{ ['--pa' as string]: meta.accent }}
      data-streaming={state.isStreaming ? 'true' : 'false'}
      aria-label={`${meta.label} output`}
    >
      <header className="shrink-0 border-b border-border/70 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className="relative flex size-2 shrink-0 items-center justify-center"
            aria-hidden="true"
          >
            {state.isStreaming && (
              <span
                className="absolute inline-flex size-full animate-ping rounded-full opacity-70"
                style={{ backgroundColor: `hsl(${meta.accent})` }}
              />
            )}
            <span
              className="relative inline-flex size-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor: `hsl(${meta.accent})`,
                boxShadow: `0 0 10px hsl(${meta.accent} / 0.85)`,
              }}
            />
          </span>
          <h2 className="text-[13px] font-semibold tracking-tight">{meta.label}</h2>

          <div className="ml-auto flex items-center gap-0.5">
            {state.isStreaming && (
              <Loader2 className="mr-0.5 size-3 animate-spin text-muted-foreground" />
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleCopy}
              disabled={!transcript}
              title="Copy"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              <span className="sr-only">Copy {meta.label} output</span>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleDownload}
              disabled={!transcript}
              title="Download .md"
            >
              <Download className="size-3.5" />
              <span className="sr-only">Download {meta.label} output</span>
            </Button>
          </div>
        </div>

        {/* Model picker reads as plain text until hovered — config without clutter. */}
        <div className="group relative mt-1 flex items-center">
          <select
            value={selectedModel}
            onChange={(e) => onModelChange(e.target.value)}
            disabled={disabled}
            aria-label={`${meta.label} model`}
            className={cn(
              'peer w-full cursor-pointer appearance-none truncate rounded-md bg-transparent py-1.5 pl-1 pr-5 sm:py-0.5',
              'font-mono text-[10.5px] text-muted-foreground outline-none transition-colors',
              'hover:bg-secondary hover:text-foreground focus-visible:bg-secondary',
              'disabled:cursor-not-allowed disabled:opacity-60',
            )}
          >
            {options.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
                {model.free ? ' · free' : ''}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-1 size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-70 peer-focus-visible:opacity-70" />
        </div>

        {hasTelemetry && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] text-muted-foreground">
            <Stat label="ttft" value={formatTtft(state.ttft)} title="Time to first token" />
            <Stat
              label="total"
              value={formatDuration(state.durationMs)}
              title="End-to-end time"
            />
            <Stat label="speed" value={formatTps(tps)} title="Output tokens per second" />
            <Stat
              label="tok"
              value={`${formatTokens(state.promptTokens)}/${formatTokens(state.outputTokens)}`}
              title="Prompt / output tokens"
            />
            <Stat label="cost" value={formatCost(cost)} title="Estimated cost at list prices" />
          </div>
        )}
      </header>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3"
      >
        {state.error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-[11px] leading-relaxed text-foreground">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            <p className="break-words">{state.error}</p>
          </div>
        )}

        {isIdle && (
          <div className="flex h-full select-none flex-col items-center justify-center gap-3 py-8">
            <span
              className="flex size-11 items-center justify-center rounded-2xl border border-border/60"
              style={{
                background: `radial-gradient(circle at 30% 25%, hsl(${meta.accent} / 0.25), transparent 70%)`,
              }}
            >
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: `hsl(${meta.accent} / 0.75)` }}
              />
            </span>
            <p className="text-[11px] text-muted-foreground/70">Ready</p>
          </div>
        )}

        {/* The conversation so far, then whatever is streaming now. Rendering
            only the live buffer made every follow-up look like it had wiped
            the thread, even though the model was being sent all of it. */}
        {state.turns.map((turn, i) =>
          turn.role === 'user' ? (
            <p
              key={`u${i}`}
              className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-secondary px-3 py-1.5 text-[12px] text-foreground/90"
            >
              {turn.content}
            </p>
          ) : (
            <div key={`a${i}`} className="stream-prose">
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[rehypeKatex]}
                components={markdownComponents}
              >
                {normaliseMath(turn.content)}
              </ReactMarkdown>
            </div>
          ),
        )}

        {state.text && (
          <div className="stream-prose" data-streaming={state.isStreaming ? 'true' : 'false'}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={[rehypeKatex]}
              components={markdownComponents}
            >
              {normaliseMath(state.text)}
            </ReactMarkdown>
          </div>
        )}

        {state.isStreaming && !state.text && !state.error && (
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            Thinking
            <span className="stream-cursor" />
          </p>
        )}
      </div>
    </section>
  );
}
