/**
 * Evaluating a syntax tree against a surface's values, within a fixed budget.
 *
 * Identifiers resolve through a lookup the caller supplies — the surface's state and derived values
 * — and nothing else: there is no global scope, no member access, and the lookup is checked with
 * `hasOwnProperty` by its owner, so `constructor` or `__proto__` resolve to nothing. Every node visited
 * costs a step; a runaway expression stops at `LIMITS.maxSteps` instead of freezing a slider.
 */

import { ExprError, LIMITS, type Node, type Scalar, type Value } from './ast';
import { callFunction, isScalar, truthy } from './functions';
import { identifiersOf, parseExpression } from './parse';

export type Lookup = (name: string) => Value | undefined;

export interface Compiled {
  source: string;
  tree: Node;
  /** Identifiers read: the expression's dependencies. */
  reads: ReadonlySet<string>;
}

const compiled = new Map<string, Compiled | ExprError>();
const COMPILE_CACHE_LIMIT = 2_000;

/** Parse once per distinct source; every surface on the page shares the cache. */
export function compile(source: string): Compiled {
  const hit = compiled.get(source);
  if (hit instanceof ExprError) throw hit;
  if (hit) return hit;
  let result: Compiled | ExprError;
  try {
    const tree = parseExpression(source);
    result = { source, tree, reads: identifiersOf(tree) };
  } catch (error) {
    result = error instanceof ExprError ? error : new ExprError(String(error));
  }
  if (compiled.size >= COMPILE_CACHE_LIMIT) compiled.clear();
  compiled.set(source, result);
  if (result instanceof ExprError) throw result;
  return result;
}

export function evaluate(expression: Compiled | string, lookup: Lookup): Value {
  const { tree } = typeof expression === 'string' ? compile(expression) : expression;
  let steps = 0;

  const visit = (node: Node): Value => {
    if (++steps > LIMITS.maxSteps) throw new ExprError('Expression took too many steps');
    switch (node.k) {
      case 'num':
        return node.v;
      case 'str':
        return node.v;
      case 'bool':
        return node.v;
      case 'id': {
        const value = lookup(node.name);
        if (value === undefined) throw new ExprError(`Unknown name '${node.name}'`);
        return value;
      }
      case 'arr': {
        const items = node.items.map(visit);
        if (!items.every(isScalar)) throw new ExprError('Arrays cannot contain arrays');
        return items as Scalar[];
      }
      case 'un': {
        const value = visit(node.a);
        return node.op === '!' ? !truthy(value) : -toNumber(value, '-');
      }
      case 'tern':
        return truthy(visit(node.c)) ? visit(node.a) : visit(node.b);
      case 'call': {
        const args = node.args.map(visit);
        steps += args.reduce<number>((n, arg) => n + (Array.isArray(arg) ? arg.length : 0), 0);
        const result = callFunction(node.fn, args);
        if (Array.isArray(result)) steps += result.length;
        return result;
      }
      case 'bin':
        return binary(node.op, node.a, node.b);
    }
  };

  const binary = (op: string, aNode: Node, bNode: Node): Value => {
    // Short-circuit, as people expect `x > 0 && y / x > 2` to be safe when x is 0.
    if (op === '&&') return truthy(visit(aNode)) ? truthy(visit(bNode)) : false;
    if (op === '||') return truthy(visit(aNode)) ? true : truthy(visit(bNode));
    const a = visit(aNode);
    const b = visit(bNode);
    switch (op) {
      case '+':
        if (typeof a === 'string' || typeof b === 'string') return `${display(a)}${display(b)}`;
        return toNumber(a, op) + toNumber(b, op);
      case '-':
        return toNumber(a, op) - toNumber(b, op);
      case '*':
        return toNumber(a, op) * toNumber(b, op);
      case '/':
        return toNumber(a, op) / toNumber(b, op);
      case '%':
        return toNumber(a, op) % toNumber(b, op);
      case '^':
        return toNumber(a, op) ** toNumber(b, op);
      case '==':
        return equal(a, b);
      case '!=':
        return !equal(a, b);
      default:
        return compare(op, a, b);
    }
  };

  return visit(tree);
}

function toNumber(value: Value, op: string): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
    return Number(value);
  throw new ExprError(`'${op}' needs numbers`);
}

function display(value: Value): string {
  return Array.isArray(value) ? value.join(', ') : String(value);
}

function equal(a: Value, b: Value): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
  // A select stores text; a model compares it to a number. "2" == 2 is what both of them mean.
  if (typeof a !== typeof b && (typeof a === 'number' || typeof b === 'number')) {
    const [x, y] = [Number(a), Number(b)];
    return Number.isFinite(x) && x === y;
  }
  return a === b;
}

function compare(op: string, a: Value, b: Value): boolean {
  const both = typeof a === 'string' && typeof b === 'string';
  const x = both ? a : toNumber(a, op);
  const y = both ? b : toNumber(b, op);
  switch (op) {
    case '<':
      return x < y;
    case '<=':
      return x <= y;
    case '>':
      return x > y;
    default:
      return x >= y;
  }
}

/** Evaluate, and turn any failure into `undefined` — for a value that should show "—", not throw in render. */
export function tryEvaluate(source: string, lookup: Lookup): { value?: Value; error?: string } {
  try {
    return { value: evaluate(source, lookup) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}
