/**
 * The positioning props Radix put on `Content` and Base UI puts on `Positioner`.
 *
 * Every popup wrapper (`PopoverContent`, `DropdownMenuContent`, `TooltipContent`, …) accepts these
 * and forwards them to the `Positioner` part it renders. Splitting them out here keeps the list in
 * one place: a positioning prop a wrapper forgets to forward does not error, it silently positions
 * wrong, which is the class of bug this file exists to prevent.
 */
export type Side = 'top' | 'bottom' | 'left' | 'right' | 'inline-start' | 'inline-end';
export type Align = 'start' | 'center' | 'end';

export interface PositionerProps {
  side?: Side;
  align?: Align;
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number | Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>;
  /** `'fixed'` when an ancestor has a transform or is sticky; Base UI's default is `'absolute'`. */
  positionMethod?: 'absolute' | 'fixed';
  sticky?: boolean;
  /** Radix spelling, kept for call sites; `false` disables collision flipping. */
  avoidCollisions?: boolean;
  /** Radix's shrink/limit modes are ignored — Base UI always flips and shifts inside the boundary. */
  collisionBoundary?: Element | Element[] | null;
}

export const POSITIONER_KEYS = [
  'side',
  'align',
  'sideOffset',
  'alignOffset',
  'collisionPadding',
  'positionMethod',
  'sticky',
  'avoidCollisions',
  'collisionBoundary',
] as const;

/** Pull the positioning props out of a wrapper's props, leaving the rest for the popup element. */
export function splitPositionerProps<T extends Record<string, unknown>>(
  props: T,
): {
  positioner: Record<string, unknown>;
  rest: Omit<T, (typeof POSITIONER_KEYS)[number]>;
} {
  const positioner: Record<string, unknown> = {};
  const rest: Record<string, unknown> = { ...props };
  for (const key of POSITIONER_KEYS) {
    if (key in rest) {
      positioner[key] = rest[key];
      delete rest[key];
    }
  }
  if ('avoidCollisions' in positioner) {
    // Base UI has no boolean switch; `collisionAvoidance` takes a config object. Off means
    // "never flip, never shift".
    if (positioner.avoidCollisions === false) {
      positioner.collisionAvoidance = { side: 'none', align: 'none' };
    }
    delete positioner.avoidCollisions;
  }
  return {
    positioner,
    rest: rest as Omit<T, (typeof POSITIONER_KEYS)[number]>,
  };
}
