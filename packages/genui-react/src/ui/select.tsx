'use client';

import * as React from 'react';
import { Select as SelectPrimitive } from '@base-ui/react/select';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from './icons';

import { cn } from './utils';
import { splitPositionerProps, type PositionerProps } from './_internal/positioner';

type RootProps = React.ComponentProps<typeof SelectPrimitive.Root>;

/** This product's selects are string-valued; Base UI's generic value is narrowed here once. */
type SelectProps<T extends string = string> = Omit<
  RootProps,
  'value' | 'defaultValue' | 'onValueChange' | 'items'
> & {
  value?: T | null;
  defaultValue?: T | null;
  onValueChange?: (value: T, eventDetails: unknown) => void;
  items?: RootProps['items'];
};

function Select<T extends string = string>({ onValueChange, ...props }: SelectProps<T>) {
  return (
    <SelectPrimitive.Root
      onValueChange={
        onValueChange ? (v, d) => onValueChange((v == null ? '' : String(v)) as T, d) : undefined
      }
      {...props}
    />
  );
}

function SelectGroup({ ...props }: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

function SelectValue({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn('truncate data-placeholder:text-muted-foreground', className)}
      {...props}
    />
  );
}

function SelectTrigger({
  className,
  size = 'default',
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: 'sm' | 'default';
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        'field-control field-control--ringless inline-flex w-full min-w-0 items-center justify-between gap-2 text-left whitespace-nowrap',
        "[&_svg:not([class*='text-'])]:text-muted-foreground",
        'aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40',
        'data-[size=default]:h-10 data-[size=sm]:h-8 data-[size=sm]:text-xs pointer-coarse:data-[size=default]:h-11 pointer-coarse:data-[size=sm]:h-11',
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon className="flex">
        <ChevronDownIcon className="size-4 opacity-50 transition-transform duration-(--dur-fast) data-popup-open:rotate-180" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  listClassName,
  children,
  position = 'popper',
  align = 'start',
  sideOffset = 4,
  ...allProps
}: React.ComponentProps<typeof SelectPrimitive.Popup> &
  PositionerProps & {
    /** Radix's `item-aligned` mode overlays the trigger; `popper` drops below it. */
    position?: 'popper' | 'item-aligned';
    /** Applied to the scrollable list (not the popup shell). */
    listClassName?: string;
  }) {
  const { positioner, rest } = splitPositionerProps({
    ...allProps,
    align,
    sideOffset,
  });
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        data-slot="select-positioner"
        data-lgx-ui=""
        className="z-100 outline-none select-none"
        alignItemWithTrigger={position === 'item-aligned'}
        {...positioner}
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            'relative min-w-(--anchor-width) origin-(--transform-origin) overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground outline-none',
            'shadow-[var(--shadow-lg),0_0_0_1px_var(--glass-rim-outer)]',
            'transition-[transform,opacity] duration-(--dur-fast) ease-(--ease-out) data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:duration-(--dur-instant) data-starting-style:scale-95 data-starting-style:opacity-0 data-starting-style:-translate-y-1',
            className,
          )}
          {...rest}
        >
          <SelectScrollUpButton />
          <SelectPrimitive.List
            data-slot="select-list"
            onWheel={(e) => e.stopPropagation()}
            className={cn(
              'scrollbar-slim max-h-(--available-height) min-h-0 scroll-my-1 overflow-y-auto overscroll-contain p-1',
              listClassName,
            )}
          >
            {children}
          </SelectPrimitive.List>
          <SelectScrollDownButton />
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.GroupLabel>) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn('px-2 py-1.5 text-xs text-muted-foreground', className)}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-8 pl-2 text-[13px] outline-none select-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        'transition-colors duration-(--dur-instant) data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50',
        'data-selected:font-medium data-selected:text-link',
        'pointer-coarse:min-h-11',
        className,
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        <SelectPrimitive.ItemIndicator className="animate-pop-in text-link">
          <CheckIcon className="size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText className="flex items-center gap-2">
        {children}
      </SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn('pointer-events-none -mx-1 my-1 h-px bg-border', className)}
      {...props}
    />
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>) {
  return (
    <SelectPrimitive.ScrollUpArrow
      data-slot="select-scroll-up-button"
      className={cn(
        'top-0 z-1 flex w-full cursor-default items-center justify-center bg-popover py-1',
        className,
      )}
      {...props}
    >
      <ChevronUpIcon className="size-4" />
    </SelectPrimitive.ScrollUpArrow>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>) {
  return (
    <SelectPrimitive.ScrollDownArrow
      data-slot="select-scroll-down-button"
      className={cn(
        'bottom-0 z-1 flex w-full cursor-default items-center justify-center bg-popover py-1',
        className,
      )}
      {...props}
    >
      <ChevronDownIcon className="size-4" />
    </SelectPrimitive.ScrollDownArrow>
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
