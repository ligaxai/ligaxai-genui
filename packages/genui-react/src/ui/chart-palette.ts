/**
 * The one chart palette.
 *
 * **There were four copies of this array** — `hooks/useChartConfig.ts`,
 * `control-plane/shared/echarts/control-plane-chart-theme.ts`, `chat/ChartRenderer.tsx` and
 * `chat/artifacts/lap/chart-echarts.tsx` — and three of them cited a design-guide section that
 * did not exist. They were written against v1 and never revisited, which is what four copies
 * always become.
 *
 * **Constants are the fallback, the `--lgx-chart-*` tokens are the source.** ECharts computes
 * colours itself and cannot resolve `var(--chart-1)`, so the chart renderer reads the tokens with
 * `getComputedStyle` at draw time (`readChartTheme` in `renderer/chart.tsx`) and uses these values
 * only for a token that is not set. A host restyles every chart by overriding the tokens
 * (REQ-2026-12-17 R3.2); `chart-palette.test.ts` keeps these mirrors equal to the token files.
 *
 * Reference: VOLT-DESIGN-SPEC §1.2 (charts) — series 1 is the primary hue; lime only joins on dark,
 * where it clears 3:1 as a mark. On light it would sit at 1.18:1 against white.
 */

/** Light mode. The first six are the `--chart-*` tokens verbatim; the last two extend for dense series. */
export const CHART_PALETTE_LIGHT = [
  '#316bfe', // blue — the primary / "good" series
  '#0d9488', // teal
  '#7c3aed', // violet
  '#d97706', // amber
  '#db2777', // magenta
  '#0891b2', // cyan
  '#dc2626', // red — only for a seventh series, never for "bad"
  '#536f00', // olive (lime-11) — beyond the six
] as const;

/** Dark mode. Same order, same meaning. */
export const CHART_PALETTE_DARK = [
  '#4980ff',
  '#2dd4bf',
  '#a78bfa',
  '#fbbf24',
  '#f472b6',
  '#baed3f',
  '#ff6b5b',
  '#94b7fe',
] as const;

/**
 * Everything around the data: axes, grid lines, tooltips, labels.
 *
 * These were raw Tailwind gray and slate in three of the four copies, which is why chart chrome
 * did not match the surrounding page in either mode. They are the semantic tokens now.
 */
export interface ChartChrome {
  /** Axis labels and legend text — `--muted-foreground`. */
  axisText: string;
  /** Axis lines — `--border`. */
  axisLine: string;
  /** Grid lines. `--border` at low opacity. */
  gridLine: string;
  /** Tooltip surface — `--popover`. */
  tooltipBg: string;
  /** Tooltip text — `--popover-foreground`. */
  tooltipText: string;
  /** Tooltip border — `--border`. */
  tooltipBorder: string;
}

const CHROME_LIGHT: ChartChrome = {
  axisText: '#5b6780', // --muted-foreground (--n-text-muted)
  axisLine: '#e2e8f3', // --border (--n-border)
  gridLine: 'rgba(226, 232, 243, 0.6)', // --border at 60%
  tooltipBg: '#ffffff', // --popover (--n-surface-1)
  tooltipText: '#0b1220', // --popover-foreground (--n-text)
  tooltipBorder: '#e2e8f3', // --border
};

const CHROME_DARK: ChartChrome = {
  axisText: '#8d8b84', // --muted-foreground
  axisLine: '#1c1c1b', // --border
  // --border-strong at 45%: the hairline border itself is invisible on a chart's near-black ground.
  gridLine: 'rgba(51, 50, 47, 0.45)',
  tooltipBg: '#0f0f0f', // --popover (--n-surface-2)
  tooltipText: '#f3f2ee', // --popover-foreground
  tooltipBorder: '#1c1c1b', // --border
};

/** The categorical series colours for a mode. */
export function chartPalette(isDark: boolean): readonly string[] {
  return isDark ? CHART_PALETTE_DARK : CHART_PALETTE_LIGHT;
}

/** The non-data colours for a mode. */
export function chartChrome(isDark: boolean): ChartChrome {
  return isDark ? CHROME_DARK : CHROME_LIGHT;
}

/**
 * The three-band health colours: 80–100 healthy, 50–79 warning, 0–49 critical.
 *
 * Healthy is the `--success` green (a true green, deliberately not the lime accent, so a
 * "healthy" gauge never competes with a call to action). Mirrors `--success` / `--warning` /
 * `--destructive` in the token files.
 */
export function healthBandColor(score: number, isDark: boolean): string {
  if (score >= 80) return isDark ? '#5fe08a' : '#22c55e';
  if (score >= 50) return isDark ? '#f1c96b' : '#f59e0b';
  return isDark ? '#ff6b5b' : '#dc2626';
}

/**
 * The heatmap ramp: low → mid → high, along the blue scale.
 *
 * Dark runs deep → brand → pale so the *high* end is the bright one; light runs pale → brand →
 * deep for the same reason. Getting that backwards makes a heatmap read inverted, which is the
 * one chart type where a reader cannot tell from the shape.
 */
export function heatmapGradient(isDark: boolean): [string, string, string] {
  return isDark
    ? ['#10275c', '#316bfe', '#94b7fe'] // blue-4 → blue-9 → blue-11 (dark scale)
    : ['#e9f0ff', '#316bfe', '#102864']; // blue-3 → blue-9 → blue-12 (light scale)
}
