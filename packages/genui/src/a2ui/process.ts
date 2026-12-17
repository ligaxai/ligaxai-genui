/**
 * A2UI v1.0 messages → surface definitions the renderer draws.
 *
 * **One validation path.** Incoming components are translated into our own lines and fed to the same
 * `SurfaceParser` a model's ligax-ui goes through. So every A2UI surface — ours coming back, a basic
 * catalogue surface from any A2UI agent, a customer's own catalogue — gets the same schema checks, the
 * same size and count limits, and the same "a bad part costs only itself" behaviour. A component of a
 * catalogue we were not given, or one whose props fail its schema, becomes one error node ("couldn't
 * show this part") and an A2UI `error` message for the agent; the rest renders.
 *
 * **Catalogue negotiation.** A surface whose `catalogId` is neither the basic catalogue nor one we were
 * given renders nothing and reports `CATALOG_NOT_SUPPORTED`, as the spec requires (no catalogue
 * match, no UI).
 *
 * **State.** The data model is flattened into our state: `/loan` is the key `loan`, `/user/name` is
 * `user__name`, with the reverse map kept on the definition (`paths`) so the person's changes go back
 * to the right pointer (`dataModelFor`). Lists of objects are only reachable through list templates,
 * which are expanded here, one copy of the template per item.
 */

import { createCatalog, LIGAX_CATALOG, type Catalog, type CatalogEntry } from '../catalog';
import { parseSurface, SURFACE_LIMITS, type SurfaceDefinition } from '../parse-pure';
import type { Value } from '../expr/ast';
import { BRIDGE_ENTRIES } from './basic';
import {
  dataModelOf,
  SURFACE_EXTENSION,
  SYNTHETIC_EXTENSION,
  type SurfaceExtension,
} from './compile';
import {
  A2UI_VERSION,
  BASIC_CATALOG_ID,
  isBinding,
  isCall,
  pointerKey,
  pointerSegments,
  segmentsPointer,
  type A2uiComponent,
  type A2uiErrorMessage,
  type A2uiServerMessage,
  type CreateSurface,
} from './protocol';
import { formulaOf, fromDynamic, type Unsupported } from './values';

/** One raw message above this is refused before it is read (a surface is capped far lower). */
export const A2UI_MESSAGE_MAX_BYTES = 256 * 1024;

export interface ProcessedSurface {
  /** The A2UI surface id (the definition's own `id` is a slug of it, our id rules being stricter). */
  surfaceId: string;
  catalogId: string;
  sendDataModel: boolean;
  definition: SurfaceDefinition;
  /** The ligax-ui lines the surface was read through — what the parser saw. */
  source: string;
}

export interface ProcessorOptions {
  /** Catalogues this renderer draws besides the basic one. Default: the LigaX catalogue. */
  catalogs?: readonly Catalog[];
  /** Draw basic catalogue surfaces (default true). */
  basic?: boolean;
  /** The parser's byte limit for one surface (default `SURFACE_LIMITS.bytes`). */
  maxBytes?: number;
}

interface SurfaceState {
  create: CreateSurface;
  components: Map<string, { component: A2uiComponent; index: number }>;
  dataModel: Record<string, unknown>;
  processed?: ProcessedSurface;
}

/** Our surface ids are kebab-case; an A2UI id may be anything. */
function surfaceSlug(id: string): string {
  let slug = trimDashes(id.toLowerCase().replace(/[^a-z0-9-]+/g, '-'));
  if (!/^[a-z]/.test(slug)) slug = `s-${slug}`;
  return trimDashes(slug.slice(0, 48)) || 'surface';
}

/**
 * Strips leading and trailing dashes in one pass. Not `/-+$/`: the id comes from the stream, and that
 * pattern backtracks quadratically on a long run of dashes (CodeQL js/polynomial-redos).
 */
function trimDashes(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value[start] === '-') start++;
  while (end > start && value[end - 1] === '-') end--;
  return value.slice(start, end);
}

const COMPONENT_ID = /^[A-Za-z][A-Za-z0-9_-]{0,47}$/;

/** Deep `structuredClone` stand-in that works in every runtime we target. */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function setAt(
  model: Record<string, unknown>,
  pointer: string,
  value: unknown,
): Record<string, unknown> {
  const segments = pointerSegments(pointer);
  if (!segments.length)
    return value && typeof value === 'object' && !Array.isArray(value)
      ? clone(value as Record<string, unknown>)
      : {};
  let at: Record<string, unknown> | unknown[] = model;
  segments.forEach((segment, i) => {
    const last = i === segments.length - 1;
    const container = at as Record<string, unknown>;
    if (last) {
      if (value === null) {
        if (Array.isArray(container)) container.splice(Number(segment), 1);
        else delete container[segment];
      } else container[segment] = clone(value);
      return;
    }
    const next = container[segment];
    if (!next || typeof next !== 'object')
      container[segment] = /^\d+$/.test(segments[i + 1]!) ? [] : {};
    at = container[segment] as Record<string, unknown>;
  });
  return model;
}

function getAt(model: unknown, pointer: string): unknown {
  let at = model;
  for (const segment of pointerSegments(pointer)) {
    if (!at || typeof at !== 'object') return undefined;
    at = (at as Record<string, unknown>)[segment];
  }
  return at;
}

const isScalar = (v: unknown): v is string | number | boolean =>
  typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean';

/** The data model as flat state: every scalar (or list of scalars) leaf under its key. */
function flatten(
  model: unknown,
  pointer: string,
  state: Record<string, Value>,
  paths: Record<string, string>,
) {
  if (isScalar(model)) {
    const key = pointerKey(pointer);
    state[key] = model;
    if (pointer !== segmentsPointer([key])) paths[key] = pointer;
    return;
  }
  if (Array.isArray(model)) {
    if (model.every(isScalar)) {
      const key = pointerKey(pointer);
      state[key] = model as Value;
      if (pointer !== segmentsPointer([key])) paths[key] = pointer;
      return;
    }
    model.forEach((item, i) =>
      flatten(item, `${pointer === '/' ? '' : pointer}/${i}`, state, paths),
    );
    return;
  }
  if (model && typeof model === 'object')
    for (const [k, v] of Object.entries(model))
      flatten(v, `${pointer === '/' ? '' : pointer}${segmentsPointer([k])}`, state, paths);
}

/** Every pointer a component reads (bindings and `${/…}` interpolations), so its key maps back. */
function pointersIn(value: unknown, out: Set<string>) {
  if (isBinding(value)) out.add(value['@path']);
  else if (typeof value === 'string')
    for (const m of value.matchAll(/\$\{\s*(\/[^${}]*)\}/g)) out.add(m[1]!.trim());
  else if (Array.isArray(value)) value.forEach((v) => pointersIn(v, out));
  else if (value && typeof value === 'object')
    for (const v of Object.values(value)) pointersIn(v, out);
}

/** A template copy reads its item: a relative path is resolved under `base` (`/items/2`). */
function rebase(value: unknown, base: string, index: number): unknown {
  if (isBinding(value)) {
    const path = value['@path'];
    return { '@path': path.startsWith('/') ? path : `${base}/${path}` };
  }
  if (isCall(value) && value['@call'] === '@index') {
    const offset = typeof value.args?.offset === 'number' ? value.args.offset : 0;
    return index + offset;
  }
  if (typeof value === 'string')
    return value.replace(/\$\{\s*([A-Za-z_][\w./-]*)\s*\}/g, (all, rel: string) =>
      rel.startsWith('/') ? all : `\${${base}/${rel}}`,
    );
  if (Array.isArray(value)) return value.map((v) => rebase(v, base, index));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = rebase(v, base, index);
    return out;
  }
  return value;
}

/** The ids a component points at as its children (static lists, single children, tabs, modal parts). */
function childIdsOf(c: A2uiComponent): string[] {
  const ids: string[] = [];
  if (Array.isArray(c.children))
    ids.push(...(c.children as unknown[]).filter((x): x is string => typeof x === 'string'));
  else if (c.children && typeof c.children === 'object')
    ids.push((c.children as { componentId: string }).componentId);
  for (const key of ['child', 'trigger', 'content'])
    if (typeof c[key] === 'string') ids.push(c[key] as string);
  if (Array.isArray(c.tabs))
    for (const tab of c.tabs as Record<string, unknown>[]) {
      if (typeof tab.child === 'string') ids.push(tab.child);
      if (Array.isArray(tab.children)) ids.push(...(tab.children as string[]));
    }
  return ids;
}

export class A2uiSurfaceProcessor {
  private readonly catalogs = new Map<string, Catalog>();
  private readonly parseCatalog: Catalog;
  private readonly basic: boolean;
  private readonly maxBytes: number;
  private readonly states = new Map<string, SurfaceState>();
  private pending: A2uiErrorMessage[] = [];

  constructor(options: ProcessorOptions = {}) {
    for (const catalog of options.catalogs ?? [LIGAX_CATALOG])
      this.catalogs.set(catalog.id, catalog);
    this.basic = options.basic ?? true;
    this.maxBytes = options.maxBytes ?? SURFACE_LIMITS.bytes;
    const entries: CatalogEntry[] = [];
    for (const catalog of this.catalogs.values()) entries.push(...catalog.entries.values());
    // The basic bridge sits under our own entries, so a host's own `image` wins over the bridge's.
    this.parseCatalog = createCatalog('ligax.ai:genui/a2ui-processor', [
      ...(this.basic ? [...LIGAX_CATALOG.entries.values(), ...BRIDGE_ENTRIES] : []),
      ...entries,
    ]);
  }

  /** The catalogue ids this renderer accepts, for `a2uiRendererCapabilities`. */
  get supportedCatalogIds(): string[] {
    return [...this.catalogs.keys(), ...(this.basic ? [BASIC_CATALOG_ID] : [])];
  }

  /** Errors since the last call, for the agent. */
  takeErrors(): A2uiErrorMessage[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  surface(surfaceId: string): ProcessedSurface | undefined {
    return this.states.get(surfaceId)?.processed;
  }

  surfaces(): ProcessedSurface[] {
    return [...this.states.values()].flatMap((s) => (s.processed ? [s.processed] : []));
  }

  private error(surfaceId: string, code: string, message: string, path?: string) {
    if (this.pending.length >= 50) return;
    this.pending.push(
      path !== undefined &&
        (code === 'VALIDATION_FAILED' || code === 'UNALLOWED_PARENT' || code === 'UNALLOWED_CHILD')
        ? { version: A2UI_VERSION, error: { code, surfaceId, path, message } }
        : { version: A2UI_VERSION, error: { code, surfaceId, message } },
    );
  }

  /** Apply one message. Returns the surface it changed, if any. */
  apply(raw: unknown): ProcessedSurface | undefined {
    let size = 0;
    try {
      size = JSON.stringify(raw)?.length ?? 0;
    } catch {
      size = Infinity;
    }
    // Untrusted input: read through narrow checks below, never trusted for its shape.
    const message = raw as A2uiServerMessage;
    const anyId = (
      Object.values((raw ?? {}) as Record<string, unknown>).find(
        (v) => v && typeof v === 'object',
      ) as { surfaceId?: unknown } | undefined
    )?.surfaceId;
    const reportId = typeof anyId === 'string' ? anyId : 'unknown';
    if (size > A2UI_MESSAGE_MAX_BYTES) {
      this.error(
        reportId,
        'MESSAGE_TOO_LARGE',
        `A message of ${size} bytes is over the ${A2UI_MESSAGE_MAX_BYTES}-byte limit.`,
      );
      return undefined;
    }
    if (!message || message.version !== A2UI_VERSION) {
      this.error(reportId, 'UNSUPPORTED_VERSION', 'Only A2UI version "1.0" is accepted.');
      return undefined;
    }

    if ('createSurface' in message) {
      const create = message.createSurface;
      if (!create || typeof create.surfaceId !== 'string') return undefined;
      const catalogId = create.catalogId ?? BASIC_CATALOG_ID;
      if (!this.catalogs.has(catalogId) && !(this.basic && catalogId === BASIC_CATALOG_ID)) {
        this.error(
          create.surfaceId,
          'CATALOG_NOT_SUPPORTED',
          `No catalogue "${catalogId}" here; nothing is drawn.`,
        );
        return undefined;
      }
      if (this.states.has(create.surfaceId)) {
        this.error(
          create.surfaceId,
          'SURFACE_EXISTS',
          'createSurface for a surface that exists; delete it first.',
        );
        return undefined;
      }
      const state: SurfaceState = { create, components: new Map(), dataModel: {} };
      this.states.set(create.surfaceId, state);
      if (Array.isArray(create.components)) this.upsert(state, create.components);
      if (create.dataModel && typeof create.dataModel === 'object')
        state.dataModel = clone(create.dataModel);
      return this.rebuild(state);
    }
    if ('updateComponents' in message) {
      const state = this.states.get(message.updateComponents.surfaceId);
      if (!state) return undefined; // unknown or refused surface: already reported at create
      const components = message.updateComponents.components;
      if (!Array.isArray(components)) return undefined;
      this.upsert(state, components);
      return this.rebuild(state);
    }
    if ('updateDataModel' in message) {
      const { surfaceId, path, value } = message.updateDataModel;
      const state = this.states.get(surfaceId);
      if (!state) return undefined;
      state.dataModel = setAt(state.dataModel, path ?? '/', value);
      return this.rebuild(state);
    }
    if ('deleteSurface' in message) {
      this.states.delete(message.deleteSurface.surfaceId);
      return undefined;
    }
    if ('callRendererFunction' in message) {
      // No renderer function is callable by an agent here (all of ours are renderer-only, by design).
      this.error(
        message.callRendererFunction.surfaceId ?? reportId,
        'FUNCTION_NOT_ALLOWED',
        `"${message.callRendererFunction.callFunction?.['@call']}" cannot be called by an agent.`,
      );
    }
    return undefined;
  }

  applyAll(messages: readonly unknown[]): void {
    for (const message of messages) this.apply(message);
  }

  /**
   * The data model to send the agent (`sendDataModel`, or an action's context): the surface's own model
   * with the person's current values written back at their pointers.
   */
  dataModelFor(surfaceId: string, values: Record<string, Value> = {}): Record<string, unknown> {
    const state = this.states.get(surfaceId);
    if (!state) return {};
    let model = clone(state.dataModel);
    const paths = state.processed?.definition.paths ?? {};
    for (const [key, value] of Object.entries(values)) {
      if (!(key in (state.processed?.definition.state ?? {}))) continue;
      model = setAt(model, paths[key] ?? segmentsPointer([key]), value);
    }
    return model;
  }

  private upsert(state: SurfaceState, components: readonly A2uiComponent[]) {
    components.forEach((component, index) => {
      if (!component || typeof component.id !== 'string') return;
      const existing = state.components.get(component.id);
      state.components.set(component.id, {
        component,
        index: existing?.index ?? state.components.size + index,
      });
    });
  }

  private rebuild(state: SurfaceState): ProcessedSurface {
    const { create } = state;
    const catalogId = create.catalogId ?? BASIC_CATALOG_ID;
    const extension = (create.metadata?.extensions?.[SURFACE_EXTENSION] ?? {}) as SurfaceExtension;

    const stateValues: Record<string, Value> = {};
    const paths: Record<string, string> = {};
    flatten(state.dataModel, '/', stateValues, paths);

    // List templates: one copy of the template subtree per item, ids suffixed, relative paths resolved.
    const all = new Map<string, A2uiComponent>();
    for (const { component } of [...state.components.values()].sort((a, b) => a.index - b.index))
      all.set(component.id, component);
    const expanded = new Map<string, A2uiComponent>();
    const templateIds = new Set<string>();
    const subtree = (id: string, seen = new Set<string>()): string[] => {
      if (seen.has(id) || !all.has(id)) return [];
      seen.add(id);
      return [id, ...childIdsOf(all.get(id)!).flatMap((child) => subtree(child, seen))];
    };
    for (const component of all.values()) {
      const children = component.children;
      if (!children || Array.isArray(children) || typeof children !== 'object') continue;
      const { componentId, path } = children as { componentId: string; path: string };
      for (const id of subtree(componentId)) templateIds.add(id);
      const items = getAt(state.dataModel, path);
      const list = Array.isArray(items) ? items : [];
      const copies: string[] = [];
      list.slice(0, 50).forEach((_, i) => {
        const base = `${path === '/' ? '' : path}/${i}`;
        const suffix = `_${i}`;
        const rename = (id: string) => `${id.slice(0, 47 - suffix.length)}${suffix}`;
        for (const id of subtree(componentId)) {
          const source = rebase(clone(all.get(id)!), base, i) as A2uiComponent;
          const copy: A2uiComponent = { ...source, id: rename(id) };
          for (const key of ['child', 'trigger', 'content'])
            if (typeof copy[key] === 'string') copy[key] = rename(copy[key] as string);
          if (Array.isArray(copy.children)) copy.children = (copy.children as string[]).map(rename);
          expanded.set(copy.id, copy);
        }
        copies.push(rename(componentId));
      });
      expanded.set(component.id, { ...component, children: copies });
    }
    const final: A2uiComponent[] = [];
    for (const component of all.values()) {
      if (templateIds.has(component.id) && !expanded.has(component.id)) continue;
      final.push(expanded.get(component.id) ?? component);
    }
    for (const [id, component] of expanded) if (!all.has(id)) final.push(component);

    // Bound pointers that are not in the data model yet still map back to the right place.
    const pointers = new Set<string>();
    for (const component of final) pointersIn(component, pointers);
    for (const pointer of pointers) {
      const key = pointerKey(pointer);
      if (pointer !== segmentsPointer([key])) paths[key] = pointer;
    }

    // Labels a Button takes from its Text child; that Text is then not drawn on its own.
    const byId = new Map(final.map((c) => [c.id, c]));
    const consumed = new Set<string>();
    const listValued = new Set<string>();
    const issues: Unsupported[] = [];
    const lines: string[] = [];
    const header: Record<string, unknown> = {
      v: 1,
      id: surfaceSlug(create.surfaceId),
      ...(extension.title !== undefined ? { title: extension.title } : {}),
      ...(extension.subtitle !== undefined ? { subtitle: extension.subtitle } : {}),
      ...(extension.display !== undefined ? { display: extension.display } : {}),
      ...(extension.h !== undefined ? { h: extension.h } : {}),
    };
    const componentLines: string[] = [];
    for (const component of final) {
      if (component.id === 'root' && component['@metadata']?.extensions?.[SYNTHETIC_EXTENSION])
        continue;
      const line = this.lineFor(component, catalogId, byId, consumed, listValued, issues);
      componentLines.push(JSON.stringify(line));
    }
    // ChoicePicker values are lists in A2UI; our select holds one. The first item is the choice.
    for (const key of listValued) {
      const v = stateValues[key];
      if (Array.isArray(v)) stateValues[key] = v.length ? v[0]! : '';
    }
    if (Object.keys(stateValues).length) header.state = stateValues;
    lines.push(JSON.stringify(header));
    if (extension.derive && Object.keys(extension.derive).length)
      lines.push(JSON.stringify({ derive: extension.derive }));
    lines.push(
      ...componentLines.filter((l) => !consumed.has((JSON.parse(l) as { id: string }).id)),
    );
    const source = lines.join('\n');
    const definition = parseSurface(source, {
      catalog: this.parseCatalog,
      maxBytes: this.maxBytes,
    });
    if (Object.keys(paths).length) definition.paths = paths;

    // Report what could not be drawn, once per surface rebuild, to the agent.
    for (const id of definition.order) {
      const node = definition.components[id];
      if (node?.type !== 'invalid') continue;
      const where = state.components.get(id)?.index ?? 0;
      this.error(
        create.surfaceId,
        'VALIDATION_FAILED',
        node.issues?.[0] ?? 'Invalid component.',
        `/components/${where}`,
      );
    }
    for (const issue of issues.slice(0, 5))
      this.error(create.surfaceId, 'UNSUPPORTED', `Not supported here: ${issue.what}.`);

    const processed: ProcessedSurface = {
      surfaceId: create.surfaceId,
      catalogId,
      sendDataModel: create.sendDataModel === true,
      definition,
      source,
    };
    state.processed = processed;
    return processed;
  }

  /** One A2UI component → one ligax-ui line (an object the parser validates). */
  private lineFor(
    c: A2uiComponent,
    surfaceCatalog: string,
    byId: Map<string, A2uiComponent>,
    consumed: Set<string>,
    listValued: Set<string>,
    issues: Unsupported[],
  ): Record<string, unknown> {
    const catalogId = c['@catalogId'] ?? surfaceCatalog;
    const id = COMPONENT_ID.test(c.id)
      ? c.id
      : c.id
          .replace(/[^A-Za-z0-9_-]/g, '_')
          .replace(/^[^A-Za-z]/, 'n')
          .slice(0, 48);
    const own = this.catalogs.get(catalogId);
    if (own) return { id, ...ligaxLine(c, own, issues) };
    if (this.basic && catalogId === BASIC_CATALOG_ID)
      return { id, ...basicLine(c, byId, consumed, listValued, issues) };
    // An unknown type name is what makes the parser draw "couldn't show this part" and report it.
    return { id, t: `unsupported:${catalogId}:${c.component}` };
  }
}

// ── A LigaX-dialect component (our catalogue or a host's) ─────────────────────────────────────────

function actionItem(
  item: Record<string, unknown>,
  issues: Unsupported[],
): Record<string, unknown> | null {
  const { action, ...rest } = item;
  const out = fromDynamic(rest, issues) as Record<string, unknown>;
  if (!action || typeof action !== 'object') return out.do ? out : null;
  const a = action as Record<string, unknown>;
  if (a.event && typeof a.event === 'object') {
    const event = a.event as {
      name?: unknown;
      userMessage?: unknown;
      context?: Record<string, unknown>;
    };
    out.do = 'ask';
    if (typeof event.name === 'string' && event.name !== 'ask') out.event = event.name;
    if (event.userMessage !== undefined) out.prompt = fromDynamic(event.userMessage, issues);
    const include: string[] = [];
    const context: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(event.context ?? {})) {
      const formula = formulaOf(value, issues);
      const bare = formula?.replace(/^\((.*)\)$/, '$1');
      if (bare === key) include.push(key);
      else context[key] = fromDynamic(value, issues);
    }
    if (rest.include === 'all') out.include = 'all';
    else if (include.length) out.include = include;
    if (Object.keys(context).length) out.context = context;
    return out;
  }
  if (a.functionCall && typeof a.functionCall === 'object') {
    const call = a.functionCall as { '@call'?: unknown; args?: Record<string, unknown> };
    const args = call.args ?? {};
    switch (call['@call']) {
      case 'openUrl':
        if (typeof args.url !== 'string') {
          issues.push({ what: 'a link whose address is computed' });
          return null;
        }
        return { ...out, do: 'link', href: args.url };
      case 'set':
        return { ...out, do: 'set', set: fromDynamic(args.values ?? {}, issues) };
      case 'copy':
        return { ...out, do: 'copy', text: fromDynamic(args.text ?? '', issues) };
      case 'run':
      case 'goto':
        return {
          ...out,
          do: call['@call'],
          ...(args.target !== undefined ? { target: args.target } : {}),
          ...(args.tab !== undefined ? { tab: args.tab } : {}),
        };
      case 'reset':
      case 'undo':
      case 'expand':
        return { ...out, do: call['@call'] };
      default:
        issues.push({ what: `the button function ${String(call['@call'])}` });
        return null;
    }
  }
  return null;
}

function ligaxLine(
  c: A2uiComponent,
  catalog: Catalog,
  issues: Unsupported[],
): Record<string, unknown> {
  const type = catalog.resolve(c.component);
  const entry = type ? catalog.get(type) : undefined;
  if (!entry) return { t: c.component };
  const out: Record<string, unknown> = { t: entry.type };
  for (const [key, value] of Object.entries(c)) {
    if (key === 'id' || key === 'component' || key.startsWith('@')) continue;
    if (key === 'children') out.c = value;
    else if (key === 'tabs' && Array.isArray(value))
      out.tabs = (value as Record<string, unknown>[]).map(({ children, ...tab }) => ({
        ...(fromDynamic(tab, issues) as object),
        c: children ?? [],
      }));
    else if ((key === 'value' && entry.input) || key === 'bind')
      out.bind = isBinding(value) ? pointerKey(value['@path']) : value;
    else if (key === 'visible') {
      const formula = formulaOf(value, issues);
      if (formula !== undefined) out.if = formula.replace(/^\((.*)\)$/, '$1');
      else if (value === false) out.if = 'false';
    } else if (
      ((entry.type === 'actions' && key === 'items') ||
        (entry.type === 'table' && key === 'rowActions')) &&
      Array.isArray(value)
    )
      out[key] = (value as Record<string, unknown>[])
        .map((item) => actionItem(item, issues))
        .filter((item): item is Record<string, unknown> => item !== null);
    else out[key] = fromDynamic(value, issues);
  }
  return out;
}

// ── The basic catalogue, drawn with our components ─────────────────────────────────────────────────

/** A dynamic text as ours: a literal, `=formula` or a template. */
const textOf = (value: unknown, issues: Unsupported[]): string => {
  const v = fromDynamic(value, issues);
  return typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v);
};

function bindOf(value: unknown): string | undefined {
  return isBinding(value) ? pointerKey(value['@path']) : undefined;
}

function basicLine(
  c: A2uiComponent,
  byId: Map<string, A2uiComponent>,
  consumed: Set<string>,
  listValued: Set<string>,
  issues: Unsupported[],
): Record<string, unknown> {
  const children = Array.isArray(c.children) ? c.children : [];
  const label = c.label !== undefined ? textOf(c.label, issues) : '';
  switch (c.component) {
    case 'Text':
      return { t: 'md', text: textOf(c.text, issues) };
    case 'Row':
      return { t: 'stack', dir: 'row', c: children };
    case 'Column':
      return { t: 'stack', c: children };
    case 'List':
      return { t: 'stack', ...(c.direction === 'horizontal' ? { dir: 'row' } : {}), c: children };
    case 'Card':
      return { t: 'card', c: typeof c.child === 'string' ? [c.child] : [] };
    case 'Divider':
      return { t: 'divider' };
    case 'Tabs':
      return {
        t: 'tabs',
        tabs: (Array.isArray(c.tabs) ? (c.tabs as Record<string, unknown>[]) : []).map((tab) => ({
          label: textOf(tab.title ?? tab.label ?? '', issues),
          c: typeof tab.child === 'string' ? [tab.child] : [],
        })),
      };
    case 'Button': {
      const child = typeof c.child === 'string' ? byId.get(c.child) : undefined;
      let text = 'Continue';
      if (child?.component === 'Text') {
        text = textOf(child.text, issues);
        consumed.add(child.id);
      }
      const variant =
        c.variant === 'primary' ? 'primary' : c.variant === 'borderless' ? 'ghost' : 'secondary';
      const item = actionItem({ label: text, variant, action: c.action }, issues);
      return item ? { t: 'actions', items: [item] } : { t: 'actions', items: [] };
    }
    case 'TextField': {
      if (c.variant === 'obscured') {
        // Generated views never collect secrets (a password field is a phishing kit in waiting).
        issues.push({ what: 'a hidden (password) text field' });
        return { t: 'unsupported:obscured-text-field' };
      }
      const bind = bindOf(c.value);
      const base = {
        bind,
        label,
        ...(c.placeholder !== undefined ? { placeholder: textOf(c.placeholder, issues) } : {}),
      };
      if (c.variant === 'number') return { t: 'number', bind, label };
      return { t: 'text', ...base, ...(c.variant === 'longText' ? { multiline: true } : {}) };
    }
    case 'CheckBox':
      return { t: 'checkbox', bind: bindOf(c.value), label };
    case 'Slider': {
      const min = typeof c.min === 'number' ? c.min : 0;
      const max = typeof c.max === 'number' ? c.max : 100;
      const steps = typeof c.steps === 'number' && c.steps > 0 ? (max - min) / c.steps : undefined;
      return {
        t: 'slider',
        bind: bindOf(c.value),
        label,
        min,
        max,
        ...(steps ? { step: steps } : {}),
      };
    }
    case 'DateTimeInput':
      return { t: 'date', bind: bindOf(c.value), label };
    case 'ChoicePicker': {
      const bind = bindOf(c.value);
      if (bind) listValued.add(bind);
      if (c.variant === 'multipleSelection')
        issues.push({ what: 'choosing several options at once' });
      const options = (
        Array.isArray(c.options) ? (c.options as Record<string, unknown>[]) : []
      ).map((o) => ({
        label: textOf(o.label, issues),
        value: typeof o.value === 'number' ? o.value : String(o.value ?? ''),
      }));
      const segmented = c.displayStyle === 'chips' && options.length <= 6;
      return { t: segmented ? 'segmented' : 'select', bind, label, options };
    }
    case 'Image':
      return {
        t: 'image',
        url: textOf(c.url, issues),
        ...(c.description !== undefined ? { alt: textOf(c.description, issues) } : {}),
        ...(typeof c.fit === 'string' ? { fit: c.fit } : {}),
        ...(typeof c.variant === 'string' ? { variant: c.variant } : {}),
      };
    case 'Icon':
      return { t: 'icon', name: typeof c.name === 'string' ? c.name : textOf(c.name, issues) };
    case 'Video':
      return {
        t: 'media',
        kind: 'video',
        url: textOf(c.url, issues),
        ...(c.posterUrl !== undefined ? { poster: textOf(c.posterUrl, issues) } : {}),
      };
    case 'AudioPlayer':
      return {
        t: 'media',
        kind: 'audio',
        url: textOf(c.url, issues),
        ...(c.description !== undefined ? { alt: textOf(c.description, issues) } : {}),
      };
    case 'Modal':
      return {
        t: 'modal',
        c: [c.trigger, c.content].filter((x): x is string => typeof x === 'string'),
      };
    default:
      return { t: `unsupported:basic:${c.component}` };
  }
}

/** The data model a definition stands for (a ligax-ui surface's state at the root). */
export { dataModelOf };
