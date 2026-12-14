/**
 * What a person did to a surface, kept apart from what the model wrote.
 *
 * The **definition** (header state, `set` lines, derived expressions, components) belongs to the model
 * and changes only when it writes. The **overrides** belong to the person: every value they moved,
 * typed or chose. The values a surface shows are `definition.state` with the overrides on top, then
 * the derived values computed from both. Keeping the two apart is what makes Reset exact (drop the
 * overrides), what keeps a saved state small (only what differs), and what lets a person's work
 * survive the model revising the surface (`rebaseOverrides`).
 *
 * `ui` holds view state that is not a value — which preset is chosen, how far a workflow has played —
 * saved alongside so a reload restores the view as it was left.
 */

import type { Scalar, Value } from './expr/ast';
import type { SurfaceDefinition } from './parse-pure';
import { resolveDerived, type Resolved } from './derive-pure';

export interface SurfaceRuntime {
  overrides: Record<string, Value>;
  /** Earlier `overrides`, most recent last, for Undo. */
  history: Record<string, Value>[];
  ui: Record<string, Value>;
}

export const EMPTY_RUNTIME: SurfaceRuntime = Object.freeze({
  overrides: {},
  history: [],
  ui: {},
}) as SurfaceRuntime;

export const HISTORY_LIMIT = 50;
/** The saved form of a runtime: `overrides` and `ui`, never the history. */
export const PERSIST_LIMIT_BYTES = 16 * 1024;

export type RuntimeAction =
  | { type: 'set'; key: string; value: Value }
  | { type: 'setMany'; values: Record<string, Value> }
  | { type: 'reset' }
  | { type: 'undo' }
  | { type: 'ui'; key: string; value: Value }
  | { type: 'restore'; runtime: Pick<SurfaceRuntime, 'overrides' | 'ui'> };

/** The input bound to a state key, if any — its range is the key's range. */
function boundInput(def: SurfaceDefinition, key: string) {
  for (const id of def.order) {
    const node = def.components[id];
    if (node.props.bind === key) return node;
  }
  return undefined;
}

/**
 * A value made fit for its key: a number for a numeric key (clamped to its slider or field's range),
 * text for text, true/false for a switch. `undefined` when it cannot be — the change is then ignored.
 */
export function coerce(def: SurfaceDefinition, key: string, value: Value): Value | undefined {
  if (!(key in def.state)) return undefined;
  const base = def.state[key];
  if (typeof base === 'number') {
    const n =
      typeof value === 'number'
        ? value
        : typeof value === 'string'
          ? Number(value.replace(/[, _]/g, ''))
          : NaN;
    if (!Number.isFinite(n)) return undefined;
    const input = boundInput(def, key);
    const min = typeof input?.props.min === 'number' ? input.props.min : -Infinity;
    const max = typeof input?.props.max === 'number' ? input.props.max : Infinity;
    return Math.min(max, Math.max(min, n));
  }
  if (typeof base === 'boolean')
    return typeof value === 'boolean' ? value : value === 'true' || value === 1;
  if (typeof base === 'string') return Array.isArray(value) ? value.join(', ') : String(value);
  if (Array.isArray(base)) return Array.isArray(value) ? value : undefined;
  return undefined;
}

function equalValue(a: Value | undefined, b: Value | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Overrides with `changes` applied; a value equal to the definition's is not an override at all. */
function withChanges(
  def: SurfaceDefinition,
  overrides: Record<string, Value>,
  changes: Record<string, Value>,
) {
  const next = { ...overrides };
  let changed = false;
  for (const [key, raw] of Object.entries(changes)) {
    const value = coerce(def, key, raw);
    if (value === undefined) continue;
    if (equalValue(def.state[key], value)) {
      if (key in next) {
        delete next[key];
        changed = true;
      }
    } else if (!equalValue(next[key], value)) {
      next[key] = value;
      changed = true;
    }
  }
  return changed ? next : overrides;
}

export function reduceRuntime(
  def: SurfaceDefinition,
  runtime: SurfaceRuntime,
  action: RuntimeAction,
): SurfaceRuntime {
  switch (action.type) {
    case 'set':
    case 'setMany': {
      const changes = action.type === 'set' ? { [action.key]: action.value } : action.values;
      const overrides = withChanges(def, runtime.overrides, changes);
      if (overrides === runtime.overrides) return runtime;
      return {
        ...runtime,
        overrides,
        history: [...runtime.history, runtime.overrides].slice(-HISTORY_LIMIT),
      };
    }
    case 'reset':
      if (!Object.keys(runtime.overrides).length && !Object.keys(runtime.ui).length) return runtime;
      return {
        overrides: {},
        ui: {},
        history: [...runtime.history, runtime.overrides].slice(-HISTORY_LIMIT),
      };
    case 'undo': {
      if (!runtime.history.length) return runtime;
      const previous = runtime.history[runtime.history.length - 1];
      return {
        ...runtime,
        overrides: previous,
        history: runtime.history.slice(0, -1),
      };
    }
    case 'ui':
      if (equalValue(runtime.ui[action.key], action.value)) return runtime;
      return { ...runtime, ui: { ...runtime.ui, [action.key]: action.value } };
    case 'restore':
      return {
        overrides: rebaseOverrides(def, action.runtime.overrides).kept,
        ui: { ...action.runtime.ui },
        history: [],
      };
  }
}

/** Everything a surface shows: the definition's state, the person's overrides, and the derived values. */
export function resolveValues(def: SurfaceDefinition, runtime: SurfaceRuntime): Resolved {
  return resolveDerived({ ...def.state, ...runtime.overrides }, def.derive);
}

/**
 * A person's overrides carried onto a revised definition: kept where the key still exists and the
 * value still fits it (same kind, within the range), dropped — and named — where it no longer does.
 */
export function rebaseOverrides(
  def: SurfaceDefinition,
  overrides: Record<string, Value>,
): { kept: Record<string, Value>; dropped: string[] } {
  const kept: Record<string, Value> = {};
  const dropped: string[] = [];
  for (const [key, value] of Object.entries(overrides)) {
    const fitted = coerce(def, key, value);
    if (
      fitted === undefined ||
      !equalValue(fitted, value) ||
      typeof def.state[key] !== typeof value
    ) {
      dropped.push(key);
      continue;
    }
    if (!equalValue(def.state[key], fitted)) kept[key] = fitted;
  }
  return { kept, dropped };
}

/** The saved form, or `undefined` when it is too large to save (the surface still works, unsaved). */
export function persistable(
  runtime: SurfaceRuntime,
): { overrides: Record<string, Value>; ui: Record<string, Value> } | undefined {
  const saved = { overrides: runtime.overrides, ui: runtime.ui };
  return JSON.stringify(saved).length <= PERSIST_LIMIT_BYTES ? saved : undefined;
}

export function isScalarValue(value: unknown): value is Scalar {
  return typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean';
}
