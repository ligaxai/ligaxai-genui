'use client';

import * as React from 'react';
import { CheckIcon, ChevronRightIcon, CircleIcon } from '../icons';

import { cn } from '../utils';

/**
 * Shared skins for the three menu-shaped components (DropdownMenu, ContextMenu, Menubar). Base UI
 * ships one `Menu` behind all of them; the styles are one set here so a change to how a menu
 * item looks is one edit, not three.
 */

// Solid popover fill. Glass let the page read through the menu. Enters from 4px above its
// anchor at .95 — a lift, not a fade. `data-instant` (keyboard navigation between submenus)
// skips the transition: keyboard actions are never animated.
export const menuPopupClass = cn(
  'scrollbar-slim z-100 min-w-36 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground outline-none',
  'shadow-[var(--shadow-lg),0_0_0_1px_var(--glass-rim-outer)]',
  'max-h-(--available-height)',
  'transition-[transform,opacity] duration-(--dur-fast) ease-(--ease-out) data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:duration-(--dur-instant) data-starting-style:scale-95 data-starting-style:opacity-0 data-starting-style:-translate-y-1 data-instant:transition-none',
);

export const menuItemClass = cn(
  "relative flex min-h-8 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] outline-none select-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
  'transition-colors duration-(--dur-instant)',
  'data-highlighted:bg-accent data-highlighted:text-accent-foreground data-highlighted:[&_svg:not([class*=text-])]:text-foreground',
  'data-disabled:pointer-events-none data-disabled:opacity-50',
  'data-inset:pl-8',
  'pointer-coarse:min-h-11',
  'data-[variant=destructive]:text-destructive data-[variant=destructive]:data-highlighted:bg-destructive/10 data-[variant=destructive]:data-highlighted:text-destructive dark:data-[variant=destructive]:data-highlighted:bg-destructive/20 data-[variant=destructive]:*:[svg]:text-destructive!',
);

export const menuCheckableItemClass = cn(menuItemClass, 'py-1.5 pr-2 pl-8');

export const menuSubTriggerClass = cn(
  menuItemClass,
  'data-popup-open:bg-accent data-popup-open:text-accent-foreground',
);

export const menuLabelClass = 'px-2 pt-2 pb-1 text-overline data-inset:pl-8';
export const menuSeparatorClass = '-mx-1 my-1 h-px bg-border';
// A keycap chip, not tracked text: the shortcut is a physical key.
export const menuShortcutClass =
  'kbd-chip ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] px-1.5 font-mono text-[11px] text-muted-foreground';

export function MenuCheckIndicator({ children }: { children?: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
      {children}
    </span>
  );
}

export { CheckIcon, ChevronRightIcon, CircleIcon };

/**
 * Radix items fired `onSelect` and stayed open when the handler called `preventDefault()`. Base UI
 * items fire `onClick`; asking Base UI not to close is `event.preventBaseUIHandler()`. This adapts
 * one to the other so the eight call sites that use the Radix idiom keep working.
 */
// The handler type is deliberately loose: Base UI's own `onClick` is typed with its `BaseUIEvent`
// wrapper over a `MouseEvent<HTMLDivElement>`, and threading that generic through every menu
// wrapper buys nothing — the adapter only reads `defaultPrevented` and `nativeEvent`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LooseClickHandler = (event: any) => void;

export function selectToClick(
  onSelect?: (event: Event) => void,
  onClick?: LooseClickHandler,
): LooseClickHandler | undefined {
  if (!onSelect && !onClick) return undefined;
  return (event: React.MouseEvent & { preventBaseUIHandler?: () => void }) => {
    onClick?.(event);
    if (onSelect) {
      onSelect(event.nativeEvent);
      if (event.defaultPrevented) event.preventBaseUIHandler?.();
    }
  };
}
