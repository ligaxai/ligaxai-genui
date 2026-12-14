'use client';

import * as React from 'react';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import { Radio as RadioPrimitive } from '@base-ui/react/radio';

import { cn } from './utils';

/**
 * A segmented control for a **setting** — one of a few values, chosen in place (Off / Watch /
 * Block). It looks exactly like the `TabsList` pill so the product reads as one family, but it is
 * a radio group underneath: `Tabs` announces `tablist` / "tab 1 of 3" and expects panels, which is
 * the wrong thing to tell a screen-reader user about a setting. Arrow keys move and select, as in
 * any radio group.
 *
 * The chosen option carries the same `glass-bubble` lens as the tab pill and the sidebar selection.
 */
type SegmentedControlProps = Omit<
  React.ComponentProps<typeof RadioGroupPrimitive>,
  'value' | 'defaultValue' | 'onValueChange'
> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** `sm` sits in a dense row (a list of rules); `default` matches `TabsList`. */
  size?: 'sm' | 'default';
};

const SegmentedControlContext = React.createContext<{ size: 'sm' | 'default' }>({
  size: 'default',
});

function SegmentedControl({
  className,
  onValueChange,
  size = 'default',
  children,
  ...props
}: SegmentedControlProps) {
  return (
    <RadioGroupPrimitive
      data-slot="segmented-control"
      data-size={size}
      className={cn(
        'relative inline-flex w-fit items-center justify-center rounded-md bg-muted p-[3px] text-muted-foreground',
        size === 'sm' ? 'h-9' : 'h-10',
        'pointer-coarse:h-12',
        className,
      )}
      onValueChange={onValueChange ? (value) => onValueChange(String(value)) : undefined}
      {...props}
    >
      <SegmentedControlContext.Provider value={{ size }}>
        {children}
      </SegmentedControlContext.Provider>
    </RadioGroupPrimitive>
  );
}

function SegmentedControlItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof RadioPrimitive.Root>) {
  const { size } = React.useContext(SegmentedControlContext);
  return (
    <RadioPrimitive.Root
      data-slot="segmented-control-item"
      // A button, not Base UI's default span: it takes focus and Enter/Space like the tab it looks like.
      nativeButton
      render={<button type="button" />}
      className={cn(
        'relative z-1 inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-sm border border-transparent py-1 text-sm font-medium whitespace-nowrap text-foreground outline-none pointer-coarse:min-h-11 dark:text-muted-foreground',
        size === 'sm' ? 'px-3.5' : 'px-3',
        'transition-[color,box-shadow,background-color] duration-(--dur-fast) motion-reduce:transition-none',
        // `dark:data-checked:` too: the dark muted text above outranks a plain `data-checked:` colour,
        // which left the selected item at 4.12:1 in dark mode.
        'data-checked:glass-bubble data-checked:text-foreground dark:data-checked:text-foreground',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50',
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}
    </RadioPrimitive.Root>
  );
}

export { SegmentedControl, SegmentedControlItem };
