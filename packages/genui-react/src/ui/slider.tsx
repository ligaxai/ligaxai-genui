'use client';

import * as React from 'react';
import { Slider as SliderPrimitive } from '@base-ui/react/slider';

import { cn } from './utils';

type PrimitiveProps = React.ComponentProps<typeof SliderPrimitive.Root>;

/** Callers speak in `number[]` (the Radix shape); Base UI may hand back a bare number. */
type SliderProps = Omit<PrimitiveProps, 'onValueChange' | 'onValueCommitted'> & {
  onValueChange?: (value: number[], eventDetails: unknown) => void;
  onValueCommitted?: (value: number[], eventDetails: unknown) => void;
  /** Accessible name for the thumb(s). */
  'aria-label'?: string;
  /** What a screen reader says for a value ("No cap" rather than "0"); the number otherwise. */
  getAriaValueText?: (value: number) => string;
};

const toList = (value: number | readonly number[]): number[] =>
  Array.isArray(value) ? [...(value as readonly number[])] : [value as number];

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  onValueChange,
  onValueCommitted,
  'aria-label': ariaLabel,
  getAriaValueText,
  ...props
}: SliderProps) {
  const thumbCount = React.useMemo(() => {
    const source = value ?? defaultValue;
    return Array.isArray(source) ? source.length : 1;
  }, [value, defaultValue]);

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      // The thumb stays inside the track at both ends, so it lines up with the rest of the row
      // instead of hanging half a thumb past it.
      thumbAlignment="edge"
      onValueChange={onValueChange ? (v, d) => onValueChange(toList(v), d) : undefined}
      onValueCommitted={onValueCommitted ? (v, d) => onValueCommitted(toList(v), d) : undefined}
      className={cn(
        'relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Control
        data-slot="slider-control"
        className="flex w-full items-center data-[orientation=vertical]:h-full data-[orientation=vertical]:flex-col"
      >
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="relative grow rounded-full bg-muted ring-1 ring-inset ring-border/60 data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
        >
          {/* The filled range glows in the dark theme — the value should be the brightest thing
              on the row, not the thumb. */}
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="absolute rounded-full bg-linear-to-r from-primary to-primary-hover dark:shadow-[0_0_12px_var(--glow-primary)] data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
          />
          {Array.from({ length: thumbCount }, (_, index) => (
            <SliderPrimitive.Thumb
              data-slot="slider-thumb"
              key={index}
              index={index}
              aria-label={ariaLabel}
              getAriaValueText={
                getAriaValueText ? (_formatted, v) => getAriaValueText(v) : undefined
              }
              className={cn(
                // A white thumb with a brand rim reads on the light card and on the dark track alike
                // (the page background it used to take is nearly black in the dark theme).
                'block size-[18px] shrink-0 rounded-full border-2 border-primary bg-white outline-none',
                'shadow-[0_1px_3px_oklch(0_0_0/0.3)]',
                'transition-[box-shadow,transform] duration-(--dur-fast) ease-(--ease-out)',
                // The halo grows while the thumb is held, so a drag has a visible anchor.
                'hover:shadow-[0_1px_3px_oklch(0_0_0/0.3),0_0_0_6px_var(--field-focus-ring)]',
                'data-dragging:scale-110 data-dragging:shadow-[0_1px_3px_oklch(0_0_0/0.3),0_0_0_8px_var(--field-focus-ring)]',
                'focus-visible:shadow-[0_0_0_2px_var(--background),0_0_0_4px_var(--ring)]',
                'data-disabled:pointer-events-none pointer-coarse:size-[22px]',
              )}
            />
          ))}
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

export { Slider };
