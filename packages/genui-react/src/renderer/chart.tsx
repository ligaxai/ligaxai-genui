'use client';

import * as React from 'react';

import { Skeleton } from '../ui/skeleton';
import { CHART_PALETTE_DARK, CHART_PALETTE_LIGHT } from '../ui/chart-palette';
import { chartOption, type ChartSpec, type ChartTheme, type ComponentNode } from '@ligaxai/genui';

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

  const option = React.useMemo(() => {
    const theme: ChartTheme = {
      palette: dark ? CHART_PALETTE_DARK : CHART_PALETTE_LIGHT,
      text: dark ? 'rgba(229,231,235,0.85)' : 'rgba(55,65,81,0.9)',
      line: dark ? 'rgba(255,255,255,0.10)' : 'rgba(17,24,39,0.08)',
    };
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
  }, [spec, values, dark, reduced]);

  const placeholder = <Skeleton className="w-full rounded-xl" style={{ height }} aria-hidden />;
  if (!mounted) return placeholder;
  return (
    <figure className="min-w-0" aria-label={spec.title ?? 'Chart'}>
      <React.Suspense fallback={placeholder}>
        <ChartEngine option={option} height={height} />
      </React.Suspense>
    </figure>
  );
}

export function ChartNode({ node }: { node: ComponentNode }) {
  const { values } = useSurface();
  return <ChartView spec={node.props as ChartSpec} values={values} />;
}
