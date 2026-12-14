/**
 * Live surface state, held outside React.
 *
 * A surface's component is unmounted and mounted again at least once in its life: the live turn is
 * drawn by one component and the finished message by another. State kept in React would be lost at
 * that moment — the slider someone was dragging would jump back. So each surface's runtime lives in
 * this module-level registry, keyed by scope (conversation), message and surface id, and components
 * read it with `useSyncExternalStore`.
 *
 * **Seeded once the definition is whole.** Saved state (from the message) or, failing that, the
 * previous revision's state is applied when the block has finished arriving — restoring against a
 * half-written definition would drop every override for a key that had not arrived yet.
 *
 * **Revisions.** When a later message reuses a surface id, its store is seeded from the newest earlier
 * revision's overrides, rebased onto the new definition (`rebaseOverrides`): the person's work carries
 * over where it still fits.
 */

import {
  EMPTY_RUNTIME,
  reduceRuntime,
  type RuntimeAction,
  type SurfaceDefinition,
  type SurfaceRuntime,
} from '@ligaxai/genui';

type Saved = Pick<SurfaceRuntime, 'overrides' | 'ui'>;

export interface SurfaceStore {
  key: string;
  get: () => SurfaceRuntime;
  subscribe: (listener: () => void) => () => void;
  dispatch: (def: SurfaceDefinition, action: RuntimeAction) => void;
  /**
   * Apply saved or carried-over state, once, when `def` is complete. Silent (no listeners called):
   * it runs during the render that reads the store, so that render already sees the seeded state.
   */
  seed: (def: SurfaceDefinition, saved: Saved | undefined) => void;
  /** Whether a person (not seeding) has changed anything since the store was created. */
  touched: () => boolean;
  /** The saved form last sent to (or restored from) the server, as JSON: nothing is sent twice. */
  lastSaved: () => string | null;
  markSaved: (key: string) => void;
}

const stores = new Map<string, SurfaceStore>();
/** `${scope}::${surfaceId}` → store keys, oldest first: the revisions of one surface. */
const revisions = new Map<string, string[]>();
const MAX_STORES = 400;

export function surfaceKey(
  scope: string,
  messageId: string | undefined,
  surfaceId: string,
): string {
  return `${scope}::${messageId ?? '-'}::${surfaceId}`;
}

function createStore(key: string, lineage: string): SurfaceStore {
  let runtime: SurfaceRuntime = EMPTY_RUNTIME;
  let seeded = false;
  let touched = false;
  let lastSaved: string | null = null;
  const listeners = new Set<() => void>();
  const store: SurfaceStore = {
    key,
    get: () => runtime,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispatch: (def, action) => {
      const next = reduceRuntime(def, runtime, action);
      if (next === runtime) return;
      runtime = next;
      touched = true;
      listeners.forEach((listener) => listener());
    },
    seed: (def, saved) => {
      if (seeded || !def.complete) return;
      seeded = true;
      if (touched) return;
      if (saved) {
        runtime = reduceRuntime(def, EMPTY_RUNTIME, {
          type: 'restore',
          runtime: saved,
        });
        // What the server already holds: changing a value and changing it back sends nothing.
        lastSaved = JSON.stringify({ overrides: runtime.overrides, ui: runtime.ui });
        return;
      }
      const lineageKeys = revisions.get(lineage) ?? [];
      const index = lineageKeys.indexOf(key);
      const previous = index > 0 ? stores.get(lineageKeys[index - 1]) : undefined;
      if (previous) {
        runtime = reduceRuntime(def, EMPTY_RUNTIME, {
          type: 'restore',
          runtime: { overrides: previous.get().overrides, ui: {} },
        });
      }
    },
    touched: () => touched,
    lastSaved: () => lastSaved,
    markSaved: (key) => {
      lastSaved = key;
    },
  };
  return store;
}

/** The store for a surface, created on first use. */
export function storeFor(
  scope: string,
  messageId: string | undefined,
  surfaceId: string,
): SurfaceStore {
  const key = surfaceKey(scope, messageId, surfaceId);
  // **Never on the server.** This registry is module state; during server rendering it would be shared
  // by every request the process serves. A server render gets a store of its own, seeded the same way,
  // so the HTML it writes matches the first client render.
  if (typeof window === 'undefined') return createStore(key, `${scope}::${surfaceId}`);
  const existing = stores.get(key);
  if (existing) return existing;

  const lineage = `${scope}::${surfaceId}`;
  const earlier = revisions.get(lineage) ?? [];

  if (stores.size >= MAX_STORES) {
    // Oldest first: a Map iterates in insertion order.
    const oldest = stores.keys().next().value;
    if (oldest !== undefined) stores.delete(oldest);
  }
  const store = createStore(key, lineage);
  stores.set(key, store);
  revisions.set(lineage, [...earlier.filter((k) => k !== key), key]);
  // A new revision collapses the earlier copies. Deferred: this runs during render, and telling other
  // components to update in the middle of one is a React error.
  if (earlier.length) queueMicrotask(notifyRevisions);
  return store;
}

/** Whether a newer revision of this surface exists in the same scope (the earlier copy then collapses). */
export function newerRevisionExists(
  scope: string,
  messageId: string | undefined,
  surfaceId: string,
): boolean {
  const lineage = revisions.get(`${scope}::${surfaceId}`) ?? [];
  const index = lineage.indexOf(surfaceKey(scope, messageId, surfaceId));
  return index >= 0 && index < lineage.length - 1;
}

/** This surface's revision number within its scope, 1 for the first. */
export function revisionOf(
  scope: string,
  messageId: string | undefined,
  surfaceId: string,
): number {
  const lineage = revisions.get(`${scope}::${surfaceId}`) ?? [];
  return lineage.indexOf(surfaceKey(scope, messageId, surfaceId)) + 1 || 1;
}

const revisionListeners = new Set<() => void>();
export function onRevisionsChanged(listener: () => void): () => void {
  revisionListeners.add(listener);
  return () => revisionListeners.delete(listener);
}
function notifyRevisions(): void {
  revisionListeners.forEach((listener) => listener());
}

/** Test seam. */
export function clearSurfaceStores(): void {
  stores.clear();
  revisions.clear();
}
