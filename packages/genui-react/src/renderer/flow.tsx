'use client';

/**
 * `flow` — a diagram the person can run like a workflow (PLAN-2026-11-16-genui-diagrams-simulator,
 * M8). The view owns the run's clock (kept in the surface store, so it is saved with the message and
 * a reload resumes or shows the finished run); the app draws it through the host's `renderFlow` (an
 * n8n / Gemini-style canvas). Without that, it draws as a plain diagram, then as text.
 */

import * as React from 'react';

import type { ComponentNode } from '@ligaxai/genui';

import { useResolvers, useSurface } from './context';
import type { FlowCase, FlowClock, FlowStepDetail } from './host';

interface CaseProps {
  name: string;
  note?: string;
  path?: Record<string, string>;
  d?: Record<string, FlowStepDetail>;
  /** The bound control's value for this case, when the parser linked one (see `linkCaseControls`). */
  value?: string;
}

interface FlowProps {
  src: string;
  d?: Record<string, FlowStepDetail>;
  path?: Record<string, string>;
  cases?: CaseProps[];
  bind?: string;
  run?: 'manual' | 'auto';
  delay?: number;
  title?: string;
}

const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/**
 * A run clock kept in the surface's `ui` state under `prefix` (`flow:<id>` or `steps:<id>`), so it
 * is saved with the message and a reload resumes the run or shows it finished.
 */
export function useViewClock(prefix: string): FlowClock {
  const { runtime, dispatch } = useSurface();
  const t0Raw = runtime.ui[`${prefix}:t0`];
  const t0 = typeof t0Raw === 'number' && t0Raw > 0 ? t0Raw : null;
  const t = num(runtime.ui[`${prefix}:t`], -1);
  const speed = num(runtime.ui[`${prefix}:speed`], 1);
  const set = React.useCallback<FlowClock['set']>(
    (patch) => {
      if ('t' in patch && patch.t !== undefined)
        dispatch({ type: 'ui', key: `${prefix}:t`, value: patch.t });
      if ('speed' in patch && patch.speed !== undefined)
        dispatch({ type: 'ui', key: `${prefix}:speed`, value: patch.speed });
      // 0 is "paused" (a ui value cannot be removed, only replaced).
      if ('t0' in patch) dispatch({ type: 'ui', key: `${prefix}:t0`, value: patch.t0 ?? 0 });
    },
    [dispatch, prefix],
  );
  return React.useMemo(() => ({ t0, t, speed, set }), [t0, t, speed, set]);
}

export const useFlowClock = (id: string) => useViewClock(`flow:${id}`);

/** The clock's time, ticking while it plays and stopping itself at `total`. */
export function useClockTime(clock: FlowClock, total: number): number {
  const playing = clock.t0 !== null;
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!playing) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [playing]);
  const t = playing ? (now - clock.t0!) * clock.speed : clock.t;
  React.useEffect(() => {
    if (playing && t >= total) clock.set({ t: total, t0: null });
  }, [playing, t, total, clock]);
  return t;
}

/**
 * A case's step details over the shared ones, field by field (a case that only changes the credit
 * agent's score keeps the shared log), with every `fail` expression evaluated against the view.
 */
export function mergeDetails(
  shared: Record<string, FlowStepDetail> | undefined,
  own: Record<string, FlowStepDetail> | undefined,
  condition: (source: string) => boolean,
): Record<string, FlowStepDetail> | undefined {
  if (!shared && !own) return undefined;
  const out: Record<string, FlowStepDetail> = {};
  for (const id of new Set([...Object.keys(shared ?? {}), ...Object.keys(own ?? {})])) {
    const detail = { ...shared?.[id], ...own?.[id] };
    const fail = (detail as { fail?: boolean | string }).fail;
    out[id] = {
      ...detail,
      fail: typeof fail === 'string' ? condition(fail) : fail,
    };
  }
  return out;
}

const sameName = (a: unknown, b: string) =>
  typeof a === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

export function FlowNode({ node }: { node: ComponentNode }) {
  const { host, streaming, inPanel, values, runtime, dispatch } = useSurface();
  const props = node.props as unknown as FlowProps;
  const clock = useFlowClock(node.id);
  const { condition } = useResolvers();

  // A step's `fail` may be an expression over the view's values: the run follows the view's numbers.
  const resolve = React.useCallback(
    (shared: Record<string, FlowStepDetail> | undefined, own?: Record<string, FlowStepDetail>) =>
      mergeDetails(shared, own, condition),
    [condition],
  );
  const details = React.useMemo(() => resolve(props.d), [resolve, props.d]);

  // Scenarios: the same process run for a different applicant, ticket or order. Each case's branches
  // and findings are merged over the shared ones; the chosen one is kept in the bound view value (so
  // the rest of the view can follow it) or in this view's saved ui state.
  const cases = React.useMemo<FlowCase[] | undefined>(
    () =>
      props.cases?.length
        ? props.cases.map((c) => ({
            name: c.name,
            note: c.note,
            path: { ...props.path, ...c.path },
            details: resolve(props.d, c.d),
          }))
        : undefined,
    [props.cases, props.path, props.d, resolve],
  );
  const caseKey = `flow:${node.id}:case`;
  const chosen = props.bind ? values[props.bind] : runtime.ui[caseKey];
  const caseIndex = cases
    ? Math.max(
        0,
        (props.cases ?? []).findIndex(
          (c) => sameName(chosen, c.name) || (c.value !== undefined && chosen === c.value),
        ),
      )
    : 0;
  const onCase = React.useCallback(
    (index: number) => {
      const chosenCase = props.cases?.[index];
      if (chosenCase === undefined) return;
      const name = chosenCase.name;
      // A linked control keeps its own vocabulary (`password-reset`), so it still shows the choice.
      if (props.bind) dispatch({ type: 'set', key: props.bind, value: chosenCase.value ?? name });
      else dispatch({ type: 'ui', key: caseKey, value: name });
    },
    [dispatch, props.bind, props.cases, caseKey],
  );
  // Choosing another case — here or in a select bound to the same value — plays it from the start.
  const shown = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!cases || streaming) return;
    if (shown.current !== null && shown.current !== caseIndex) clock.set({ t: 0, t0: Date.now() });
    shown.current = caseIndex;
  }, [cases, caseIndex, streaming, clock]);
  const active = cases?.[caseIndex];

  if (host.renderFlow) {
    return (
      <div className="min-w-0">
        {host.renderFlow({
          id: node.id,
          title: props.title,
          source: props.src,
          details: active ? active.details : details,
          path: active ? active.path : props.path,
          cases,
          caseIndex: cases ? caseIndex : undefined,
          onCase: cases ? onCase : undefined,
          delay: props.delay,
          autoRun: props.run === 'auto',
          streaming,
          clock,
          expanded: inPanel,
        })}
      </div>
    );
  }
  if (host.renderDiagram) return <div className="min-w-0">{host.renderDiagram(props.src)}</div>;
  return (
    <pre className="overflow-x-auto rounded-xl border border-border bg-muted px-4 py-3 text-sm">
      {props.src}
    </pre>
  );
}

/** Pull a string field out of a JSON line that is still arriving (escapes decoded, unterminated ok). */
export function partialStringField(line: string, key: string): string | null {
  const match = new RegExp(`"${key}"\\s*:\\s*"`).exec(line);
  if (!match) return null;
  let out = '';
  for (let i = match.index + match[0].length; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') return out;
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = line[++i];
    if (next === undefined) break;
    if (next === 'n') out += '\n';
    else if (next === 't') out += '\t';
    else if (next === 'u') {
      const hex = line.slice(i + 1, i + 5);
      if (hex.length < 4) break;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 4;
    } else out += next;
  }
  return out;
}
