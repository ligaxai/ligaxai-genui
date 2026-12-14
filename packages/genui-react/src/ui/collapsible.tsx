'use client';

import * as React from 'react';
import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible';

import { cn } from './utils';
import { splitAsChild } from './_internal/as-child';

function Collapsible({ ...props }: React.ComponentProps<typeof CollapsiblePrimitive.Root>) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />;
}

function CollapsibleTrigger({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof CollapsiblePrimitive.Trigger> & {
  asChild?: boolean;
}) {
  const split = splitAsChild(asChild, children);
  return (
    <CollapsiblePrimitive.Trigger
      data-slot="collapsible-trigger"
      render={split.render}
      nativeButton={split.nativeButton}
      {...props}
    >
      {split.children}
    </CollapsiblePrimitive.Trigger>
  );
}

function CollapsibleContent({
  className,
  forceMount,
  keepMounted,
  ...props
}: React.ComponentProps<typeof CollapsiblePrimitive.Panel> & {
  /** Radix spelling of `keepMounted`. */
  forceMount?: boolean;
}) {
  return (
    <CollapsiblePrimitive.Panel
      data-slot="collapsible-content"
      keepMounted={keepMounted ?? forceMount}
      className={cn(
        // Height is measured by Base UI into `--collapsible-panel-height`; the transition runs
        // between 0 and that value, so no JS measures anything on our side.
        'h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-(--dur-base) ease-(--ease-out) data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0',
        className,
      )}
      {...props}
    />
  );
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent };
