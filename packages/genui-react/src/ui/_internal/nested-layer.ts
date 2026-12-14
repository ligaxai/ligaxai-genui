/**
 * A menu drawn in its own portal, opened from inside a popover, dialog, sheet or drawer.
 *
 * `ModelSelector` puts its list on `document.body` so an `overflow-hidden` card cannot clip it
 * (owner report, 2026-10-17). To the Base UI layer around it, that list is *outside*: a press on a
 * row is an `outside-press`, and the row taking focus is a `focus-out`, so picking a model in the
 * Regenerate options closed both — the person had to reopen the options to press "Make a new
 * version" (owner report, 2026-11-25; REQ-2026-11-25-D, D0).
 *
 * The fix lives here, once, rather than in each caller: a portalled layer marks itself with
 * {@link NESTED_LAYER_ATTR}, and every wrapper in `components/ui` ignores a dismissal that came
 * from inside such a layer. A press genuinely outside both still closes both. This generalises the
 * select-surface check `date-range-filter.tsx` carries for its own case.
 */
export const NESTED_LAYER_ATTR = 'data-nested-layer';

const SELECTOR = `[${NESTED_LAYER_ATTR}]`;

function inLayer(node: unknown): boolean {
  // `Element`, not `HTMLElement`: an SVG icon inside a row is a press target too.
  return (
    typeof Element !== 'undefined' && node instanceof Element && node.closest(SELECTOR) !== null
  );
}

/**
 * Whether a dismissal event came from a nested layer. A press reports where it landed (`target`);
 * a focus-out reports where focus went (`relatedTarget`) — its `target` is the element *leaving*,
 * which is inside the popup, so checking only `target` would miss every focus-out.
 */
export function fromNestedLayer(event: Event | undefined | null): boolean {
  if (!event) return false;
  if (inLayer(event.target)) return true;
  const related = (event as FocusEvent).relatedTarget;
  return inLayer(related);
}

/** The Base UI reasons a nested layer can cause by being outside the popup's DOM. */
const OUTSIDE_REASONS = new Set(['outside-press', 'focus-out']);

type Details = { reason: string; event?: Event; cancel: () => void };

/**
 * Wraps a Base UI root's `onOpenChange` so a close caused by a nested layer is cancelled. Returns
 * whether it cancelled, so a wrapper with its own rules can stop there.
 */
export function cancelNestedDismissal(open: boolean, details: Details): boolean {
  if (open) return false;
  if (!OUTSIDE_REASONS.has(details.reason)) return false;
  if (!fromNestedLayer(details.event)) return false;
  details.cancel();
  return true;
}
