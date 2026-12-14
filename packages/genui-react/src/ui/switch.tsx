'use client';

import * as React from 'react';
import { Switch as SwitchPrimitive } from '@base-ui/react/switch';

import { Loader2 } from './icons';
import { cn } from './utils';

/**
 * The thumb travels on a spring-like overshoot and squashes wider while pressed — the iOS gesture
 * — and sits flat, with no shadow. All CSS: the transition runs on transform, so it stays on the
 * compositor even while a form re-renders around it.
 */
function Switch({
  className,
  loading = false,
  size = 'default',
  disabled,
  onCheckedChange,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  /** A request behind this toggle is in flight: shows a spinner in the thumb and blocks input. */
  loading?: boolean;
  /**
   * `sm` (20 × 36) for dense lists such as a menu, where a row is the target and the 44 px switch
   * outweighs the name beside it. A touch pointer still gets the full 28 × 48.
   */
  size?: 'default' | 'sm';
}) {
  // **Async handlers get the spinner for free.** When `onCheckedChange` returns a promise (an
  // `async` handler, or one that returns the request), the switch shows `loading` until it
  // settles — so every toggle that saves behaves like the Skills and Rules Enabled switches
  // without each caller threading a pending flag through.
  const [pending, setPending] = React.useState(false);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const handleChange: typeof onCheckedChange = (checked, eventDetails) => {
    const result = (onCheckedChange as ((...a: unknown[]) => unknown) | undefined)?.(
      checked,
      eventDetails,
    );
    if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
      setPending(true);
      const done = () => {
        if (mounted.current) setPending(false);
      };
      (result as PromiseLike<unknown>).then(done, done);
    }
  };
  loading = loading || pending;
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      onCheckedChange={handleChange}
      className={cn(
        // 24 × 44: the WCAG 2.5.8 minimum on its own, without leaning on a wrapping label.
        'peer group/switch inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent p-0.5 outline-none',
        // No shadow in either state: a flat capsule (only the keyboard focus ring below is drawn).
        'transition-[background-color] duration-(--dur-base) ease-(--ease-out)',
        'data-unchecked:bg-input dark:data-unchecked:bg-input/80',
        'data-checked:bg-primary',
        'hover:data-unchecked:bg-input/80 dark:hover:data-unchecked:bg-input',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'disabled:cursor-not-allowed disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50',
        // A loading switch is working, not unavailable: keep it fully legible.
        'aria-busy:disabled:opacity-100 aria-busy:data-disabled:opacity-100',
        'pointer-coarse:h-7 pointer-coarse:w-12',
        size === 'sm' && 'h-5 w-9',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'pointer-events-none block aspect-square h-full origin-center rounded-full bg-background ring-0',
          'transition-transform duration-(--dur-emphasis) ease-(--ease-swift)',
          // The thumb is the track's inner height, so its travel is exactly track width minus track
          // height (44 - 24 = 20px, 48 - 28 = 20px on touch): the same gap at both ends. It was 22px,
          // which pushed the thumb 2px into the edge when on.
          'data-unchecked:translate-x-0 data-checked:translate-x-5',
          // `sm`: 36 - 2 (border) - 4 (padding) - 14 (thumb) = 16px; a touch pointer is back at 20.
          size === 'sm' && 'data-checked:translate-x-4 pointer-coarse:data-checked:translate-x-5',
          // Squash while pressed: wider, anchored to the side it is travelling from.
          'group-active/switch:scale-x-[1.18] group-active/switch:data-unchecked:origin-left group-active/switch:data-checked:origin-right',
          'dark:data-unchecked:bg-foreground dark:data-checked:bg-primary-foreground',
        )}
      >
        {loading ? <Loader2 className="size-full animate-spin p-[3px] text-primary" /> : null}
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  );
}

export { Switch };
