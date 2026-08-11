'use client';

import * as React from 'react';
import { ArrowUp, ChevronDown, Loader2, Plus, Sparkles, Square } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface PromptDockProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  systemPrompt: string;
  onSystemPromptChange: (value: string) => void;
  temperature: number;
  onTemperatureChange: (value: number) => void;
  isRunning: boolean;
  onRun: () => void;
  onStop: () => void;
  onClear: () => void;
  onRefine: () => void;
  isRefining: boolean;
  refineError: string | null;
  selectedCount: number;
  /** Turns already exchanged, so the composer can say it is continuing one. */
  turns: number;
}

export function PromptDock({
  prompt,
  onPromptChange,
  systemPrompt,
  onSystemPromptChange,
  temperature,
  onTemperatureChange,
  isRunning,
  onRun,
  onStop,
  onClear,
  onRefine,
  isRefining,
  refineError,
  selectedCount,
  turns,
}: PromptDockProps) {
  const [systemOpen, setSystemOpen] = React.useState(false);
  const canRun = Boolean(prompt.trim()) && selectedCount > 0 && !isRunning;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter') return;

    // Enter sends; Shift+Enter breaks the line — the convention every chat
    // uses. `isComposing` guards IME input, where Enter commits a candidate
    // word and must not also submit.
    if (e.shiftKey || e.nativeEvent.isComposing) return;

    e.preventDefault();
    if (canRun) onRun();
  };

  return (
    // Sticky so the composer stays reachable while a phone scrolls the panes.
    <div className="safe-b safe-x sticky bottom-0 z-20 mx-auto w-full max-w-3xl shrink-0 px-3 pt-1.5">
      {/* Keeps the blurred `.glass`, unlike the model panes. The dock is
          pinned over content that scrolls beneath it, so the blur is doing
          separation work here rather than decoration. */}
      <div className="pane pane-static glass glass-edge relative overflow-hidden rounded-2xl">
        {/* System prompt — collapsed to a single line until needed. */}
        <button
          type="button"
          onClick={() => setSystemOpen((v) => !v)}
          aria-expanded={systemOpen}
          className="flex w-full items-center gap-1.5 px-3 pt-2 text-left text-[10px] text-muted-foreground/70 transition-colors hover:text-foreground"
        >
          <ChevronDown className={cn('size-3 transition-transform', systemOpen && 'rotate-180')} />
          <span className="font-medium">System</span>
          <span className="min-w-0 flex-1 truncate opacity-60">
            {systemPrompt.trim() || 'none'}
          </span>
        </button>

        {systemOpen && (
          <div className="animate-fade-in border-b border-border p-3">
            <Textarea
              value={systemPrompt}
              onChange={(e) => onSystemPromptChange(e.target.value)}
              placeholder="Applied identically to every selected model, so the comparison stays fair."
              rows={3}
              className="border-0 bg-transparent p-0 text-[13px] shadow-none focus-visible:ring-0"
            />
          </div>
        )}

        <div className="px-3 pb-2 pt-1.5">
          <Textarea
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              turns > 0
                ? 'Reply — Enter sends, Shift+Enter for a new line'
                : 'Ask every model the same thing…  Enter sends'
            }
            rows={1}
            className="max-h-40 min-h-[1.5rem] resize-none border-0 bg-transparent py-0 pl-1 pr-0 text-[13px] leading-relaxed shadow-none focus-visible:ring-0"
          />

          {refineError && (
            <p className="mt-2 text-[11px] text-destructive" role="alert">
              {refineError}
            </p>
          )}

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            {/* "temp" alone meant nothing to anyone who has not used an API.
                The tooltip says what moving it actually does. */}
            <div
              className="flex items-center gap-2"
              title={`Temperature ${temperature.toFixed(1)} — how much each model varies its wording. Low keeps answers focused and repeatable; high makes them more creative and less predictable. Applied identically to every model.`}
            >
              <span className="text-[10px] text-muted-foreground">
                {temperature <= 0.3 ? 'focused' : temperature >= 0.8 ? 'creative' : 'balanced'}
              </span>
              <Slider
                value={[temperature]}
                onValueChange={([value]) => onTemperatureChange(value)}
                min={0}
                max={1}
                step={0.1}
                className="w-14 sm:w-16"
                aria-label="Temperature"
              />
              <span className="w-5 font-mono text-[10px] tabular-nums text-muted-foreground">
                {temperature.toFixed(1)}
              </span>
            </div>

            {/* A real button once a thread exists, not a muted text link.
                As one it sat beside the temperature slider at 11px and went
                unnoticed — the only way out of a conversation should not be
                the least visible control in the row. */}
            {turns > 0 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onClear}
                disabled={isRunning}
                title="Clear every pane and start a new conversation"
              >
                <Plus className="size-3.5" />
                New chat
              </Button>
            ) : (
              <button
                type="button"
                onClick={onClear}
                disabled={isRunning || (!prompt && !systemPrompt)}
                title="Clear the prompt"
                className="-mx-2 -my-2 px-2 py-2 text-[11px] text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
              >
                Clear
              </button>
            )}

            <div className="ml-auto flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={onRefine}
                disabled={isRefining || isRunning || !prompt.trim()}
                title="Rewrite this into a structured prompt"
              >
                {isRefining ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                <span className="hidden sm:inline">Refine</span>
              </Button>

              {isRunning ? (
                <Button variant="destructive" size="sm" onClick={onStop}>
                  <Square className="size-3.5 fill-current" />
                  Stop
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={onRun}
                  disabled={!canRun}
                  title="Enter"
                  className="sheen gap-1.5 disabled:opacity-40"
                >
                  <ArrowUp className="size-3.5" />
                  Run
                  {selectedCount > 0 && (
                    <span className="rounded bg-primary-foreground/15 px-1 font-mono text-[10px]">
                      {selectedCount}
                    </span>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
