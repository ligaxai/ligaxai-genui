/**
 * A compact chart spec → an ECharts option, built by this code and never by the model.
 *
 * ECharts formatters may be functions or HTML strings and the library does not sanitize them
 * (its own security guide says so); a model-supplied option is a script and markup injection surface.
 * So a model writes only data and a handful of choices (`kind`, `x`, `series`, `fmt`), validated by
 * `chartSchema`, and every formatter here is ours. `x` and series `data` may be expressions inside a
 * surface — an amortization curve that follows a slider — resolved before the option is built.
 */

import { CHART_KINDS, chartSchema, seriesPerCategory, type ChartSpec } from './catalog';
import type { Value } from './expr/ast';
import { tryEvaluate, type Lookup } from './expr/evaluate';
import { formatValue } from './format';

export { CHART_KINDS, chartSchema, type ChartSpec };

export interface ChartTheme {
  palette: readonly string[];
  /** Axis label and legend text. */
  text: string;
  /** Grid and axis lines. */
  line: string;
}

const MAX_POINTS = 2000;

/** A `ligax-chart` block's text → a validated spec, or why not. */
export function parseChartBlock(source: string): { spec: ChartSpec } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch {
    return { error: 'The chart is not valid JSON' };
  }
  const parsed = chartSchema.safeParse(seriesPerCategory(raw));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      error: `${first?.path.join('.') || 'chart'}: ${first?.message ?? 'invalid'}`,
    };
  }
  return { spec: parsed.data };
}

function resolveList(raw: unknown, lookup: Lookup): (number | string | null)[] {
  if (typeof raw === 'string' && raw.startsWith('=')) {
    const { value } = tryEvaluate(raw.slice(1), lookup);
    return Array.isArray(value)
      ? value.slice(0, MAX_POINTS).map((v) => (typeof v === 'boolean' ? Number(v) : v))
      : [];
  }
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_POINTS).map((item) => {
    if (typeof item === 'string' && item.startsWith('=')) {
      const { value } = tryEvaluate(item.slice(1), lookup);
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    }
    return item as number | string | null;
  });
}

function resolveNumber(raw: unknown, lookup: Lookup): number | undefined {
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string' && raw.startsWith('=')) {
    const { value } = tryEvaluate(raw.slice(1), lookup);
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  }
  return undefined;
}

const NO_VALUES: Lookup = () => undefined;

/** The ECharts option for a spec. Pure: the caller supplies the theme and, inside a surface, the values. */
export function chartOption(
  spec: ChartSpec,
  theme: ChartTheme,
  lookup: Lookup = NO_VALUES,
): Record<string, unknown> {
  const fmt = spec.fmt;
  const format = (value: unknown) =>
    typeof value === 'number'
      ? formatValue(value, fmt)
      : value === null || value === undefined
        ? '—'
        : String(value);
  // Axis labels use the compact form for big money, so "₹16,00,000" does not crowd an axis.
  const axisFormat = (value: unknown) =>
    typeof value === 'number' && Math.abs(value) >= 10_000
      ? formatValue(value, 'compact')
      : format(value);

  const series = spec.series.map((s) => ({
    name: s.name,
    data: resolveList(s.data, lookup),
  }));
  const longest = Math.max(0, ...series.map((s) => s.data.length));
  const x =
    spec.x !== undefined
      ? resolveList(spec.x, lookup)
      : Array.from({ length: longest }, (_, i) => String(i + 1));

  const common = {
    color: [...theme.palette],
    textStyle: { color: theme.text, fontFamily: 'inherit' },
    tooltip: {
      trigger: 'item',
      valueFormatter: format,
      renderMode: 'richText',
    },
    legend:
      series.length > 1 || spec.kind === 'pie' || spec.kind === 'donut'
        ? { bottom: 0, textStyle: { color: theme.text } }
        : undefined,
    animationDuration: 300,
  };

  if (spec.kind === 'pie' || spec.kind === 'donut' || spec.kind === 'funnel') {
    const first = series[0];
    const data = first.data.map((value, i) => ({
      name: String(x[i] ?? i + 1),
      value: typeof value === 'number' ? value : 0,
    }));
    return {
      ...common,
      series: [
        spec.kind === 'funnel'
          ? { type: 'funnel', data, label: { color: theme.text } }
          : {
              type: 'pie',
              radius: spec.kind === 'donut' ? ['48%', '72%'] : '70%',
              data,
              label: { color: theme.text },
            },
      ],
    };
  }

  if (spec.kind === 'gauge') {
    const value = series[0]?.data.find((v): v is number => typeof v === 'number') ?? 0;
    const max = resolveNumber(spec.max, lookup) ?? Math.max(100, value);
    return {
      ...common,
      series: [
        {
          type: 'gauge',
          max,
          progress: { show: true },
          detail: { formatter: format, color: theme.text, fontSize: 18 },
          axisLabel: { color: theme.text, formatter: axisFormat },
          data: [{ value, name: series[0]?.name ?? '' }],
        },
      ],
    };
  }

  const horizontal = spec.kind === 'hbar';
  const categoryAxis = {
    type: spec.kind === 'scatter' ? 'value' : 'category',
    data: spec.kind === 'scatter' ? undefined : x.map((v) => String(v)),
    axisLabel: { color: theme.text },
    axisLine: { lineStyle: { color: theme.line } },
  };
  const valueAxis = {
    type: 'value',
    axisLabel: { color: theme.text, formatter: axisFormat },
    splitLine: { lineStyle: { color: theme.line } },
  };

  return {
    ...common,
    tooltip: {
      trigger: 'axis',
      valueFormatter: format,
      renderMode: 'richText',
    },
    grid: {
      left: 8,
      right: 16,
      top: spec.title ? 36 : 16,
      bottom: series.length > 1 ? 36 : 8,
      containLabel: true,
    },
    xAxis: horizontal ? valueAxis : categoryAxis,
    yAxis: horizontal ? categoryAxis : valueAxis,
    series: series.map((s) => ({
      name: s.name,
      type:
        spec.kind === 'area'
          ? 'line'
          : spec.kind === 'scatter'
            ? 'scatter'
            : spec.kind === 'line'
              ? 'line'
              : 'bar',
      data: spec.kind === 'scatter' ? s.data.map((v, i) => [x[i] ?? i, v]) : s.data,
      smooth: spec.kind === 'line' || spec.kind === 'area' ? true : undefined,
      areaStyle: spec.kind === 'area' ? { opacity: 0.18 } : undefined,
      stack: spec.kind === 'stacked-bar' ? 'total' : undefined,
      showSymbol: s.data.length <= 24,
    })),
  };
}

/** Whether a value is a chart-able number list (for expressions producing a series). */
export function isNumberList(value: Value | undefined): value is number[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'number');
}
