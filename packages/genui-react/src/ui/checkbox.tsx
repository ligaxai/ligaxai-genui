'use client';

import * as React from 'react';
import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';

import { cn } from './utils';

type CheckboxProps = Omit<React.ComponentProps<typeof CheckboxPrimitive.Root>, 'checked'> & {
  /** Radix accepted `'indeterminate'` as a checked value; Base UI has a separate flag. Both work. */
  checked?: boolean | 'indeterminate';
};

/**
 * Two boxes: the root is the *hit* box — 24 px on a mouse, 44 px on a finger (spec §7.4) — and
 * carries a negative margin so it takes the same room in a row or a table cell as the 16 px box
 * it draws. The inner span is the *visible* box. Splitting them is what lets a checkbox in a
 * dense table meet WCAG 2.5.8 without growing the row; the device matrix measures the root.
 *
 * The check is *drawn*, not shown: the stroke's dash offset runs from 1 to 0 on check, so the
 * tick sweeps in after the box has filled. `pathLength='1'` makes the offset unit-free, so the
 * same CSS works at every size. The indicator stays mounted so the reverse transition can run.
 */
function Checkbox({ className, checked, indeterminate, ...props }: CheckboxProps) {
  const isIndeterminate = indeterminate || checked === 'indeterminate';
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      checked={checked === 'indeterminate' ? false : checked}
      indeterminate={isIndeterminate}
      className={cn(
        'peer group/checkbox -m-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md outline-none',
        'pointer-coarse:-m-2.5 pointer-coarse:size-11',
        'disabled:cursor-not-allowed disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          'flex size-4 items-center justify-center rounded-[5px] border border-input bg-background',
          'shadow-[inset_0_1px_2px_oklch(0.3_0.06_264/0.05)] dark:bg-input/30 dark:shadow-[inset_0_1px_0_oklch(1_0_0/0.06)]',
          'transition-[background-color,border-color,box-shadow,transform] duration-(--dur-fast) ease-(--ease-out)',
          'group-hover/checkbox:border-ring/60 group-active/checkbox:scale-90',
          'group-data-checked/checkbox:border-primary group-data-checked/checkbox:bg-primary group-data-checked/checkbox:text-primary-foreground group-data-checked/checkbox:shadow-[0_0_0_4px_var(--field-focus-ring)]',
          'group-data-indeterminate/checkbox:border-primary group-data-indeterminate/checkbox:bg-primary group-data-indeterminate/checkbox:text-primary-foreground',
          'group-focus-visible/checkbox:ring-2 group-focus-visible/checkbox:ring-ring group-focus-visible/checkbox:ring-offset-2 group-focus-visible/checkbox:ring-offset-background',
          'group-aria-invalid/checkbox:border-destructive group-aria-invalid/checkbox:ring-destructive/20 dark:group-aria-invalid/checkbox:ring-destructive/40',
          'pointer-coarse:size-5 pointer-coarse:rounded-[6px]',
        )}
      >
        <CheckboxPrimitive.Indicator
          data-slot="checkbox-indicator"
          keepMounted
          className="flex items-center justify-center text-current"
        >
          <svg viewBox="0 0 16 16" className="size-3.5 pointer-coarse:size-4" aria-hidden>
            {isIndeterminate ? (
              <path
                d="M4 8h8"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                pathLength="1"
                className="[stroke-dasharray:1] [stroke-dashoffset:0] transition-[stroke-dashoffset] duration-(--dur-base) ease-(--ease-out) group-data-unchecked/checkbox:[stroke-dashoffset:1]"
              />
            ) : (
              <path
                d="M3.5 8.5l3 3 6-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength="1"
                className="[stroke-dasharray:1] [stroke-dashoffset:0] transition-[stroke-dashoffset] delay-[40ms] duration-(--dur-base) ease-(--ease-out) group-data-unchecked/checkbox:[stroke-dashoffset:1] group-data-unchecked/checkbox:delay-0"
              />
            )}
          </svg>
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
