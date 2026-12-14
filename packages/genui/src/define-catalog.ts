/**
 * Bring your own components: one definition that teaches the model, validates what it writes, and
 * (with the React package's registry) draws it with the app's own component.
 *
 * ```ts
 * const bank = defineCatalog({
 *   id: 'acme.example:bank/v1',
 *   components: {
 *     ApplicationCard: {
 *       description: 'One loan application: applicant, amount, status and the failed checks.',
 *       props: z.object({ applicationId: z.string(), amount: z.number(), status: z.enum(['approved', 'referred', 'declined']) }),
 *       actions: { open: 'Open the application page' },
 *     },
 *   },
 * });
 * ```
 *
 * `props` may be a zod object, a JSON Schema object (the common subset: type, properties, required,
 * enum, const, items, minimum/maximum, minLength/maxLength, description), or any Standard Schema
 * (valibot, arktype, …) — with a Standard Schema, say its props in `sig` so the model knows them.
 * Every top-level prop also accepts a `=formula`, so a model can bind a custom component to the
 * view's live values like any of ours.
 *
 * Nothing in a definition runs: descriptions are text for the model, schemas are data.
 */

import { z } from 'zod';
import { propRule } from './prop-rule';

import {
  createCatalog,
  extendCatalog,
  type Catalog,
  type CatalogEntry,
  type Category,
} from './catalog';

const expr = z.string().regex(/^=/, 'an expression starts with "="');
const COMPONENT_NAME = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
// Never a name that means something to every object: an untrusted catalogue's keys become object keys.
const PROP_NAME = /^(?!(?:__proto__|constructor|prototype)$)[A-Za-z_][A-Za-z0-9_]{0,39}$/;

/** The Standard Schema interface (standardschema.dev), the parts we use. */
export interface StandardSchemaV1 {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (
      value: unknown,
    ) =>
      | { value: unknown; issues?: undefined }
      | { issues: readonly { message: string; path?: readonly unknown[] }[] }
      | Promise<unknown>;
  };
}

/** A JSON Schema object, the subset we read. */
export interface JsonSchemaObject {
  type?: string | string[];
  description?: string;
  properties?: Record<string, JsonSchemaObject>;
  required?: string[];
  enum?: unknown[];
  const?: unknown;
  items?: JsonSchemaObject;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  [key: string]: unknown;
}

export interface ComponentDefinition {
  /** What it is and when to use it — one or two sentences the model reads. */
  description: string;
  props: z.ZodObject<z.ZodRawShape> | JsonSchemaObject | StandardSchemaV1;
  /** Props as the model should see them (`applicationId amount status?`). Generated from zod/JSON Schema. */
  sig?: string;
  /** It holds other components (`c`: a list of ids). */
  children?: boolean;
  /** It reads and writes one value (`bind`), like an input. */
  input?: boolean;
  /**
   * The actions the component may send (name → what it means). Only these reach the agent; anything
   * else the component tries to send is dropped.
   */
  actions?: Record<string, string>;
  /** Other names a model might use for it. */
  aliases?: string[];
  /** Drawn when sent, but never taught to models. */
  surfaceOnly?: boolean;
}

export interface CatalogDefinition {
  /** A2UI catalogue id; the spec recommends a domain you own (`acme.com:catalog/v1`). */
  id: string;
  title?: string;
  /** Extra guidance for the model about these components. */
  instructions?: string;
  components: Record<string, ComponentDefinition>;
  /** Start from another catalogue (usually `LIGAX_CATALOG`), adding these components to it. */
  extends?: Catalog;
}

function isZodObject(value: unknown): value is z.ZodObject<z.ZodRawShape> {
  return value instanceof z.ZodObject;
}

function isStandard(value: unknown): value is StandardSchemaV1 {
  return !!value && typeof value === 'object' && '~standard' in value;
}

/** A JSON Schema (subset) as zod. Unknown keywords are ignored; a `$ref` is never followed (that prop takes any value). */
export function zodFromJsonSchema(schema: JsonSchemaObject, depth = 0): z.ZodType {
  const converted = zodFromJsonSchemaBare(schema, depth);
  // Kept so the prop's rule (`propRule`) reaches the guidance; already cut to one inert line by `cleanProp`.
  return typeof schema.description === 'string' && schema.description
    ? converted.describe(schema.description)
    : converted;
}

function zodFromJsonSchemaBare(schema: JsonSchemaObject, depth: number): z.ZodType {
  if (depth > 8) return z.unknown();
  if (schema.const !== undefined) return z.literal(schema.const as string | number | boolean);
  if (Array.isArray(schema.enum)) {
    const literals = schema.enum.filter(
      (v): v is string | number | boolean =>
        typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean',
    );
    if (literals.length === 0) return z.never();
    if (literals.length === 1) return z.literal(literals[0]!);
    return z.union(
      literals.map((v) => z.literal(v)) as unknown as [
        z.ZodLiteral,
        z.ZodLiteral,
        ...z.ZodLiteral[],
      ],
    );
  }
  const type = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  const one = (t: string): z.ZodType => {
    switch (t) {
      case 'string': {
        let s = z.string();
        if (typeof schema.minLength === 'number') s = s.min(schema.minLength);
        s = s.max(typeof schema.maxLength === 'number' ? schema.maxLength : 4000);
        return s;
      }
      case 'number':
      case 'integer': {
        let n = t === 'integer' ? z.number().int() : z.number();
        if (typeof schema.minimum === 'number') n = n.min(schema.minimum);
        if (typeof schema.maximum === 'number') n = n.max(schema.maximum);
        return n;
      }
      case 'boolean':
        return z.boolean();
      case 'array': {
        let a = z.array(schema.items ? zodFromJsonSchema(schema.items, depth + 1) : z.unknown());
        if (typeof schema.minItems === 'number') a = a.min(schema.minItems);
        a = a.max(typeof schema.maxItems === 'number' ? schema.maxItems : 200);
        return a;
      }
      case 'object': {
        const shape: Record<string, z.ZodType> = {};
        const required = new Set(schema.required ?? []);
        for (const [key, value] of Object.entries(schema.properties ?? {})) {
          const inner = zodFromJsonSchema(value, depth + 1);
          shape[key] = required.has(key) ? inner : inner.optional();
        }
        return z.object(shape);
      }
      case 'null':
        return z.null();
      default:
        return z.unknown();
    }
  };
  // No type (e.g. an A2UI DynamicString `$ref`): any value, but present — `required` still means required.
  if (type.length === 0) return z.custom<unknown>((v) => v !== undefined);
  if (type.length === 1) return one(type[0]!);
  return z.union(type.map(one) as unknown as [z.ZodType, z.ZodType, ...z.ZodType[]]);
}

/** A prop schema that also takes `=formula` (top level only), keeping optionality. */
function withFormula(schema: z.ZodType): z.ZodType {
  const optional = schema.safeParse(undefined).success;
  const inner = z.union([schema, expr]);
  return optional ? inner.optional() : inner;
}

function sigOf(shape: Record<string, z.ZodType>, extra: string[]): string {
  const parts = Object.entries(shape)
    .filter(([key]) => key !== 'c' && key !== 'bind')
    .map(([key, schema]) => (schema.safeParse(undefined).success ? `${key}?` : key));
  return [...extra, ...parts].join(' ') || '—';
}

function entryFor(name: string, def: ComponentDefinition): CatalogEntry {
  if (!COMPONENT_NAME.test(name))
    throw new Error(`defineCatalog: "${name}" is not a component name (letters and digits, ≤40)`);
  let base: z.ZodObject<z.ZodRawShape>;
  let sig = def.sig;
  // zod 4 schemas implement Standard Schema too, so zod is checked first.
  const standardOnly = !isZodObject(def.props) && isStandard(def.props);
  if (isZodObject(def.props)) base = def.props;
  else if (isStandard(def.props)) {
    const standard = def.props['~standard'];
    // Any props pass the object stage; the Standard Schema decides (synchronously — an async schema
    // cannot gate a streaming surface, so it is refused rather than silently skipped).
    base = z.looseObject({}).superRefine((value, ctx) => {
      const result = standard.validate(value);
      if (result instanceof Promise) {
        ctx.addIssue({
          code: 'custom',
          message: 'an async schema cannot validate a streaming view',
        });
        return;
      }
      const issues = (result as { issues?: readonly { message: string }[] }).issues;
      for (const issue of issues ?? []) ctx.addIssue({ code: 'custom', message: issue.message });
    }) as unknown as z.ZodObject<z.ZodRawShape>;
  } else {
    const converted = zodFromJsonSchema({ ...(def.props as JsonSchemaObject), type: 'object' });
    base = converted as z.ZodObject<z.ZodRawShape>;
  }
  const shape: Record<string, z.ZodType> = {};
  const original = (base as { shape?: z.ZodRawShape }).shape ?? {};
  const propRules: Record<string, string> = {};
  for (const [key, schema] of Object.entries(original)) {
    if (!PROP_NAME.test(key)) throw new Error(`defineCatalog: ${name}.${key} is not a prop name`);
    shape[key] = withFormula(schema as z.ZodType);
    // From the schema as written, before the formula wrapper hides it.
    const rule = propRule(schema);
    if (rule) propRules[key] = rule;
  }
  if (def.children) shape.c = z.array(z.string().max(48)).max(200).optional();
  if (def.input) shape.bind = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,39}$/);
  const props = standardOnly ? base : z.object(shape);
  sig ??= sigOf(shape, [...(def.input ? ['bind'] : []), ...(def.children ? ['c'] : [])]);
  const entry: CatalogEntry = {
    type: name,
    category: 'custom' as Category,
    summary: def.description.trim().slice(0, 300),
    sig,
    props,
    component: name,
    ...(def.children ? { container: 'c' as const } : {}),
    ...(def.input ? { input: true } : {}),
    ...(def.aliases?.length ? { aliases: def.aliases } : {}),
    ...(def.surfaceOnly ? { surfaceOnly: true as const } : {}),
    ...(def.actions ? { actions: { ...def.actions } } : {}),
    ...(Object.keys(propRules).length ? { propRules } : {}),
  };
  return entry;
}

/**
 * A catalogue of the app's own components (optionally on top of another, e.g. `LIGAX_CATALOG`).
 * Throws on a malformed definition: it is the developer's code, and failing at start-up beats a model
 * learning a component the app cannot draw.
 */
export function defineCatalog(definition: CatalogDefinition): Catalog {
  return build(definition, false);
}

function build(definition: CatalogDefinition, untrusted: boolean): Catalog {
  const entries = Object.entries(definition.components).map(([name, def]) => entryFor(name, def));
  const meta = {
    ...(untrusted ? { untrusted: true } : {}),
    ...(definition.title !== undefined ? { title: definition.title } : {}),
    ...(definition.instructions !== undefined ? { instructions: definition.instructions } : {}),
  };
  return definition.extends
    ? extendCatalog(definition.extends, definition.id, entries, meta)
    : createCatalog(definition.id, entries, meta);
}

/** Several catalogues as one (later ones win on a shared type), e.g. LigaX plus the app's own. */
export function combineCatalogs(id: string, catalogs: readonly Catalog[]): Catalog {
  const entries = catalogs.flatMap((c) => [...c.entries.values()]);
  // An untrusted catalogue's instructions were already dropped; one untrusted member fences them all.
  const instructions = catalogs
    .filter((c) => !c.untrusted)
    .map((c) => c.instructions)
    .filter(Boolean)
    .join('\n');
  const untrusted = catalogs.some((c) => c.untrusted);
  return createCatalog(id, entries, {
    ...(instructions ? { instructions } : {}),
    ...(untrusted ? { untrusted: true } : {}),
  });
}

// ── Inline catalogues from an API caller (untrusted text) ────────────────────────────────────────

export const INLINE_CATALOG_MAX_BYTES = 16 * 1024;

export interface InlineCatalogResult {
  catalog: Catalog;
  /** What was dropped and why, for the caller's diagnostics. */
  dropped: string[];
}

/** Text an app wrote that a model will read: one line, no markup, no fences, short. */
export function inertText(text: unknown, max = 200): string {
  if (typeof text !== 'string') return '';
  return text
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ')
    .replace(/[`<>{}[\]\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * An A2UI catalogue JSON sent by an API caller, reduced to what is safe to teach a model: component and
 * prop names, prop types and enums, and short one-line descriptions. Functions, instructions, `$ref`s,
 * metadata and anything else are dropped. Refused whole when larger than `maxBytes` (16 KB) or not an
 * object. The descriptions are still the caller's words: the guidance fences them as data.
 */
export function sanitizeInlineCatalog(
  raw: unknown,
  options: { maxBytes?: number; fallbackId?: string } = {},
): InlineCatalogResult {
  const maxBytes = options.maxBytes ?? INLINE_CATALOG_MAX_BYTES;
  const size = (() => {
    try {
      return JSON.stringify(raw)?.length ?? Infinity;
    } catch {
      return Infinity;
    }
  })();
  if (size > maxBytes)
    throw new Error(`inline catalogue is ${size} bytes; the limit is ${maxBytes}`);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('inline catalogue must be an object');
  const input = raw as { catalogId?: unknown; components?: unknown };
  const dropped: string[] = [];
  const id =
    typeof input.catalogId === 'string' && /^[\w.:/-]{1,120}$/.test(input.catalogId)
      ? input.catalogId
      : (options.fallbackId ?? 'inline:catalog/v1');
  const components: Record<string, ComponentDefinition> = {};
  const source =
    input.components && typeof input.components === 'object'
      ? (input.components as Record<string, unknown>)
      : {};
  for (const [name, value] of Object.entries(source).slice(0, 40)) {
    if (!COMPONENT_NAME.test(name)) {
      dropped.push(`component "${inertText(name, 40)}": bad name`);
      continue;
    }
    const schema = (value ?? {}) as JsonSchemaObject & { allOf?: JsonSchemaObject[] };
    // Catalogue entries put their props either directly or in one `allOf` member (the basic catalogue's shape).
    const parts = [schema, ...(Array.isArray(schema.allOf) ? schema.allOf : [])];
    const properties: Record<string, JsonSchemaObject> = {};
    const required = new Set<string>();
    for (const part of parts) {
      for (const [prop, propSchema] of Object.entries(part.properties ?? {}).slice(0, 30)) {
        if (prop === 'component' || !PROP_NAME.test(prop)) continue;
        properties[prop] = cleanProp(propSchema);
      }
      for (const r of part.required ?? []) if (r !== 'component') required.add(r);
    }
    components[name] = {
      description: inertText(schema.description) || name,
      props: {
        type: 'object',
        properties,
        required: [...required].filter((r) => Object.hasOwn(properties, r)),
      },
    };
  }
  if (Object.entries(source).length > 40) dropped.push('components after the first 40');
  return { catalog: build({ id, components }, true), dropped };
}

function cleanProp(schema: JsonSchemaObject, depth = 0): JsonSchemaObject {
  if (!schema || typeof schema !== 'object' || depth > 3) return {};
  const out: JsonSchemaObject = {};
  const type = schema.type;
  if (
    typeof type === 'string' &&
    ['string', 'number', 'integer', 'boolean', 'array', 'object'].includes(type)
  )
    out.type = type;
  if (Array.isArray(schema.enum))
    out.enum = schema.enum
      .filter((v) => typeof v === 'string' || typeof v === 'number')
      .slice(0, 30)
      .map((v) => (typeof v === 'string' ? inertText(v, 60) : v));
  if (typeof schema.description === 'string') out.description = inertText(schema.description, 120);
  for (const k of ['minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems'] as const)
    if (typeof schema[k] === 'number') out[k] = schema[k];
  if (out.type === 'array' && schema.items) out.items = cleanProp(schema.items, depth + 1);
  if (out.type === 'object' && schema.properties) {
    out.properties = {};
    for (const [k, v] of Object.entries(schema.properties).slice(0, 20))
      if (PROP_NAME.test(k)) out.properties[k] = cleanProp(v, depth + 1);
    if (Array.isArray(schema.required))
      out.required = schema.required.filter(
        (r) => typeof r === 'string' && Object.hasOwn(out.properties!, r),
      );
  }
  // A DynamicValue `$ref` (e.g. DynamicString) carries no type here: the prop accepts any literal.
  return out;
}
