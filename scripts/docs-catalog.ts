/**
 * The generated parts of the docs: `docs/CATALOG.md` (every LigaX component and its props) and the
 * component table in `docs/SPEC.md` §3. Both come from `LIGAX_CATALOG`, the same entries the parser
 * validates against and the model is taught from, so the docs cannot say something the code does not.
 *
 *   pnpm docs:catalog        (scripts/generate-docs.mjs runs this module)
 *
 * `packages/genui/tests/docs-catalog.test.ts` fails when either file drifts from this output.
 *
 * **The output goes through Prettier** with the repository's own config, because `prettier --check .`
 * runs over the docs too and re-aligns every markdown table. Formatting here, and in the test, means
 * the committed file is both prettier-clean and exactly what this script writes.
 *
 * **Prop types are read from the zod schemas themselves**, not written by hand. The named value
 * shapes the catalogue is built from (`catalogSchemas`: formulas, tones, formats, labels, …) are
 * recognised by identity and given their plain names; anything else is described from its zod
 * definition (lists, objects, enums, number ranges, length caps).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import * as prettier from 'prettier';

import {
  LIGAX_CATALOG,
  TONES,
  actionSchema,
  catalogSchemas,
  componentName,
  type Catalog,
  type CatalogEntry,
  type Category,
} from '../packages/genui/src/catalog';
import {
  SPEC_CATALOG_END,
  SPEC_CATALOG_START,
  specCatalogTable,
} from '../packages/genui/src/catalog-prompt';
import { EXTRA_CATALOG } from '../packages/genui/src/extras';
import { FORMAT_NAMES } from '../packages/genui/src/format';

export const SPEC_PATH = fileURLToPath(new URL('../docs/SPEC.md', import.meta.url));
export const CATALOG_PATH = fileURLToPath(new URL('../docs/CATALOG.md', import.meta.url));
/** The extra catalogue's reference (`EXTRA_CATALOG`, REQ-2026-12-17 R3): generated the same way. */
export const EXTRA_PATH = fileURLToPath(new URL('../docs/CATALOG-EXTRA.md', import.meta.url));
export const REGENERATE = 'pnpm docs:catalog';

/** Markdown as the repository's Prettier config writes it. */
export async function formatMarkdown(text: string, filepath = CATALOG_PATH): Promise<string> {
  const config = (await prettier.resolveConfig(filepath)) ?? {};
  return prettier.format(text, { ...config, parser: 'markdown', filepath });
}

// ── Describing a zod schema in plain words ───────────────────────────────────────────────────────

/** The parts of a zod 4 schema's internal definition this script reads. */
interface Def {
  type: string;
  innerType?: Schema;
  out?: Schema;
  element?: Schema;
  options?: Schema[];
  shape?: Record<string, Schema>;
  valueType?: Schema;
  entries?: Record<string, string | number>;
  values?: unknown[];
  checks?: { _zod: { def: Check } }[];
}
interface Check {
  check: string;
  format?: string;
  maximum?: number;
  minimum?: number;
  value?: number;
  inclusive?: boolean;
}
interface Schema {
  _zod: { def: Def };
  safeParse(value: unknown): { success: boolean };
}

const s = catalogSchemas as unknown as Record<string, Schema>;

/** Named value shapes, by identity: what each is called here, and what it allows. */
const NAMED = new Map<Schema, { type: string; allowed: string }>([
  [s.expr, { type: 'formula', allowed: 'text starting with `=`' }],
  [s.num, { type: 'number or formula', allowed: '—' }],
  [
    s.val,
    { type: 'value', allowed: 'number, text or true/false; text starting with `=` is a formula' },
  ],
  [s.text, { type: 'text', allowed: 'up to 4,000 characters' }],
  [s.label, { type: 'text', allowed: 'up to 200 characters' }],
  [
    s.kvRecord,
    { type: 'key–values', allowed: 'object of label → value, or a list of `{label, value}`' },
  ],
  [s.textList, { type: 'list of text', allowed: 'up to 50 lines of 1,000 characters' }],
  [s.id, { type: 'component id', allowed: 'letters, digits, `-` and `_`; up to 48' }],
  [s.ids, { type: 'list of component ids', allowed: 'up to 200' }],
  [s.stateKey, { type: 'state key', allowed: 'an identifier, up to 40 characters' }],
  [
    s.fmt,
    {
      type: 'format',
      allowed: `${FORMAT_NAMES.map((name) => `\`${name}\``).join(' ')} \`cur:XXX\``,
    },
  ],
  [
    s.tone,
    {
      type: 'tone or formula',
      allowed: TONES.map((tone) => `\`${tone}\``).join(' '),
    },
  ],
  [s.option, { type: 'option', allowed: 'text, or `{label, value}`' }],
  [actionSchema as unknown as Schema, { type: 'button', allowed: 'see SPEC §4' }],
]);

const def = (schema: Schema): Def => schema._zod.def;

/** Through wrappers that do not change what is accepted: optional, nullable, default, preprocess. */
function unwrap(schema: Schema): Schema {
  let at = schema;
  for (;;) {
    const d = def(at);
    if (NAMED.has(at)) return at;
    if (['optional', 'nullable', 'default', 'prefault', 'readonly'].includes(d.type) && d.innerType)
      at = d.innerType;
    else if (d.type === 'pipe' && d.out) at = d.out;
    else return at;
  }
}

function checksOf(schema: Schema): Check[] {
  return (def(schema).checks ?? []).map((c) => c._zod.def);
}

/** A short type: `number`, `list of {label, c}`, `row \| col`. */
function typeOf(raw: Schema, depth = 0): string {
  const schema = unwrap(raw);
  const named = NAMED.get(schema);
  if (named) return named.type;
  const d = def(schema);
  switch (d.type) {
    case 'string':
      return 'text';
    case 'number':
      return checksOf(schema).some((c) => c.format === 'safeint') ? 'integer' : 'number';
    case 'boolean':
      return 'true/false';
    case 'enum':
      return 'one of';
    case 'literal':
      return 'one of';
    case 'union': {
      const options = d.options ?? [];
      if (options.every((o) => def(unwrap(o)).type === 'literal')) return 'one of';
      return [...new Set(options.map((o) => typeOf(o, depth)))].join(' or ');
    }
    case 'array': {
      const element = d.element ? unwrap(d.element) : undefined;
      if (!element) return 'list';
      const inner = typeOf(element, depth + 1);
      return def(element).type === 'object' ? `list of ${inner}` : `list of ${plural(inner)}`;
    }
    case 'object': {
      if (depth > 1) return 'object';
      const keys = Object.entries(d.shape ?? {}).map(([key, value]) =>
        value.safeParse(undefined).success ? `${key}?` : key,
      );
      return keys.length ? `{${keys.join(', ')}}` : 'object';
    }
    case 'record':
      return d.valueType ? `{name: ${typeOf(d.valueType, depth + 1)}}` : 'object';
    default:
      return 'any value';
  }
}

function plural(type: string): string {
  if (type.startsWith('{')) return type;
  if (type.includes(' or ')) return `(${type})`;
  if (type === 'text' || type === 'true/false' || type === 'key–values') return type;
  return `${type}s`;
}

const count = (n: number) => n.toLocaleString('en-US');

/** What a prop allows beyond its type: enum values, ranges, length and item caps. */
function allowedOf(raw: Schema): string {
  const schema = unwrap(raw);
  const named = NAMED.get(schema);
  if (named) return named.allowed;
  const d = def(schema);
  const checks = checksOf(schema);
  const max = checks.find((c) => c.check === 'max_length')?.maximum;
  const min = checks.find((c) => c.check === 'min_length')?.minimum;
  switch (d.type) {
    case 'enum':
      return Object.values(d.entries ?? {})
        .map((v) => `\`${String(v)}\``)
        .join(' ');
    case 'literal':
      return (d.values ?? []).map((v) => `\`${String(v)}\``).join(' ');
    case 'union': {
      const options = (d.options ?? []).map(unwrap);
      if (options.every((o) => def(o).type === 'literal'))
        return options
          .flatMap((o) => def(o).values ?? [])
          .map((v) => `\`${String(v)}\``)
          .join(' ');
      const parts = [...new Set(options.map(allowedOf).filter((a) => a !== '—'))];
      return parts.join('; ') || '—';
    }
    case 'string':
      return max !== undefined ? `up to ${count(max)} characters` : '—';
    case 'number': {
      const lo = checks.find((c) => c.check === 'greater_than');
      const hi = checks.find((c) => c.check === 'less_than');
      if (lo && hi) return `${count(lo.value!)}–${count(hi.value!)}`;
      if (lo) return lo.inclusive ? `at least ${count(lo.value!)}` : `above ${count(lo.value!)}`;
      if (hi) return hi.inclusive ? `at most ${count(hi.value!)}` : `below ${count(hi.value!)}`;
      return '—';
    }
    case 'array': {
      const items =
        min !== undefined && max !== undefined
          ? `${count(min)}–${count(max)} items`
          : max !== undefined
            ? `up to ${count(max)} items`
            : min !== undefined
              ? `at least ${count(min)} items`
              : '';
      const element = d.element ? allowedOf(d.element) : '—';
      return (
        [items, element !== '—' && def(unwrap(d.element!)).type !== 'object' ? element : '']
          .filter(Boolean)
          .join('; ') || '—'
      );
    }
    default:
      return '—';
  }
}

/** A table cell: no raw `|`, no line breaks. */
const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

// ── docs/CATALOG.md ──────────────────────────────────────────────────────────────────────────────

const CATEGORY_ORDER: Category[] = ['layout', 'content', 'data', 'input', 'action', 'custom'];
const CATEGORY_TITLE: Record<Category, string> = {
  layout: 'Layout',
  content: 'Content',
  data: 'Data',
  input: 'Inputs',
  action: 'Actions',
  custom: 'App components',
};

function entrySection(entry: CatalogEntry): string {
  const facts = [
    `A2UI name: \`${componentName(entry)}\``,
    `also accepted as: ${(entry.aliases ?? []).map((a) => `\`${a}\``).join(' ') || '—'}`,
  ];
  if (entry.container === 'c') facts.push('holds children (`c`)');
  if (entry.container === 'tabs') facts.push("holds children (each tab's `c`)");
  if (entry.input) facts.push('reads and writes the state key named in `bind`');
  if (entry.surfaceOnly) facts.push('drawn when sent, not taught to models');
  const props = Object.entries(entry.props.shape as unknown as Record<string, Schema>);
  const rows = props.map(
    ([name, schema]) =>
      `| \`${name}\` | ${cell(typeOf(schema))} | ${schema.safeParse(undefined).success ? 'no' : 'yes'} | ${cell(allowedOf(schema))} |`,
  );
  return [
    `### \`${entry.type}\``,
    '',
    entry.summary,
    '',
    `${facts.join(' · ')}.`,
    '',
    `Taught to the model as: \`${entry.sig || '—'}\``,
    '',
    ...(rows.length
      ? ['| Prop | Type | Required | Allowed |', '| --- | --- | --- | --- |', ...rows]
      : ['No props.']),
  ].join('\n');
}

/** CATALOG.md before formatting. */
export function catalogMarkdown(catalog: Catalog = LIGAX_CATALOG): string {
  const extra = catalog === EXTRA_CATALOG;
  const constant = extra ? 'EXTRA_CATALOG' : 'LIGAX_CATALOG';
  const sourceFile = extra ? 'packages/genui/src/extras.ts' : 'packages/genui/src/catalog.ts';
  const entries = [...catalog.entries.values()];
  const categories = CATEGORY_ORDER.filter((c) => entries.some((e) => e.category === c));
  const index = categories.map(
    (category) =>
      `| ${CATEGORY_TITLE[category]} | ${entries
        .filter((e) => e.category === category)
        .map((e) => `\`${e.type}\``)
        .join(' ')} |`,
  );
  return [
    `# ${catalog.title ?? 'Catalogue'} catalogue — component reference`,
    '',
    `<!-- Generated by \`${REGENERATE}\` (scripts/docs-catalog.ts) from the catalogue in ${sourceFile}. Do not edit by hand. -->`,
    '',
    `**Generated.** This file is written by \`${REGENERATE}\` from \`${constant}\` (catalogue id \`${catalog.id}\`), the same entries the parser validates against and the model is taught from. A test fails when it drifts. To change a component, change \`${sourceFile}\` and run \`${REGENERATE}\`.`,
    '',
    ...(extra
      ? [
          '**Opt-in.** These components are drawn and validated by default, but they are not in the always-on guidance: a host teaches a model the ones it wants for a run by adding `extrasFor([...])` to its own catalogue (inline over LigaX). See `docs/guides/extras.md`.',
          '',
        ]
      : []),
    `${entries.length} component types. How to read a prop table:`,
    '',
    '- **Type** is what the prop holds. A _formula_ is text starting with `=` (`"=emi * 12"`), computed from the view\'s values (SPEC §2.3). Text props also accept `{{formula}}` templates.',
    '- **Required: yes** means a line without the prop is refused: the component becomes an error shown in its place, and the rest of the view still draws.',
    '- **Allowed** lists the values, ranges and caps the parser enforces. A format or tone it does not know is not an error: a known synonym is mapped (`percent` → `pct`, `error` → `danger`), and anything else falls back to no format or to `neutral`.',
    '- Every component also takes `id` (letters, digits, `-` and `_`, up to 48) and `if` (a formula, with or without its `=`; the component is hidden while it is false). They are not repeated below.',
    '- **Taught to the model as** is the compact signature in the model guidance (`?` marks optional).',
    '',
    '| Category | Types |',
    '| --- | --- |',
    ...index,
    '',
    ...categories.flatMap((category) => [
      `## ${CATEGORY_TITLE[category]}`,
      '',
      ...entries
        .filter((e) => e.category === category)
        .flatMap((entry) => [entrySection(entry), '']),
    ]),
  ].join('\n');
}

/** CATALOG.md as committed. */
export async function catalogDoc(catalog: Catalog = LIGAX_CATALOG): Promise<string> {
  return formatMarkdown(catalogMarkdown(catalog), CATALOG_PATH);
}

// ── docs/SPEC.md §3 ──────────────────────────────────────────────────────────────────────────────

/** The SPEC's component table as committed (formatted on its own: a table formats the same alone). */
export async function specTable(catalog: Catalog = LIGAX_CATALOG): Promise<string> {
  return (await formatMarkdown(specCatalogTable(catalog), SPEC_PATH)).trim();
}

/** The text between the SPEC's markers (the start marker's line excluded), trimmed. */
export function specTableSection(doc: string): string {
  const start = doc.indexOf(SPEC_CATALOG_START);
  const end = doc.indexOf(SPEC_CATALOG_END);
  if (start < 0 || end < 0) throw new Error('docs/SPEC.md: catalog markers not found');
  return doc.slice(doc.indexOf('\n', start) + 1, end).trim();
}

/** `doc` with its table replaced by `table`. */
export function withSpecTable(doc: string, table: string): string {
  const start = doc.indexOf(SPEC_CATALOG_START);
  const end = doc.indexOf(SPEC_CATALOG_END);
  if (start < 0 || end < 0) throw new Error('docs/SPEC.md: catalog markers not found');
  const startLineEnd = doc.indexOf('\n', start) + 1;
  return `${doc.slice(0, startLineEnd)}\n${table}\n\n${doc.slice(end)}`;
}

/** Write both generated parts. */
export async function writeDocs(): Promise<string[]> {
  writeFileSync(CATALOG_PATH, await catalogDoc());
  writeFileSync(EXTRA_PATH, await formatMarkdown(catalogMarkdown(EXTRA_CATALOG), EXTRA_PATH));
  const spec = readFileSync(SPEC_PATH, 'utf8');
  writeFileSync(SPEC_PATH, withSpecTable(spec, await specTable()));
  return [CATALOG_PATH, EXTRA_PATH, SPEC_PATH];
}
