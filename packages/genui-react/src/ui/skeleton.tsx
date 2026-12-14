import { cn } from './utils';

/**
 * A skeleton matches the layout it stands in for (Screen Contract §4); the shimmer is a single
 * angled light sweep on the background position rather than a pulse, and it stops under reduced
 * motion — the shape alone already says "loading".
 */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn('ui-skeleton rounded-md bg-surface-3 motion-reduce:animate-none', className)}
      {...props}
    />
  );
}

export { Skeleton };
