'use client';

/**
 * The extra catalogue's components (`EXTRA_CATALOG`, REQ-2026-12-17 R3): an approval card, a
 * schedule board, a heatmap, a cause-and-effect diagram, a person and a photo.
 *
 * Drawn with plain elements and the library's tokens, no chart engine: each is mostly layout, and
 * real elements give screen readers rows, cells and buttons for free. State is never shown by colour
 * alone — every tone also carries a word or an icon (ISA-101's redundant coding; WCAG 1.4.1).
 */

import * as React from 'react';

import {
  buildAskEvent,
  formatValue,
  type ApprovalStatus,
  type ComponentNode,
  type Value,
} from '@ligaxai/genui';

import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  CornerDownLeft,
  Eye,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  XCircle,
} from '../ui/icons';
import { cn } from '../ui/utils';
import { imageAllowed } from '../security';

import { TONE_BAR, TONE_SOFT, TONE_TEXT, useResolvers, useSurface, type Tone } from './context';
import type { ApprovalOutcome } from './host';

type P<T> = { node: ComponentNode & { props: T } };

// ── approval

interface ApprovalProps {
  title: string;
  ref?: string;
  amount?: unknown;
  fmt?: string;
  approver?: string;
  summary?: string;
  evidence?: { label: string; value: string | number }[];
  status?: ApprovalStatus;
  by?: string;
  at?: string;
  reason?: string;
  canAct?: boolean;
}

const STATUS_LOOK: Record<
  ApprovalStatus,
  { word: string; tone: Tone; Icon: React.ComponentType<{ className?: string }> }
> = {
  pending: { word: 'Waiting for a decision', tone: 'warning', Icon: CircleDashed },
  approved: { word: 'Approved', tone: 'success', Icon: CheckCircle2 },
  returned: { word: 'Returned', tone: 'danger', Icon: CornerDownLeft },
};

/**
 * A decision for a named approver. The card never writes anything: Approve and Return go to the
 * host's `onApproval`, which records the decision on its server (an approval record, or an agent's
 * interrupt answered with the server's key) and says who acted and when. Keyboard-complete: Return
 * opens a reason box that takes focus, Escape cancels, Ctrl/⌘+Enter sends.
 */
export function ApprovalNode({ node }: P<ApprovalProps>) {
  const { def, host, runtime, dispatch } = useSurface();
  const { value, text } = useResolvers();
  const props = node.props;
  // What this card decided is kept in the surface's saved view state, not in the component, so a
  // reload, a scrolled-away message or the live-to-stored swap never offers the buttons again. It is
  // tied to the revision it was made on: a new revision (the server's record moved on) replaces it.
  const outcomeKey = `approval:${node.id}`;
  const revision = `${props.status ?? 'pending'}|${props.by ?? ''}|${props.at ?? ''}`;
  const saved = runtime.ui[outcomeKey];
  const outcome: ApprovalOutcome | null =
    Array.isArray(saved) &&
    saved[3] === revision &&
    (saved[0] === 'approved' || saved[0] === 'returned')
      ? {
          status: saved[0],
          ...(saved[1] ? { by: String(saved[1]) } : {}),
          ...(saved[2] ? { at: String(saved[2]) } : {}),
        }
      : null;
  const setOutcome = (next: ApprovalOutcome) =>
    dispatch({
      type: 'ui',
      key: outcomeKey,
      value: [next.status, next.by ?? '', next.at ?? '', revision],
    });
  const statusRef = React.useRef<HTMLParagraphElement | null>(null);
  const focusStatus = React.useRef(false);
  const [returning, setReturning] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState<'approve' | 'return' | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const reasonRef = React.useRef<HTMLTextAreaElement | null>(null);
  const returnButton = React.useRef<HTMLButtonElement | null>(null);
  const reasonId = React.useId();

  // Focus follows the reason box in and, on cancel, back to Return (which remounts as the box closes).
  const restoreFocus = React.useRef(false);
  React.useEffect(() => {
    if (returning) reasonRef.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      returnButton.current?.focus();
    }
  }, [returning]);
  const cancelReturn = () => {
    restoreFocus.current = true;
    setReturning(false);
  };

  const status: ApprovalStatus = outcome?.status ?? props.status ?? 'pending';
  React.useEffect(() => {
    if (focusStatus.current && status !== 'pending') {
      focusStatus.current = false;
      statusRef.current?.focus();
    }
  }, [status]);
  const look = STATUS_LOOK[status];
  const by = outcome?.by ?? props.by;
  const at = outcome?.at ?? props.at;
  const amount = props.amount === undefined ? undefined : value(props.amount);
  const title = text(props.title);
  const cannot =
    props.canAct === false
      ? props.approver
        ? `Waiting for the ${text(props.approver).toLowerCase()}`
        : 'Someone else decides this'
      : !host.onApproval
        ? 'Decisions are made in the app'
        : undefined;

  const decide = async (decision: 'approve' | 'return') => {
    if (!host.onApproval || busy) return;
    setBusy(decision);
    setError(null);
    try {
      const result = await host.onApproval({
        surfaceId: def.id,
        sourceId: node.id,
        ...(props.ref ? { ref: props.ref } : {}),
        title,
        decision,
        ...(decision === 'return' ? { reason: reason.trim() } : {}),
      });
      // The buttons unmount with the decision; focus moves to the status so a keyboard user keeps
      // their place.
      focusStatus.current = true;
      setOutcome(result ?? { status: decision === 'approve' ? 'approved' : 'returned' });
      setReturning(false);
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : 'The decision was not saved. Try again.',
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      aria-label={title}
      className={cn(
        'min-w-0 rounded-xl border bg-card p-4',
        status === 'pending' ? 'border-warning/40' : 'border-border',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-body-sm font-semibold text-foreground">{title}</p>
          {props.approver && (
            <p className="mt-0.5 flex items-center gap-1 text-caption text-muted-foreground">
              <ShieldCheck className="size-3.5" aria-hidden />
              {text(props.approver)}
            </p>
          )}
        </div>
        {amount !== undefined && (
          <p className="text-xl font-semibold tabular-nums tracking-tight text-foreground">
            {typeof amount === 'number'
              ? formatValue(amount, props.fmt ?? 'usd', host.locale)
              : String(amount)}
          </p>
        )}
      </div>

      {props.summary && <p className="mt-2 text-body-sm text-foreground">{text(props.summary)}</p>}

      {props.evidence && props.evidence.length > 0 && (
        <details className="group mt-3 rounded-lg border border-border">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-caption font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">
            <Eye className="size-3.5" aria-hidden />
            Evidence ({props.evidence.length})
          </summary>
          <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-border px-3 py-2 text-body-sm">
            {props.evidence.map((item, i) => (
              <React.Fragment key={i}>
                <dt className="text-muted-foreground">{text(item.label)}</dt>
                <dd className="min-w-0 text-foreground tabular-nums">{text(String(item.value))}</dd>
              </React.Fragment>
            ))}
          </dl>
        </details>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
            TONE_SOFT[look.tone],
          )}
          role="status"
          ref={statusRef}
          tabIndex={-1}
        >
          <look.Icon className="size-3.5" aria-hidden />
          {look.word}
          {status !== 'pending' && (by || at) && (
            <span className="font-normal">
              {by ? ` · ${by}` : ''}
              {at ? ` · ${at}` : ''}
            </span>
          )}
        </p>
        {status === 'pending' && !returning && (
          <div className="flex flex-wrap gap-2">
            <Button
              ref={returnButton}
              variant="outline"
              size="sm"
              className="pointer-coarse:h-12"
              disabled={!!cannot || !!busy}
              title={cannot}
              onClick={() => setReturning(true)}
            >
              Return
            </Button>
            <Button
              size="sm"
              className="pointer-coarse:h-12"
              disabled={!!cannot || !!busy}
              title={cannot}
              onClick={() => void decide('approve')}
            >
              {busy === 'approve' && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Approve
            </Button>
          </div>
        )}
      </div>
      {cannot && status === 'pending' && (
        <p className="mt-2 text-caption text-muted-foreground">{cannot}</p>
      )}
      {status === 'returned' && (outcome ? reason : props.reason) && (
        <p className="mt-2 text-body-sm text-foreground">
          <span className="font-medium">Reason: </span>
          {outcome ? reason : text(props.reason)}
        </p>
      )}

      {returning && status === 'pending' && (
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim().length >= 3) void decide('return');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              cancelReturn();
            } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              if (reason.trim().length >= 3) void decide('return');
            }
          }}
        >
          <label htmlFor={reasonId} className="block text-caption font-medium text-foreground">
            Why is it going back?
          </label>
          <Textarea
            id={reasonId}
            ref={reasonRef}
            value={reason}
            maxLength={1000}
            rows={2}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="pointer-coarse:h-12"
              onClick={cancelReturn}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="pointer-coarse:h-12"
              disabled={reason.trim().length < 3 || !!busy}
            >
              {busy === 'return' && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Send back
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p
          role="alert"
          className="mt-2 flex items-center gap-1.5 text-body-sm text-destructive-strong"
        >
          <XCircle className="size-4" aria-hidden />
          {error}
        </p>
      )}
    </section>
  );
}

// ── gantt

type When = string | number;

interface GanttBar {
  start: When;
  end: When;
  label?: string;
  tone?: string;
  risk?: boolean;
  before?: boolean;
}

interface GanttProps {
  title?: string;
  rows: { label: string; bars: GanttBar[] }[];
  start?: When;
  end?: When;
  marks?: { at: When; label: string; tone?: string }[];
  compare?: boolean;
}

const HOUR = 3_600_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

/**
 * Schedule times on one axis. ISO strings are dates; numbers are hours — after `start` when the
 * schedule is dated, or plain hours when nothing is. Unparseable values become `null` and their bar is
 * left out, so one bad time never blanks the board.
 */
export function ganttScale(props: Pick<GanttProps, 'rows' | 'start' | 'end' | 'marks'>) {
  const all: When[] = [
    ...props.rows.flatMap((row) => row.bars.flatMap((bar) => [bar.start, bar.end])),
    ...(props.marks ?? []).map((mark) => mark.at),
    ...(props.start !== undefined ? [props.start] : []),
    ...(props.end !== undefined ? [props.end] : []),
  ];
  // Only an ISO-looking string is a date: engines read "8" as a date in 2001, and a model may quote hours.
  const isDate = (v: When): v is string =>
    typeof v === 'string' && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v));
  const dated = all.some(isDate);
  const origin =
    props.start !== undefined && isDate(props.start)
      ? Date.parse(props.start)
      : dated
        ? Math.min(...all.filter(isDate).map((v) => Date.parse(v)))
        : 0;
  const at = (v: When): number | null => {
    if (typeof v === 'number') return dated ? origin + v * HOUR : v;
    if (isDate(v)) return Date.parse(v);
    const n = Number(v);
    return Number.isFinite(n) ? (dated ? origin + n * HOUR : n) : null;
  };
  const points = all.map(at).filter((v): v is number => v !== null);
  const min =
    props.start !== undefined ? (at(props.start) ?? Math.min(...points)) : Math.min(...points);
  const max =
    props.end !== undefined ? (at(props.end) ?? Math.max(...points)) : Math.max(...points);
  const span = max > min ? max - min : 1;
  const pct = (v: When) => {
    const t = at(v);
    return t === null ? null : Math.min(100, Math.max(0, ((t - min) / span) * 100));
  };
  return { dated, min, max, at, pct };
}

function axisLabel(t: number, dated: boolean, spanHours: number, locale: string): string {
  if (!dated) return `${Math.round(t * 10) / 10} h`;
  const date = new Date(t);
  return spanHours <= 48
    ? date.toLocaleString(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

function describeWhen(t: number | null, dated: boolean, locale: string): string {
  if (t === null) return '?';
  if (!dated) return `${Math.round(t * 10) / 10} h`;
  return new Date(t).toLocaleString(locale, {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STRIPES =
  'repeating-linear-gradient(135deg, transparent 0 6px, rgb(255 255 255 / 0.35) 6px 10px)';

/** Rows against time, with bars, milestones, an at-risk style, and a before/after compare. */
export function GanttNode({ node }: P<GanttProps>) {
  const { host } = useSurface();
  const { text, tone } = useResolvers();
  const props = node.props;
  const locale = host.locale ?? 'en-US';
  const scale = React.useMemo(() => ganttScale(props), [props]);
  const spanHours = (scale.max - scale.min) / (scale.dated ? HOUR : 1);
  const ticks = Array.from({ length: 6 }, (_, i) => scale.min + ((scale.max - scale.min) * i) / 5);
  const marks = (props.marks ?? []).flatMap((mark) => {
    const left = scale.pct(mark.at);
    return left === null ? [] : [{ ...mark, left }];
  });

  return (
    <figure className="min-w-0" aria-label={props.title ? text(props.title) : 'Schedule'}>
      {(props.title || props.compare) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          {props.title && (
            <p className="text-sm font-semibold text-foreground">{text(props.title)}</p>
          )}
          {props.compare && (
            <p className="flex items-center gap-3 text-caption text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-5 rounded-sm border border-dashed border-foreground/50"
                  aria-hidden
                />
                Before
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-5 rounded-sm bg-primary" aria-hidden />
                After
              </span>
            </p>
          )}
        </div>
      )}
      {/* Wider than a phone: the box scrolls sideways, and is focusable so a keyboard can scroll it. */}
      <div
        className="overflow-x-auto rounded-xl border border-border"
        tabIndex={0}
        role="region"
        aria-label={`${props.title ? text(props.title) : 'Schedule'} (scrolls sideways)`}
      >
        <div
          className="min-w-[520px]"
          role="table"
          aria-label={props.title ? text(props.title) : 'Schedule'}
        >
          <div
            role="row"
            className="grid grid-cols-[8.5rem_minmax(0,1fr)] border-b border-border bg-muted text-caption text-muted-foreground"
          >
            <span role="columnheader" className="px-3 py-1.5 font-medium">
              <span className="sr-only">Row</span>
            </span>
            <span role="columnheader" className="relative h-7">
              {ticks.map((t, i) => (
                <span
                  key={i}
                  className="absolute top-1.5 -translate-x-1/2 whitespace-nowrap tabular-nums first:translate-x-0 last:-translate-x-full"
                  style={{ left: `${(i / 5) * 100}%` }}
                >
                  {axisLabel(t, scale.dated, spanHours, locale)}
                </span>
              ))}
            </span>
          </div>
          {props.rows.map((row, r) => (
            <div
              key={r}
              role="row"
              className="grid grid-cols-[8.5rem_minmax(0,1fr)] border-b border-border last:border-b-0"
            >
              <span
                role="rowheader"
                className="truncate px-3 py-2 text-body-sm font-medium text-foreground"
              >
                {text(row.label)}
              </span>
              <span role="cell" className={cn('relative', props.compare ? 'h-12' : 'h-10')}>
                {marks.map((mark, i) => (
                  <span
                    key={`m${i}`}
                    aria-hidden
                    className={cn(
                      'absolute inset-y-0 w-px',
                      TONE_BAR[tone(mark.tone, 'danger')],
                      'opacity-70',
                    )}
                    style={{ left: `${mark.left}%` }}
                  />
                ))}
                {row.bars.map((bar, b) => {
                  const left = scale.pct(bar.start);
                  const right = scale.pct(bar.end);
                  if (left === null || right === null) return null;
                  const width = Math.max(1.2, right - left);
                  const t = tone(bar.tone, bar.risk ? 'danger' : 'brand');
                  const words = [
                    text(row.label),
                    bar.label ? text(bar.label) : '',
                    `${describeWhen(scale.at(bar.start), scale.dated, locale)} to ${describeWhen(scale.at(bar.end), scale.dated, locale)}`,
                    bar.before ? 'before the change' : '',
                    bar.risk ? 'at risk' : '',
                  ].filter(Boolean);
                  const lane = props.compare
                    ? bar.before
                      ? 'top-1.5 h-4'
                      : 'bottom-1.5 h-4'
                    : 'top-2 h-6';
                  return (
                    <span
                      key={b}
                      role="img"
                      aria-label={words.join(', ')}
                      title={words.join(' · ')}
                      className={cn(
                        'absolute flex items-center gap-1 overflow-hidden rounded-md px-1.5 text-[11px] font-medium leading-none',
                        lane,
                        bar.before
                          ? 'border border-dashed border-foreground/50 bg-transparent text-muted-foreground'
                          : cn(TONE_BAR[t], 'text-white'),
                        bar.risk && 'ring-2 ring-destructive ring-offset-1 ring-offset-background',
                      )}
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        ...(bar.risk && !bar.before ? { backgroundImage: STRIPES } : {}),
                      }}
                    >
                      {bar.risk && <AlertTriangle className="size-3 shrink-0" aria-hidden />}
                      <span className="truncate">{bar.label ? text(bar.label) : ''}</span>
                    </span>
                  );
                })}
              </span>
            </div>
          ))}
        </div>
      </div>
      {marks.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
          {marks.map((mark, i) => (
            <li key={i} className="inline-flex items-center gap-1.5">
              <span
                className={cn('inline-block h-3 w-0.5', TONE_BAR[tone(mark.tone, 'danger')])}
                aria-hidden
              />
              <span className={TONE_TEXT[tone(mark.tone, 'danger')]}>{text(mark.label)}</span>
              <span className="tabular-nums">
                {describeWhen(scale.at(mark.at), scale.dated, locale)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

// ── heatmap

interface HeatmapProps {
  title?: string;
  x: (string | number)[];
  y: (string | number)[];
  values: (number | null)[][];
  fmt?: string;
  tone?: string;
  max?: number;
}

/** A value's share of the scale → a cell fill strength (10–85%), and whether its text turns light in dark mode. */
export function heatCell(
  value: number | null,
  max: number,
): { strength: number; light: boolean } | null {
  if (value === null || !Number.isFinite(value)) return null;
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const strength = Math.round(10 + share * 75);
  return { strength, light: strength > 60 };
}

/** A grid of values coloured by size. A real table underneath, so each cell reads as row, column, value. */
export function HeatmapNode({ node }: P<HeatmapProps>) {
  const { host } = useSurface();
  const { text, tone } = useResolvers();
  const props = node.props;
  const t = tone(props.tone, 'danger');
  const max =
    props.max ??
    Math.max(0, ...props.values.flat().filter((v): v is number => typeof v === 'number'));
  const showValues = props.x.length <= 16;
  return (
    <figure className="min-w-0">
      {props.title && (
        <p className="mb-2 text-sm font-semibold text-foreground">{text(props.title)}</p>
      )}
      <div
        className="overflow-x-auto rounded-xl border border-border"
        tabIndex={0}
        role="region"
        aria-label={`${props.title ? text(props.title) : 'Heatmap'} (scrolls sideways)`}
      >
        <table className="w-full border-separate border-spacing-0.5 p-1 text-caption">
          {props.title && <caption className="sr-only">{text(props.title)}</caption>}
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                Row
              </th>
              {props.x.map((label, i) => (
                <th
                  key={i}
                  scope="col"
                  className="px-1 py-1 text-center font-medium text-muted-foreground"
                >
                  {text(String(label))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.y.map((rowLabel, r) => (
              <tr key={r}>
                <th
                  scope="row"
                  className="whitespace-nowrap pr-2 text-left font-medium text-foreground"
                >
                  {text(String(rowLabel))}
                </th>
                {props.x.map((_, c) => {
                  const raw = props.values[r]?.[c] ?? null;
                  const cell = heatCell(raw, max);
                  const shown =
                    raw === null ? 'No data' : formatValue(raw as Value, props.fmt, host.locale);
                  return (
                    <td
                      key={c}
                      title={`${text(String(rowLabel))} · ${text(String(props.x[c]))}: ${shown}`}
                      className={cn(
                        'h-8 min-w-8 rounded-[4px] text-center tabular-nums',
                        !cell && 'bg-muted text-muted-foreground',
                        // Light text only in dark mode: on a white card even the strongest fill stays light
                        // enough that white numbers fall below 4.5:1.
                        cell &&
                          (cell.light ? 'text-foreground dark:text-white' : 'text-foreground'),
                      )}
                      style={
                        cell
                          ? {
                              backgroundColor: `color-mix(in oklab, var(--lgx-chart-tone-${t}) ${cell.strength}%, transparent)`,
                            }
                          : undefined
                      }
                    >
                      {showValues ? (
                        raw === null ? (
                          '·'
                        ) : (
                          shown
                        )
                      ) : (
                        <span className="sr-only">{shown}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

// ── fishbone

interface FishboneProps {
  effect: string;
  categories: {
    name: string;
    causes: { text: string; weight?: 'likely' | 'possible' | 'ruled-out'; ev?: string }[];
  }[];
}

const WEIGHT_LOOK = {
  likely: { word: 'Likely', tone: 'danger' as Tone, Icon: AlertTriangle },
  possible: { word: 'Possible', tone: 'warning' as Tone, Icon: CircleDashed },
  'ruled-out': { word: 'Ruled out', tone: 'neutral' as Tone, Icon: XCircle },
};

/**
 * Cause and effect: the problem at the head, categories as the bones, each cause marked likely,
 * possible or ruled out. A cause's evidence opens through the host (`onAction`, name `evidence`), or
 * is asked of the agent when the host does not handle it.
 */
export function FishboneNode({ node }: P<FishboneProps>) {
  const { def, host, values } = useSurface();
  const { text } = useResolvers();
  const { effect, categories } = node.props;
  const half = Math.ceil(categories.length / 2);
  const top = categories.slice(0, half);
  const bottom = categories.slice(half);

  const openEvidence = (cause: string, ev: string) => {
    const handled = host.onAction?.({
      surfaceId: def.id,
      sourceId: node.id,
      component: 'fishbone',
      name: 'evidence',
      meaning: 'open the evidence for a cause',
      context: { ev, cause },
    });
    if (handled === true || !host.onAsk) return;
    const event = buildAskEvent({ def, sourceId: node.id, action: { label: 'Evidence' }, values });
    host.onAsk({ ...event, values: { ev, cause } }, `Show the evidence for "${cause}" (${ev}).`);
  };

  const bone = (
    category: FishboneProps['categories'][number],
    i: number,
    side: 'top' | 'bottom',
  ) => (
    <li
      key={i}
      className={cn(
        'relative min-w-0 rounded-xl border border-border bg-card p-3',
        // The connector to the spine, drawn on wide screens only.
        side === 'top'
          ? '@2xl/genui:after:absolute @2xl/genui:after:left-1/2 @2xl/genui:after:top-full @2xl/genui:after:h-4 @2xl/genui:after:w-px @2xl/genui:after:bg-border'
          : '@2xl/genui:before:absolute @2xl/genui:before:bottom-full @2xl/genui:before:left-1/2 @2xl/genui:before:h-4 @2xl/genui:before:w-px @2xl/genui:before:bg-border',
      )}
    >
      <p className="text-caption font-semibold uppercase tracking-wide text-muted-foreground">
        {text(category.name)}
      </p>
      <ul className="mt-1.5 space-y-1">
        {category.causes.map((cause, j) => {
          const look = cause.weight ? WEIGHT_LOOK[cause.weight] : undefined;
          return (
            <li key={j} className="flex min-w-0 flex-wrap items-center gap-1.5 text-body-sm">
              <span
                className={cn(
                  'min-w-0 text-foreground',
                  cause.weight === 'ruled-out' && 'text-muted-foreground line-through',
                )}
              >
                {text(cause.text)}
              </span>
              {look && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium',
                    TONE_SOFT[look.tone],
                  )}
                >
                  <look.Icon className="size-3" aria-hidden />
                  {look.word}
                </span>
              )}
              {cause.ev && (
                <button
                  type="button"
                  onClick={() => openEvidence(text(cause.text), cause.ev!)}
                  className="inline-flex items-center gap-1 rounded-sm text-[11px] font-medium text-link underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
                  aria-label={`Evidence for ${text(cause.text)}: ${cause.ev}`}
                >
                  <Eye className="size-3" aria-hidden />
                  {cause.ev}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </li>
  );

  return (
    <figure className="min-w-0" aria-label={`Causes of ${text(effect)}`}>
      <div className="grid gap-3 @2xl/genui:grid-cols-[minmax(0,1fr)_10rem] @2xl/genui:items-center">
        <div className="min-w-0 space-y-4">
          <ul className="grid gap-3 @md/genui:grid-cols-2 @2xl/genui:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
            {top.map((c, i) => bone(c, i, 'top'))}
          </ul>
          <div
            className="hidden h-0.5 rounded-full bg-foreground/30 @2xl/genui:block"
            aria-hidden
          />
          {bottom.length > 0 && (
            <ul className="grid gap-3 @md/genui:grid-cols-2 @2xl/genui:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
              {bottom.map((c, i) => bone(c, i, 'bottom'))}
            </ul>
          )}
        </div>
        <div className="rounded-xl border-2 border-destructive/50 bg-destructive/8 p-3 text-center">
          <p className="text-caption font-medium uppercase tracking-wide text-muted-foreground">
            Problem
          </p>
          <p className="mt-0.5 text-body-sm font-semibold text-foreground">{text(effect)}</p>
        </div>
      </div>
    </figure>
  );
}

// ── avatar and photo

interface AvatarProps {
  name: string;
  sub?: string;
  src?: string;
  badges?: string[];
  tone?: string;
  size?: 'sm' | 'md' | 'lg';
}

const AVATAR_SIZE = {
  sm: 'size-8 text-caption',
  md: 'size-11 text-body-sm',
  lg: 'size-14 text-base',
};

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1 ? [words[0][0], words[words.length - 1][0]] : [words[0]?.[0] ?? '?'];
  return letters.join('').toUpperCase();
}

/** A person: a photo only from an allowed host, initials otherwise; certificates as badges. */
export function AvatarNode({ node }: P<AvatarProps>) {
  const { host } = useSurface();
  const { text, tone } = useResolvers();
  const props = node.props;
  const name = text(props.name);
  const size = AVATAR_SIZE[props.size ?? 'md'];
  const ring = props.tone ? TONE_BAR[tone(props.tone)] : null;
  const photo = props.src && imageAllowed(props.src, host.allowedImageHosts) ? props.src : null;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className={cn('relative inline-flex shrink-0 rounded-full', ring && 'p-0.5', ring)}>
        {photo ? (
          <img
            src={photo}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={cn('rounded-full bg-muted object-cover', size)}
          />
        ) : (
          <span
            aria-hidden
            className={cn(
              'inline-flex items-center justify-center rounded-full bg-muted font-semibold text-foreground',
              size,
            )}
          >
            {initialsOf(name)}
          </span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-body-sm font-semibold text-foreground">{name}</span>
        {props.sub && (
          <span className="block truncate text-caption text-muted-foreground">
            {text(props.sub)}
          </span>
        )}
        {props.badges && props.badges.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-1">
            {props.badges.map((badge, i) => (
              <span
                key={i}
                className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground"
              >
                {text(badge)}
              </span>
            ))}
          </span>
        )}
      </span>
    </div>
  );
}

const RATIO = {
  '1:1': 'aspect-square',
  '4:3': 'aspect-[4/3]',
  '16:9': 'aspect-video',
  '3:4': 'aspect-[3/4]',
};

/** A picture with a caption, loaded only from a host the app allows (the alt text stands in otherwise). */
export function PhotoNode({
  node,
}: P<{ src: string; alt: string; caption?: string; ratio?: keyof typeof RATIO }>) {
  const { host } = useSurface();
  const { text } = useResolvers();
  const { src, alt, caption, ratio } = node.props;
  const allowed = imageAllowed(src, host.allowedImageHosts);
  return (
    <figure className="min-w-0">
      {allowed ? (
        <img
          src={src}
          alt={text(alt)}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={cn('w-full rounded-xl bg-muted object-cover', RATIO[ratio ?? '4:3'])}
        />
      ) : (
        <div
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-caption text-muted-foreground',
            RATIO[ratio ?? '4:3'],
          )}
        >
          <ImageIcon className="size-4" aria-hidden />
          <span>
            {text(alt)}
            <span className="sr-only"> (picture not loaded: this app does not allow its site)</span>
          </span>
        </div>
      )}
      {caption && (
        <figcaption className="mt-1.5 text-caption text-muted-foreground">
          {text(caption)}
        </figcaption>
      )}
    </figure>
  );
}
