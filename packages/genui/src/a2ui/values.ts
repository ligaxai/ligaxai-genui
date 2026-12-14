/**
 * Values between our dialect and A2UI's.
 *
 * Ours: a string starting with `=` is a formula, a text may hold `{{formula}}` templates, and formulas
 * name values by identifier. A2UI's: `{"@path": "/pointer"}` binds to the data model and
 * `{"@call": name, args}` calls a catalogue function. The LigaX catalogue declares two functions that
 * carry ours across unchanged — `expr` (`{"source": "emi * 12"}`) and `template` (`{"text": "…{{emi}}"}`) —
 * so a LigaX surface survives the round trip byte for byte, and a peer that does not implement them
 * still validates the message and sees exactly which value it cannot compute.
 *
 * The other direction also reads the basic catalogue's functions (`formatString`, `formatNumber`,
 * `formatCurrency`, `formatDate`, `pluralize`, `and`, `or`, `not`) into our formulas, so an A2UI agent's
 * surface renders with our components and our safe evaluator. Nothing is ever evaluated as code.
 */

import { hasTemplate } from '../template';
import { isBinding, isCall, pointerKey, type FunctionCall } from './protocol';

export const EXPR_FUNCTION = 'expr';
export const TEMPLATE_FUNCTION = 'template';

/** Our value → an A2UI dynamic value (deep). */
export function toDynamic(value: unknown): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('=')) return { '@call': EXPR_FUNCTION, args: { source: value.slice(1) } };
    if (hasTemplate(value)) return { '@call': TEMPLATE_FUNCTION, args: { text: value } };
    return value;
  }
  if (Array.isArray(value)) return value.map(toDynamic);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = toDynamic(item);
    return out;
  }
  return value;
}

/** A formula (without `=`) as an A2UI value. */
export function exprCall(source: string): FunctionCall {
  return { '@call': EXPR_FUNCTION, args: { source } };
}

/** What `fromDynamic` could not carry, so the caller can report it. */
export interface Unsupported {
  what: string;
}

/** A literal as a formula operand. */
function literal(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return JSON.stringify(typeof value === 'string' ? value : JSON.stringify(value ?? ''));
}

/**
 * An A2UI value as a formula (no leading `=`), or `undefined` when it is a plain literal or something
 * we cannot compute (reported through `unsupported`).
 */
export function formulaOf(value: unknown, unsupported: Unsupported[] = []): string | undefined {
  if (isBinding(value)) return pointerKey(value['@path']);
  if (!isCall(value)) return undefined;
  const args = value.args ?? {};
  const operand = (v: unknown) => formulaOf(v, unsupported) ?? literal(v);
  switch (value['@call']) {
    case EXPR_FUNCTION:
      return typeof args.source === 'string' ? `(${args.source})` : undefined;
    case 'not':
      return `!(${operand(args.value)})`;
    case 'and':
    case 'or': {
      const items = Array.isArray(args.values) ? args.values : [];
      return items.length
        ? `(${items.map(operand).join(value['@call'] === 'and' ? ' && ' : ' || ')})`
        : undefined;
    }
    case 'formatNumber': {
      const digits = typeof args.decimals === 'number' ? args.decimals : undefined;
      return digits === undefined
        ? `fmt(${operand(args.value)}, 'num')`
        : `fmt(round(${operand(args.value)}, ${digits}), 'num')`;
    }
    case 'formatCurrency': {
      const code =
        typeof args.currency === 'string' && /^[A-Za-z]{3}$/.test(args.currency)
          ? args.currency
          : 'USD';
      return `fmt(${operand(args.value)}, 'cur:${code.toUpperCase()}')`;
    }
    case 'formatDate':
      // Our `date` format is the person's locale; a TR35 pattern is honoured only as far as that.
      return `fmt(${operand(args.value)}, 'date')`;
    case 'pluralize': {
      const n = operand(args.value);
      const one = literal(args.one ?? args.other ?? '');
      const other = literal(args.other ?? '');
      const zero = args.zero !== undefined ? literal(args.zero) : other;
      return `(${n} == 0 ? ${zero} : ${n} == 1 ? ${one} : ${other})`;
    }
    case 'formatString': {
      const text = typeof args.value === 'string' ? args.value : '';
      return `concat(${
        formatStringParts(text, unsupported)
          .map((p) => (p.kind === 'text' ? literal(p.text) : p.formula))
          .join(', ') || "''"
      })`;
    }
    default:
      unsupported.push({ what: `function ${value['@call']}` });
      return undefined;
  }
}

type Part = { kind: 'text'; text: string } | { kind: 'formula'; formula: string };

/**
 * `"Hello, ${/user/name}!"` → text and formula parts. Supports absolute paths and nested `${…}`; a
 * relative path (only meaningful inside a list template) is resolved by the caller first; a function
 * call inside `${…}` that we do not know is reported and shown as nothing.
 */
export function formatStringParts(text: string, unsupported: Unsupported[] = []): Part[] {
  const parts: Part[] = [];
  let buffer = '';
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('\\${', i)) {
      buffer += '${';
      i += 3;
      continue;
    }
    if (text.startsWith('${', i)) {
      let depth = 1;
      let j = i + 2;
      while (j < text.length && depth > 0) {
        if (text.startsWith('${', j)) {
          depth++;
          j += 2;
          continue;
        }
        if (text[j] === '}') depth--;
        j++;
      }
      const inner = text.slice(i + 2, j - 1).trim();
      if (buffer) parts.push({ kind: 'text', text: buffer });
      buffer = '';
      const formula = interpolation(inner, unsupported);
      if (formula !== undefined) parts.push({ kind: 'formula', formula });
      i = j;
      continue;
    }
    buffer += text[i];
    i++;
  }
  if (buffer) parts.push({ kind: 'text', text: buffer });
  return parts;
}

function interpolation(inner: string, unsupported: Unsupported[]): string | undefined {
  const unwrapped =
    inner.startsWith('${') && inner.endsWith('}') ? inner.slice(2, -1).trim() : inner;
  if (unwrapped.startsWith('/')) return pointerKey(unwrapped);
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(unwrapped)) return pointerKey(`/${unwrapped}`);
  unsupported.push({ what: `formatString expression \${${unwrapped.slice(0, 40)}}` });
  return undefined;
}

/**
 * An A2UI value → ours: a literal stays itself; a binding or a computable call becomes `=formula`;
 * our `template` call becomes its text again. Objects and arrays are converted deep.
 */
export function fromDynamic(value: unknown, unsupported: Unsupported[] = []): unknown {
  if (isCall(value) && value['@call'] === TEMPLATE_FUNCTION) {
    const text = value.args?.text;
    return typeof text === 'string' ? text : '';
  }
  if (isCall(value) && value['@call'] === 'formatString') {
    // A text with interpolations reads best as one of our templates.
    const text = typeof value.args?.value === 'string' ? value.args.value : '';
    return formatStringParts(text, unsupported)
      .map((p) => (p.kind === 'text' ? p.text.replace(/\{\{/g, '{ {') : `{{${p.formula}}}`))
      .join('');
  }
  if (isBinding(value) || isCall(value)) {
    const formula = formulaOf(value, unsupported);
    if (formula === undefined) return undefined;
    // `(x)` from our own expr call reads back as written.
    const own = isCall(value) && value['@call'] === EXPR_FUNCTION;
    return `=${own ? formula.slice(1, -1) : formula}`;
  }
  if (Array.isArray(value)) return value.map((item) => fromDynamic(item, unsupported));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = fromDynamic(item, unsupported);
    return out;
  }
  return value;
}
