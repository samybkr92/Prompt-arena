'use client';

import * as React from 'react';
import { Loader2, RefreshCw, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { deleteLocalSession, listLocalSessions } from '@/lib/localHistory';
import { formatDuration } from '@/lib/telemetry';
import { PROVIDERS, type ProviderKey, type StoredSession } from '@/types';

interface PromptHistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoad: (session: StoredSession) => void;
}

const formatWhen = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

/**
 * Mounted only while the drawer is open, so "fetch on open" is just "fetch on
 * mount" and every visit gets fresh data without a syncing effect.
 */
function HistoryList({ onLoad, onClose }: { onLoad: (s: StoredSession) => void; onClose: () => void }) {
  const [sessions, setSessions] = React.useState<StoredSession[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [localOnly, setLocalOnly] = React.useState(false);
  const [reloadToken, setReloadToken] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const res = await fetch('/api/sessions?limit=50', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        if (data.available) {
          setSessions(data.sessions ?? []);
        } else {
          // No database configured — serve the browser's own copy instead of
          // showing an empty drawer that reads as broken.
          setSessions(listLocalSessions());
          setLocalOnly(true);
        }
      } catch {
        if (cancelled) return;
        setSessions(listLocalSessions());
        setLocalOnly(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refresh = () => {
    setLoading(true);
    setReloadToken((n) => n + 1);
  };

  const handleDelete = async (id: string) => {
    const previous = sessions;
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (localOnly) {
      deleteLocalSession(id);
      return;
    }
    try {
      const res = await fetch(`/api/sessions?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) setSessions(previous); // Server refused — put the row back.
    } catch {
      setSessions(previous);
    }
  };

  return (
    <>
      <div className="flex shrink-0 items-center justify-between border-b border-border/50 px-4 py-2">
        <span className="text-[11px] text-muted-foreground">
          {loading
            ? 'Loading…'
            : `${sessions.length} run${sessions.length === 1 ? '' : 's'}${
                localOnly ? ' · this browser' : ''
              }`}
        </span>
        <Button variant="ghost" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} />
          Refresh
        </Button>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">
        {loading && sessions.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading history…
          </div>
        )}

        {!loading && sessions.length === 0 && (
          <p className="py-12 text-center text-xs text-muted-foreground">
            No runs saved yet. Run a benchmark and it will appear here.
          </p>
        )}

        <ul className="space-y-2">
          {sessions.map((session) => (
            <li key={session.id}>
              <div className="group rounded-lg border border-border bg-card/60 transition-colors hover:border-foreground/25">
                <button
                  type="button"
                  onClick={() => {
                    onLoad(session);
                    onClose();
                  }}
                  className="w-full px-3 py-2.5 text-left"
                >
                  <p className="line-clamp-2 text-xs font-medium">{session.title}</p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {session.responses.map((response) => {
                      const meta = PROVIDERS[response.provider as ProviderKey];
                      if (!meta) return null;
                      return (
                        <span
                          key={response.id}
                          title={`${meta.label} · ${response.modelName} · ${formatDuration(
                            response.durationMs,
                          )}`}
                          className="inline-flex items-center gap-1 rounded bg-secondary/70 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground"
                        >
                          <span
                            className="size-1 rounded-full"
                            style={{ backgroundColor: `hsl(${meta.accent})` }}
                          />
                          {formatDuration(response.durationMs)}
                        </span>
                      );
                    })}
                  </div>

                  <p className="mt-1.5 font-mono text-[10px] text-muted-foreground/80">
                    {formatWhen(session.createdAt)} · temp {session.temperature.toFixed(1)}
                  </p>
                </button>

                <div className="flex justify-end border-t border-border/40 px-2 py-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleDelete(session.id)}
                    title="Delete this run"
                  >
                    <Trash2 className="size-3.5" />
                    <span className="sr-only">Delete run</span>
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function PromptHistoryDrawer({ open, onOpenChange, onLoad }: PromptHistoryDrawerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/*
        `fixed inset-y-4 right-4` floats this off the right edge and escapes
        the base panel's flex-centering (a `position: fixed` child ignores its
        flex parent's `align-items`/`justify-content` entirely, so it's free to
        position itself via its own inset properties). Insetting rather than
        docking flush keeps the base panel's `rounded-3xl` + `glass-edge` rim
        reading as one floating pane of glass, the same material as the other
        dialogs, instead of a hard-cornered slab welded to the viewport.

        `max-h-none` drops the base `max-h-[calc(100dvh-2rem)]` since the
        insets already fix the height. The explicit axis-level `overflow-*`
        utilities are what actually override the base's `overflow-x-hidden`
        and `overflow-y-auto` — a bare `overflow-hidden` sits in a different
        tailwind-merge group and would leave the base's `overflow-y-auto`
        live, giving the panel a second scrollbar outside the list. `sm:p-0`
        is needed for the same reason: `p-0` alone does not cancel the base's
        responsive `sm:p-6`.
      */}
      <DialogContent className="fixed inset-y-4 right-4 w-[calc(100%-2rem)] max-w-md max-h-none grid-rows-[auto_auto_1fr] gap-0 overflow-x-hidden overflow-y-hidden p-0 sm:p-0 data-[state=open]:animate-slide-in-right">
        <DialogHeader className="shrink-0 border-b border-border/70 p-4 pr-12">
          <DialogTitle className="text-base">Run history</DialogTitle>
          <DialogDescription className="text-xs">
            Saved benchmark runs. Loading one restores every pane for comparison.
          </DialogDescription>
        </DialogHeader>

        <HistoryList onLoad={onLoad} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
