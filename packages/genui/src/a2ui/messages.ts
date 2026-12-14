/**
 * Renderer → agent messages: the `action` a button sends, and what this renderer can draw.
 *
 * The context is resolved by the renderer (never by the agent), capped like our own ask event, and is
 * data: the receiving side must present it to a model as data, not as instructions.
 */

import { ASK_EVENT_MAX_BYTES } from '../actions-pure';
import { A2UI_VERSION, type A2uiActionMessage, type A2uiRendererCapabilities } from './protocol';

export interface ActionInput {
  name: string;
  surfaceId: string;
  sourceComponentId: string;
  context: Record<string, unknown>;
  userMessage?: string | undefined;
  /** Default: now. */
  timestamp?: Date;
}

/**
 * An A2UI `action` message. A context larger than `ASK_EVENT_MAX_BYTES` once serialised is dropped
 * key by key from the end, so a view can never stuff a turn.
 */
export function actionMessage(input: ActionInput): A2uiActionMessage {
  const context: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input.context)) {
    context[key] = value;
    if (JSON.stringify(context).length > ASK_EVENT_MAX_BYTES) {
      delete context[key];
      break;
    }
  }
  return {
    version: A2UI_VERSION,
    action: {
      name: input.name,
      surfaceId: input.surfaceId,
      sourceComponentId: input.sourceComponentId,
      timestamp: (input.timestamp ?? new Date()).toISOString(),
      context,
      ...(input.userMessage ? { userMessage: input.userMessage.slice(0, 2000) } : {}),
    },
  };
}

/** `a2uiRendererCapabilities` for the catalogues this renderer draws. */
export function rendererCapabilities(
  supportedCatalogIds: readonly string[],
  inlineCatalogs?: readonly Record<string, unknown>[],
): A2uiRendererCapabilities {
  return {
    '1.0': {
      supportedCatalogIds: [...supportedCatalogIds],
      ...(inlineCatalogs?.length ? { inlineCatalogs: [...inlineCatalogs] } : {}),
    },
  };
}
