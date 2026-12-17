/**
 * A ```ligax-ui block → a surface definition, one line at a time, as the model writes it.
 *
 * **Fed the whole growing text on every render, and cheap anyway.** The chat re-renders on each
 * streamed chunk and hands this the fence's text so far. The parser remembers the prefix it has
 * consumed, applies only complete new lines, and holds a trailing half-line back until its newline
 * arrives (or the block closes). A chunk that adds no complete line costs a `startsWith` and returns
 * the same snapshot — same object, same `version` — so the surface does not re-render for prose.
 *
 * **Every line is an idempotent upsert.** Applying a line twice changes nothing; a later line with
 * the same id replaces the earlier one. That is what makes "the definition after these lines"
 * well-defined however the text was chunked, which a test checks by splitting fixtures at every
 * character.
 *
 * **A bad line costs only itself** (SPEC §2). It becomes an issue on the surface — and, for a
 * component, an error node the renderer shows in place — while everything else renders.
 *
 * **Lenient about shape, never about meaning.** The live evaluation on dev (2026-11-15) found models
 * that draw a correct view in a slightly different shape: one object pretty-printed over several
 * lines (Kimi K2.5, GLM 5), children written inline as objects instead of ids (Kimi, GLM, GPT 6
 * Luna, Claude Haiku), `"t":"root"`, a constant in `derive`, a stat's `value` naming a value without
 * its `=`, a section or card written with no `c` and its content on the very next line without
 * being named (GPT 6 Luna). Each of these has exactly one reading, so it is accepted; anything ambiguous still
 * degrades. A multi-line object that never closes, or closes as invalid JSON, is re-read line by
 * line exactly as before, so a broken line still costs only itself.
 */

import { z } from 'zod';

import { LIGAX_CATALOG, seriesPerCategory, type Catalog, type CatalogEntry } from './catalog';
import { ExprError, type Scalar, type Value } from './expr/ast';
import { compile } from './expr/evaluate';
import { templateExpressions } from './template';

export const SURFACE_LIMITS = {
  bytes: 64 * 1024,
  /**
   * A page the server compiles from verified data (Runtime intelligence — PLAN-2026-11-20-decision-model)
   * is our own bounded output, not a model's stream: it may be larger. Chat surfaces keep `bytes`.
   */
  compiledPageBytes: 192 * 1024,
  components: 200,
  stateKeys: 120,
  derived: 120,
} as const;

export interface Issue {
  level: 'error' | 'warning';
  message: string;
  /** 1-based line in the block. */
  line?: number;
  /** The component or value the issue is about. */
  ref?: string | undefined;
}

export interface ComponentNode {
  id: string;
  /** A catalog type, or `invalid` when the line could not be used. */
  type: string;
  props: Record<string, unknown>;
  /** Child ids in order (from `c`, or every tab's `c`). */
  children: string[];
  /** Visibility expression (`if`), without its `=`. */
  when?: string | undefined;
  line: number;
  /** Why the node is invalid, or what is wrong with parts of it. */
  issues?: string[] | undefined;
}

export interface SurfaceDefinition {
  id: string;
  title?: string;
  subtitle?: string;
  display: 'inline' | 'panel';
  /** Reserved height while streaming (px). */
  h?: number;
  state: Record<string, Value>;
  derive: Record<string, string>;
  components: Record<string, ComponentNode>;
  /** Component ids in arrival order. */
  order: string[];
  issues: Issue[];
  /** The block's closing fence has arrived. */
  complete: boolean;
  /** Increases whenever anything changes. */
  version: number;
  /**
   * For a surface that arrived as A2UI: the data-model pointer each state key stands for
   * (`user__name` → `/user/name`), so the person's changes go back to the right place. Absent for a
   * surface written as ligax-ui, whose keys are their own pointers (`loan` ↔ `/loan`).
   */
  paths?: Record<string, string> | undefined;
}

const SURFACE_ID = /^[a-z][a-z0-9-]{0,47}$/;
const STATE_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
const COMPONENT_ID = /^[A-Za-z][A-Za-z0-9_-]{0,47}$/;

/** A multi-line object longer than this is not a pretty-printed line; it is re-read line by line. */
const MAX_OBJECT_LINES = 400;

/**
 * How many `{`/`[` are still open at the end of `text`, ignoring brackets inside strings. Negative
 * when more close than open.
 */
function openDepth(text: string): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (const ch of text) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') depth--;
  }
  return depth;
}

/** What `repairBrackets` changed: only closers added at the end, or closers moved too. */
type Repair = { text: string; kind: 'short' | 'misplaced' };

/**
 * `text` with its brackets made whole, or null when it needs no repair or brackets cannot fix it (a
 * string still open, or a wrong closer with more than closers after it). Only brackets move, never a
 * character inside a string, so whatever the line says is kept:
 *
 * - **short** — closers left open at the end are added, in order. GPT 6 Luna and Gemini 3.8 Flash each
 *   ended a long line one or two brackets short (live on dev, 2026-11-16).
 * - **misplaced** — a closer that ends the outermost object while `,"key":` still follows is dropped,
 *   and a run of closers in the wrong order at the end is rewritten in the right one. Claude Haiku 4.5
 *   closed a whole-view line after its `derive`, then wrote `,"c":[…]` and finished with `]}` swapped;
 *   the other 5,700 characters were right (live on dev, 2026-11-16).
 */
function repairBrackets(text: string): Repair | null {
  const stack: string[] = [];
  let out = '';
  let inString = false;
  let escaped = false;
  let misplaced = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') {
      // `text.slice(i)` only on these two rare branches: at every closer it would be quadratic.
      if (stack.length === 1 && ch === '}' && stack[0] === '}' && EARLY_CLOSE.test(text.slice(i))) {
        misplaced = true;
        continue;
      }
      if (stack[stack.length - 1] === ch) stack.pop();
      else if (stack.length && /^[\]}\s]*$/.test(text.slice(i))) {
        return { text: out + [...stack].reverse().join(''), kind: 'misplaced' };
      } else return null;
    }
    out += ch;
  }
  if (inString || (!stack.length && !misplaced)) return null;
  return {
    text: out.replace(/,\s*$/, '') + [...stack].reverse().join(''),
    kind: misplaced ? 'misplaced' : 'short',
  };
}

/** The outermost object closed with another key still to come: `},"c":[`. */
const EARLY_CLOSE = /^\}\s*,\s*"[^"\\]+"\s*:/;

/** A line that is a view line on its own: a header, a derive, or a component (by id, or keyed by it). */
function isViewLine(obj: Record<string, unknown>, catalog: Catalog): boolean {
  if ('v' in obj || 'derive' in obj) return true;
  if (typeof obj.t === 'string' && typeof obj.id === 'string') return true;
  return keyedComponent(obj, catalog) !== null;
}

/**
 * A component written keyed by its id — `{"root":{"t":"stack","c":[…]}}` (GPT 6 Luna, live on dev,
 * 2026-11-16) — has one reading: `{"id":"root","t":"stack",…}`.
 */
function keyedComponent(
  obj: Record<string, unknown>,
  catalog: Catalog,
): Record<string, unknown> | null {
  const keys = Object.keys(obj);
  if (keys.length !== 1) return null;
  const [id] = keys;
  if (!COMPONENT_ID.test(id) || ['v', 'derive', 'set', 't', 'id'].includes(id)) return null;
  const inner = obj[id];
  if (!inner || typeof inner !== 'object' || Array.isArray(inner)) return null;
  const node = inner as Record<string, unknown>;
  if (typeof node.t !== 'string' || 'id' in node || !catalog.resolve(node.t)) return null;
  return { id, ...node };
}

const DERIVE_LINE = /^\{\s*"derive"\s*:\s*\{/;
const JSON_SCALAR = /^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)$/;

/**
 * A derive line with an expression written bare (`"loan":40000-down`, GPT 6 Luna on dev,
 * 2026-11-15) is not JSON, and losing the line loses every computed number in the view. Every
 * value in `derive` is an expression, so a bare one has exactly one reading: quote it. A value
 * runs to the next `,` or `}` outside brackets and strings, so `max(a,b)` stays one value. Used
 * only on derive lines, and only after strict parsing failed.
 */
function quoteBareValues(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      const end = stringEnd(text, i);
      out += text.slice(i, end);
      i = end;
      continue;
    }
    out += ch;
    i++;
    if (ch !== ':') continue;
    while (i < text.length && /\s/.test(text[i])) out += text[i++];
    if (i >= text.length || '"{['.includes(text[i])) continue;
    let depth = 0;
    let j = i;
    while (j < text.length) {
      const c = text[j];
      if (c === '"') {
        j = stringEnd(text, j);
        continue;
      }
      if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      else if (depth <= 0 && (c === ',' || c === '}')) break;
      j++;
    }
    const value = text.slice(i, j).trim();
    out += JSON_SCALAR.test(value) ? value : JSON.stringify(value);
    i = j;
  }
  return out;
}

/** The index just past the JSON string starting at `start`. */
function stringEnd(text: string, start: number): number {
  let k = start + 1;
  while (k < text.length && text[k] !== '"') k += text[k] === '\\' ? 2 : 1;
  return k + 1;
}

function parseObject(text: string): Record<string, unknown> | undefined | null {
  const trimmed = text.trim().replace(/,\s*$/, '');
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    if (!DERIVE_LINE.test(trimmed)) return undefined;
    try {
      parsed = JSON.parse(quoteBareValues(trimmed));
    } catch {
      return undefined;
    }
  }
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}

/**
 * Labels no generated form may ask for. A surface is drawn inside a trusted product; a model-written
 * field asking for a password or a card number inside it is a phishing form whatever its intent.
 */
const CREDENTIAL_LABEL =
  /\b(pass(word|code|phrase)|otp|one[- ]time (code|password|pin)|cvv|cvc|security code|card number|credit card|debit card|\bpin\b|ssn|social security|aadhaa?r|pan (number|card)|api[- ]?key|secret|private key|2fa|mfa code|verification code)\b/i;

const headerSchema = z.object({
  v: z.literal(1).or(z.number()),
  id: z.string().optional(),
  title: z.string().max(200).optional(),
  subtitle: z.string().max(300).optional(),
  display: z.enum(['inline', 'panel']).optional(),
  h: z.number().optional(),
  state: z.record(z.string(), z.unknown()).optional(),
});

function emptyDefinition(): SurfaceDefinition {
  return {
    id: 'surface',
    display: 'inline',
    state: {},
    derive: {},
    components: {},
    order: [],
    issues: [],
    complete: false,
    version: 0,
  };
}

function isScalar(value: unknown): value is Scalar {
  return typeof value === 'number'
    ? Number.isFinite(value)
    : typeof value === 'string' || typeof value === 'boolean';
}

function asValue(value: unknown): Value | undefined {
  if (isScalar(value)) return value;
  if (Array.isArray(value) && value.length <= 2000 && value.every(isScalar))
    return value as Scalar[];
  return undefined;
}

/** A model-written id made usable: lower-case, dashes, trimmed to the pattern. */
function slugify(raw: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .slice(0, 48)
    .replace(/-+$/, '');
  return slug || 'surface';
}

/** Every expression a component's props hold: `=…` strings, `{{…}}` templates and checklist `when`s. */
export function expressionsIn(value: unknown, out: string[] = [], key?: string): string[] {
  if (typeof value === 'string') {
    if (value.startsWith('=')) out.push(value.slice(1));
    else if (key === 'when') out.push(value);
    else out.push(...templateExpressions(value));
  } else if (Array.isArray(value)) {
    value.forEach((item) => expressionsIn(item, out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) expressionsIn(v, out, k);
  }
  return out;
}

function defaultFor(entry: CatalogEntry, props: Record<string, unknown>): Value {
  switch (entry.type) {
    case 'slider':
    case 'number':
      return typeof props.min === 'number' ? props.min : 0;
    case 'toggle':
    case 'checkbox':
      return false;
    case 'select':
    case 'segmented': {
      const first = (props.options as unknown[] | undefined)?.[0];
      if (typeof first === 'string') return first;
      if (first && typeof first === 'object' && 'value' in first)
        return (first as { value: string | number }).value;
      return '';
    }
    default:
      return '';
  }
}

export class SurfaceParser {
  constructor(
    /** The byte limit: `SURFACE_LIMITS.bytes` unless the caller compiled the page itself. */
    private readonly maxBytes: number = SURFACE_LIMITS.bytes,
    /** The components this surface may use. A type outside it is an error node, never drawn. */
    private readonly catalog: Catalog = LIGAX_CATALOG,
  ) {}

  private consumed = '';
  private lineNo = 0;
  private bytes = 0;
  private overLimit = false;
  /** An object opened on line `start` and not yet closed: its raw lines so far. */
  private pending: { start: number; lines: string[] } | null = null;
  /** Ids minted for inline children that have no usable id of their own, per line. */
  private minted = 0;
  /**
   * A container written with no `c` on the line just applied: the next component line, if nothing
   * names it, is its content. Cleared by every line, so only the very next one is adopted.
   */
  private awaiting: string | null = null;
  /** Children adopted that way, child → container, so `finish` can undo one a later line claimed. */
  private adopted = new Map<string, string>();
  private def: SurfaceDefinition = emptyDefinition();

  /** The definition after every complete line of `source`. Same object back when nothing changed. */
  feed(source: string, complete: boolean): SurfaceDefinition {
    if (!source.startsWith(this.consumed)) this.reset();

    const end = complete ? source.length : source.lastIndexOf('\n') + 1;
    let changed = false;
    if (end > this.consumed.length) {
      const fresh = source.slice(this.consumed.length, end);
      this.consumed = source.slice(0, end);
      const draft = this.draft();
      const lines = fresh.split('\n');
      // A chunk ending in a newline splits into one empty string too many; that is not a line. Blank
      // lines in the middle are lines, and are counted, so line numbers (and the ids derived from
      // them) do not depend on how the text happened to be chunked.
      if (fresh.endsWith('\n')) lines.pop();
      for (const raw of lines) {
        this.lineNo++;
        this.take(draft, raw);
      }
      this.def = draft;
      changed = true;
    }

    if (complete && !this.def.complete) {
      const draft = changed ? this.def : this.draft();
      if (this.pending) this.replay(draft);
      this.finish(draft);
      this.def = draft;
      changed = true;
    }

    if (changed) this.def.version++;
    return this.def;
  }

  /** The current definition, without feeding anything. */
  get snapshot(): SurfaceDefinition {
    return this.def;
  }

  private reset() {
    this.consumed = '';
    this.lineNo = 0;
    this.bytes = 0;
    this.overLimit = false;
    this.pending = null;
    this.awaiting = null;
    this.adopted = new Map();
    const version = this.def.version;
    this.def = emptyDefinition();
    // Versions never go backwards, so a memo keyed on one can never mistake new content for old.
    this.def.version = version;
  }

  /** A copy to mutate: a new definition object, with new containers for everything a line can touch. */
  private draft(): SurfaceDefinition {
    const d = this.def;
    return {
      ...d,
      state: { ...d.state },
      derive: { ...d.derive },
      components: { ...d.components },
      order: [...d.order],
      issues: [...d.issues],
    };
  }

  private issue(d: SurfaceDefinition, level: Issue['level'], message: string, ref?: string) {
    if (d.issues.length < 200) d.issues.push({ level, message, line: this.lineNo, ref });
  }

  /** One raw line: counted against the limit, then applied, or held while an object is open. */
  private take(d: SurfaceDefinition, raw: string) {
    if (this.overLimit) return;
    const line = raw.trim();
    if (!this.pending && (!line || line.startsWith('//'))) return;
    this.bytes += raw.length + 1;
    if (this.bytes > this.maxBytes) {
      this.overLimit = true;
      this.issue(
        d,
        'error',
        `The view is larger than ${this.maxBytes / 1024} KB; the rest was not read`,
      );
      return;
    }

    if (this.pending && this.pending.lines.length === 1) {
      // The held line ended in a value, not an opener (`{` `[` `,` `:`), and this line is a whole view
      // line of its own: the held one was not pretty-printed, it was short of its last brackets.
      const held = this.pending.lines[0].trim();
      const next = parseObject(line);
      if (next && isViewLine(next, this.catalog) && !/[{[,:]$/.test(held)) {
        const repair = repairBrackets(held);
        const obj = repair ? parseObject(repair.text) : undefined;
        const { start } = this.pending;
        this.pending = null;
        if (obj && repair)
          this.at(start, () => {
            this.repaired(d, repair.kind);
            this.apply(d, obj);
          });
        else this.at(start, () => this.strictError(d, undefined));
        return this.apply(d, next);
      }
    }

    if (this.pending) {
      this.pending.lines.push(raw);
      const text = this.pending.lines.join('\n');
      if (openDepth(text) > 0) {
        if (this.pending.lines.length >= MAX_OBJECT_LINES) this.replay(d);
        return;
      }
      const obj = parseObject(text);
      if (!obj) return this.replay(d);
      const { start } = this.pending;
      this.pending = null;
      return this.at(start, () => this.apply(d, obj));
    }

    const obj = parseObject(line);
    if (obj) return this.apply(d, obj);
    if (obj === undefined && line.startsWith('{') && openDepth(line) > 0) {
      // Pretty-printed: the rest of this object is on the lines that follow.
      this.pending = { start: this.lineNo, lines: [raw] };
      return;
    }
    if (obj === undefined && this.tryRepair(d, line)) return;
    this.strictError(d, obj);
  }

  /** The held lines did not make one object after all: read each on its own, as a strict parser. */
  private replay(d: SurfaceDefinition) {
    const held = this.pending;
    this.pending = null;
    if (!held) return;
    held.lines.forEach((raw, i) =>
      this.at(held.start + i, () => {
        const line = raw.trim();
        if (!line || line.startsWith('//')) return;
        const obj = parseObject(line);
        if (obj) this.apply(d, obj);
        else if (obj === undefined && this.tryRepair(d, line)) return;
        else this.strictError(d, obj);
      }),
    );
  }

  /** A line that is not JSON as written, read after `repairBrackets` — applied, and said. */
  private tryRepair(d: SurfaceDefinition, line: string): boolean {
    const repair = repairBrackets(line);
    const obj = repair ? parseObject(repair.text) : undefined;
    if (!obj || !repair) return false;
    this.repaired(d, repair.kind);
    this.apply(d, obj);
    return true;
  }

  /** Read, but said: a line's brackets were repaired. */
  private repaired(d: SurfaceDefinition, kind: Repair['kind']) {
    this.issue(
      d,
      'warning',
      kind === 'short'
        ? `Line ${this.lineNo} was missing its closing brackets; they were added`
        : `Line ${this.lineNo} had misplaced brackets; they were repaired`,
    );
  }

  private strictError(d: SurfaceDefinition, obj: null | undefined) {
    this.issue(
      d,
      'error',
      obj === null
        ? `Line ${this.lineNo} is not a JSON object`
        : `Line ${this.lineNo} is not valid JSON`,
    );
  }

  /** Runs `work` as if on line `line`: issues, and ids minted from line numbers, point there. */
  private at(line: number, work: () => void) {
    const current = this.lineNo;
    this.lineNo = line;
    try {
      work();
    } finally {
      this.lineNo = current;
    }
  }

  private apply(d: SurfaceDefinition, raw: Record<string, unknown>) {
    const obj = keyedComponent(raw, this.catalog) ?? raw;
    this.minted = 0;
    const awaiting = this.awaiting;
    this.awaiting = null;

    if ('v' in obj) {
      // A whole view as one document — the header with its `derive`, a `root` (or a `components`
      // list) holding the components inline (Claude Haiku 4.5, live on dev 2026-11-16). The same
      // information as the line-by-line form, so it is read as those lines.
      const { derive, root, components, c, ...header } = obj;
      this.applyHeader(d, header);
      if (derive !== undefined) this.applyDerive(d, derive);
      // The document itself as the root: its children in `c`.
      if (Array.isArray(c)) {
        this.applyComponent(d, { id: 'root', t: 'stack', c }, null);
      } else if (root && typeof root === 'object' && !Array.isArray(root)) {
        const node = root as Record<string, unknown>;
        this.applyComponent(d, { ...node, id: 'root', t: node.t ?? 'stack' }, null);
      } else if (Array.isArray(components)) {
        for (const component of components)
          if (component && typeof component === 'object' && !Array.isArray(component))
            this.applyComponent(d, component as Record<string, unknown>, null);
      }
      return;
    }
    if ('derive' in obj) return this.applyDerive(d, obj.derive);
    if ('set' in obj && !('t' in obj)) return this.applyState(d, obj.set, 'set');
    if ('t' in obj) return this.applyComponent(d, obj, awaiting);
    this.issue(d, 'warning', `Line ${this.lineNo} is not a header, derive, set or component line`);
  }

  private applyHeader(d: SurfaceDefinition, obj: Record<string, unknown>) {
    const header = headerSchema.safeParse(obj);
    if (!header.success) {
      this.issue(d, 'error', 'The header line is malformed');
      return;
    }
    const { id, title, subtitle, display, h, state } = header.data;
    if (id !== undefined) {
      d.id = SURFACE_ID.test(id) ? id : slugify(id);
      if (d.id !== id) this.issue(d, 'warning', `Surface id "${id}" was changed to "${d.id}"`);
    }
    if (title !== undefined) d.title = title;
    if (subtitle !== undefined) d.subtitle = subtitle;
    if (display !== undefined) d.display = display;
    if (h !== undefined) d.h = Math.min(1200, Math.max(120, Math.round(h)));
    if (state) this.applyState(d, state, 'state');
  }

  private applyState(d: SurfaceDefinition, raw: unknown, where: string) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      this.issue(d, 'error', `"${where}" must be an object of values`);
      return;
    }
    for (const [key, rawValue] of Object.entries(raw)) {
      if (!STATE_KEY.test(key)) {
        this.issue(d, 'error', `State key "${key}" is not an identifier`, key);
        continue;
      }
      const value = asValue(rawValue);
      if (value === undefined) {
        this.issue(
          d,
          'error',
          `State "${key}" must be a number, text, true/false or a flat list`,
          key,
        );
        continue;
      }
      if (!(key in d.state) && Object.keys(d.state).length >= SURFACE_LIMITS.stateKeys) {
        this.issue(d, 'error', `More than ${SURFACE_LIMITS.stateKeys} state values`);
        return;
      }
      if (key in d.derive) {
        this.issue(d, 'error', `"${key}" is already a derived value`, key);
        continue;
      }
      d.state[key] = value;
    }
  }

  private applyDerive(d: SurfaceDefinition, raw: unknown) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      this.issue(d, 'error', '"derive" must be an object of expressions');
      return;
    }
    for (const [name, rawSource] of Object.entries(raw)) {
      if (!STATE_KEY.test(name)) {
        this.issue(d, 'error', `Derived name "${name}" is not an identifier`, name);
        continue;
      }
      if (name in d.state) {
        this.issue(d, 'error', `"${name}" is both a state value and a derived value`, name);
        continue;
      }
      if (typeof rawSource === 'number' || typeof rawSource === 'boolean') {
        // A constant written as one (`"insurance": 45`) is an expression too.
        d.derive[name] = String(rawSource);
        continue;
      }
      if (typeof rawSource !== 'string') {
        this.issue(d, 'error', `Derived "${name}" must be an expression string`, name);
        continue;
      }
      const source = rawSource.startsWith('=') ? rawSource.slice(1) : rawSource;
      try {
        compile(source);
      } catch (error) {
        this.issue(d, 'error', `Derived "${name}": ${(error as ExprError).message}`, name);
        continue;
      }
      if (!(name in d.derive) && Object.keys(d.derive).length >= SURFACE_LIMITS.derived) {
        this.issue(d, 'error', `More than ${SURFACE_LIMITS.derived} derived values`);
        return;
      }
      d.derive[name] = source;
    }
  }

  /**
   * A component line, with its inline children (objects in `c` or a tab's `c`) lifted out into
   * components of their own and drawn after it, in order.
   */
  private applyComponent(
    d: SurfaceDefinition,
    obj: Record<string, unknown>,
    /** Set on a line of its own (not a lifted inline child): the container awaiting content, if any. */
    awaiting?: string | null,
  ) {
    const isRoot = typeof obj.t === 'string' && /^root$/i.test(obj.t);
    const hasId = typeof obj.id === 'string' && COMPONENT_ID.test(obj.id);
    // Same fallback as `placeComponent`, which keeps the warning for an unusable id.
    const id = hasId
      ? (obj.id as string)
      : isRoot && obj.id === undefined && !d.components.root
        ? 'root'
        : `n${this.lineNo}`;
    const own: Record<string, unknown> = {
      ...obj,
      ...(isRoot ? { t: 'stack' } : {}),
      ...(obj.id === undefined ? { id } : {}),
    };

    const inline: Record<string, unknown>[] = [];
    const lift = (list: unknown) =>
      Array.isArray(list)
        ? list.map((child) => {
            if (!child || typeof child !== 'object' || Array.isArray(child)) return child;
            const node = child as Record<string, unknown>;
            if (!('t' in node)) return child;
            let childId =
              typeof node.id === 'string' && COMPONENT_ID.test(node.id)
                ? node.id
                : `${id}-${inline.length}`;
            // Deep nesting outgrows the id pattern: a short id unique within this line instead.
            if (!COMPONENT_ID.test(childId)) childId = `n${this.lineNo}x${++this.minted}`;
            inline.push({ ...node, id: childId });
            return childId;
          })
        : list;
    if ('c' in own) own.c = lift(own.c);
    // A section or card with no `c` at all: an empty container for now, and its content may follow.
    const type = typeof own.t === 'string' ? this.catalog.resolve(own.t) : undefined;
    // A container written without children is empty (a section used as a heading — Claude Haiku);
    // on a line of its own, the next unnamed line may still become its content (`adopt`).
    const empty = !('c' in own) && !!type && this.catalog.get(type)!.container === 'c';
    if (empty) own.c = [];
    const open = empty && awaiting !== undefined;
    if (Array.isArray(own.tabs))
      own.tabs = own.tabs.map((tab) =>
        tab && typeof tab === 'object' && 'c' in tab
          ? { ...(tab as object), c: lift((tab as { c: unknown }).c) }
          : tab,
      );

    // Both syntaxes at once (`"text":"={{winner}}"`, GPT 6 Luna on dev, 2026-11-15) mean the one
    // expression inside. Only a prop that is exactly that: text with a template in it is left alone.
    for (const [key, value] of Object.entries(own)) {
      const both = typeof value === 'string' ? /^=\{\{([^{}]+)\}\}$/.exec(value.trim()) : null;
      if (both) own[key] = `=${both[1].trim()}`;
    }

    // A simulator's step details under their long names (`details`, `steps`) mean `d`.
    if (this.catalog.resolve(String(own.t)) === 'flow' && own.d === undefined) {
      const long = own.details ?? own.steps;
      if (long && typeof long === 'object' && !Array.isArray(long)) {
        own.d = long;
        delete own.details;
        delete own.steps;
      }
    }

    // A simulator's scenarios under the names a model reaches for (`scenarios`), each named by
    // `title`/`label`/`id` and with its details under their long names, mean `cases`.
    if (this.catalog.resolve(String(own.t)) === 'flow') {
      if (own.cases === undefined && Array.isArray(own.scenarios)) {
        own.cases = own.scenarios;
        delete own.scenarios;
      }
      if (Array.isArray(own.cases))
        own.cases = own.cases.map((raw) => {
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
          const one = { ...(raw as Record<string, unknown>) };
          if (one.name === undefined) one.name = one.title ?? one.label ?? one.id;
          delete one.title;
          delete one.label;
          delete one.id;
          if (one.note === undefined && typeof one.text === 'string') one.note = one.text;
          delete one.text;
          if (one.d === undefined && one.details && typeof one.details === 'object')
            one.d = one.details;
          delete one.details;
          return one;
        });
    }

    // A chart written as one series per category (Kimi K2.5's donut): one series over the categories.
    if (this.catalog.resolve(String(own.t)) === 'chart') Object.assign(own, seriesPerCategory(own));

    // A stat naming a value without its `=` (`"value":"ltv"`) means that value.
    const named = (value: unknown) =>
      typeof value === 'string' && STATE_KEY.test(value) && (value in d.state || value in d.derive)
        ? `=${value}`
        : value;
    if ('value' in own) own.value = named(own.value);
    if (Array.isArray(own.items))
      own.items = own.items.map((item) =>
        item && typeof item === 'object' && 'value' in item
          ? {
              ...(item as object),
              value: named((item as { value: unknown }).value),
            }
          : item,
      );

    const isNew = !(id in d.components);
    this.placeComponent(d, own);
    // Only a component this line created: an upsert of one written earlier already has its place.
    if (awaiting && isNew && id !== 'root') this.adopt(d, awaiting, id);
    if (open && d.components[id]?.type === type) this.awaiting = id;
    for (const child of inline) this.applyComponent(d, child);
  }

  /** `child` becomes the content of `parent`, unless something already names it as a child. */
  private adopt(d: SurfaceDefinition, parent: string, child: string) {
    const node = d.components[parent];
    if (!node || child === parent || !(child in d.components)) return;
    if (d.order.some((id) => d.components[id].children.includes(child))) return;
    // Replaced, not mutated: the previous definition shares this node.
    d.components[parent] = {
      ...node,
      children: [child],
      props: { ...node.props, c: [child] },
    };
    this.adopted.set(child, parent);
  }

  private placeComponent(d: SurfaceDefinition, obj: Record<string, unknown>) {
    const { id: rawId, t, if: when, ...rest } = obj;
    const id = typeof rawId === 'string' && COMPONENT_ID.test(rawId) ? rawId : `n${this.lineNo}`;
    if (typeof rawId === 'string' && rawId !== id) {
      this.issue(d, 'warning', `Component id "${rawId}" is not usable; using "${id}"`, id);
    }

    const isNew = !(id in d.components);
    if (isNew && d.order.length >= SURFACE_LIMITS.components) {
      this.issue(
        d,
        'error',
        `More than ${SURFACE_LIMITS.components} components; the rest were dropped`,
      );
      return;
    }

    const store = (node: ComponentNode) => {
      d.components[id] = node;
      if (isNew) d.order.push(id);
    };

    const type = typeof t === 'string' ? this.catalog.resolve(t) : undefined;
    if (!type) {
      store({
        id,
        type: 'invalid',
        props: {},
        children: [],
        line: this.lineNo,
        issues: [`Unknown component type "${String(t)}"`],
      });
      this.issue(d, 'error', `Unknown component type "${String(t)}"`, id);
      return;
    }
    const entry = this.catalog.get(type)!;

    // "row" and "hstack" are a stack laid out sideways.
    if (
      type === 'stack' &&
      typeof t === 'string' &&
      /^(row|hstack)$/i.test(t) &&
      rest.dir === undefined
    ) {
      rest.dir = 'row';
    }

    const result = entry.props.safeParse(rest);
    if (!result.success) {
      const problems = result.error.issues
        .slice(0, 4)
        .map((issue) => `${issue.path.join('.') || '(props)'}: ${issue.message}`);
      store({
        id,
        type: 'invalid',
        props: { intended: type },
        children: [],
        line: this.lineNo,
        issues: problems,
      });
      this.issue(d, 'error', `${type} "${id}": ${problems.join('; ')}`, id);
      return;
    }
    const props = result.data as Record<string, unknown>;

    if (entry.input) {
      const words = [props.label, props.placeholder]
        .filter((v): v is string => typeof v === 'string')
        .join(' ');
      if (CREDENTIAL_LABEL.test(words)) {
        store({
          id,
          type: 'invalid',
          props: { intended: type },
          children: [],
          line: this.lineNo,
          issues: ['Interactive answers never ask for passwords, codes, card or identity numbers'],
        });
        this.issue(d, 'error', `Input "${id}" asks for a credential and was removed`, id);
        return;
      }
    }

    const children =
      entry.container === 'c'
        ? ((props.c as string[] | undefined) ?? [])
        : entry.container === 'tabs'
          ? (props.tabs as { c: string[] }[]).flatMap((tab) => tab.c)
          : [];

    const issues: string[] = [];
    let whenSource: string | undefined;
    if (typeof when === 'string' && when.trim()) {
      whenSource = when.startsWith('=') ? when.slice(1) : when;
    }
    for (const source of [...expressionsIn(props), ...(whenSource ? [whenSource] : [])]) {
      try {
        compile(source);
      } catch (error) {
        issues.push(`${source}: ${(error as ExprError).message}`);
      }
    }
    if (issues.length) this.issue(d, 'warning', `${type} "${id}": ${issues[0]}`, id);

    // An input bound to a value the header never declared still works: it gets a sensible default.
    if (
      entry.input &&
      typeof props.bind === 'string' &&
      !(props.bind in d.state) &&
      !(props.bind in d.derive)
    ) {
      d.state[props.bind] = defaultFor(entry, props);
    }
    // A table's picked rows kept in a value the header never declared start as an empty list; a
    // declared value that is not a list could never hold the picked keys, so say so.
    if (type === 'table' && props.select && typeof props.bind === 'string') {
      if (!(props.bind in d.state) && !(props.bind in d.derive)) d.state[props.bind] = [];
      else if (props.bind in d.state && !Array.isArray(d.state[props.bind]))
        this.issue(
          d,
          'warning',
          `table "${id}": picked rows go to "${props.bind}", which must start as a list ([])`,
          id,
        );
    }
    // A table whose rows are picked or acted on is told apart by its key column; a repeated value
    // there makes two rows look like one.
    if (type === 'table' && (props.select || props.rowActions) && Array.isArray(props.rows)) {
      const cols = props.cols as { key?: unknown }[] | undefined;
      const keyCol = typeof props.rowKey === 'string' ? props.rowKey : cols?.[0]?.key;
      if (typeof keyCol === 'string') {
        const seen = new Set<string>();
        const repeated = (props.rows as Record<string, unknown>[]).some((row) => {
          const k = String(row?.[keyCol] ?? '');
          if (seen.has(k)) return true;
          seen.add(k);
          return false;
        });
        if (repeated)
          this.issue(
            d,
            'warning',
            `table "${id}": "${keyCol}" repeats, so rows cannot be told apart; set rowKey to a unique column`,
            id,
          );
      }
    }
    // A simulator's chosen case kept in a value the header never declared starts on the first case.
    if (
      type === 'flow' &&
      typeof props.bind === 'string' &&
      !(props.bind in d.state) &&
      !(props.bind in d.derive)
    ) {
      const first = (props.cases as { name?: unknown }[] | undefined)?.[0]?.name;
      d.state[props.bind] = typeof first === 'string' ? first : '';
    }

    store({
      id,
      type,
      props,
      children,
      when: whenSource,
      line: this.lineNo,
      issues: issues.length ? issues : undefined,
    });
  }

  /** Checks that need the whole block: references that never arrived. */
  private finish(d: SurfaceDefinition) {
    d.complete = true;
    // A later line named an adopted child itself: that line's reading wins.
    for (const [child, parent] of this.adopted) {
      const claimants = d.order.filter((id) => d.components[id].children.includes(child));
      const node = d.components[parent];
      if (claimants.length > 1 && node?.children.includes(child)) {
        const rest = node.children.filter((c) => c !== child);
        d.components[parent] = {
          ...node,
          children: rest,
          props: { ...node.props, c: rest },
        };
      }
    }
    for (const id of d.order) {
      for (const child of d.components[id].children) {
        if (!(child in d.components))
          this.issue(d, 'warning', `"${id}" names a child "${child}" that was never written`, id);
      }
    }
    linkCaseControls(d);
    if (d.order.length === 0) this.issue(d, 'error', 'The view has no components');
  }
}

/** "Password Reset", "password-reset" and "password_reset" name the same case. */
const caseSlug = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    : '';

/**
 * A simulator with scenarios but no `bind`, next to a select or segmented control the model built for
 * the same scenarios, is bound to that control: one choice, not two that disagree. Claude Haiku 4.5
 * wrote a segmented "Password Reset / VPN Outage / Laptop Hardware Fault" bound to `selectedCase`
 * (values `password-reset`, …) and a flow with those three cases unbound — two switches, and the title
 * and the diagram followed different ones (live on dev, 2026-11-16). Each case gets the control's own
 * value, so the control, the derived text and the dropdown all move together. Only when exactly one
 * control matches every case; otherwise nothing is guessed.
 */
function linkCaseControls(d: SurfaceDefinition) {
  for (const id of d.order) {
    const node = d.components[id];
    const cases = node.props.cases as { name?: unknown; value?: unknown }[] | undefined;
    if (node.type !== 'flow' || node.props.bind !== undefined || !cases?.length) continue;
    const links = d.order.flatMap((otherId) => {
      const other = d.components[otherId];
      const options = other.props.options;
      if (
        (other.type !== 'select' && other.type !== 'segmented') ||
        typeof other.props.bind !== 'string' ||
        !Array.isArray(options)
      )
        return [];
      const values = cases.map((c) => {
        const want = caseSlug(c.name);
        const match = options.find((o) =>
          typeof o === 'object' && o
            ? caseSlug((o as { label?: unknown }).label) === want ||
              caseSlug((o as { value?: unknown }).value) === want
            : caseSlug(o) === want,
        );
        if (match === undefined) return undefined;
        return typeof match === 'object'
          ? String((match as { value: unknown }).value)
          : String(match);
      });
      return values.every((v) => v !== undefined)
        ? [{ bind: other.props.bind, values: values as string[] }]
        : [];
    });
    if (links.length !== 1) continue;
    const [{ bind, values }] = links;
    d.components[id] = {
      ...node,
      props: {
        ...node.props,
        bind,
        cases: cases.map((c, i) => ({ ...c, value: values[i] })),
      },
    };
  }
}

/** One-shot parse of a finished block. */
export function parseSurface(
  source: string,
  opts: { maxBytes?: number; catalog?: Catalog } = {},
): SurfaceDefinition {
  return new SurfaceParser(opts.maxBytes, opts.catalog).feed(source, true);
}

/**
 * The components drawn at the top level: `root`'s children when there is a root, otherwise every
 * component no container claims, in arrival order.
 */
export function topLevel(d: SurfaceDefinition): string[] {
  if (d.components.root) return ['root'];
  const claimed = new Set(d.order.flatMap((id) => d.components[id].children));
  return d.order.filter((id) => !claimed.has(id));
}
