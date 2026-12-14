'use client';

import * as React from 'react';

import { buildAskEvent, type Value } from '@ligaxai/genui';

import { useSurface } from './renderer/context';

/**
 * The view's values and how to change them, from inside a surface (a renderer passed to
 * `GenUiProvider`'s `renderers`). App components get the same through their props.
 */
export function useSurfaceState() {
  const { values, errors, dispatch, runtime } = useSurface();
  return React.useMemo(
    () => ({
      /** State, the person's changes and derived values together. */
      values,
      /** Derived names that could not be computed, with why. */
      errors,
      set: (key: string, value: Value) => dispatch({ type: 'set', key, value }),
      reset: () => dispatch({ type: 'reset' }),
      undo: () => dispatch({ type: 'undo' }),
      canUndo: runtime.history.length > 0,
    }),
    [values, errors, dispatch, runtime.history.length],
  );
}

/**
 * Send something to the agent from inside a surface, as an `ask`: `label` is what the person chose,
 * `values` what goes with it. Disabled (returns false) when the host has no agent or a turn is running.
 */
export function useGenUiAction(sourceId: string) {
  const { def, host, streaming } = useSurface();
  return React.useCallback(
    (label: string, values: Record<string, Value> = {}): boolean => {
      if (!host.onAsk || host.busy || streaming) return false;
      const event = buildAskEvent({ def, sourceId, action: { label }, values: {} });
      host.onAsk({ ...event, values }, label);
      return true;
    },
    [def, host, sourceId, streaming],
  );
}

/** Text arriving over time: a fetch `Response`, a `ReadableStream`, or any async iterable of strings. */
export type TextSource =
  Response | ReadableStream<Uint8Array | string> | AsyncIterable<StreamPiece> | null | undefined;

/** Text to append, or the whole reply so far (the AG-UI adapter replaces surfaces in place). */
export type StreamPiece = string | { snapshot: string };

export interface GenUiStreamState {
  /** Everything so far. Give it to `<GenUiMessage text={…} streaming={!done} />`. */
  text: string;
  done: boolean;
  error: Error | null;
}

/**
 * One source's reading, shared by every component that reads it. A response body or stream can be
 * read only once, and React mounts, unmounts and mounts again in development (StrictMode): reading in
 * the effect itself would give the second mount a locked stream, or split one stream between two
 * readers. So the reading belongs to the source, and stops once nothing reads it — after a microtask,
 * because StrictMode subscribes again in the same synchronous pass.
 */
interface Reading {
  state: GenUiStreamState;
  listeners: Set<() => void>;
  stop: () => void;
  /** Bumped on every subscribe: a pending stop checks it and stands down. */
  generation: number;
}

const readings = new WeakMap<object, Reading>();
const DONE: GenUiStreamState = { text: '', done: true, error: null };

function startReading(source: Exclude<TextSource, null | undefined>): Reading {
  let stopped = false;
  let cancel: () => void = () => {};
  const reading: Reading = {
    state: { text: '', done: false, error: null },
    listeners: new Set(),
    generation: 0,
    stop: () => {
      stopped = true;
      cancel();
      // A remount that finds this reading must see it finished, not streaming for ever (a stream can
      // only be read once, so there is nothing to resume).
      reading.state = { ...reading.state, done: true };
    },
  };
  const publish = (next: GenUiStreamState) => {
    reading.state = next;
    for (const listener of reading.listeners) listener();
  };
  (async () => {
    let text = '';
    try {
      const stream =
        typeof Response !== 'undefined' && source instanceof Response ? source.body : source;
      if (stream && typeof (stream as ReadableStream).getReader === 'function') {
        const reader = (stream as ReadableStream<Uint8Array | string>).getReader();
        cancel = () => void reader.cancel().catch(() => undefined);
        const decoder = new TextDecoder();
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done) break;
          text += typeof value === 'string' ? value : decoder.decode(value, { stream: true });
          publish({ text, done: false, error: null });
        }
        text += decoder.decode();
      } else if (stream) {
        const iterator = (stream as AsyncIterable<StreamPiece>)[Symbol.asyncIterator]();
        cancel = () => void iterator.return?.()?.catch?.(() => undefined);
        while (!stopped) {
          const { value, done } = await iterator.next();
          if (done) break;
          text = typeof value === 'string' ? text + value : value.snapshot;
          publish({ text, done: false, error: null });
        }
      }
      if (!stopped) publish({ text, done: true, error: null });
    } catch (error) {
      if (!stopped)
        publish({
          text,
          done: true,
          error: error instanceof Error ? error : new Error(String(error)),
        });
    }
  })();
  return reading;
}

function readingFor(source: Exclude<TextSource, null | undefined>): Reading {
  let reading = readings.get(source);
  if (!reading) {
    reading = startReading(source);
    readings.set(source, reading);
  }
  return reading;
}

/**
 * Reads a text stream into state, for `GenUiMessage`. A new `source` starts over; when nothing reads a
 * source any more, its reading stops. Safe under React StrictMode: the source is read once. For AG-UI,
 * the LigaX public API or the AI SDK, the adapters in `@ligaxai/genui/adapters` turn their events into
 * the text this reads.
 */
export function useGenUiStream(source: TextSource): GenUiStreamState {
  const subscribe = React.useCallback(
    (listener: () => void) => {
      if (!source) return () => {};
      const reading = readingFor(source);
      reading.generation++;
      reading.listeners.add(listener);
      return () => {
        reading.listeners.delete(listener);
        if (reading.listeners.size > 0 || reading.state.done) return;
        const generation = reading.generation;
        queueMicrotask(() => {
          if (reading.listeners.size === 0 && reading.generation === generation) reading.stop();
        });
      };
    },
    [source],
  );
  const snapshot = React.useCallback(() => (source ? readingFor(source).state : DONE), [source]);
  return React.useSyncExternalStore(subscribe, snapshot, snapshot);
}
