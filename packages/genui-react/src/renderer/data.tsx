'use client';

import * as React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronsUpDown,
  Check,
  CircleDashed,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
} from '../ui/icons';

import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  bindSteps,
  formatValue,
  stepStateAt,
  stepsTimeline,
  timeForPlayedCount,
  type ComponentNode,
  type ActionSpec,
  type StepBinding,
  type Value,
} from '@ligaxai/genui';
import { cn } from '../ui/utils';

import { ActionButton } from './actions';
import { TONE_SOFT, TONE_TEXT, useResolvers, useSurface } from './context';
import { useClockTime, useViewClock } from './flow';

type P<T> = { node: ComponentNode & { props: T } };

// ── table

interface Column {
  key: string;
  label: string;
  fmt?: string;
  align?: 'left' | 'right' | 'center';
}

export function TableNode({
  node,
}: P<{
  cols: Column[];
  rows: Record<string, unknown>[];
  title?: string;
  sortable?: boolean;
  filter?: boolean;
  rowKey?: string;
  select?: 'one' | 'many';
  bind?: string;
  rowActions?: ActionSpec[];
}>) {
  const { value, text } = useResolvers();
  const { host, values, runtime, dispatch } = useSurface();
  const [sort, setSort] = React.useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [query, setQuery] = React.useState('');
  const { cols, rows, rowActions, select } = node.props;
  // A row's identity survives sorting and filtering (REQ-2026-12-17 R3.7): its `rowKey` column.
  const keyCol = node.props.rowKey ?? cols[0]?.key;
  const selectionKey = node.props.bind ?? `table:${node.id}:selected`;
  const selectedRaw = node.props.bind ? values[node.props.bind] : runtime.ui[selectionKey];
  const selected = new Set(
    Array.isArray(selectedRaw) ? selectedRaw.map(String) : selectedRaw ? [String(selectedRaw)] : [],
  );
  const setSelected = (next: string[]) => {
    if (node.props.bind) dispatch({ type: 'set', key: node.props.bind, value: next });
    else dispatch({ type: 'ui', key: selectionKey, value: next });
  };
  const toggle = (key: string) => {
    if (select === 'one') setSelected(selected.has(key) ? [] : [key]);
    else
      setSelected(selected.has(key) ? [...selected].filter((k) => k !== key) : [...selected, key]);
  };
  const extraCols = (select ? 1 : 0) + (rowActions?.length ? 1 : 0);

  const resolved = React.useMemo(
    () =>
      rows.map(
        (row) =>
          Object.fromEntries(cols.map((col) => [col.key, value(row[col.key])])) as Record<
            string,
            Value | undefined
          >,
      ),
    [rows, cols, value],
  );
  const shown = React.useMemo(() => {
    let out = resolved;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      out = out.filter((row) =>
        cols.some((col) =>
          String(row[col.key] ?? '')
            .toLowerCase()
            .includes(q),
        ),
      );
    }
    if (sort) {
      out = [...out].sort((a, b) => {
        const x = a[sort.key];
        const y = b[sort.key];
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * sort.dir;
        return String(x ?? '').localeCompare(String(y ?? '')) * sort.dir;
      });
    }
    return out;
  }, [resolved, query, sort, cols]);

  const filterable = node.props.filter ?? rows.length > 8;
  const sortable = node.props.sortable ?? true;

  const rowKeys = (() => {
    const counts = new Map<string, number>();
    return shown.map((row, i) => {
      const base = String(row[keyCol] ?? i);
      const n = counts.get(base) ?? 0;
      counts.set(base, n + 1);
      return n === 0 ? base : `${base}#${n + 1}`;
    });
  })();

  return (
    <div className="min-w-0">
      {(node.props.title || filterable) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          {node.props.title && (
            <p className="text-sm font-semibold text-foreground">{text(node.props.title)}</p>
          )}
          {filterable && (
            <div className="relative w-full @md/genui:w-56">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter rows"
                aria-label="Filter rows"
                className="h-8 pl-8 pointer-coarse:h-11"
              />
            </div>
          )}
        </div>
      )}
      <div className="max-h-[420px] overflow-auto rounded-xl border border-border">
        <table className="w-full border-collapse text-body-sm">
          <thead className="sticky top-0 z-1 bg-muted">
            <tr>
              {select && (
                <th scope="col" className="w-10 px-3 py-2">
                  <span className="sr-only">{select === 'one' ? 'Pick one row' : 'Pick rows'}</span>
                </th>
              )}
              {cols.map((col) => {
                const active = sort?.key === col.key;
                const Icon = !active ? ChevronsUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                    className={cn(
                      'px-3 py-2 font-semibold text-foreground',
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left',
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSort((prev) =>
                            prev?.key === col.key
                              ? prev.dir === 1
                                ? { key: col.key, dir: -1 }
                                : null
                              : { key: col.key, dir: 1 },
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
                      >
                        {text(col.label)}
                        <Icon className="size-3 text-muted-foreground" aria-hidden />
                      </button>
                    ) : (
                      text(col.label)
                    )}
                  </th>
                );
              })}
              {rowActions && rowActions.length > 0 && (
                <th scope="col" className="px-3 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => {
              // A repeated key value gets its occurrence number, so React keys and picks stay
              // one per row (the parser warns about it when rows are picked or acted on).
              const key = rowKeys[i]!;
              const rowLabel = String(row[keyCol] ?? `row ${i + 1}`);
              return (
                <tr
                  key={key}
                  className={cn('border-t border-border', selected.has(key) && 'bg-primary/6')}
                  aria-selected={select ? selected.has(key) : undefined}
                >
                  {select && (
                    <td className="px-3 py-2">
                      <input
                        type={select === 'one' ? 'radio' : 'checkbox'}
                        name={select === 'one' ? `${node.id}-pick` : undefined}
                        checked={selected.has(key)}
                        onChange={() => toggle(key)}
                        aria-label={`Pick ${rowLabel}`}
                        className="size-4 accent-primary pointer-coarse:size-6"
                      />
                    </td>
                  )}
                  {cols.map((col) => {
                    const cell = row[col.key];
                    return (
                      <td
                        key={col.key}
                        className={cn(
                          'px-3 py-2 text-foreground',
                          typeof cell === 'number' && 'tabular-nums',
                          col.align === 'right' ||
                            (col.align === undefined && typeof cell === 'number')
                            ? 'text-right'
                            : col.align === 'center'
                              ? 'text-center'
                              : 'text-left',
                        )}
                      >
                        {cell === undefined
                          ? '—'
                          : typeof cell === 'string' && !col.fmt
                            ? cell
                            : formatValue(cell, col.fmt, host.locale)}
                      </td>
                    );
                  })}
                  {rowActions && rowActions.length > 0 && (
                    <td className="px-2 py-1.5 text-right">
                      <span className="inline-flex flex-wrap justify-end gap-1">
                        {rowActions.map((action, a) => (
                          <ActionButton
                            key={a}
                            action={action}
                            sourceId={node.id}
                            row={{ values: rowValues(row), label: rowLabel }}
                          />
                        ))}
                      </span>
                    </td>
                  )}
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td
                  colSpan={cols.length + extraCols}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  No rows match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** A row's values with keys a state name allows (`row_<key>`), so an `ask` can carry them. */
function rowValues(row: Record<string, Value | undefined>): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const [key, cell] of Object.entries(row)) {
    const name = `row_${key.replace(/[^A-Za-z0-9_]/g, '_')}`.slice(0, 40);
    if (cell !== undefined) out[name] = cell;
  }
  return out;
}

// ── timeline

export function TimelineNode({
  node,
}: P<{
  items: { title: string; time?: string; text?: string; tone?: string }[];
}>) {
  const { text, tone } = useResolvers();
  return (
    <ol className="relative min-w-0 border-l border-border pl-5">
      {node.props.items.map((item, i) => (
        <li key={i} className="relative pb-4 last:pb-0">
          <span
            className={cn(
              'absolute -left-[25px] top-1.5 size-2.5 rounded-full ring-4 ring-background',
              TONE_SOFT[tone(item.tone, 'brand')].split(' ')[0],
            )}
            aria-hidden
          />
          <div className="flex flex-wrap items-baseline gap-x-2">
            <p className="text-body-sm font-semibold text-foreground">{text(item.title)}</p>
            {item.time && <p className="text-caption text-muted-foreground">{text(item.time)}</p>}
          </div>
          {item.text && (
            <p className="mt-0.5 text-body-sm text-muted-foreground">{text(item.text)}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

// ── steps (process / multi-agent workflow)

type StepDetail = Record<string, string | number | boolean> | string;

export function StepsNode({
  node,
}: P<{
  steps: {
    title: string;
    text?: string;
    agent?: string;
    out?: string;
    tone?: string;
    in?: StepDetail;
    kv?: Record<string, string | number | boolean>;
    ev?: string[];
    log?: string[];
    par?: string;
    ms?: number;
  }[];
  title?: string;
  delay?: number;
  source?: 'spec' | 'run';
}>) {
  const { text } = useResolvers();
  const { runtime, host, streaming } = useSurface();
  const steps = node.props.steps;
  // Following the turn's real helpers (`source: "run"`) when the chat lends them; otherwise the
  // spec's own steps, played on a clock kept in the view's saved state (PLAN-2026-11-16, M9).
  const live =
    node.props.source === 'run' && host.activity ? bindSteps(steps, host.activity) : null;
  const timeline = React.useMemo(
    () => stepsTimeline(steps, node.props.delay),
    [steps, node.props.delay],
  );
  const clock = useViewClock(`steps:${node.id}`);
  const ticking = useClockTime(clock, timeline.total);
  // Views saved before the clock stored how many steps had played.
  const legacy = runtime.ui[`steps:${node.id}`];
  const t =
    clock.t === -1 && clock.t0 === null && typeof legacy === 'number'
      ? timeForPlayedCount(timeline, legacy)
      : ticking;
  const playing = clock.t0 !== null;
  const states: StepBinding[] = steps.map((_, i) =>
    live ? live[i] : { state: stepStateAt(timeline, i, t) },
  );
  const done = states.filter((s) => s.state === 'done').length;
  const total = steps.length;
  const finished = !live && t >= timeline.total && t >= 0;
  const [open, setOpen] = React.useState<number | null>(null);

  const play = () => {
    const from = t < 0 || finished ? 0 : t;
    clock.set({ t: from, t0: Date.now() - from / clock.speed });
  };
  const pause = () => clock.set({ t, t0: null });
  const reset = () => clock.set({ t: -1, t0: null });

  return (
    <section className="min-w-0 rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <p className="text-sm font-semibold text-foreground">
          {text(node.props.title ?? 'Workflow')}
        </p>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full border border-border px-2.5 py-0.5 text-caption tabular-nums text-muted-foreground">
            {done} of {total}
          </span>
          {!live && (
            <>
              <Button
                size="sm"
                variant={playing ? 'outline' : 'default'}
                disabled={streaming}
                onClick={playing ? pause : play}
                className="h-7 gap-1 px-2.5 pointer-coarse:h-11"
              >
                {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                {playing ? 'Pause' : finished ? 'Run again' : t > 0 ? 'Resume' : 'Run'}
              </Button>
              {t >= 0 && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Reset the run"
                  title="Reset the run"
                  onClick={reset}
                  className="text-muted-foreground pointer-coarse:size-11"
                >
                  <RotateCcw className="size-3.5" />
                </Button>
              )}
            </>
          )}
        </div>
      </header>
      <ol>
        {steps.map((step, i) => {
          const { state, out: liveOut } = states[i];
          const outcome = liveOut ?? step.out;
          const ended = state === 'done' || state === 'failed';
          const hasDetails = Boolean(step.in || step.kv || step.ev?.length || step.log?.length);
          const expanded = open === i;
          const parallel =
            step.par !== undefined &&
            (steps[i - 1]?.par === step.par || steps[i + 1]?.par === step.par);
          const logShown = !step.log
            ? 0
            : ended
              ? step.log.length
              : state === 'running'
                ? Math.min(
                    step.log.length,
                    1 +
                      Math.floor(
                        ((t - timeline.start[i]) /
                          Math.max(1, timeline.end[i] - timeline.start[i])) *
                          step.log.length,
                      ),
                  )
                : 0;
          const row = (
            <>
              <span
                className={cn(
                  'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-caption font-semibold tabular-nums',
                  state === 'done' && 'border-transparent bg-success/15 text-success-strong',
                  state === 'running' && 'border-transparent bg-primary/15 text-link',
                  state === 'next' && 'border-primary text-link',
                  state === 'failed' &&
                    'border-transparent bg-destructive/12 text-destructive-strong',
                  state === 'queued' && 'border-border text-muted-foreground',
                )}
                aria-hidden
              >
                {state === 'done' ? (
                  <Check className="size-3.5" />
                ) : state === 'running' ? (
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  i + 1
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-body-sm font-semibold text-foreground">
                    {text(step.title)}
                    {parallel && (
                      <span className="ml-2 rounded-full border border-border px-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                        parallel
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 text-caption',
                      state === 'done'
                        ? 'text-success-strong'
                        : state === 'failed'
                          ? 'text-destructive-strong'
                          : 'text-muted-foreground',
                    )}
                  >
                    {state === 'done'
                      ? 'Done'
                      : state === 'failed'
                        ? 'Did not finish'
                        : state === 'running'
                          ? 'Running'
                          : state === 'next'
                            ? 'Next'
                            : 'Queued'}
                  </span>
                </span>
                {step.text && (
                  <span className="mt-0.5 block text-body-sm text-muted-foreground">
                    {text(step.text)}
                  </span>
                )}
                {step.agent && (
                  <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {text(step.agent)}
                  </span>
                )}
                {ended && outcome && (
                  <span className="mt-1.5 block rounded-lg bg-muted px-2.5 py-1.5 text-body-sm text-foreground">
                    {text(outcome)}
                  </span>
                )}
              </span>
              {hasDetails && (
                <ChevronDown
                  aria-hidden
                  className={cn(
                    'mt-1 size-4 shrink-0 text-muted-foreground transition-transform',
                    expanded && 'rotate-180',
                  )}
                />
              )}
            </>
          );
          return (
            <li
              key={i}
              aria-current={state === 'running' || state === 'next' ? 'step' : undefined}
              className={cn(
                'border-b border-border last:border-b-0',
                (state === 'running' || state === 'next') && 'bg-primary/5',
              )}
            >
              {hasDetails ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : i)}
                  className="flex w-full gap-3 px-4 py-3 text-left hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {row}
                </button>
              ) : (
                <div className="flex gap-3 px-4 py-3">{row}</div>
              )}
              {hasDetails && expanded && (
                <div className="flex flex-col gap-2.5 px-4 pb-3 pl-13 text-body-sm">
                  {step.in && <StepValues label="Input" value={step.in} />}
                  {step.kv && (ended || live) && <StepValues label="Output" value={step.kv} />}
                  {step.kv && !ended && !live && (
                    <p className="text-caption text-muted-foreground">
                      Output appears when this step finishes.
                    </p>
                  )}
                  {step.ev?.length ? (
                    <div>
                      <p className="text-caption font-medium text-muted-foreground">Evidence</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                        {step.ev.map((e, k) => (
                          <li key={k}>{text(e)}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {step.log?.length ? (
                    <div>
                      <p className="text-caption font-medium text-muted-foreground">Log</p>
                      <ol className="mt-1 space-y-0.5 font-mono text-[12px]">
                        {(live ? step.log : step.log.slice(0, logShown)).map((line, k) => (
                          <li key={k}>{line}</li>
                        ))}
                        {!live && logShown === 0 && (
                          <li className="font-sans text-muted-foreground">
                            The log appears when this step runs.
                          </li>
                        )}
                      </ol>
                    </div>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StepValues({ label, value }: { label: string; value: StepDetail }) {
  return (
    <div>
      <p className="text-caption font-medium text-muted-foreground">{label}</p>
      {typeof value === 'string' ? (
        <p className="mt-0.5 whitespace-pre-wrap">{value}</p>
      ) : (
        <dl className="mt-1 grid grid-cols-[minmax(0,40%)_minmax(0,1fr)] gap-x-3 gap-y-0.5">
          {Object.entries(value).map(([k, v]) => (
            <React.Fragment key={k}>
              <dt className="truncate text-muted-foreground">{k}</dt>
              <dd className="min-w-0 break-words font-medium tabular-nums">{String(v)}</dd>
            </React.Fragment>
          ))}
        </dl>
      )}
    </div>
  );
}

// ── checklist

export function ChecklistNode({
  node,
}: P<{
  items: { text: string; when?: string; tone?: string }[];
  title?: string;
  pass?: string;
}>) {
  const { text, tone, check } = useResolvers();
  const results = node.props.items.map((item) => ({ item, result: check(item.when) }));
  const active = results.filter((r) => r.result === 'true').map((r) => r.item);
  // A rule that could not be evaluated is shown as unchecked, never folded into "all pass".
  const unchecked = results.filter((r) => r.result === 'error').map((r) => r.item);
  if (!active.length && !unchecked.length) {
    if (!node.props.pass) return null;
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-xl px-4 py-3 text-body-sm font-medium',
          TONE_SOFT.success,
        )}
      >
        <Check className="size-4" aria-hidden />
        {text(node.props.pass)}
      </div>
    );
  }
  const worst = active.some((item) => tone(item.tone, 'danger') === 'danger')
    ? 'danger'
    : 'warning';
  return (
    <div
      className={cn(
        'rounded-xl border px-4 py-3',
        worst === 'danger' ? 'border-destructive/30' : 'border-warning/30',
      )}
    >
      {node.props.title && (
        <p className={cn('mb-2 text-body-sm font-semibold', TONE_TEXT[worst])}>
          {text(node.props.title)}
        </p>
      )}
      <ul className="space-y-1.5">
        {active.map((item, i) => {
          const t = tone(item.tone, 'danger');
          return (
            <li key={i} className="flex items-start gap-2 text-body-sm text-foreground">
              <CircleDashed className={cn('mt-0.5 size-3.5 shrink-0', TONE_TEXT[t])} aria-hidden />
              {text(item.text)}
            </li>
          );
        })}
        {unchecked.map((item, i) => (
          <li key={`u${i}`} className="flex items-start gap-2 text-body-sm text-foreground">
            <CircleDashed
              className={cn('mt-0.5 size-3.5 shrink-0', TONE_TEXT.warning)}
              aria-hidden
            />
            <span>
              <span className="font-medium text-warning-strong">Could not check: </span>
              {text(item.text)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── compare

export function CompareNode({
  node,
}: P<{
  cols: {
    title: string;
    badge?: string;
    tone?: string;
    items: { label: string; value: unknown; fmt?: string }[];
  }[];
}>) {
  const { text, value, tone } = useResolvers();
  const { host } = useSurface();
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 @md/genui:grid-cols-2 @3xl/genui:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
      {node.props.cols.map((col, i) => (
        <div key={i} className="min-w-0 rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">{text(col.title)}</p>
            {col.badge && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-medium',
                  TONE_SOFT[tone(col.tone, 'brand')],
                )}
              >
                {text(col.badge)}
              </span>
            )}
          </div>
          <dl className="space-y-2">
            {col.items.map((item, j) => {
              const resolved = value(item.value);
              return (
                <div key={j} className="flex items-baseline justify-between gap-3">
                  <dt className="text-body-sm text-muted-foreground">{text(item.label)}</dt>
                  <dd className="text-right text-body-sm font-semibold tabular-nums text-foreground">
                    {resolved === undefined
                      ? '—'
                      : typeof resolved === 'string' && !item.fmt
                        ? resolved
                        : formatValue(resolved, item.fmt, host.locale)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
    </div>
  );
}
