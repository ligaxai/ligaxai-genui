'use client';

import * as React from 'react';

import {
  A2uiSurfaceProcessor,
  type A2uiErrorMessage,
  type Catalog,
  type SurfaceDefinition,
} from '@ligaxai/genui';

import { useGenUiConfig } from './provider';

/** The SSE event name the server's `encodeLive` writes (`@ligaxai/genui/server`). */
const LIVE_EVENT = 'a2ui';

export interface LiveSurfaceOptions {
  /** The catalogue the surface uses. Default: the nearest `GenUiProvider`'s. */
  catalog?: Catalog;
  /**
   * Messages applied before the first render — the server's snapshot (`compileToA2ui` of the view it
   * built), so the page draws the surface at once and SSR has it too.
   */
  initial?: readonly unknown[];
  /**
   * A Server-Sent Events URL. Each event named `a2ui` (or unnamed) carries one A2UI message, or a
   * list. The browser's `EventSource` reconnects by itself; `null` holds the connection closed.
   */
  source?: string | null;
  /** Called with each message as it is applied — for a log, or a "how it works" view. */
  onMessage?: (message: unknown) => void;
  /** Called with the errors the processor reports (a refused component, an unknown surface). */
  onErrors?: (errors: A2uiErrorMessage[]) => void;
}

export interface LiveSurface {
  /** The surface to draw (`<GenUiSurface definition={…} />`); `undefined` until it is created. */
  definition: SurfaceDefinition | undefined;
  /** Apply one A2UI message or several (from a fetch, a WebSocket, a test). */
  apply: (messages: unknown) => void;
  /** Whether the `source` stream is open. */
  connected: boolean;
  /** How many messages have been applied — changes on every update. */
  updates: number;
}

/**
 * A surface that changes without a new agent run (REQ-2026-12-17 R3.4): the hook holds an A2UI
 * processor, applies `updateDataModel` / `updateComponents` as they arrive, and hands back the
 * current definition for `GenUiSurface`.
 *
 * **What the person changed stays theirs.** The surface's store is keyed by its id, not by the
 * definition object, so a new definition reuses it; a pushed value replaces the surface's state, and
 * the person's own value (an override) still wins over state. A slider they moved does not jump back
 * when the next reading arrives.
 *
 * **One processor per hook**, kept across renders; the definition is read after each apply. The
 * catalogue is fixed at first render (a processor is built for one catalogue).
 */
export function useLiveSurface(surfaceId: string, options: LiveSurfaceOptions = {}): LiveSurface {
  const config = useGenUiConfig();
  const catalog = options.catalog ?? config.catalog;
  const onMessage = React.useRef(options.onMessage);
  onMessage.current = options.onMessage;
  const onErrors = React.useRef(options.onErrors);
  onErrors.current = options.onErrors;

  const processor = React.useRef<A2uiSurfaceProcessor | null>(null);
  if (!processor.current) {
    processor.current = new A2uiSurfaceProcessor({ catalogs: [catalog] });
    for (const message of options.initial ?? []) processor.current.apply(message);
  }
  const [updates, setUpdates] = React.useState(0);
  const [connected, setConnected] = React.useState(false);

  const apply = React.useCallback((messages: unknown) => {
    const list = Array.isArray(messages) ? messages : [messages];
    for (const message of list) {
      processor.current!.apply(message);
      onMessage.current?.(message);
    }
    const errors = processor.current!.takeErrors();
    if (errors.length) onErrors.current?.(errors);
    setUpdates((n) => n + list.length);
  }, []);

  React.useEffect(() => {
    if (!options.source || typeof EventSource === 'undefined') return;
    const stream = new EventSource(options.source);
    const receive = (event: MessageEvent) => {
      try {
        apply(JSON.parse(String(event.data)));
      } catch {
        // A frame that is not JSON is not ours to draw; the stream carries on.
      }
    };
    stream.addEventListener(LIVE_EVENT, receive as EventListener);
    stream.addEventListener('message', receive as EventListener);
    stream.addEventListener('open', () => setConnected(true));
    stream.addEventListener('error', () => setConnected(stream.readyState === EventSource.OPEN));
    return () => {
      stream.close();
      setConnected(false);
    };
  }, [options.source, apply]);

  // Read after every apply: `updates` is the dependency that says the processor moved on.
  const definition = React.useMemo(
    () => processor.current!.surface(surfaceId)?.definition,
    [surfaceId, updates],
  );
  return { definition, apply, connected, updates };
}
