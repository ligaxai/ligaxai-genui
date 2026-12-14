/**
 * The expression language of interactive answers: its values, its syntax tree, its errors.
 *
 * Deliberately small. A model writes these to compute what a surface shows from what a person set —
 * an EMI from a loan amount, a ratio from two incomes, whether a policy check fails. The research
 * behind the programme found that most failures of generated UI are in exactly this derived state,
 * so it is a closed, deterministic language with no way out: numbers, strings, booleans and flat
 * arrays; arithmetic, comparison and logic; and a fixed list of functions. No member access, no
 * assignment, no loops, nothing that reaches past the values it was handed.
 */

export type Scalar = number | string | boolean;
export type Value = Scalar | Scalar[];

export type Node =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'bool'; v: boolean }
  | { k: 'id'; name: string }
  | { k: 'arr'; items: Node[] }
  | { k: 'un'; op: '-' | '!'; a: Node }
  | { k: 'bin'; op: BinaryOp; a: Node; b: Node }
  | { k: 'tern'; c: Node; a: Node; b: Node }
  | { k: 'call'; fn: string; args: Node[] };

export type BinaryOp =
  '+' | '-' | '*' | '/' | '%' | '^' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '&&' | '||';

/** Every failure the language reports — compile or evaluate — with a message a model can act on. */
export class ExprError extends Error {
  constructor(
    message: string,
    /** Character offset in the source, when the error has a place. */
    readonly at?: number,
  ) {
    super(message);
    this.name = 'ExprError';
  }
}

export const LIMITS = {
  /** Characters per expression. */
  maxLength: 500,
  /** Nesting depth of the syntax tree. */
  maxDepth: 32,
  /** Node evaluations (array elements count) per evaluation. */
  maxSteps: 10_000,
  /** Elements in an array a function produces (`range`, `growth`, `balance`). */
  maxArray: 2_000,
} as const;
