import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from './icons';

import { cn } from './utils';
import { Slot } from './_internal/as-child';

/**
 * Button — VOLT-DESIGN-SPEC §8.
 *
 * Heights 32 / 40 / 48; the 48 is a capsule (Apple: large controls become capsules), the two
 * smaller are rounded-rect. Press is a scale-down, not a translate, so it reads as the surface
 * giving rather than the label moving. Hit targets grow to 44 px only where the pointer is a
 * finger — a dense desktop toolbar stays dense.
 */
const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-sm font-medium select-none',
    'cursor-pointer outline-none',
    'transition-[background-color,border-color,color,box-shadow,transform] duration-(--dur-fast) ease-(--ease-out)',
    'active:scale-[0.97] motion-reduce:active:scale-100',
    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:pointer-events-none disabled:opacity-50',
    'pointer-coarse:min-h-11 pointer-coarse:min-w-11',
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    'aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40',
  ].join(' '),
  {
    variants: {
      variant: {
        // Primary: electric blue, white label (blue-9 is 4.5:1 on white; hover steps darker in
        // dark mode so the label keeps its contrast — see tokens).
        // v4: solid brand fill with a 1 px top highlight — no gradients anywhere (owner, 2026-10-19).
        default:
          'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_1px_2px_rgb(16_40_100/0.18)] hover:bg-primary-hover hover:shadow-brand',
        // Soft: the brand tint with an AA blue label — a coloured secondary action ("Templates",
        // "Add filter") that does not compete with the one primary on the page.
        soft: 'bg-primary/10 text-link hover:bg-primary/16 dark:bg-primary/18 dark:hover:bg-primary/26',
        // Accent: neon lime with an INK label, never white. The marketing CTA and "Approve".
        accent:
          'bg-lime text-lime-foreground shadow-xs hover:bg-lime-hover hover:shadow-[0_8px_30px_var(--glow-accent)]',
        // Operational prominent button for dense screens (ink fill + paper label).
        ink: 'bg-foreground text-background shadow-xs hover:bg-foreground/90',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/40',
        outline:
          'border border-input bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:hover:bg-input/50',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-surface-3',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        // Link text uses the AA-safe step, never the raw brand hue.
        link: 'text-link underline-offset-4 hover:underline',
        // Shell chrome only (spec §2.4): a glass pill on a bar or an island.
        glass: 'glass text-foreground hover:bg-glass-hover',
      },
      size: {
        default: 'h-10 rounded-md px-4 py-2 has-[>svg]:px-3',
        sm: 'h-8 gap-1.5 rounded-[10px] px-3 has-[>svg]:px-2.5',
        lg: 'h-12 rounded-full px-6 text-base has-[>svg]:px-5',
        icon: 'size-10 rounded-md',
        'icon-sm': 'size-8 rounded-[10px]',
        'icon-lg': 'size-12 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  children,
  disabled,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /**
     * Swap the label for a spinner while an action is in flight.
     *
     * **The label stays in the DOM, invisible**, so the button keeps its width. A button that
     * shrinks when you press it moves everything beside it, and on a toolbar that means the next
     * control slides under the cursor mid-click.
     *
     * Ignored when `asChild` is set — there is no single child to wrap in that case, and silently
     * restructuring somebody's `<Link>` would be worse than doing nothing.
     */
    loading?: boolean;
  }) {
  const Comp = asChild ? Slot : 'button';
  const isLoading = loading && !asChild;

  return (
    <Comp
      data-slot="button"
      data-loading={isLoading ? '' : undefined}
      className={cn(buttonVariants({ variant, size, className }), isLoading && 'relative')}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <>
          {/* Opacity, not visibility: a hidden label has no accessible name; a transparent one does. */}
          <span className="inline-flex items-center gap-2 opacity-0">{children}</span>
          <span aria-hidden className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          </span>
        </>
      ) : (
        children
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
