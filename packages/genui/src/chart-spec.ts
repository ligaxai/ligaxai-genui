/**
 * A compact chart spec → an ECharts option, built by this code and never by the model.
 *
 * ECharts formatters may be functions or HTML strings and the library does not sanitize them
 * (its own security guide says so); a model-supplied option is a script and markup injection surface.
 * So a model writes only data and a handful of choices (`kind`, `x`, `series`, `fmt`), validated by
 * `chartSchema`, and every formatter here is ours. `x` and series `data` may be expressions inside a
 * surface — an amortization curve that follows a slider — resolved before the option is built.
 */

import { CHART_KINDS, TONES, chartSchema, seriesPerCategory, type ChartSpec } from './catalog';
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
  /**
   * Colours for reference bands, threshold lines and event markers, by tone. Optional so a host that
   * built a theme before these existed keeps working; a missing tone falls back to `DEFAULT_TONES`.
   */
  tones?: Partial<Record<(typeof TONES)[number], string>>;
}

/**
 * Fallback tone colours, ≥3:1 on white as a graphic mark. A host passes its own (the renderer reads
 * the `--lgx-chart-tone-*` tokens), so these only show in a bare `chartOption` call.
 */
export const DEFAULT_TONES: Record<(typeof TONES)[number], string> = {
  neutral: '#64748b',
  info: '#0284c7',
  success: '#16a34a',
  warning: '#d97706',
  danger: '#dc2626',
  brand: '#316bfe',
};

/** A tone or a `=` expression choosing one → a colour. */
function toneColour(raw: unknown, theme: ChartTheme, lookup: Lookup): string {
  let name = raw;
  if (typeof raw === 'string' && raw.startsWith('='))
    name = tryEvaluate(raw.slice(1), lookup).value;
  const tone = (TONES as readonly unknown[]).includes(name)
    ? (name as (typeof TONES)[number])
    : 'neutral';
  return theme.tones?.[tone] ?? DEFAULT_TONES[tone];
}

/**
 * A waterfall's steps → an invisible base and the visible bar of each step. The first value is the
 * starting bar, each number after it a change, and a `null` a total bar (the running total, from 0).
 * Rising and falling steps are separate series so each takes its own colour and legend word.
 */
export function waterfallBars(values: readonly (number | string | null)[]): {
  base: (number | null)[];
  up: (number | null)[];
  down: (number | null)[];
  total: (number | null)[];
  ends: number[];
} {
  const base: (number | null)[] = [];
  const up: (number | null)[] = [];
  const down: (number | null)[] = [];
  const total: (number | null)[] = [];
  const ends: number[] = [];
  let running = 0;
  values.forEach((raw, i) => {
    const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
    if (i === 0 || value === null) {
      if (i === 0 && value !== null) running = value;
      base.push(null);
      up.push(null);
      down.push(null);
      total.push(running);
    } else {
      const next = running + value;
      // Each step's bar sits on an invisible base at the lower end of the step. The base is negative
      // whenever the running total is, so the series stack with `stackStrategy: 'all'`: ECharts'
      // default ('samesign') would start a positive bar at zero instead of on a negative base.
      base.push(Math.min(running, next));
      up.push(value > 0 ? value : null);
      down.push(value < 0 ? -value : null);
      total.push(null);
      running = next;
    }
    ends.push(running);
  });
  return { base, up, down, total, ends };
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

  if (spec.kind === 'waterfall') {
    const steps = waterfallBars(series[0]?.data ?? []);
    const bar = (name: string, data: (number | null)[], color: string) => ({
      name,
      type: 'bar',
      stack: 'waterfall',
      stackStrategy: 'all',
      data,
      itemStyle: { color, borderRadius: 3 },
      barMaxWidth: 44,
    });
    return {
      ...common,
      legend: undefined,
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        // Only the step's own bar is named; the base is scaffolding.
        valueFormatter: format,
      },
      grid: { left: 8, right: 16, top: spec.title ? 36 : 16, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: x.map((v) => String(v)),
        axisLabel: { color: theme.text, interval: 0, hideOverlap: true },
        axisLine: { lineStyle: { color: theme.line } },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: theme.text, formatter: axisFormat },
        splitLine: { lineStyle: { color: theme.line } },
      },
      series: [
        {
          name: 'base',
          type: 'bar',
          stack: 'waterfall',
          stackStrategy: 'all',
          data: steps.base,
          itemStyle: { color: 'transparent' },
          emphasis: { disabled: true },
          tooltip: { show: false },
          silent: true,
        },
        {
          ...bar('Total', steps.total, theme.palette[0] ?? DEFAULT_TONES.brand),
          // Zones, limits and events sit on the Total series, as they sit on the first series of
          // an axis chart; markers pin at the highest running total.
          ...referenceOverlays(spec, theme, lookup, false, Math.max(0, ...steps.ends)),
        },
        bar('Increase', steps.up, toneColour('success', theme, lookup)),
        bar('Decrease', steps.down, toneColour('danger', theme, lookup)),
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

  const top = Math.max(
    0,
    ...series.flatMap((s) => s.data.filter((v): v is number => typeof v === 'number')),
  );
  const overlays = referenceOverlays(spec, theme, lookup, horizontal, top);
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
    series: series.map((s, i) => ({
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
      // Bands, lines and markers ride on the first series (ECharts draws them per series).
      ...(i === 0 ? overlays : {}),
    })),
  };
}

/**
 * `bands`, `lines` and `marks` as ECharts mark areas, lines and points. Values may be expressions, so
 * a threshold can follow a slider. On a horizontal bar chart the value axis is x, so bands and `y`
 * lines turn with it. Labels are ours (plain text, no formatter strings from the model).
 */
function referenceOverlays(
  spec: ChartSpec,
  theme: ChartTheme,
  lookup: Lookup,
  horizontal: boolean,
  top: number,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const valueKey = horizontal ? 'xAxis' : 'yAxis';
  const categoryKey = horizontal ? 'yAxis' : 'xAxis';
  const bands = (spec.bands ?? []).flatMap((band) => {
    const from = resolveNumber(band.from, lookup);
    const to = resolveNumber(band.to, lookup);
    if (from === undefined || to === undefined) return [];
    const colour = toneColour(band.tone ?? 'neutral', theme, lookup);
    return [
      [
        {
          [valueKey]: Math.min(from, to),
          name: band.label ?? '',
          itemStyle: { color: colour, opacity: 0.1 },
          label: {
            show: !!band.label,
            position: horizontal ? 'insideTop' : 'insideRight',
            color: colour,
            fontSize: 11,
            fontWeight: 600,
          },
        },
        { [valueKey]: Math.max(from, to) },
      ],
    ];
  });
  if (bands.length) out.markArea = { silent: true, data: bands };

  const lines = (spec.lines ?? []).flatMap((line) => {
    const colour = toneColour(line.tone ?? 'danger', theme, lookup);
    const style = {
      lineStyle: { color: colour, type: 'dashed', width: 1.5 },
      label: { show: !!line.label, formatter: line.label ?? '', color: colour, fontSize: 11 },
    };
    const y = resolveNumber(line.y, lookup);
    if (y !== undefined) return [{ [valueKey]: y, ...style }];
    if (line.x !== undefined) return [{ [categoryKey]: String(line.x), ...style }];
    return [];
  });
  if (lines.length) out.markLine = { silent: true, symbol: 'none', data: lines };

  const marks = (spec.marks ?? []).map((mark) => {
    const colour = toneColour(mark.tone ?? 'warning', theme, lookup);
    return {
      // A pin at the top of the plot for that category, so it never hides a data point.
      coord: horizontal ? [top, String(mark.x)] : [String(mark.x), top],
      value: mark.label,
      itemStyle: { color: colour },
      label: { formatter: mark.label.slice(0, 24), color: '#fff', fontSize: 10 },
    };
  });
  if (marks.length) out.markPoint = { symbol: 'pin', symbolSize: 34, data: marks };
  return out;
}

/** Whether a value is a chart-able number list (for expressions producing a series). */
export function isNumberList(value: Value | undefined): value is number[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'number');
}
