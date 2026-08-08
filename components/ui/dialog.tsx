'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={cn(
        // Deliberately light. A heavy scrim would leave the glass panel with
        // nothing but black behind it to transmit, which reads as a flat card.
        'fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-fade-in',
        className,
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPortal>
      <DialogOverlay />
      {/*
        Fullscreen centering shell. This element is intentionally not
        configurable — every caller's `className` used to land here instead of
        on the visible panel below, which silently broke centering (a passed
        `max-w-md` shrank this full-viewport container itself, pinning it to
        the top-left corner instead of sizing the panel). It now only ever
        carries these fixed layout classes.
      */}
      <DialogPrimitive.Content
        className="fixed inset-0 z-50 flex items-center justify-center p-4 data-[state=open]:animate-fade-in"
        {...props}
      >
        {/*
          The actual visible panel — this is what every caller's `className`
          is meant to size or position (a drawer overrides `position` to
          `fixed` here to dock to an edge instead of centering; a plain modal
          just overrides `max-w-*`).
        */}
        <div
          className={cn(
            // `.glass` no longer sets `position` itself (see the comment on
            // that rule in globals.css), so this panel owns it explicitly —
            // `relative` by default, overridable via `cn()` by a caller that
            // needs `fixed` (the history drawer docks to an edge this way).
            // `[&>*]:min-w-0` is load-bearing: a grid item's default minimum
            // width is its content's min-content size, not its track size, so
            // any child holding an unbreakable run (a long URL, a 4-column tab
            // row) would size the row wider than this panel and get clipped by
            // the `overflow-x-hidden` below instead of wrapping inside it.
            'relative grid w-[calc(100%-1.5rem)] max-w-lg gap-4 [&>*]:min-w-0',
            // Never taller than the viewport on a phone; scroll inside instead.
            // `overflow-x-hidden` is a deliberate backstop: content that
            // refuses to shrink (an unguarded flex/grid child) should never
            // be able to visually bleed past this panel's rounded border no
            // matter what a future child gets wrong — it clips instead.
            'max-h-[calc(100dvh-2rem)] overflow-x-hidden overflow-y-auto scrollbar-thin',
            // Same material as the arena panes — no `bg-*` utility here, or it
            // would override the tint that `.glass` sets.
            'glass glass-edge rounded-3xl border border-transparent p-5 sm:p-6',
            'data-[state=open]:animate-slide-up',
            className,
          )}
        >
          {children}
          <DialogPrimitive.Close className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground opacity-70 transition-opacity hover:bg-accent hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="size-4" />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        </div>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1.5 text-left', className)} {...props} />;
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn('text-lg font-semibold leading-none tracking-tight', className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
