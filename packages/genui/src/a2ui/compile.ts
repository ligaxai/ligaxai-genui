/**
 * A surface definition → A2UI v1.0 messages.
 *
 * Models write our compact lines (the token-cheap "inference format"; A2UI itself ships Express the
 * same way). This compiles what the parser made of them into standard messages any A2UI renderer and
 * any AG-UI client understands:
 *
 * - `createSurface` with the catalogue id, and what A2UI has no field for — title, subtitle, display,
 *   reserved height and the `derive` formulas — in `metadata.extensions.ligax_surface`, the spec's
 *   place for vendor extensions (a conforming peer ignores it);
 * - `updateComponents`: every component as `{id, component, ...props}`, `c` as `children`, a tab's `c`
 *   as its `children`, `if` as `visible`, an input's `bind` as `value: {"@path": "/key"}`, formulas and
 *   templates as the LigaX catalogue's `expr` / `template` functions, buttons as A2UI actions;
 * - `updateDataModel` with the state at the root (`/key`), so `@path` and formulas read the same value.
 *
 * Our action kinds map to A2UI's two kinds: `ask` is an `event` (it starts an agent turn, carrying the
 * named values as its context); `link` is the basic catalogue's `openUrl` (user activation required);
 * `set`, `reset`, `undo`, `run`, `copy`, `expand` and `goto` are LigaX renderer-only functions — they
 * never leave the browser. `run` plays a simulated workflow locally, so it is a function, not an event.
 */

import { componentName, LIGAX_CATALOG, type Catalog } from '../catalog';
import { topLevel, type ComponentNode, type SurfaceDefinition } from '../parse-pure';
import {
  A2UI_VERSION,
  pointerSegments,
  segmentsPointer,
  type A2uiAction,
  type A2uiComponent,
  type A2uiServerMessage,
} from './protocol';
import { exprCall, toDynamic } from './values';

/** The extension key for what A2UI has no field for. */
export const SURFACE_EXTENSION = 'ligax_surface';
/** Marks a root the compiler added for a surface that had none (removed again on the way back). */
export const SYNTHETIC_EXTENSION = 'ligax_synthetic';

export interface SurfaceExtension {
  title?: string;
  subtitle?: string;
  display?: 'inline' | 'panel';
  h?: number;
  derive?: Record<string, string>;
}

/** The pointer a state key is kept at: its own path, or `/key`. */
export function keyPointer(def: Pick<SurfaceDefinition, 'paths'>, key: string): string {
  return def.paths?.[key] ?? segmentsPointer([key]);
}

/** The state as an A2UI data model: flat keys at the root, keys that came from a path back at it. */
export function dataModelOf(
  def: Pick<SurfaceDefinition, 'state' | 'paths'>,
): Record<string, unknown> {
  const model: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(def.state)) {
    const segments = pointerSegments(keyPointer(def, key));
    let at: Record<string, unknown> = model;
    segments.forEach((segment, i) => {
      if (i === segments.length - 1) at[segment] = value;
      else {
        const next = at[segment];
        at = (at[segment] =
          next && typeof next === 'object' && !Array.isArray(next) ? next : {}) as Record<
          string,
          unknown
        >;
      }
    });
  }
  return model;
}

function actionOf(
  item: Record<string, unknown>,
  def: SurfaceDefinition,
): { action: A2uiAction } | undefined {
  const binding = (key: string) =>
    key in def.state ? { '@path': keyPointer(def, key) } : exprCall(key);
  switch (item.do) {
    case 'ask': {
      const keys =
        item.include === 'all'
          ? [...Object.keys(def.state), ...Object.keys(def.derive)]
          : Array.isArray(item.include)
            ? (item.include as string[])
            : [];
      const context: Record<string, unknown> = {};
      for (const key of keys) context[key] = binding(key);
      if (item.context && typeof item.context === 'object')
        for (const [key, value] of Object.entries(item.context)) context[key] = toDynamic(value);
      const message = typeof item.prompt === 'string' ? item.prompt : undefined;
      return {
        action: {
          event: {
            name: typeof item.event === 'string' ? item.event : 'ask',
            ...(message !== undefined ? { userMessage: toDynamic(message) as string } : {}),
            ...(Object.keys(context).length ? { context: context as Record<string, never> } : {}),
          },
        },
      };
    }
    case 'link':
      return {
        action: {
          functionCall: { '@call': 'openUrl', args: { url: item.href } },
        },
      };
    case 'set':
      return {
        action: { functionCall: { '@call': 'set', args: { values: toDynamic(item.set ?? {}) } } },
      };
    case 'copy':
      return {
        action: { functionCall: { '@call': 'copy', args: { text: toDynamic(item.text ?? '') } } },
      };
    case 'run':
    case 'goto': {
      const args: Record<string, unknown> = {};
      if (item.target !== undefined) args.target = item.target;
      if (item.tab !== undefined) args.tab = item.tab;
      return {
        action: {
          functionCall: { '@call': item.do, ...(Object.keys(args).length ? { args } : {}) },
        },
      };
    }
    case 'reset':
    case 'undo':
    case 'expand':
      return { action: { functionCall: { '@call': item.do } } };
    default:
      return undefined;
  }
}

/** The fields of a button that are not about what it does. */
const ACTION_ONLY = new Set([
  'do',
  'prompt',
  'include',
  'set',
  'target',
  'tab',
  'text',
  'href',
  'event',
  'context',
]);

function componentOf(
  node: ComponentNode,
  def: SurfaceDefinition,
  catalog: Catalog,
): A2uiComponent | null {
  const entry = catalog.get(node.type);
  if (!entry) return null;
  const out: A2uiComponent = { id: node.id, component: componentName(entry) };
  for (const [key, value] of Object.entries(node.props)) {
    if (key === 'c') out.children = value;
    else if (key === 'tabs' && Array.isArray(value))
      out.tabs = (value as Record<string, unknown>[]).map(({ c, ...tab }) => ({
        ...(toDynamic(tab) as object),
        children: c ?? [],
      }));
    else if (key === 'bind' && typeof value === 'string')
      out[entry.input ? 'value' : 'bind'] = { '@path': keyPointer(def, value) };
    else if (
      ((node.type === 'actions' && key === 'items') ||
        (node.type === 'table' && key === 'rowActions')) &&
      Array.isArray(value)
    )
      // A table's row buttons are the same buttons as an `actions` list (REQ-2026-12-17 R3.7).
      out[key] = (value as Record<string, unknown>[]).map((item) => {
        const rest: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(item)) if (!ACTION_ONLY.has(k)) rest[k] = toDynamic(v);
        // `include: "all"` also means values added later; peers get the expanded context.
        return {
          ...rest,
          ...(item.include === 'all' ? { include: 'all' } : {}),
          ...actionOf(item, def),
        };
      });
    else out[key] = toDynamic(value);
  }
  if (node.when) out.visible = exprCall(node.when);
  return out;
}

export interface CompileOptions {
  /** The catalogue the surface was parsed with. Default: the LigaX catalogue. */
  catalog?: Catalog;
  /** Ask the renderer to send its data model back with every action (`sendDataModel`). */
  sendDataModel?: boolean;
}

/**
 * Every message that draws `def` from nothing: create, components, data. Components the parser could
 * not use (`invalid`) are left out — they are errors, reported as such, never drawn.
 */
export function compileToA2ui(
  def: SurfaceDefinition,
  options: CompileOptions = {},
): A2uiServerMessage[] {
  const catalog = options.catalog ?? LIGAX_CATALOG;
  const extension: SurfaceExtension = { display: def.display };
  if (def.title !== undefined) extension.title = def.title;
  if (def.subtitle !== undefined) extension.subtitle = def.subtitle;
  if (def.h !== undefined) extension.h = def.h;
  if (Object.keys(def.derive).length) extension.derive = { ...def.derive };

  const components: A2uiComponent[] = [];
  for (const id of def.order) {
    const node = def.components[id];
    if (!node || node.type === 'invalid') continue;
    const component = componentOf(node, def, catalog);
    if (component) components.push(component);
  }
  // A2UI needs a `root`. A surface written without one draws its top-level components in order;
  // a stack holding exactly those draws the same, and is marked so the way back can drop it.
  if (!def.components.root && components.length) {
    const stack = catalog.get('stack');
    components.unshift({
      id: 'root',
      component: stack ? componentName(stack) : 'Stack',
      children: topLevel(def).filter((id) => def.components[id]?.type !== 'invalid'),
      '@metadata': { extensions: { [SYNTHETIC_EXTENSION]: true } },
    });
  }

  const messages: A2uiServerMessage[] = [
    {
      version: A2UI_VERSION,
      createSurface: {
        surfaceId: def.id,
        catalogId: catalog.id,
        ...(options.sendDataModel ? { sendDataModel: true } : {}),
        metadata: { extensions: { [SURFACE_EXTENSION]: extension } },
      },
    },
  ];
  if (components.length)
    messages.push({ version: A2UI_VERSION, updateComponents: { surfaceId: def.id, components } });
  if (Object.keys(def.state).length)
    messages.push({
      version: A2UI_VERSION,
      updateDataModel: { surfaceId: def.id, path: '/', value: dataModelOf(def) },
    });
  return messages;
}
