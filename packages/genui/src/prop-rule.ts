/**
 * A prop's value rule in a few words, for a model to read: `one of: low, medium, high`, `number ≥ 0`,
 * `text, at most 120 characters`, then the schema's own `.describe()` text.
 *
 * Read from the app's zod schema when its catalogue is defined, so the rule a model is told and the rule
 * the parser enforces are the same schema. It travels as a non-validating `description` in the A2UI
 * catalogue JSON (`a2uiCatalog`) and is printed in the app-components notes of the guidance.
 */

/** The wrapper kinds that only change whether a value may be missing, not what it may be. */
const WRAPPERS = new Set([
  'optional',
  'nullable',
  'default',
  'prefault',
  'catch',
  'readonly',
  'nonoptional',
]);

interface ZodLike {
  def?: {
    type?: string;
    innerType?: unknown;
    out?: unknown;
    values?: unknown[];
    element?: unknown;
  };
  description?: string;
  options?: unknown[];
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
}

/**
 * A prop's value rule in a few words, read from its zod schema: `one of: low, medium, high`,
 * `number ≥ 0`, `text, at most 120 characters`, then the schema's own `.describe()` text. Empty when the
 * schema says nothing a model could use (an app's Standard Schema, `z.unknown()`).
 */
export function propRule(schema: unknown, depth = 0): string {
  let s = schema as ZodLike | undefined;
  let described = s?.description;
  for (let i = 0; s?.def && i < 8; i++) {
    const t = s.def.type;
    if (t && WRAPPERS.has(t)) s = s.def.innerType as ZodLike;
    else if (t === 'pipe') s = s.def.out as ZodLike;
    else break;
    described ??= s?.description;
  }
  if (!s?.def) return '';
  const quote = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
  let rule = '';
  switch (s.def.type) {
    case 'enum':
      rule = `one of: ${(s.options ?? []).slice(0, 12).map(quote).join(', ')}`;
      break;
    case 'literal':
      rule = `exactly ${(s.def.values ?? []).map(quote).join(' or ')}`;
      break;
    case 'string': {
      const parts = ['text'];
      if (typeof s.maxLength === 'number') parts.push(`at most ${s.maxLength} characters`);
      rule = parts.join(', ');
      break;
    }
    case 'number': {
      const lo = s.minValue;
      const hi = s.maxValue;
      const finite = (n: number | null | undefined): n is number =>
        typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < Number.MAX_SAFE_INTEGER;
      rule =
        finite(lo) && finite(hi)
          ? `number from ${lo} to ${hi}`
          : finite(lo)
            ? `number ≥ ${lo}`
            : finite(hi)
              ? `number ≤ ${hi}`
              : 'number';
      break;
    }
    case 'boolean':
      rule = 'true or false';
      break;
    case 'array': {
      const inner = depth < 1 ? propRule(s.def.element, depth + 1) : '';
      rule = inner ? `list of (${inner})` : 'list';
      break;
    }
    case 'object':
      rule = 'object';
      break;
  }
  const text = [rule, described?.trim()].filter(Boolean).join('. ');
  return text.length > 120 ? `${text.slice(0, 119)}…` : text;
}
