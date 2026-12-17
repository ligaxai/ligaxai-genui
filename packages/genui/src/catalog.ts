/**
 * Catalogues: the component lists a surface may use, and the one everything else is derived from.
 *
 * A catalogue is a value, not a global. The parser validates a model's lines against the catalogue it
 * is given; the renderer must draw every type in it; the model's instructions are generated from each
 * entry's `summary` and `sig`; and the A2UI catalogue JSON is exported from the same entries, so the
 * prompt, the validator, the renderer and the wire can never drift apart. `LIGAX_CATALOG` (the 32 chat
 * types below) is the default; a host extends it (`extendCatalog`) or brings its own (`defineCatalog`).
 *
 * Moved from ligax-enterprise `src/lib/genui/catalog.ts` (2026-12-09). The 16 page-only types of the
 * LigaX platform (verdict, walkthrough, decisions, …) stay there as its own catalogue, registered through
 * the same API — the custom-catalogue path, proven on our own product.
 *
 * **Value conventions** (SPEC §2.2): a string starting with `=` is an expression; text props may hold
 * `{{expression}}` templates; `bind` names the state key an input reads and writes.
 */

import { z } from 'zod';

import { isFormatName } from './format';

/** `custom` holds an app's own components (`defineCatalog`). */
export type Category = 'layout' | 'content' | 'data' | 'input' | 'action' | 'custom';

const expr = z.string().regex(/^=/, 'an expression starts with "="');
/** A number, or an expression that yields one. */
const num = z.union([z.number(), expr]);
/** Any scalar, or an expression. */
const val = z.union([z.number(), z.boolean(), z.string()]);
const text = z.string().max(4000);
const label = z.string().max(200);

/** A value in a step's inputs, outputs or key-values: scalars only; anything else becomes text. */
const kvValue = z.preprocess(
  (v) =>
    typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
      ? v
      : JSON.stringify(v),
  z.union([z.string().max(2000), z.number(), z.boolean()]),
);
/**
 * Key-values as an object (`{"Score":590}`) — or as the list the `kv` component takes
 * (`[{"label":"Score","value":590}]`, also `key`/`name` and `[key, value]` pairs), which LigaX Pro
 * wrote for a simulator's step details on dev (2026-11-16). One reading either way.
 */
const kvRecord = z.preprocess(
  (v) => {
    if (!Array.isArray(v)) return v;
    const out: Record<string, unknown> = {};
    for (const item of v) {
      if (Array.isArray(item) && item.length === 2 && typeof item[0] === 'string')
        out[item[0]] = item[1];
      else if (item && typeof item === 'object') {
        const row = item as Record<string, unknown>;
        const key = row.label ?? row.key ?? row.name;
        if (typeof key === 'string') out[key] = row.value;
        else return v;
      } else return v;
    }
    return out;
  },
  z.record(z.string(), kvValue),
);
const textList = z.preprocess(
  (v) =>
    typeof v === 'string'
      ? [v]
      : Array.isArray(v)
        ? v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
        : v,
  z.array(z.string().max(1000)).max(50),
);
/** A finite number brought into [min, max] and rounded; anything else is left for the schema to refuse. */
const clampTo = (min: number, max: number) => (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : v;

/**
 * A step's input or output: named values, or a line of text. A plain list of names —
 * `["SSN","Employment info","Property address"]` (GLM 5, live on dev, 2026-11-16) — is that line,
 * joined; it lost the whole simulator before.
 */
const flowIo = z.preprocess(
  (v) =>
    Array.isArray(v) &&
    v.length > 0 &&
    v.every((item) => typeof item === 'string' || typeof item === 'number')
      ? v.join(', ')
      : v,
  z.union([kvRecord, z.string().max(4000)]),
);

/** What a simulator step shows when it is clicked (`flow`'s `d`). */
const flowDetail = z.object({
  text: z.string().max(4000).optional(),
  in: flowIo.optional(),
  out: flowIo.optional(),
  kv: kvRecord.optional(),
  ev: textList.optional(),
  log: textList.optional(),
  n: z.number().int().min(0).max(1_000_000).optional(),
  // A duration out of range is brought into it, not refused: one step written as 85 ms lost Gemini
  // 3.8 Flash's whole simulator (live on dev, 2026-11-16).
  ms: z.preprocess(clampTo(100, 20_000), z.number().int().min(100).max(20_000)).optional(),
  // `true`, or an expression over the view's values (`"=score < minScore"`, LigaX Pro on dev).
  fail: z.union([z.boolean(), z.string().max(500)]).optional(),
});

/**
 * A route through the diagram written as one string (`"A → B → C → E"`, Claude Haiku 4.5 on dev,
 * 2026-11-16) means: at each step, go on to the next. Read as `{A:"B", B:"C", C:"E"}`; the run uses
 * only the entries for decisions, which match a branch by its target's id.
 */
function routeToPath(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  const ids = v
    .split(/\s*(?:→|->|=>|>|,|\|)\s*/)
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.length < 2) return v;
  const out: Record<string, string> = {};
  for (let i = 0; i + 1 < ids.length; i++) out[ids[i]] = ids[i + 1];
  return out;
}

/** A decision's chosen branch, written as text, a number or a boolean — or a whole route. */
const flowPath = z.preprocess(
  routeToPath,
  z.record(
    z.string(),
    z.preprocess((v) => (typeof v === 'number' || typeof v === 'boolean' ? String(v) : v), label),
  ),
);

/**
 * One scenario of a simulator (`flow`'s `cases`): the same diagram run for a different applicant,
 * ticket or order. Like a Signavio simulation scenario or n8n's pinned test data, it changes the data
 * and the branches, never the process: `path` picks its decisions, `d` its steps' findings (merged
 * over the shared `d`), `note` says in a line what makes it different.
 */
const flowCase = z.object({
  name: label,
  note: z.string().max(300).optional(),
  path: flowPath.optional(),
  d: z.record(z.string(), flowDetail).optional(),
  /**
   * The value a bound select or segmented control uses for this case, when it is not the name. Set by
   * the parser when it links a flow to the model's own scenario switch; never needed in a prompt.
   */
  value: z.string().max(200).optional(),
});

/**
 * Text a model sometimes writes as an object (`{"text":"All checks pass","tone":"success"}`,
 * Kimi K2.5 on dev, 2026-11-15): its `text`/`label` is the text. Anything else is left to fail.
 */
const textOf = (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? ((value as { text?: unknown; label?: unknown }).text ??
      (value as { label?: unknown }).label ??
      value)
    : value;
const id = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/, 'ids are letters, digits, - and _ (≤48)');
const ids = z.array(id).max(200);
/** A decision model's ids are formula identifiers (`net_monthly_pay`). */
const dmId = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,40}$/);
const stateKey = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,39}$/, 'state keys are identifiers (≤40)');
/**
 * Cosmetic props degrade; they never invalidate a component. Models use their own words for a format
 * or a tone ("currency", "percent", "error", "positive") — a stat or a button row should not vanish
 * over a style word (live on dev, 2026-11-15: Gemini's `"variant":"neutral"` dropped a whole workbench
 * row). Known synonyms map to the catalog's names; anything else becomes the default.
 */
const FORMAT_ALIASES: Record<string, string> = {
  percent: 'pct',
  percentage: 'pct',
  '%': 'pct',
  number: 'num',
  decimal: 'num',
  integer: 'int',
  dollars: 'usd',
  dollar: 'usd',
  $: 'usd',
  rupees: 'inr',
  rupee: 'inr',
  '₹': 'inr',
  euro: 'eur',
  euros: 'eur',
  pounds: 'gbp',
  short: 'compact',
};
function normaliseFormat(raw: unknown): unknown {
  if (typeof raw !== 'string') return undefined;
  const key = raw.trim().toLowerCase();
  if (isFormatName(key)) return key;
  if (FORMAT_ALIASES[key]) return FORMAT_ALIASES[key];
  if (/^cur(rency)?:[a-z]{3}$/i.test(key)) return `cur:${key.slice(-3).toUpperCase()}`;
  return undefined;
}
const fmt = z.preprocess(
  normaliseFormat,
  z.string().refine(isFormatName, 'unknown format').optional(),
);
export const TONES = ['neutral', 'info', 'success', 'warning', 'danger', 'brand'] as const;
/** A tone, or an expression choosing one (`"=foir > maxFoir ? 'danger' : 'success'"`). */
const TONE_ALIASES: Record<string, (typeof TONES)[number]> = {
  error: 'danger',
  critical: 'danger',
  negative: 'danger',
  bad: 'danger',
  red: 'danger',
  destructive: 'danger',
  positive: 'success',
  good: 'success',
  ok: 'success',
  green: 'success',
  caution: 'warning',
  amber: 'warning',
  yellow: 'warning',
  orange: 'warning',
  primary: 'brand',
  accent: 'brand',
  blue: 'brand',
  muted: 'neutral',
  default: 'neutral',
  gray: 'neutral',
  grey: 'neutral',
  secondary: 'neutral',
};
function normaliseTone(raw: unknown): unknown {
  if (typeof raw !== 'string' || raw.startsWith('=')) return raw;
  const key = raw.trim().toLowerCase();
  return (TONES as readonly string[]).includes(key) ? key : (TONE_ALIASES[key] ?? 'neutral');
}
const tone = z.preprocess(normaliseTone, z.union([z.enum(TONES), expr]));
const option = z.union([
  z.string().max(200),
  z.object({ label, value: z.union([z.string(), z.number()]) }),
]);

export const ACTION_KINDS = [
  'ask',
  'set',
  'reset',
  'undo',
  'run',
  'copy',
  'link',
  'expand',
  // Switch a `tabs` to one of its tabs, or scroll a part of the surface into view (REQ-2026-11-25-D, D2.3).
  'goto',
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

/** A button's style in the model's words → the catalog's, with a danger style carried as a tone. */
function normaliseAction(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const action = { ...(raw as Record<string, unknown>) };
  if (typeof action.variant === 'string') {
    const v = action.variant.trim().toLowerCase();
    if (['danger', 'destructive', 'delete', 'warning', 'negative'].includes(v)) {
      action.variant = 'secondary';
      action.tone = 'danger';
    } else if (['primary', 'default', 'main', 'accent', 'solid', 'filled', 'cta'].includes(v))
      action.variant = 'primary';
    else if (['ghost', 'link', 'text', 'subtle', 'plain', 'tertiary', 'minimal'].includes(v))
      action.variant = 'ghost';
    else action.variant = 'secondary';
  }
  if (action.tone !== undefined && action.tone !== 'danger') delete action.tone;
  return action;
}

export const actionSchema = z.preprocess(
  normaliseAction,
  z.object({
    label,
    do: z.enum(ACTION_KINDS),
    prompt: text.optional(),
    include: z.union([z.array(stateKey).max(40), z.literal('all')]).optional(),
    set: z.record(stateKey, val).optional(),
    target: id.optional(),
    /** For `goto` on a `tabs`: which tab, counting from 0. On a `stepcards`: which step's example to open. */
    tab: z.number().int().min(0).max(11).optional(),
    text: text.optional(),
    href: z
      .string()
      .max(2000)
      .regex(/^https:\/\//i, 'links must be https')
      .optional(),
    variant: z.enum(['primary', 'secondary', 'ghost']).optional(),
    tone: z.enum(['danger']).optional(),
    /**
     * An `ask`'s event name for the agent (A2UI `action.event.name`; default `ask`), and extra named
     * values it carries (literals or formulas) beside `include`. Set when a surface arrives as A2UI;
     * not taught to models, which only need `include`.
     */
    event: z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/)
      .optional(),
    context: z.record(stateKey, val).optional(),
    // `true` asks the default question (GLM 5 on dev wrote it so); `false` asks nothing.
    confirm: z.preprocess(
      (value) => (value === true ? 'Continue?' : value === false ? undefined : value),
      label.optional(),
    ),
  }),
);
export type ActionSpec = z.infer<typeof actionSchema>;

export const CHART_KINDS = [
  'line',
  'area',
  'bar',
  'stacked-bar',
  'hbar',
  'pie',
  'donut',
  'scatter',
  'funnel',
  'gauge',
  // A running total built from steps (an OEE loss waterfall, a budget bridge): the first value is the
  // starting bar, each next value a change, and a `null` draws the running total there.
  'waterfall',
] as const;

/**
 * One series per category, each holding a single value — `[{"name":"EMEA","data":120},
 * {"name":"APAC","data":85}]` for a donut (Kimi K2.5, live on dev, 2026-11-16) — is one series over
 * those categories: `x` the names, `data` the values. Only when every series is a single value and
 * the chart has no `x` of its own, so a real multi-series chart is never reshaped.
 */
export function seriesPerCategory(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const spec = v as Record<string, unknown>;
  const series = spec.series;
  if (spec.x !== undefined || !Array.isArray(series) || series.length < 2) return v;
  const single = series.every(
    (s) =>
      s &&
      typeof s === 'object' &&
      typeof (s as { name?: unknown }).name === 'string' &&
      (typeof (s as { data?: unknown }).data === 'number' ||
        (Array.isArray((s as { data?: unknown }).data) &&
          (s as { data: unknown[] }).data.length === 1 &&
          typeof (s as { data: unknown[] }).data[0] === 'number')),
  );
  if (!single) return v;
  const rows = series as { name: string; data: number | number[] }[];
  return {
    ...spec,
    x: rows.map((r) => r.name),
    series: [{ data: rows.map((r) => (Array.isArray(r.data) ? r.data[0] : r.data)) }],
  };
}

export const chartSchema = z.object({
  kind: z.enum(CHART_KINDS),
  title: label.optional(),
  x: z.union([z.array(z.union([z.string(), z.number()])).max(2000), expr]).optional(),
  series: z
    .array(
      z.object({
        name: label.optional(),
        data: z.union([z.array(z.union([z.number(), expr, z.null()])).max(2000), expr]),
      }),
    )
    .min(1)
    .max(12),
  fmt: fmt.optional(),
  /** Gauge: the scale's maximum. */
  max: num.optional(),
  h: z.number().min(120).max(800).optional(),
  /**
   * Reference bands on the value axis — severity zones (ISO vibration zones A–D, a target range).
   * Tinted areas with a label, drawn behind the data, never extra series: a reader sees the zone a
   * value sits in without a second legend entry (REQ-2026-12-17 R3.2).
   */
  bands: z
    .array(z.object({ from: num, to: num, label: label.optional(), tone: tone.optional() }))
    .max(8)
    .optional(),
  /** Threshold lines: `y` across the chart (an alarm limit) or `x` down it (a planned stop). */
  lines: z
    .array(
      z.object({
        y: num.optional(),
        x: z.union([z.string().max(60), z.number()]).optional(),
        label: label.optional(),
        tone: tone.optional(),
      }),
    )
    .max(8)
    .optional(),
  /** Event markers at an `x` (a skipped service, a collision): a pin with a short label. */
  marks: z
    .array(
      z.object({
        x: z.union([z.string().max(60), z.number()]),
        label: label,
        tone: tone.optional(),
      }),
    )
    .max(20)
    .optional(),
});
export type ChartSpec = z.infer<typeof chartSchema>;

export interface CatalogEntry {
  type: string;
  category: Category;
  /** One line for the model: what it is for. */
  summary: string;
  /** Compact signature for the model: props, `?` marks optional. Checked against `props` by a test. */
  sig: string;
  props: z.ZodObject<z.ZodRawShape>;
  /** Where children come from: `c` (a list of ids) or `tabs` (`tabs[].c`). */
  container?: 'c' | 'tabs';
  /** Reads and writes `bind`. */
  input?: boolean;
  /** Other names models use for it. */
  aliases?: string[];
  /**
   * Drawn when a server-compiled view uses it, but **not offered to chat models**: it is left out of
   * the always-on guidance and the `interactive-answers` skill until it has been evaluated with them
   * (PLAN-2026-11-17-runtime-intelligence — Runtime intelligence's decision components).
   */
  surfaceOnly?: true;
  /**
   * The component's name on the A2UI wire (PascalCase, like the basic catalogue's `Text` and `Row`).
   * Defaults to the type with its first letter upper-cased.
   */
  component?: string;
  /**
   * An app component's declared actions (name → meaning): the only events its renderer may send.
   * Taught to the model so it knows what can come back.
   */
  actions?: Readonly<Record<string, string>>;
  /**
   * An app component's value rule per prop (`risk` → `one of: low, medium, high`), read from its schema
   * by `defineCatalog`. Sent to models in the catalogue JSON and the app-components notes; LigaX's own
   * entries carry theirs in `sig` instead.
   */
  propRules?: Readonly<Record<string, string>>;
}

const entries: CatalogEntry[] = [
  // ── layout
  {
    type: 'stack',
    category: 'layout',
    summary: 'Children one after another (dir "row" lays them side by side).',
    sig: 'c dir?:row|col gap?:sm|md|lg',
    props: z.object({
      c: ids,
      dir: z.enum(['row', 'col']).optional(),
      gap: z.enum(['sm', 'md', 'lg']).optional(),
    }),
    container: 'c',
    aliases: ['column', 'vstack', 'row', 'hstack', 'container'],
  },
  {
    type: 'grid',
    category: 'layout',
    summary: 'Children in columns that collapse to one on narrow screens.',
    sig: 'c cols?:1-4',
    props: z.object({
      c: ids,
      cols: z.number().int().min(1).max(4).optional(),
    }),
    container: 'c',
    aliases: ['columns'],
  },
  {
    type: 'card',
    category: 'layout',
    summary: 'A framed group with an optional title.',
    sig: 'c? title? subtitle? tone?',
    props: z.object({
      c: ids.optional(),
      title: label.optional(),
      subtitle: label.optional(),
      tone: tone.optional(),
    }),
    container: 'c',
    aliases: ['panel', 'box'],
  },
  {
    type: 'section',
    category: 'layout',
    summary: 'A titled region without a frame.',
    sig: 'c title? subtitle?',
    props: z.object({
      c: ids,
      title: label.optional(),
      subtitle: label.optional(),
    }),
    container: 'c',
  },
  {
    type: 'tabs',
    category: 'layout',
    summary: 'Tabbed views; each tab lists its children.',
    sig: 'tabs:[{label,c}]',
    props: z.object({
      tabs: z
        .array(z.object({ label, c: ids }))
        .min(1)
        .max(8),
    }),
    container: 'tabs',
  },
  {
    type: 'collapsible',
    category: 'layout',
    summary: 'A section a person can open and close.',
    sig: 'title c open?:bool',
    props: z.object({ title: label, c: ids, open: z.boolean().optional() }),
    container: 'c',
    aliases: ['accordion', 'details'],
  },
  {
    type: 'divider',
    category: 'layout',
    summary: 'A horizontal rule.',
    sig: '',
    props: z.object({}),
    aliases: ['separator', 'hr'],
  },

  // ── content
  {
    type: 'md',
    category: 'content',
    summary: 'Markdown text; {{expr}} templates allowed.',
    sig: 'text',
    props: z.object({ text }),
    aliases: ['markdown', 'paragraph', 'p'],
  },
  {
    type: 'heading',
    category: 'content',
    summary: 'A heading.',
    sig: 'text level?:2|3|4 sub?',
    props: z.object({
      text: label,
      level: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(),
      sub: label.optional(),
    }),
    aliases: ['title', 'h2', 'h3'],
  },
  {
    type: 'callout',
    category: 'content',
    summary: 'A highlighted note: info, success, warning or danger.',
    sig: 'text title? tone?',
    props: z.object({ text, title: label.optional(), tone: tone.optional() }),
    aliases: ['alert', 'note', 'banner'],
  },
  {
    type: 'badge',
    category: 'content',
    summary: 'A small status label.',
    sig: 'text tone?',
    props: z.object({ text: label, tone: tone.optional() }),
    aliases: ['tag', 'chip', 'pill'],
  },
  {
    type: 'kv',
    category: 'content',
    summary: 'Label–value rows (an application summary, a record).',
    sig: 'items:[{label,value,fmt?}] title?',
    props: z.object({
      items: z.array(z.object({ label, value: val, fmt: fmt.optional() })).max(60),
      title: label.optional(),
    }),
    aliases: ['keyvalue', 'details-list', 'properties'],
  },
  {
    type: 'stat',
    category: 'content',
    summary: 'One headline number with a label.',
    sig: 'label value fmt? sub? tone?',
    props: z.object({
      label,
      value: val,
      fmt: fmt.optional(),
      sub: label.optional(),
      tone: tone.optional(),
    }),
    aliases: ['metric', 'kpi', 'number-card'],
  },
  {
    type: 'stats',
    category: 'content',
    summary: 'A row of headline numbers.',
    sig: 'items:[{label,value,fmt?,sub?,tone?}]',
    props: z.object({
      items: z
        .array(
          z.object({
            label,
            value: val,
            fmt: fmt.optional(),
            sub: label.optional(),
            tone: tone.optional(),
          }),
        )
        .min(1)
        .max(8),
    }),
    aliases: ['kpis', 'metrics', 'stat-row'],
  },
  {
    type: 'progress',
    category: 'content',
    summary: 'A bar showing a value against a maximum, with an optional limit marker.',
    sig: 'value max? limit? label? fmt? tone?',
    props: z.object({
      value: num,
      max: num.optional(),
      limit: num.optional(),
      label: label.optional(),
      fmt: fmt.optional(),
      tone: tone.optional(),
    }),
    aliases: ['meter', 'gauge-bar'],
  },

  // ── data
  {
    type: 'table',
    category: 'data',
    summary: 'Rows and columns; sortable and filterable.',
    sig: 'cols:[{key,label,fmt?,align?}] rows:[{key:value}] title? sortable? filter? rowKey? select?:one|many bind? rowActions?:[{label,do,prompt?}]',
    props: z.object({
      cols: z
        .array(
          z.object({
            key: z.string().max(60),
            label,
            fmt: fmt.optional(),
            align: z.enum(['left', 'right', 'center']).optional(),
          }),
        )
        .min(1)
        .max(20),
      rows: z.array(z.record(z.string(), val)).max(500),
      title: label.optional(),
      sortable: z.boolean().optional(),
      filter: z.boolean().optional(),
      /**
       * Which column identifies a row (`id`). Selection and row actions use it, so a sorted or
       * filtered table still reports the right row. Default: the first column.
       */
      rowKey: z.string().max(60).optional(),
      /** Let the person pick rows: `one` or `many`. The picked row keys go to `bind` as a list. */
      select: z.enum(['one', 'many']).optional(),
      bind: stateKey.optional(),
      /**
       * Buttons on every row (REQ-2026-12-17 R3.7): an `ask` sends that row's values with the
       * question; a `goto` opens a tab or part of the view. At most three, so a row stays one line.
       */
      rowActions: z.array(actionSchema).max(3).optional(),
    }),
    aliases: ['datatable', 'grid-table'],
  },
  {
    type: 'chart',
    category: 'data',
    summary: `A chart: ${CHART_KINDS.join(', ')}. x and data may be expressions.`,
    sig: 'kind x? series:[{name?,data}] title? fmt? max? h? bands?:[{from,to,label?}] lines?:[{y?,x?,label?}] marks?:[{x,label}]',
    props: chartSchema,
    aliases: ['graph', 'plot'],
  },
  {
    type: 'timeline',
    category: 'data',
    summary: 'Dated or ordered events.',
    sig: 'items:[{title,time?,text?,tone?}]',
    props: z.object({
      items: z
        .array(
          z.object({
            title: label,
            time: label.optional(),
            text: text.optional(),
            tone: tone.optional(),
          }),
        )
        .max(60),
    }),
  },
  {
    type: 'steps',
    category: 'data',
    summary:
      'A process or multi-agent workflow. A "run" action plays it step by step; each step can name an agent and an outcome. With source "run" the steps follow the helper agents you delegate to in this turn, live.',
    sig: 'steps:[{title,text?,agent?,out?,tone?,in?,kv?,ev?,log?,par?,ms?}] title? delay?:ms source?:spec|run',
    props: z.object({
      steps: z
        .array(
          z.object({
            title: label,
            text: text.optional(),
            agent: label.optional(),
            out: text.optional(),
            tone: tone.optional(),
            // Details a person can open on the step, as in the simulator's inspector.
            in: z.union([kvRecord, z.string().max(4000)]).optional(),
            kv: kvRecord.optional(),
            ev: textList.optional(),
            log: textList.optional(),
            // Consecutive steps with the same `par` run at the same time.
            par: z.preprocess((v) => (typeof v === 'number' ? String(v) : v), label.optional()),
            ms: z.number().int().min(100).max(20_000).optional(),
          }),
        )
        .min(1)
        .max(30),
      title: label.optional(),
      delay: z.number().int().min(150).max(5000).optional(),
      // `run`: the steps follow this turn's real helper agents (by `agent` name, else in order) instead
      // of a played simulation — their state and results come from the run (`run-activity.ts`).
      source: z.enum(['spec', 'run']).optional(),
    }),
    aliases: ['workflow', 'stepper', 'process', 'pipeline'],
  },
  {
    type: 'checklist',
    category: 'data',
    summary:
      'Rules shown when their condition holds (policy checks, issues); "pass" shows when none do.',
    sig: 'items:[{text,when?,tone?}] title? pass?',
    props: z.object({
      items: z
        .array(
          z.object({
            text: label,
            when: z.string().max(500).optional(),
            tone: tone.optional(),
          }),
        )
        .max(40),
      title: label.optional(),
      pass: z.preprocess(textOf, label.optional()),
    }),
    aliases: ['checks', 'rules', 'issues'],
  },
  {
    type: 'compare',
    category: 'data',
    summary: 'Options side by side.',
    sig: 'cols:[{title,badge?,tone?,items:[{label,value,fmt?}]}]',
    props: z.object({
      cols: z
        .array(
          z.object({
            title: label,
            badge: label.optional(),
            tone: tone.optional(),
            items: z.array(z.object({ label, value: val, fmt: fmt.optional() })).max(30),
          }),
        )
        .min(2)
        .max(4),
    }),
    aliases: ['comparison', 'versus'],
  },
  {
    // The workflow simulator (PLAN-2026-11-16-genui-diagrams-simulator): a Mermaid flowchart the
    // person can run — each card lights up in turn, data travels along the edges, parallel branches
    // run together, and every card opens its details. A plain diagram needs no `d`, `path` or `run`;
    // `diagram` and `mermaid` are kept as names for it, so earlier views still draw.
    type: 'flow',
    category: 'data',
    summary:
      'A diagram the person can run like a workflow: src is a Mermaid flowchart; d gives each step its details (text, in, out, kv, ev, log, n items, ms, fail); path picks a decision\'s branch; cases are scenarios the person switches between in a dropdown (each its own path and d); run:"auto" plays once by itself.',
    sig: 'src d?:{node:{text?,in?,out?,kv?:{label:value},ev?,log?,n?,ms?,fail?}} path?:{node:branch} cases?:[{name,note?,path?,d?}] bind? run?:manual|auto delay?:ms title?',
    props: z.object({
      src: z.string().max(20_000),
      d: z.record(z.string(), flowDetail).optional(),
      path: flowPath.optional(),
      cases: z.array(flowCase).min(1).max(8).optional(),
      // The chosen case's name, kept in this view value so the rest of the view can follow it.
      bind: stateKey.optional(),
      run: z.preprocess(
        (v) => (v === true ? 'auto' : v === false ? 'manual' : v),
        z.enum(['manual', 'auto']).optional(),
      ),
      delay: z.preprocess(clampTo(150, 5000), z.number().int().min(150).max(5000)).optional(),
      title: label.optional(),
    }),
    aliases: ['diagram', 'mermaid', 'simulator', 'simulation', 'flowchart', 'canvas'],
  },

  // ── input
  {
    type: 'slider',
    category: 'input',
    summary: 'A number dragged within a range (paired with an exact-entry field).',
    // `min`/`max` are asked for in the signature but not required: a slider the model forgot to bound
    // still works (0 to twice its value, `sliderRange`) rather than vanishing from the view.
    sig: 'bind label min max step? fmt?',
    props: z.object({
      bind: stateKey,
      label,
      min: z.number().optional(),
      max: z.number().optional(),
      step: z.number().positive().optional(),
      fmt: fmt.optional(),
    }),
    input: true,
    aliases: ['range'],
  },
  {
    type: 'number',
    category: 'input',
    summary: 'A number typed exactly.',
    sig: 'bind label min? max? step? fmt?',
    props: z.object({
      bind: stateKey,
      label,
      min: z.number().optional(),
      max: z.number().optional(),
      step: z.number().positive().optional(),
      fmt: fmt.optional(),
    }),
    input: true,
    aliases: ['numeric', 'number-input'],
  },
  {
    type: 'text',
    category: 'input',
    summary: 'A short or multi-line text field.',
    sig: 'bind label placeholder? multiline?',
    props: z.object({
      bind: stateKey,
      label,
      placeholder: label.optional(),
      multiline: z.boolean().optional(),
    }),
    input: true,
    aliases: ['input', 'textarea', 'textfield'],
  },
  {
    type: 'select',
    category: 'input',
    summary: 'One choice from a list.',
    sig: 'bind label options',
    props: z.object({
      bind: stateKey,
      label,
      options: z.array(option).min(1).max(100),
    }),
    input: true,
    aliases: ['dropdown'],
  },
  {
    type: 'segmented',
    category: 'input',
    summary: 'One choice from 2–6 visible options.',
    sig: 'bind label? options',
    props: z.object({
      bind: stateKey,
      label: label.optional(),
      options: z.array(option).min(2).max(6),
    }),
    input: true,
    aliases: ['radio', 'radios', 'choice', 'toggle-group'],
  },
  {
    type: 'toggle',
    category: 'input',
    summary: 'An on/off switch.',
    sig: 'bind label',
    props: z.object({ bind: stateKey, label }),
    input: true,
    aliases: ['switch'],
  },
  {
    type: 'checkbox',
    category: 'input',
    summary: 'A tick box.',
    sig: 'bind label',
    props: z.object({ bind: stateKey, label }),
    input: true,
  },
  {
    type: 'date',
    category: 'input',
    summary: 'A date.',
    sig: 'bind label',
    props: z.object({ bind: stateKey, label }),
    input: true,
    aliases: ['datepicker'],
  },
  {
    type: 'presets',
    category: 'input',
    summary: 'Named scenarios that set several values at once.',
    sig: 'options:[{label,note?,set:{key:value}}] label?',
    props: z.object({
      options: z
        .array(
          z.object({
            label,
            note: label.optional(),
            set: z.record(stateKey, val),
          }),
        )
        .min(1)
        .max(12),
      label: label.optional(),
    }),
    aliases: ['scenarios', 'scenario'],
  },

  // ── action
  {
    type: 'actions',
    category: 'action',
    summary: `Buttons. do: ${ACTION_KINDS.join(' | ')}.`,
    sig: 'items:[{label,do,prompt?,include?,set?,target?,tab?,text?,href?,variant?,confirm?}]',
    props: z.object({
      items: z.array(actionSchema).min(1).max(6),
      align: z.enum(['start', 'end']).optional(),
    }),
    aliases: ['buttons', 'button', 'button-group', 'workbench'],
  },
];

/** A catalogue: entries by type, the names models also use, and its A2UI identity. */
export interface Catalog {
  /** The A2UI `catalogId` (the spec's domain-prefix form, e.g. `ligax.ai:genui/ligax/v1`). */
  readonly id: string;
  readonly title?: string;
  /** Extra guidance for the model, sent with this catalogue's signatures. */
  readonly instructions?: string;
  /**
   * Written by someone the platform does not trust (an API caller's inline catalogue): the guidance
   * fences its names and descriptions as data.
   */
  readonly untrusted?: boolean;
  readonly entries: ReadonlyMap<string, CatalogEntry>;
  readonly types: readonly string[];
  /** The type a model's `t` names, by type, alias or A2UI component name; `undefined` when it names nothing. */
  resolve(t: string): string | undefined;
  get(type: string): CatalogEntry | undefined;
}

/** The A2UI component name of an entry. */
export function componentName(entry: CatalogEntry): string {
  return entry.component ?? entry.type.charAt(0).toUpperCase() + entry.type.slice(1);
}

/**
 * A catalogue from entries. A later entry with the same type replaces an earlier one, so a host can
 * restyle or tighten one of ours without forking the rest; an alias never shadows a real type.
 */
export function createCatalog(
  id: string,
  list: readonly CatalogEntry[],
  meta: { title?: string; instructions?: string; untrusted?: boolean } = {},
): Catalog {
  const byType = new Map<string, CatalogEntry>();
  for (const entry of list) byType.set(entry.type, entry);
  const names = new Map<string, string>();
  for (const entry of byType.values()) {
    names.set(componentName(entry).toLowerCase(), entry.type);
    for (const alias of entry.aliases ?? []) names.set(alias.toLowerCase(), entry.type);
  }
  const types = [...byType.keys()];
  return {
    id,
    ...(meta.title !== undefined ? { title: meta.title } : {}),
    ...(meta.instructions !== undefined ? { instructions: meta.instructions } : {}),
    ...(meta.untrusted ? { untrusted: true } : {}),
    entries: byType,
    types,
    resolve(t: string) {
      const lower = t.toLowerCase();
      if (byType.has(lower)) return lower;
      return names.get(lower);
    },
    get: (type: string) => byType.get(type),
  };
}

/** `base` with more entries (or replacements), under a new catalogue id. */
export function extendCatalog(
  base: Catalog,
  id: string,
  list: readonly CatalogEntry[],
  meta: { title?: string; instructions?: string; untrusted?: boolean } = {},
): Catalog {
  return createCatalog(id, [...base.entries.values(), ...list], {
    ...(base.title !== undefined ? { title: base.title } : {}),
    ...(base.instructions !== undefined ? { instructions: base.instructions } : {}),
    ...(base.untrusted ? { untrusted: true } : {}),
    ...meta,
  });
}

export const LIGAX_CATALOG_ID = 'ligax.ai:genui/ligax/v1';

/** The LigaX catalogue: the 32 component types offered to chat models. */
export const LIGAX_CATALOG: Catalog = createCatalog(LIGAX_CATALOG_ID, entries, {
  title: 'LigaX',
});

/** The LigaX catalogue's entries by type (kept under its old name for the code that grew up with it). */
export const CATALOG: ReadonlyMap<string, CatalogEntry> = LIGAX_CATALOG.entries;

/** The LigaX catalogue type a model's `t` names; `undefined` when it names nothing. */
export function resolveType(t: string): string | undefined {
  return LIGAX_CATALOG.resolve(t);
}

export const CATALOG_TYPES: readonly string[] = LIGAX_CATALOG.types;

/**
 * The value schemas the LigaX catalogue is built from, for a host writing its own entries in the same
 * dialect (expressions, lenient tones and formats, key-value lists, actions).
 */
export const catalogSchemas = {
  expr,
  num,
  val,
  text,
  label,
  kvRecord,
  textList,
  textOf,
  id,
  ids,
  stateKey,
  fmt,
  tone,
  option,
  clampTo,
  /** A formula identifier (`net_monthly_pay`), for entries whose ids feed expressions. */
  formulaId: dmId,
} as const;

/** A slider's range, filling in what the model left out. */
export function sliderRange(
  props: { min?: number; max?: number },
  value: unknown,
): { min: number; max: number } {
  const current = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const min = props.min ?? Math.min(0, current);
  const max = props.max ?? Math.max(min + 1, Math.abs(current) * 2 || 100);
  return max > min ? { min, max } : { min, max: min + 1 };
}
