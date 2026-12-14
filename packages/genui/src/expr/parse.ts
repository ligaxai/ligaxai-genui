/**
 * Source text → syntax tree, by a Pratt parser.
 *
 * Hand-written rather than borrowed, and the reasons are recorded in DECISIONS (2026-11-14):
 * `expr-eval` has an unfixed prototype-pollution-to-RCE advisory, `filtrex` compiles with
 * `new Function`, CEL refuses to multiply an integer by a decimal (fatal for money), and json-logic
 * is token-heavy JSON models nest wrongly. This one is the size of the language and nothing more.
 *
 * Forgiving where models are predictably loose: `and` / `or` / `not` are accepted beside `&&` / `||`
 * / `!`, and a single `=` is reported as "did you mean ==" rather than as noise.
 */

import { ExprError, LIMITS, type BinaryOp, type Node } from './ast';

type Token =
  | { t: 'num'; v: number; at: number }
  | { t: 'str'; v: string; at: number }
  | { t: 'id'; v: string; at: number }
  | { t: 'op'; v: string; at: number }
  | { t: 'end'; at: number };

// `===` and `!==` first: JavaScript's equality, which models write by habit (Claude did, live on dev
// 2026-11-15). They mean `==` / `!=` here — the language has no type coercion to be strict about.
/** Namespaces models put before a value's name; the name alone is meant. */
const SCOPE_PREFIXES = new Set(['state', 'derived', 'derive', 'values', 'data']);

const STRICT_ALIASES: Record<string, string> = { '===': '==', '!==': '!=' };

const OPERATORS = [
  '===',
  '!==',
  '&&',
  '||',
  '==',
  '!=',
  '<=',
  '>=',
  '+',
  '-',
  '*',
  '/',
  '%',
  '^',
  '<',
  '>',
  '!',
  '?',
  ':',
  '(',
  ')',
  '[',
  ']',
  ',',
];

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const match = /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/.exec(src.slice(i));
      if (!match) throw new ExprError('Malformed number', i);
      tokens.push({ t: 'num', v: Number(match[0]), at: i });
      i += match[0].length;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      let text = '';
      while (j < src.length && src[j] !== ch) {
        if (src[j] === '\\' && j + 1 < src.length) {
          text += src[j + 1];
          j += 2;
          continue;
        }
        text += src[j++];
      }
      if (j >= src.length) throw new ExprError('Unterminated string', i);
      tokens.push({ t: 'str', v: text, at: i });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      const word = match[0];
      // `state.loan` / `derived.ltv` name `loan` / `ltv`: the surface has one flat namespace, so the
      // prefix has one reading (GPT 6 Luna on dev, 2026-11-15). Any other `.` is still refused.
      if (
        SCOPE_PREFIXES.has(word) &&
        src[i + word.length] === '.' &&
        /[A-Za-z_]/.test(src[i + word.length + 1] ?? '')
      ) {
        i += word.length + 1;
        continue;
      }
      // Word operators, accepted because models write them.
      if (word === 'and') tokens.push({ t: 'op', v: '&&', at: i });
      else if (word === 'or') tokens.push({ t: 'op', v: '||', at: i });
      else if (word === 'not') tokens.push({ t: 'op', v: '!', at: i });
      else tokens.push({ t: 'id', v: word, at: i });
      i += word.length;
      continue;
    }
    const op = OPERATORS.find((candidate) => src.startsWith(candidate, i));
    if (op) {
      tokens.push({ t: 'op', v: STRICT_ALIASES[op] ?? op, at: i });
      i += op.length;
      continue;
    }
    if (ch === '=') throw new ExprError("Use '==' to compare", i);
    if (ch === '.') throw new ExprError('Property access is not supported', i);
    throw new ExprError(`Unexpected character '${ch}'`, i);
  }
  tokens.push({ t: 'end', at: src.length });
  return tokens;
}

/** Left binding power of each infix operator; higher binds tighter. */
const INFIX: Record<string, number> = {
  '?': 1,
  '||': 2,
  '&&': 3,
  '==': 4,
  '!=': 4,
  '<': 5,
  '<=': 5,
  '>': 5,
  '>=': 5,
  '+': 6,
  '-': 6,
  '*': 7,
  '/': 7,
  '%': 7,
  '^': 9,
};
/** Unary minus and not bind looser than `^`, so `-2^2` is `-(2^2)` as in mathematics. */
const PREFIX_BP = 8;

// A Map, not an object literal: `LITERALS['constructor']` on a plain object is `Object` itself — the
// one way out of this language a lookup table could open.
const LITERALS: ReadonlyMap<string, Node> = new Map<string, Node>([
  ['true', { k: 'bool', v: true }],
  ['false', { k: 'bool', v: false }],
]);

export function parseExpression(src: string): Node {
  if (src.length > LIMITS.maxLength) {
    throw new ExprError(`Expression longer than ${LIMITS.maxLength} characters`);
  }
  const tokens = tokenize(src);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const expectOp = (value: string) => {
    const token = next();
    if (token.t !== 'op' || token.v !== value) {
      throw new ExprError(`Expected '${value}'`, token.at);
    }
  };

  const parse = (minBp: number, depth: number): Node => {
    if (depth > LIMITS.maxDepth) throw new ExprError('Expression nested too deeply');
    const token = next();
    let left: Node;

    switch (token.t) {
      case 'num':
        left = { k: 'num', v: token.v };
        break;
      case 'str':
        left = { k: 'str', v: token.v };
        break;
      case 'id': {
        const after = peek();
        if (after.t === 'op' && after.v === '(') {
          next();
          const args: Node[] = [];
          if (!(peek().t === 'op' && (peek() as { v: string }).v === ')')) {
            for (;;) {
              args.push(parse(0, depth + 1));
              const sep = next();
              if (sep.t === 'op' && sep.v === ')') break;
              if (!(sep.t === 'op' && sep.v === ','))
                throw new ExprError("Expected ',' or ')'", sep.at);
            }
          } else {
            next();
          }
          left = { k: 'call', fn: token.v, args };
        } else {
          left = LITERALS.get(token.v) ?? { k: 'id', name: token.v };
        }
        break;
      }
      case 'op':
        if (token.v === '(') {
          left = parse(0, depth + 1);
          expectOp(')');
        } else if (token.v === '[') {
          const items: Node[] = [];
          if (!(peek().t === 'op' && (peek() as { v: string }).v === ']')) {
            for (;;) {
              items.push(parse(0, depth + 1));
              const sep = next();
              if (sep.t === 'op' && sep.v === ']') break;
              if (!(sep.t === 'op' && sep.v === ','))
                throw new ExprError("Expected ',' or ']'", sep.at);
            }
          } else {
            next();
          }
          left = { k: 'arr', items };
        } else if (token.v === '-' || token.v === '!') {
          left = { k: 'un', op: token.v, a: parse(PREFIX_BP, depth + 1) };
        } else if (token.v === '+') {
          left = parse(PREFIX_BP, depth + 1);
        } else {
          throw new ExprError(`Unexpected '${token.v}'`, token.at);
        }
        break;
      case 'end':
        throw new ExprError('Expression ended early', token.at);
    }

    for (;;) {
      const op = peek();
      if (op.t !== 'op') {
        if (op.t === 'end') break;
        throw new ExprError('Expected an operator', op.at);
      }
      const bp = Object.prototype.hasOwnProperty.call(INFIX, op.v) ? INFIX[op.v] : undefined;
      // Stop at anything binding looser than the caller asked for. Left-associativity comes from parsing
      // the right operand at `bp + 1` below; `^` and `?:` parse theirs at `bp`, which makes them right-associative.
      if (bp === undefined || bp < minBp) break;
      next();
      if (op.v === '?') {
        const a = parse(0, depth + 1);
        expectOp(':');
        // Right-associative: `a ? b : c ? d : e` is `a ? b : (c ? d : e)`.
        const b = parse(bp, depth + 1);
        left = { k: 'tern', c: left, a, b };
        continue;
      }
      // `^` is right-associative; everything else is left.
      const right = parse(op.v === '^' ? bp : bp + 1, depth + 1);
      left = { k: 'bin', op: op.v as BinaryOp, a: left, b: right };
    }
    return left;
  };

  const tree = parse(0, 0);
  const rest = peek();
  if (rest.t !== 'end') throw new ExprError('Unexpected text after the expression', rest.at);
  return tree;
}

/** The identifiers an expression reads — its dependencies on state and on other derived values. */
export function identifiersOf(node: Node, out: Set<string> = new Set()): Set<string> {
  switch (node.k) {
    case 'id':
      out.add(node.name);
      break;
    case 'arr':
      node.items.forEach((item) => identifiersOf(item, out));
      break;
    case 'un':
      identifiersOf(node.a, out);
      break;
    case 'bin':
      identifiersOf(node.a, out);
      identifiersOf(node.b, out);
      break;
    case 'tern':
      identifiersOf(node.c, out);
      identifiersOf(node.a, out);
      identifiersOf(node.b, out);
      break;
    case 'call':
      node.args.forEach((arg) => identifiersOf(arg, out));
      break;
  }
  return out;
}
