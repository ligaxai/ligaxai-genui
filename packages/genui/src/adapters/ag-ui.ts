/**
 * AG-UI in: events from any AG-UI agent → the text `GenUiMessage` draws, with each A2UI surface the
 * agent sent (`ACTIVITY_SNAPSHOT`, `activityType: "a2ui-surface"`) placed where it arrived.
 *
 * And AG-UI out: a person's action on a view → the `RunAgentInput` field the A2UI binding reads
 * (`forwardedProps.a2uiAction.userAction`, the A2UI action object).
 */

import { EventType, type BaseEvent } from '@ag-ui/core';

import type { AskEvent } from '../actions-pure';
import { actionMessage } from '../a2ui/messages';
import { parseSse, textChunks } from '../server/sse';

/** What an adapter yields: text to append, or the whole reply so far (when something was replaced). */
export type StreamPiece = string | { snapshot: string };

type Segment =
  | { kind: 'text'; messageId: string; text: string }
  | { kind: 'surface'; messageId: string; operations: unknown[] };

function render(segments: readonly Segment[]): string {
  return segments
    .map((segment) =>
      segment.kind === 'text'
        ? segment.text
        : '\n\n```a2ui\n' +
          segment.operations.map((op) => JSON.stringify(op)).join('\n') +
          '\n```\n\n',
    )
    .join('');
}

/**
 * AG-UI events → snapshots of the reply. Text messages are joined in order; each surface activity
 * becomes a ```a2ui block at the point it first arrived and is replaced in place by later snapshots.
 * A surface our own `createUiStream` also put in the text (`metadata.ligax_in_text`) is not drawn
 * twice. `RUN_ERROR` ends the stream with an error carrying the agent's message.
 */
export async function* readUiEvents(events: AsyncIterable<BaseEvent>): AsyncIterable<StreamPiece> {
  const segments: Segment[] = [];
  const textOf = new Map<string, Extract<Segment, { kind: 'text' }>>();
  for await (const event of events) {
    const e = event as BaseEvent & Record<string, unknown>;
    switch (e.type) {
      case EventType.TEXT_MESSAGE_START: {
        const messageId = String(e.messageId);
        if (!textOf.has(messageId)) {
          const segment = { kind: 'text' as const, messageId, text: segments.length ? '\n\n' : '' };
          textOf.set(messageId, segment);
          segments.push(segment);
        }
        break;
      }
      case EventType.TEXT_MESSAGE_CONTENT:
      case EventType.TEXT_MESSAGE_CHUNK: {
        const messageId = String(e.messageId ?? 'message');
        let segment = textOf.get(messageId);
        if (!segment) {
          segment = { kind: 'text', messageId, text: segments.length ? '\n\n' : '' };
          textOf.set(messageId, segment);
          segments.push(segment);
        }
        if (typeof e.delta === 'string' && e.delta) {
          segment.text += e.delta;
          yield { snapshot: render(segments) };
        }
        break;
      }
      case EventType.ACTIVITY_SNAPSHOT: {
        if (e.activityType !== 'a2ui-surface') break;
        const metadata = (e.metadata ?? {}) as Record<string, unknown>;
        if (metadata.ligax_in_text === true) break;
        const content = (e.content ?? {}) as { a2ui_operations?: unknown };
        const operations = Array.isArray(content.a2ui_operations) ? content.a2ui_operations : [];
        const messageId = String(e.messageId);
        const existing = segments.find(
          (s): s is Extract<Segment, { kind: 'surface' }> =>
            s.kind === 'surface' && s.messageId === messageId,
        );
        if (existing)
          existing.operations =
            e.replace === false ? [...existing.operations, ...operations] : operations;
        else segments.push({ kind: 'surface', messageId, operations });
        yield { snapshot: render(segments) };
        break;
      }
      case EventType.RUN_ERROR:
        throw new Error(typeof e.message === 'string' ? e.message : 'The agent run failed.');
      default:
        break;
    }
  }
}

/** AG-UI events from an SSE response (an AG-UI agent's HTTP endpoint). */
export async function* agUiEventsFromSse(
  source: Response | ReadableStream<Uint8Array | string> | AsyncIterable<string>,
): AsyncIterable<BaseEvent> {
  for await (const message of parseSse(textChunks(source))) {
    try {
      yield JSON.parse(message.data) as BaseEvent;
    } catch {
      // Not an event: skipped.
    }
  }
}

/** Something with `subscribe` — an RxJS observable such as `@ag-ui/client`'s `HttpAgent.run()`. */
export interface Subscribable<T> {
  subscribe(observer: {
    next: (value: T) => void;
    error: (error: unknown) => void;
    complete: () => void;
  }): { unsubscribe(): void };
}

/** An observable as an async iterable (buffered; unsubscribed when the reader stops). */
export async function* fromObservable<T>(observable: Subscribable<T>): AsyncIterable<T> {
  const queue: T[] = [];
  let done = false;
  let failure: unknown = null;
  let wake: (() => void) | null = null;
  const subscription = observable.subscribe({
    next: (value) => {
      queue.push(value);
      wake?.();
    },
    error: (error) => {
      failure = error ?? new Error('stream failed');
      wake?.();
    },
    complete: () => {
      done = true;
      wake?.();
    },
  });
  try {
    while (true) {
      if (queue.length) {
        yield queue.shift()!;
        continue;
      }
      if (failure) throw failure;
      if (done) return;
      await new Promise<void>((resolve) => (wake = resolve));
      wake = null;
    }
  } finally {
    subscription.unsubscribe();
  }
}

/**
 * A reply from an AG-UI agent, ready for `useGenUiStream`: an SSE `Response`, an observable
 * (`agent.run(input)`), or events you already have.
 */
export function fromAgUi(
  source:
    | Response
    | ReadableStream<Uint8Array | string>
    | Subscribable<BaseEvent>
    | AsyncIterable<BaseEvent>,
): AsyncIterable<StreamPiece> {
  if (typeof (source as Subscribable<BaseEvent>).subscribe === 'function')
    return readUiEvents(fromObservable(source as Subscribable<BaseEvent>));
  if (
    (typeof Response !== 'undefined' && source instanceof Response) ||
    typeof (source as ReadableStream).getReader === 'function'
  )
    return readUiEvents(agUiEventsFromSse(source as Response));
  return readUiEvents(source as AsyncIterable<BaseEvent>);
}

/**
 * A person's action on a view (the `AskEvent` from `onAsk`) as the `RunAgentInput` fields the AG-UI
 * A2UI binding reads. Merge it into the next run's input:
 * `agent.runAgent({ ...agUiActionInput(event, message) })`.
 */
export function agUiActionInput(event: AskEvent, userMessage?: string) {
  const { action } = actionMessage({
    name: event.action,
    surfaceId: event.surfaceId,
    sourceComponentId: event.sourceId,
    context: event.values,
    ...(userMessage ? { userMessage } : {}),
  });
  return { forwardedProps: { a2uiAction: { userAction: action } } };
}
