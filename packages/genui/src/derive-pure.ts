/**
 * Derived values, computed in dependency order.
 *
 * `{"derive": {"emi": "pmt(rate/1200, months, loan)", "foir": "(emi + emis) / income * 100"}}` —
 * `foir` reads `emi`, so `emi` is computed first. The order is planned once per set of expressions
 * (Kahn's algorithm) and reused on every slider movement. Names caught in a cycle, and names that
 * depend on a failed one, show "—" with a reason rather than taking the surface down.
 */

import type { Value } from './expr/ast';
import { compile, evaluate } from './expr/evaluate';

export interface DerivePlan {
  /** Evaluation order. */
  order: string[];
  /** Names that can never be computed, with why. */
  blocked: Record<string, string>;
}

const plans = new WeakMap<Record<string, string>, DerivePlan>();

export function planDerived(derive: Record<string, string>): DerivePlan {
  const cached = plans.get(derive);
  if (cached) return cached;

  const names = Object.keys(derive);
  const blocked: Record<string, string> = {};
  const deps = new Map<string, string[]>();
  for (const name of names) {
    try {
      const reads = [...compile(derive[name]).reads].filter(
        (read) => read !== name && read in derive,
      );
      if (compile(derive[name]).reads.has(name)) {
        blocked[name] = `"${name}" refers to itself`;
        continue;
      }
      deps.set(name, reads);
    } catch (error) {
      blocked[name] = error instanceof Error ? error.message : String(error);
    }
  }

  // Kahn: repeatedly take the names whose dependencies are all placed.
  const order: string[] = [];
  const placed = new Set<string>();
  const pending = new Set(deps.keys());
  let progressed = true;
  while (pending.size && progressed) {
    progressed = false;
    for (const name of pending) {
      const needs = deps.get(name)!;
      if (needs.some((dep) => dep in blocked)) {
        blocked[name] =
          `depends on "${needs.find((dep) => dep in blocked)}", which cannot be computed`;
        pending.delete(name);
        progressed = true;
        continue;
      }
      if (needs.every((dep) => placed.has(dep))) {
        order.push(name);
        placed.add(name);
        pending.delete(name);
        progressed = true;
      }
    }
  }
  for (const name of pending) blocked[name] = 'part of a cycle of derived values';

  const plan = { order, blocked };
  plans.set(derive, plan);
  return plan;
}

export interface Resolved {
  values: Record<string, Value>;
  /** Derived names that failed this time, with why. */
  errors: Record<string, string>;
}

/** State and derived values together, ready for the renderer and for expressions in props. */
export function resolveDerived(
  base: Record<string, Value>,
  derive: Record<string, string>,
): Resolved {
  const values: Record<string, Value> = { ...base };
  const plan = planDerived(derive);
  const errors: Record<string, string> = { ...plan.blocked };
  const lookup = (name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? values[name] : undefined;
  for (const name of plan.order) {
    try {
      values[name] = evaluate(derive[name], lookup);
    } catch (error) {
      errors[name] = error instanceof Error ? error.message : String(error);
    }
  }
  return { values, errors };
}
