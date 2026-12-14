/**
 * A2UI v1.0 — the message shapes, as the official JSON schemas define them
 * (`specification/v1_0/json/*.json` in the A2UI repository, Apache-2.0, read 2026-12-09).
 *
 * Types only, plus the few constants and JSON Pointer helpers the compiler and the processor share.
 * Conformance is proven by validating what we emit against the official schemas in the tests, not by
 * re-declaring the schemas here.
 */

/** The wire label of the version. The reference renderer refuses `"v1.0"`. */
export const A2UI_VERSION = '1.0' as const;

/** The basic catalogue that ships with the spec. */
export const BASIC_CATALOG_ID = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

/** A literal, a binding to the data model, or a catalogue function call. */
export type DynamicValue =
  string | number | boolean | unknown[] | { [key: string]: unknown } | DataBinding | FunctionCall;

export interface DataBinding {
  '@path': string;
}

export interface FunctionCall {
  '@call': string;
  args?: Record<string, unknown>;
  catalogId?: string;
}

/** `{id, component, ...props}`; children and child are ids. */
export interface A2uiComponent {
  id: string;
  component: string;
  '@catalogId'?: string;
  '@accessibility'?: { label?: DynamicValue; description?: DynamicValue; live?: string };
  '@metadata'?: { extensions?: Record<string, unknown> };
  [prop: string]: unknown;
}

export type A2uiAction =
  | { event: { name: string; userMessage?: DynamicValue; context?: Record<string, DynamicValue> } }
  | { functionCall: FunctionCall };

export interface CreateSurface {
  surfaceId: string;
  catalogId?: string;
  sendDataModel?: boolean;
  components?: A2uiComponent[];
  dataModel?: Record<string, unknown>;
  metadata?: { extensions?: Record<string, unknown> };
}

/** Agent → renderer. */
export type A2uiServerMessage =
  | { version: typeof A2UI_VERSION; createSurface: CreateSurface }
  | {
      version: typeof A2UI_VERSION;
      updateComponents: { surfaceId: string; components: A2uiComponent[] };
    }
  | {
      version: typeof A2UI_VERSION;
      updateDataModel: { surfaceId: string; path?: string; value: unknown };
    }
  | { version: typeof A2UI_VERSION; deleteSurface: { surfaceId: string } }
  | {
      version: typeof A2UI_VERSION;
      callRendererFunction: {
        surfaceId?: string;
        functionCallId: string;
        callFunction: FunctionCall;
      };
    }
  | {
      version: typeof A2UI_VERSION;
      agentFunctionResponse: {
        functionCallId: string;
        value?: unknown;
        error?: { code: string; message: string };
      };
    };

export interface A2uiActionMessage {
  version: typeof A2UI_VERSION;
  action: {
    name: string;
    surfaceId: string;
    sourceComponentId: string;
    timestamp: string;
    context: Record<string, unknown>;
    userMessage?: string;
  };
}

/** The spec's validation codes need a `path`; any other code carries `surfaceId` (or `functionCallId`). */
export type A2uiErrorMessage =
  | {
      version: typeof A2UI_VERSION;
      error: {
        code: 'VALIDATION_FAILED' | 'UNALLOWED_PARENT' | 'UNALLOWED_CHILD';
        surfaceId: string;
        path: string;
        message: string;
      };
    }
  | { version: typeof A2UI_VERSION; error: { code: string; surfaceId: string; message: string } };

/** Renderer → agent. */
export type A2uiClientMessage = A2uiActionMessage | A2uiErrorMessage;

/** What a renderer tells an agent it can draw (`a2uiRendererCapabilities`). */
export interface A2uiRendererCapabilities {
  '1.0': { supportedCatalogIds: string[]; inlineCatalogs?: Record<string, unknown>[] };
}

/** The surface id a server message is about, if any. */
export function surfaceIdOf(message: A2uiServerMessage): string | undefined {
  if ('createSurface' in message) return message.createSurface.surfaceId;
  if ('updateComponents' in message) return message.updateComponents.surfaceId;
  if ('updateDataModel' in message) return message.updateDataModel.surfaceId;
  if ('deleteSurface' in message) return message.deleteSurface.surfaceId;
  if ('callRendererFunction' in message) return message.callRendererFunction.surfaceId;
  return undefined;
}

export function isBinding(value: unknown): value is DataBinding {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof (value as Record<string, unknown>)['@path'] === 'string'
  );
}

export function isCall(value: unknown): value is FunctionCall {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof (value as Record<string, unknown>)['@call'] === 'string'
  );
}

// ── JSON Pointer (RFC 6901) ───────────────────────────────────────────────────────────────────────

/** `/a/b~1c` → `['a', 'b/c']`. The root (`''` or `'/'`) is `[]`. */
export function pointerSegments(pointer: string): string[] {
  if (pointer === '' || pointer === '/') return [];
  return pointer
    .replace(/^\//, '')
    .split('/')
    .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
}

export function segmentsPointer(segments: readonly string[]): string {
  return '/' + segments.map((s) => s.replace(/~/g, '~0').replace(/\//g, '~1')).join('/');
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;

/** A short, stable, non-cryptographic hash (FNV-1a) — only to keep long keys unique. */
function shortHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * The state key a data-model path is kept under. Our state is flat and our formulas name values by
 * identifier, so a pointer becomes one: `/loan` is the key `loan` (the same value a ligax-ui formula
 * reads), `/user/first-name` is `user__first_name`. A key past 40 characters keeps a hash of the full
 * path so two long paths never share a key. The processor keeps the reverse map for writing back.
 */
export function pointerKey(pointer: string): string {
  const segments = pointerSegments(pointer);
  if (segments.length === 1 && IDENT.test(segments[0]!)) return segments[0]!;
  let key = segments.map((s) => s.replace(/[^A-Za-z0-9_]/g, '_')).join('__') || 'value';
  if (!/^[A-Za-z_]/.test(key)) key = `p_${key}`;
  if (key.length > 40) key = `${key.slice(0, 32)}_${shortHash(pointer).slice(0, 7)}`;
  return key;
}
