'use client';

import * as React from 'react';
import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';

import { ChevronDown } from './icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { cn } from './utils';

/**
 * What a `TabsList` needs to know about its `Tabs`: which tab is selected (so the selected one is
 * never the one that gets hidden) and how to select another (for the overflow dropdown). `undefined`
 * outside a `Tabs`, where a list just renders its triggers as it always did.
 */
interface TabsControl {
  value: string | null;
  select: (value: string) => void;
}
const TabsControlContext = React.createContext<TabsControl | undefined>(undefined);

function Tabs({
  className,
  value,
  defaultValue,
  onValueChange,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  // Mirror the selection locally so an uncontrolled `Tabs` can tell its list what is selected.
  const [inner, setInner] = React.useState<string | null>(
    typeof defaultValue === 'string' ? defaultValue : null,
  );
  const current = value !== undefined ? (value as string | null) : inner;
  const onChangeRef = React.useRef(onValueChange);
  onChangeRef.current = onValueChange;

  const control = React.useMemo<TabsControl>(
    () => ({
      value: current,
      select: (next) => {
        setInner(next);
        // Same call a click on a trigger makes. There is no pointer event behind this one.
        (onChangeRef.current as ((v: string, d: unknown) => void) | undefined)?.(next, {});
      },
    }),
    [current],
  );

  // The mirror is the single source of truth once there is a selection (controlled, `defaultValue`,
  // or any pick so far), so a pick made from the "More tabs" menu moves the panel too. Before the
  // first pick of a list with no starting value, Base UI chooses the first tab itself. Mirroring
  // only when a starting value existed left that case with the menu pick changing nothing.
  const mirrored = value !== undefined || current !== null;
  return (
    <TabsControlContext.Provider value={control}>
      <TabsPrimitive.Root
        data-slot="tabs"
        value={mirrored ? (current ?? undefined) : undefined}
        onValueChange={(next, details) => {
          if (typeof next === 'string') setInner(next);
          onValueChange?.(next, details);
        }}
        className={cn('flex flex-col gap-2 data-[orientation=vertical]:flex-row', className)}
        {...props}
      />
    </TabsControlContext.Provider>
  );
}

/**
 * The segmented list. The active pill is a single `Indicator` that slides between tabs on Base
 * UI's `--active-tab-left/width` variables — one element moving reads as one control changing
 * state, where a background appearing on the next tab reads as two things happening.
 *
 * **The pill is the brand blue of the sidebar's "New chat" button** (`bg-primary` with its top
 * highlight, white label), so the active tab reads as the app's one primary colour. It travels on
 * `--ease-swift` — a small overshoot, so it lands like a drop rather than a slide — over
 * `--dur-emphasis`. Reduced motion jumps it.
 */
const INDICATOR = {
  pill: 'bg-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] absolute top-(--active-tab-top) left-(--active-tab-left) -z-0 h-(--active-tab-height) w-(--active-tab-width) rounded-md transition-[left,top,width,height] duration-(--dur-emphasis) ease-(--ease-swift) motion-reduce:transition-none',
  underline:
    'absolute bottom-0 left-(--active-tab-left) h-0.5 w-(--active-tab-width) rounded-full bg-primary transition-[left,width] duration-(--dur-emphasis) ease-(--ease-swift) motion-reduce:transition-none',
} as const;

const LIST_CLASS =
  'relative inline-flex h-10 w-fit items-center justify-center rounded-md bg-muted p-[3px] text-muted-foreground data-[orientation=vertical]:h-auto data-[orientation=vertical]:flex-col';

const TRIGGER_CLASS =
  "relative z-1 pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0 inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-3 py-1 text-sm font-medium whitespace-nowrap text-foreground outline-none transition-[color,background-color,box-shadow] duration-(--dur-fast) not-data-active:hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 data-active:text-foreground dark:text-muted-foreground dark:data-active:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

type TabsListOwnProps = {
  /** `pill` for the segmented control; `underline` for a tab strip on a divider; `none` to draw your own. */
  indicator?: 'pill' | 'underline' | 'none';
  /**
   * What to do when the tabs do not all fit. `menu` (the default) fills the width and scrolls
   * sideways, with a dropdown of the clipped tabs under the bar. `none` leaves the list alone (a two-option switch that is laid out as a grid).
   */
  overflow?: 'menu' | 'none';
};

interface TabInfo {
  value: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
  element: React.ReactElement;
}

function tabInfo(child: React.ReactNode): TabInfo | null {
  if (!React.isValidElement(child) || child.type !== TabsTrigger) return null;
  const p = child.props as {
    value?: unknown;
    disabled?: boolean;
    className?: string;
    children?: React.ReactNode;
  };
  if (typeof p.value !== 'string') return null;
  return {
    value: p.value,
    disabled: p.disabled,
    className: p.className,
    children: p.children,
    element: child,
  };
}

const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

function BaseList({
  className,
  children,
  activateOnFocus = true,
  indicator = 'pill',
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & TabsListOwnProps) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-indicator={indicator}
      activateOnFocus={activateOnFocus}
      className={cn(
        LIST_CLASS,
        // The white label belongs to the blue pill only: a strip with an underline, or one that draws
        // its own active state, keeps the foreground colour.
        indicator === 'pill' && '[&_[role=tab][data-active]]:text-primary-foreground',
        className,
      )}
      {...props}
    >
      {indicator !== 'none' && (
        <TabsPrimitive.Indicator data-slot="tabs-indicator" className={INDICATOR[indicator]} />
      )}
      {children}
    </TabsPrimitive.List>
  );
}

function TabsList({
  overflow = 'menu',
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & TabsListOwnProps) {
  const control = React.useContext(TabsControlContext);
  const items = React.Children.toArray(props.children);
  const tabs = items.map(tabInfo).filter((t): t is TabInfo => t !== null);
  // A list the caller lays out as a grid (`grid grid-cols-2`) keeps its own layout.
  const grid = typeof props.className === 'string' && /(^|\s)grid(\s|$)/.test(props.className);
  if (overflow === 'none' || grid || !control || tabs.length < 2) {
    return <BaseList {...props} />;
  }
  return <FitTabsList {...props} tabs={tabs} items={items} control={control} />;
}

/**
 * A list whose track hugs its tabs, up to the width it is given, and scrolls sideways when the tabs do not all fit.
 *
 * Every tab stays in one native scroll track (so touch, trackpad and keyboard focus all just work);
 * the selected tab is eased into view (with its neighbour) when it changes. The down-arrow opens the tabs that
 * are currently clipped, in a menu directly beneath the bar.
 */
function FitTabsList({
  tabs,
  items,
  control,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  TabsListOwnProps & {
    tabs: TabInfo[];
    items: React.ReactNode[];
    control: TabsControl;
  }) {
  const scroller = React.useRef<HTMLDivElement>(null);
  const mounted = React.useRef(false);
  const [edge, setEdge] = React.useState({
    overflow: false,
    hidden: [] as number[],
    // How many of `hidden` are clipped at the start of the strip (the rest are at the end).
    lead: 0,
  });
  const signature = tabs.map((t) => t.value).join('|');

  const update = React.useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const hidden: number[] = [];
    let lead = 0;
    el.querySelectorAll<HTMLElement>('[role=tab]').forEach((t, i) => {
      if (
        t.offsetLeft < el.scrollLeft - 1 ||
        t.offsetLeft + t.offsetWidth > el.scrollLeft + el.clientWidth + 1
      ) {
        hidden.push(i);
        if (t.offsetLeft < el.scrollLeft - 1) lead += 1;
      }
    });
    const next = {
      overflow: max > 1,
      hidden,
      lead,
    };
    setEdge((prev) =>
      prev.overflow === next.overflow &&
      prev.lead === next.lead &&
      prev.hidden.join() === next.hidden.join()
        ? prev
        : next,
    );
  }, []);

  React.useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    update();
    el.addEventListener('scroll', update, { passive: true });
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [update, signature]);

  // Choosing a tab at the edge of the view brings its neighbour in too, so the next (or previous)
  // tab is never hidden behind the one just picked. The first paint jumps; later moves ease.
  useIsoLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const all = Array.from(el.querySelectorAll<HTMLElement>('[role=tab]'));
    // By value, not the DOM flag: Base UI sets that one a render later.
    const i = tabs.findIndex((t) => t.value === control.value);
    if (i < 0 || !all[i]) return;
    const after = all[Math.min(i + 1, all.length - 1)];
    const before = all[Math.max(i - 1, 0)];
    let left = el.scrollLeft;
    const right = after.offsetLeft + after.offsetWidth;
    // One side only, and never past the selected tab itself.
    if (before.offsetLeft < left) left = before.offsetLeft;
    else if (right > left + el.clientWidth)
      left = Math.min(right - el.clientWidth, all[i].offsetLeft);
    if (Math.abs(left - el.scrollLeft) > 1) {
      el.scrollTo({ left, behavior: mounted.current ? 'smooth' : 'auto' });
    }
    mounted.current = true;
  }, [control.value, signature]);

  const listClassName = props.className as string | undefined;
  const fullWidth = !!listClassName && /(^|\s)w-full(\s|$)/.test(listClassName);
  // The track (background, radius, padding) stays put; only the tabs inside it scroll.
  const align = listClassName?.match(/(^|\s)(items-(?:start|center|end|stretch))(?=\s|$)/)?.[2];

  return (
    <div
      data-slot="tabs-fit"
      // The track hugs the visible tabs and grows or shrinks with the space; a caller's w-full pins it.
      className={cn(
        // The track itself (background, padding, height), then the caller's classes over it.
        LIST_CLASS,
        'flex',
        listClassName,
        fullWidth ? 'w-full' : 'w-fit',
        // Same corner as the cards the strip sits above.
        props.indicator !== 'underline' && 'rounded-xl',
        'max-w-full gap-1',
      )}
    >
      <div className="group/tabs relative min-w-0 flex-1">
        <div
          ref={scroller}
          className="overflow-x-auto overflow-y-hidden no-scrollbar scroll-smooth motion-reduce:scroll-auto pointer-coarse:-my-2 pointer-coarse:py-2"
        >
          <BaseList
            {...props}
            className={cn(
              'h-auto min-h-0 w-max min-w-full max-w-none flex-none flex-nowrap justify-start rounded-none border-0 bg-transparent p-0 shadow-none [&_[data-slot=tabs-indicator]]:rounded-lg [&_[role=tab]]:rounded-lg',
              align,
            )}
          >
            {items}
          </BaseList>
        </div>
      </div>
      {edge.overflow && edge.hidden.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild openOnHover delay={0} closeDelay={200}>
            <button
              type="button"
              aria-label={`More tabs (${edge.hidden.length})`}
              data-slot="tabs-overflow"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-background/70 data-popup-open:text-foreground relative pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5"
            >
              <ChevronDown className="size-4" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          {/* Straight under the bar, right edges aligned. */}
          <DropdownMenuContent side="bottom" align="end" sideOffset={8} className="rounded-xl">
            {edge.hidden.map((i, n) => (
              <React.Fragment key={tabs[i].value}>
                {/* A rule between the tabs before the view and the ones after it. */}
                {n === edge.lead && n > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem
                  disabled={tabs[i].disabled}
                  onClick={() => control.select(tabs[i].value)}
                  className="gap-2"
                >
                  {tabs[i].children}
                </DropdownMenuItem>
              </React.Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Tab>) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(TRIGGER_CLASS, className)}
      {...props}
    />
  );
}

function TabsContent({
  className,
  forceMount,
  keepMounted,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Panel> & {
  /** Radix spelling of `keepMounted`. */
  forceMount?: boolean;
}) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      keepMounted={keepMounted ?? forceMount}
      // `data-hidden:hidden` wins over a caller's `flex` on a kept-mounted inactive panel; the
      // `hidden` attribute alone loses to any display utility.
      className={cn(
        'flex-1 outline-none focus-visible:ring-2 focus-visible:ring-ring data-hidden:hidden',
        className,
      )}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
