'use client';

import * as React from 'react';

import { Skeleton } from '../ui/skeleton';
import { CHART_PALETTE_DARK, CHART_PALETTE_LIGHT } from '../ui/chart-palette';
import {
  TONES,
  chartOption,
  type ChartSpec,
  type ChartTheme,
  type ComponentNode,
} from '@ligaxai/genui';

import { lookupIn, useSurface } from './context';

/**
 * ECharts (`chart-engine.tsx`, the core build), loaded the first time a chart appears — never on the server,
 * never in the main bundle.
 *
 * `React.lazy` rather than `next/dynamic` so the component stays framework-free (it becomes a package);
 * the mount gate keeps the server render to a placeholder, since ECharts touches `window` on import.
 */
const ChartEngine = React.lazy(() => import('./chart-engine'));

/** Whether the app is in dark mode, following the theme class the app sets on `<html>`. */
function useIsDark(): boolean {
  const subscribe = React.useCallback((onChange: () => void) => {
    const observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);
  return React.useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  );
}

function useReducedMotion(): boolean {
  const subscribe = React.useCallback((onChange: () => void) => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return React.useSyncExternalStore(
    subscribe,
    () =>
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.getAttribute('data-motion') === 'reduce',
    () => true,
  );
}

/** The built-in theme, used when a token is not set (a host that strips the library's tokens). */
function fallbackTheme(dark: boolean): ChartTheme {
  return {
    palette: dark ? CHART_PALETTE_DARK : CHART_PALETTE_LIGHT,
    text: dark ? 'rgba(229,231,235,0.85)' : 'rgba(55,65,81,0.9)',
    line: dark ? 'rgba(255,255,255,0.10)' : 'rgba(17,24,39,0.08)',
  };
}

/**
 * The chart theme from the `--lgx-chart-*` tokens, read off the chart's own element so a host can
 * restyle charts for one section, one page or the whole app with plain CSS (REQ-2026-12-17 R3.2).
 *
 * ECharts computes colours itself and cannot resolve `var(--…)`, so the tokens are read with
 * `getComputedStyle` — once on mount and again whenever the theme class flips — and passed as
 * literal colours. Any token left unset falls back to the built-in constants.
 */
export function readChartTheme(element: Element | null, dark: boolean): ChartTheme {
  const fallback = fallbackTheme(dark);
  if (!element || typeof getComputedStyle !== 'function') return fallback;
  const style = getComputedStyle(element);
  const token = (name: string) => style.getPropertyValue(name).trim();
  const palette = fallback.palette.map((colour, i) => token(`--lgx-chart-${i + 1}`) || colour);
  const tones: NonNullable<ChartTheme['tones']> = {};
  for (const tone of TONES) {
    const value = token(`--lgx-chart-tone-${tone}`);
    if (value) tones[tone] = value;
  }
  return {
    palette,
    text: token('--lgx-chart-text') || fallback.text,
    line: token('--lgx-chart-grid') || fallback.line,
    tones,
  };
}

function useMounted(): boolean {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return mounted;
}

/** A chart from a validated spec. `values` resolves expressions inside a surface; standalone charts pass none. */
export function ChartView({
  spec,
  values,
}: {
  spec: ChartSpec;
  values?: Parameters<typeof lookupIn>[0];
}) {
  const dark = useIsDark();
  const reduced = useReducedMotion();
  const mounted = useMounted();
  const height = spec.h ?? 260;
  const figure = React.useRef<HTMLElement | null>(null);
  const [theme, setTheme] = React.useState<ChartTheme>(() => fallbackTheme(dark));
  // After mount (the element exists) and on every theme flip: tokens differ per mode.
  React.useLayoutEffect(() => {
    if (mounted) setTheme(readChartTheme(figure.current, dark));
  }, [mounted, dark]);

  const option = React.useMemo(() => {
    const built = chartOption(spec, theme, values ? lookupIn(values) : undefined);
    return {
      ...built,
      backgroundColor: 'transparent',
      animation: !reduced,
      title: spec.title
        ? {
            text: spec.title,
            left: 0,
            textStyle: { fontSize: 13, fontWeight: 600, color: theme.text },
          }
        : undefined,
      tooltip: { ...(built.tooltip as object), confine: true },
    };
  }, [spec, values, theme, reduced]);

  const placeholder = <Skeleton className="w-full rounded-xl" style={{ height }} aria-hidden />;
  return (
    <figure ref={figure} className="min-w-0" aria-label={chartLabel(spec)}>
      {mounted ? (
        <React.Suspense fallback={placeholder}>
          <ChartEngine option={option} height={height} />
        </React.Suspense>
      ) : (
        placeholder
      )}
    </figure>
  );
}

/**
 * The chart's accessible name: its title plus the reference parts a sighted reader gets from colour
 * and position — the zones, limits and events — so a screen reader hears them too.
 */
export function chartLabel(spec: ChartSpec): string {
  const parts = [spec.title ?? 'Chart'];
  const bands = (spec.bands ?? []).map((b) => b.label).filter(Boolean);
  if (bands.length) parts.push(`zones: ${bands.join(', ')}`);
  const lines = (spec.lines ?? []).map((l) => l.label).filter(Boolean);
  if (lines.length) parts.push(`limits: ${lines.join(', ')}`);
  const marks = (spec.marks ?? []).map((m) => `${m.label} at ${m.x}`);
  if (marks.length) parts.push(`events: ${marks.join(', ')}`);
  return parts.join('. ');
}

export function ChartNode({ node }: { node: ComponentNode }) {
  const { values } = useSurface();
  return <ChartView spec={node.props as ChartSpec} values={values} />;
}
