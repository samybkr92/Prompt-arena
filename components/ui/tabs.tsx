'use client';

import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';

import { cn } from '@/lib/utils';

const Tabs = TabsPrimitive.Root;

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        // `overflow-hidden` is a backstop: with every trigger below properly
        // shrinkable via `min-w-0`, this row should never need to clip
        // anything, but it costs nothing to guarantee the list itself can
        // never be the thing that pushes the dialog wider than intended.
        'inline-flex h-9 items-center justify-center overflow-hidden rounded-lg bg-secondary p-1 text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        // `min-w-0` is load-bearing: a grid/flex item's default minimum width
        // is its *unwrapped* content size, not its track size, so a caller
        // that renders this in a `grid-cols-4` row (the API-keys modal's
        // provider tabs) had each trigger refuse to shrink below its full
        // label width — the row, and the four-letter-wider labels especially,
        // overflowed straight past the dialog panel's right edge instead of
        // truncating inside it. `truncate` (not a separate `whitespace-nowrap`)
        // is what actually turns that overflow into a clean ellipsis once the
        // item can shrink.
        // Padding tightens on small screens: at four columns inside a phone
        // width, `px-3` alone left too little room for the label and forced
        // every sibling to compete for space.
        'inline-flex min-w-0 items-center justify-center gap-1.5 truncate rounded-md px-1.5 py-1 text-xs font-medium transition-all sm:px-3',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
        'data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm',
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn('mt-2 focus-visible:outline-none', className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
