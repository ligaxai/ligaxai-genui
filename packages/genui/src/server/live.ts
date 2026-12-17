/**
 * Pushing A2UI updates to a surface that is already on screen, without a new agent run
 * (REQ-2026-12-17 R3.4): a sensor tile that follows the machine, a queue that fills as work arrives.
 *
 * The server sends ordinary A2UI messages over Server-Sent Events, one message per event named
 * `a2ui`; the browser applies them with `useLiveSurface` (`@ligaxai/genui-react`). Nothing new on the
 * wire: a conforming A2UI renderer could read the same stream. Values the person changed on screen
 * stay theirs, because a data-model update replaces the surface's state and an override wins over
 * state (`store-pure`'s `{...state, ...overrides}`).
 */

import { A2UI_VERSION, type A2uiServerMessage } from '../a2ui/protocol';

import { encodeSse } from './sse';

/** The SSE event name live updates travel under. */
export const LIVE_EVENT = 'a2ui';

/** `updateDataModel` for one value (`/rms`) or the whole model (`/`). */
export function liveValue(surfaceId: string, path: string, value: unknown): A2uiServerMessage {
  return { version: A2UI_VERSION, updateDataModel: { surfaceId, path, value } };
}

/** `updateComponents` for components whose props changed (an alert list that grew). */
export function liveComponents(
  surfaceId: string,
  components: Record<string, unknown>[],
): A2uiServerMessage {
  return {
    version: A2UI_VERSION,
    updateComponents: { surfaceId, components },
  } as A2uiServerMessage;
}

/** One live message as an SSE event, ready to write to the response. `id` lets a client resume. */
export function encodeLive(message: A2uiServerMessage, id?: string): string {
  return encodeSse(message, { event: LIVE_EVENT, ...(id ? { id } : {}) });
}
