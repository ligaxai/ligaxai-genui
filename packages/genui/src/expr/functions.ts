/**
 * The only functions an expression can call.
 *
 * **Finance follows Excel's formulas with one deliberate difference: a payment is positive.** Excel
 * returns `PMT(…)` negative for a positive loan, because cash leaves the borrower; an answer shows a
 * person what they pay, and a model asked for "the EMI" that has to remember to negate it is the
 * derived-state mistake this language exists to remove. `rate` is always per period — the guidance
 * spells out `annualPercent/1200` for monthly, which is the error models make most.
 *
 * Series functions (`range`, `growth`, `balance`) produce arrays for charts and tables, capped at
 * `LIMITS.maxArray` elements.
 */

import { formatValue } from '../format';
import { ExprError, LIMITS, type Scalar, type Value } from './ast';

type Fn = (args: Value[]) => Value;

const num = (value: Value | undefined, name: string, position: number): number => {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
    return Number(value);
  throw new ExprError(`${name}: argument ${position + 1} must be a number`);
};

/** Numbers from arguments that may be numbers or arrays of numbers: `sum(a, b)` and `sum([a, b])` both work. */
const numbers = (args: Value[], name: string): number[] =>
  args.flatMap((arg, i) =>
    Array.isArray(arg) ? arg.map((item) => num(item, name, i)) : [num(arg, name, i)],
  );

const arity = (name: string, args: Value[], min: number, max = min) => {
  if (args.length < min || args.length > max) {
    throw new ExprError(
      `${name} takes ${min === max ? min : `${min}–${max}`} argument${max === 1 ? '' : 's'}, got ${args.length}`,
    );
  }
};

const capArray = (length: number, name: string) => {
  if (!Number.isFinite(length) || length < 0)
    throw new ExprError(`${name}: length must be a positive number`);
  if (length > LIMITS.maxArray) throw new ExprError(`${name}: at most ${LIMITS.maxArray} elements`);
};

/** The level payment that repays `pv` (and leaves `fv`) over `nper` periods at `rate` per period. */
export function payment(rate: number, nper: number, pv: number, fv = 0, type = 0): number {
  if (nper <= 0) return Number.NaN;
  if (rate === 0) return (pv + fv) / nper;
  const factor = (1 + rate) ** nper;
  return (rate * (pv * factor + fv)) / ((1 + rate * type) * (factor - 1));
}

const FUNCTIONS: Record<string, Fn> = {
  min: (args) => {
    const values = numbers(args, 'min');
    return values.length ? Math.min(...values) : Number.NaN;
  },
  max: (args) => {
    const values = numbers(args, 'max');
    return values.length ? Math.max(...values) : Number.NaN;
  },
  abs: (args) => (arity('abs', args, 1), Math.abs(num(args[0], 'abs', 0))),
  round: (args) => {
    arity('round', args, 1, 2);
    const digits =
      args.length > 1 ? Math.max(0, Math.min(10, Math.trunc(num(args[1], 'round', 1)))) : 0;
    const scale = 10 ** digits;
    // Half away from zero, as people and spreadsheets round money.
    const value = num(args[0], 'round', 0);
    return (Math.sign(value) * Math.round(Math.abs(value) * scale)) / scale;
  },
  floor: (args) => (arity('floor', args, 1), Math.floor(num(args[0], 'floor', 0))),
  ceil: (args) => (arity('ceil', args, 1), Math.ceil(num(args[0], 'ceil', 0))),
  sqrt: (args) => (arity('sqrt', args, 1), Math.sqrt(num(args[0], 'sqrt', 0))),
  pow: (args) => (arity('pow', args, 2), num(args[0], 'pow', 0) ** num(args[1], 'pow', 1)),
  clamp: (args) => {
    arity('clamp', args, 3);
    const [x, lo, hi] = [
      num(args[0], 'clamp', 0),
      num(args[1], 'clamp', 1),
      num(args[2], 'clamp', 2),
    ];
    return Math.min(Math.max(x, lo), hi);
  },
  sum: (args) => numbers(args, 'sum').reduce((a, b) => a + b, 0),
  avg: (args) => {
    const values = numbers(args, 'avg');
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : Number.NaN;
  },
  len: (args) => {
    arity('len', args, 1);
    const value = args[0];
    if (Array.isArray(value) || typeof value === 'string') return value.length;
    throw new ExprError('len: argument must be an array or text');
  },
  if: (args) => (arity('if', args, 3), truthy(args[0]) ? args[1] : args[2]),

  pmt: (args) => {
    arity('pmt', args, 3, 5);
    const [rate, nper, pv, fv = 0, type = 0] = args.map((a, i) => num(a, 'pmt', i));
    return payment(rate, nper, pv, fv, type);
  },
  pv: (args) => {
    arity('pv', args, 3, 5);
    const [rate, nper, pmt, fv = 0, type = 0] = args.map((a, i) => num(a, 'pv', i));
    if (rate === 0) return pmt * nper + fv;
    const factor = (1 + rate) ** nper;
    return ((pmt * (1 + rate * type) * (factor - 1)) / rate + fv) / factor;
  },
  fv: (args) => {
    arity('fv', args, 3, 5);
    const [rate, nper, pmt, pv = 0, type = 0] = args.map((a, i) => num(a, 'fv', i));
    if (rate === 0) return pv + pmt * nper;
    const factor = (1 + rate) ** nper;
    return pv * factor + (pmt * (1 + rate * type) * (factor - 1)) / rate;
  },
  nper: (args) => {
    arity('nper', args, 3, 5);
    const [rate, pmt, pv, fv = 0, type = 0] = args.map((a, i) => num(a, 'nper', i));
    if (pmt <= 0) return Number.NaN;
    if (rate === 0) return (pv - fv) / pmt;
    const annuity = (pmt * (1 + rate * type)) / rate;
    // Payment never covers the interest: the loan is never repaid.
    if (annuity <= pv) return Number.NaN;
    return Math.log((annuity - fv) / (annuity - pv)) / Math.log(1 + rate);
  },
  npv: (args) => {
    if (args.length < 2) throw new ExprError('npv takes a rate and cash flows');
    const rate = num(args[0], 'npv', 0);
    return numbers(args.slice(1), 'npv').reduce(
      (total, flow, i) => total + flow / (1 + rate) ** (i + 1),
      0,
    );
  },

  range: (args) => {
    arity('range', args, 2, 3);
    const [start, end, step = 1] = args.map((a, i) => num(a, 'range', i));
    if (step === 0 || Math.sign(end - start) * Math.sign(step) < 0) {
      return start === end ? [start] : [];
    }
    const count = Math.floor((end - start) / step) + 1;
    capArray(count, 'range');
    return Array.from({ length: count }, (_, i) => start + i * step);
  },
  growth: (args) => {
    arity('growth', args, 3);
    const [start, rate, periods] = args.map((a, i) => num(a, 'growth', i));
    capArray(periods + 1, 'growth');
    return Array.from({ length: Math.floor(periods) + 1 }, (_, k) => start * (1 + rate) ** k);
  },
  balance: (args) => {
    arity('balance', args, 3);
    const [principal, rate, periods] = args.map((a, i) => num(a, 'balance', i));
    capArray(periods + 1, 'balance');
    const each = payment(rate, periods, principal);
    return Array.from({ length: Math.floor(periods) + 1 }, (_, k) => {
      if (rate === 0) return Math.max(0, principal - each * k);
      const factor = (1 + rate) ** k;
      return Math.max(0, principal * factor - (each * (factor - 1)) / rate);
    });
  },

  fmt: (args) => {
    arity('fmt', args, 1, 2);
    return formatValue(args[0], typeof args[1] === 'string' ? args[1] : undefined);
  },
  concat: (args) => args.map((arg) => (typeof arg === 'string' ? arg : formatValue(arg))).join(''),
};

export const FUNCTION_NAMES: readonly string[] = Object.keys(FUNCTIONS);

export function callFunction(name: string, args: Value[]): Value {
  const fn = Object.prototype.hasOwnProperty.call(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;
  if (!fn) throw new ExprError(`Unknown function '${name}'`);
  return fn(args);
}

export function truthy(value: Value): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'number') return value !== 0 && !Number.isNaN(value);
  if (typeof value === 'string') return value.length > 0;
  return value;
}

export function isScalar(value: unknown): value is Scalar {
  return typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean';
}
