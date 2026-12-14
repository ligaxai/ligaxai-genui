/**
 * Any model's text stream → AG-UI events, with every view also sent as an A2UI surface.
 *
 * ```ts
 * const events = createUiStream(textFromYourModel, { catalogs: [LIGAX_CATALOG, bank] });
 * return new Response(toSseStream(events), { headers: { 'content-type': 'text/event-stream' } });
 * ```
 *
 * The text goes out as `TEXT_MESSAGE_CONTENT`, exactly as the model wrote it, so our renderer draws it
 * with `GenUiMessage`. Each ```ligax-ui block is also compiled to A2UI and sent as the AG-UI binding's
 * `ACTIVITY_SNAPSHOT` (`activityType: "a2ui-surface"`, `content.a2ui_operations`, `replace: true`), so
 * any A2UI-capable AG-UI client draws it too. Those snapshots carry `metadata.ligax_in_text: true`:
 * our reader knows the text already holds the view and does not draw it twice.
 *
 * `stripBlocks: true` is for clients that only read activities: the view's lines leave the text,
 * which is then sent a whole line at a time (so a fence is recognised before any of it is sent).
 */

import { EventType, type BaseEvent } from '@ag-ui/core';

import { compileToA2ui } from '../a2ui/compile';
import { LIGAX_CATALOG, type Catalog } from '../catalog';
import { combineCatalogs } from '../define-catalog';
import { messageParts } from '../message-parts';
import { SurfaceParser } from '../parse-pure';
import { encodeSse } from './sse';

export interface UiStreamOptions {
  catalogs?: readonly Catalog[];
  threadId?: string;
  runId?: string;
  messageId?: string;
  /** Leave the views' lines out of the text (the activities carry them). Default false. */
  stripBlocks?: boolean;
  /** Send no `RUN_STARTED` / `RUN_FINISHED` (the caller frames the run itself). */
  bare?: boolean;
}

/** An activity's id for a surface: the binding's own form. */
export const surfaceActivityId = (surfaceId: string) => `a2ui-surface-${surfaceId}`;

const randomId = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;

export async function* createUiStream(
  text: AsyncIterable<string>,
  options: UiStreamOptions = {},
): AsyncIterable<BaseEvent> {
  const catalogs = options.catalogs?.length ? options.catalogs : [LIGAX_CATALOG];
  const catalog =
    catalogs.length === 1 ? catalogs[0]! : combineCatalogs('ligax.ai:genui/stream', catalogs);
  const threadId = options.threadId ?? randomId('thread');
  const runId = options.runId ?? randomId('run');
  const messageId = options.messageId ?? randomId('msg');
  const now = () => Date.now();

  if (!options.bare)
    yield { type: EventType.RUN_STARTED, threadId, runId, timestamp: now() } as BaseEvent;
  yield {
    type: EventType.TEXT_MESSAGE_START,
    messageId,
    role: 'assistant',
    timestamp: now(),
  } as BaseEvent;

  let full = '';
  let sentProjection = '';
  // One parser per block (by order), and what each last sent, so a snapshot goes out only on change.
  const parsers: SurfaceParser[] = [];
  const sent: string[] = [];

  function* surfaces(final: boolean): Generator<BaseEvent> {
    const blocks = messageParts(full).filter((p) => p.kind === 'block' && p.lang === 'ligax-ui');
    for (const block of blocks) {
      if (block.kind !== 'block') continue;
      parsers[block.index] ??= new SurfaceParser(undefined, catalog);
      // Only whole lines: a half-written line would be refused, then accepted, then sent again.
      const upto =
        block.complete || final
          ? block.source
          : block.source.slice(0, block.source.lastIndexOf('\n') + 1);
      const def = parsers[block.index]!.feed(upto, block.complete || final);
      if (!def.id || def.order.length === 0) continue;
      const operations = compileToA2ui(def, { catalog });
      const key = JSON.stringify(operations);
      if (sent[block.index] === key) continue;
      sent[block.index] = key;
      yield {
        type: EventType.ACTIVITY_SNAPSHOT,
        messageId: surfaceActivityId(def.id),
        activityType: 'a2ui-surface',
        content: { a2ui_operations: operations },
        replace: true,
        timestamp: now(),
        ...(options.stripBlocks ? {} : { metadata: { ligax_in_text: true } }),
      } as BaseEvent;
    }
  }

  /** The text a client should see: all of it, or (stripping) whole lines outside the views. */
  function projection(final: boolean): string {
    if (!options.stripBlocks) return full;
    const upto = final ? full : full.slice(0, full.lastIndexOf('\n') + 1);
    return messageParts(upto)
      .map((part) =>
        part.kind === 'markdown'
          ? part.text
          : part.lang === 'ligax-ui'
            ? ''
            : fence(part.lang, part.source),
      )
      .filter(Boolean)
      .join('\n\n');
  }

  function* delta(final: boolean): Generator<BaseEvent> {
    const next = projection(final);
    // Append-only by construction; if a projection ever rewrote what was sent, nothing is resent.
    if (next.length > sentProjection.length && next.startsWith(sentProjection)) {
      yield {
        type: EventType.TEXT_MESSAGE_CONTENT,
        messageId,
        delta: next.slice(sentProjection.length),
        timestamp: now(),
      } as BaseEvent;
      sentProjection = next;
    }
  }

  try {
    for await (const piece of text) {
      if (!piece) continue;
      full += piece;
      yield* delta(false);
      yield* surfaces(false);
    }
    yield* delta(true);
    yield* surfaces(true);
    yield { type: EventType.TEXT_MESSAGE_END, messageId, timestamp: now() } as BaseEvent;
    if (!options.bare)
      yield { type: EventType.RUN_FINISHED, threadId, runId, timestamp: now() } as BaseEvent;
  } catch (error) {
    yield {
      type: EventType.RUN_ERROR,
      message: error instanceof Error ? error.message : 'The model stream failed.',
      code: 'stream_failed',
      timestamp: now(),
    } as BaseEvent;
  }
}

function fence(lang: string, source: string): string {
  return '```' + lang + '\n' + source + '\n```';
}

/** AG-UI events as an SSE byte stream, for a `Response` body. */
export function toSseStream(events: AsyncIterable<BaseEvent>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const iterator = events[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await iterator.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(encodeSse(value)));
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}
