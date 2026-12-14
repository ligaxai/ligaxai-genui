/**
 * Where a view's changes are kept, so reopening a conversation shows it as the person left it. Plug a
 * store into the React host (`savedState` + `onPersist`); the surface already debounces its saves.
 *
 * - `ligaxViewState`: the LigaX public API's `GET` / `POST /runs/{run_id}/ui_state`, called through
 *   your own server route (which adds your secret key) or straight from the browser with a short-lived
 *   client token (`lgx_ct_…`). The platform holds it to the token's profile and end user.
 * - `localViewState`: the browser's localStorage, for demos and prototypes.
 * - Anything else: implement `ViewStateStore` over your own backend.
 *
 * ```tsx
 * const views = ligaxViewState({ url: `/api/ligax/runs/${runId}/ui_state` });
 * const saved = await views.load();
 * <GenUiHostProvider value={{ scope: runId, savedState: (id) => saved[id], onPersist: views.save }}>
 * ```
 */

import type { Value } from '../expr/ast';

/** One view's saved state: the values the person changed and its UI state (tab, scenario, step). */
export interface SavedView {
  overrides: Record<string, Value>;
  ui: Record<string, Value>;
}

export interface ViewStateStore {
  /** Every saved view of the answer, by surface id. Empty when nothing was saved yet. */
  load(): Promise<Record<string, SavedView>>;
  /** Save one view. Rejects when the backend refuses it (too large, a ninth view, no access). */
  save(surfaceId: string, state: SavedView): Promise<void>;
}

type Headers = Record<string, string>;

export interface LigaxViewStateOptions {
  /**
   * The run's `ui_state` URL: your server route that forwards to
   * `https://<ligax>/api/public/v1/runs/{run_id}/ui_state`, or that URL itself with a client token.
   */
  url: string;
  /** Headers for each request, e.g. `{ Authorization: 'Bearer lgx_ct_…' }`. Never a secret key in a browser. */
  headers?: Headers | (() => Headers | Promise<Headers>);
  /** The run's end user, when calling with a secret key from your server (a client token carries its own). */
  endUserId?: string;
  fetch?: typeof fetch;
}

const SECRET_KEY = /\blgx_sk_/;

function isSavedView(value: unknown): value is SavedView {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  const record = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x);
  return record(v.overrides) && record(v.ui);
}

/** Only well-formed views, whatever the backend returned. */
function views(raw: unknown): Record<string, SavedView> {
  const out: Record<string, SavedView> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw)) if (isSavedView(value)) out[id] = value;
  return out;
}

export function ligaxViewState(options: LigaxViewStateOptions): ViewStateStore {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);

  async function headers(): Promise<Headers> {
    const h =
      typeof options.headers === 'function' ? await options.headers() : (options.headers ?? {});
    // A secret key in a page is a key anyone can copy: refuse it rather than send it (security rule 1).
    if (typeof window !== 'undefined' && Object.values(h).some((v) => SECRET_KEY.test(v)))
      throw new Error(
        'ligaxViewState: a secret key (lgx_sk_) must never be used in a browser. Use your server route or a client token.',
      );
    return h;
  }

  return {
    async load() {
      const url = options.endUserId
        ? `${options.url}${options.url.includes('?') ? '&' : '?'}end_user_id=${encodeURIComponent(options.endUserId)}`
        : options.url;
      const res = await doFetch(url, { headers: await headers() });
      // No such run for this caller yet (or any more): nothing saved, the view starts fresh.
      if (res.status === 404) return {};
      if (!res.ok) throw new Error(`ligaxViewState: loading view state failed (${res.status})`);
      const body = (await res.json()) as { surfaces?: unknown };
      return views(body.surfaces);
    },
    async save(surfaceId, state) {
      const res = await doFetch(options.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await headers()) },
        body: JSON.stringify({
          surface_id: surfaceId,
          state,
          ...(options.endUserId ? { end_user_id: options.endUserId } : {}),
        }),
      });
      if (!res.ok) throw new Error(`ligaxViewState: saving view state failed (${res.status})`);
    },
  };
}

/** The browser's localStorage under one key per answer. For demos: it never leaves the device. */
export function localViewState(
  key: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): ViewStateStore {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const read = (): Record<string, SavedView> => {
    try {
      return views(JSON.parse(store?.getItem(key) ?? '{}'));
    } catch {
      return {};
    }
  };
  return {
    async load() {
      return read();
    },
    async save(surfaceId, state) {
      store?.setItem(key, JSON.stringify({ ...read(), [surfaceId]: state }));
    },
  };
}
