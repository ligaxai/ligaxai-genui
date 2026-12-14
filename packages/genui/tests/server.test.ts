/**
 * The server subpath and the adapters (M5): AG-UI events that validate against `@ag-ui/core`'s own
 * schemas, A2UI surfaces inside them that validate against the official A2UI schemas, and every
 * adapter read back to the same text.
 */
import { EventSchemas } from '@ag-ui/core/schemas';
import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';
import { describe, expect, test } from 'vitest';

import {
  agUiActionInput,
  fromAgUi,
  fromAiSdk,
  fromLigaxRun,
  fromModelStream,
  fromText,
  readUiEvents,
  type StreamPiece,
} from '../src/adapters';
import { UI_PATTERNS } from '../src/catalog-prompt';
import { LIGAX_CATALOG } from '../src/catalog';
import { defineCatalog } from '../src/define-catalog';
import { messageParts } from '../src/message-parts';
import {
  createUiStream,
  encodeSse,
  genuiInstructions,
  parseSse,
  textChunks,
  toSseStream,
} from '../src/server';
import { A2UI_VERSION, A2uiSurfaceProcessor } from '../src/a2ui';

async function* pieces(text: string, size = 7) {
  for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of iterable) out.push(item);
  return out;
}

/** What a reader ends with: the last snapshot, or every appended piece. */
async function finalText(iterable: AsyncIterable<StreamPiece>): Promise<string> {
  let text = '';
  for await (const piece of iterable)
    text = typeof piece === 'string' ? text + piece : piece.snapshot;
  return text;
}

const reply = [
  'Here is the affordability check.',
  '',
  '```ligax-ui',
  UI_PATTERNS[0]!.source,
  '```',
  '',
  'Raise the income to see the FOIR fall.',
].join('\n');

describe('genuiInstructions', () => {
  test('is the always-on guidance for the catalogues on offer', () => {
    const bank = defineCatalog({
      id: 'x:bank/v1',
      components: {
        ApplicationCard: {
          description: 'An application.',
          props: { type: 'object', properties: { id: { type: 'string' } } },
        },
      },
    });
    expect(genuiInstructions()).toMatch(/```ligax-ui/);
    const both = genuiInstructions({ catalogs: [LIGAX_CATALOG, bank], force: true });
    expect(both).toMatch(/custom: ApplicationCard\{id\?\}/);
    expect(both).toMatch(/asked for a visual or interactive answer/);
    expect(genuiInstructions({ level: 'visual' })).not.toMatch(/ligax-ui/);
  });
});

describe('createUiStream', () => {
  test('every event validates against the AG-UI schemas', async () => {
    const events = await collect(
      createUiStream(pieces(reply), { threadId: 't', runId: 'r', messageId: 'm' }),
    );
    for (const event of events) {
      const result = EventSchemas.safeParse(event);
      expect(result.success, JSON.stringify(result.error?.issues ?? [])).toBe(true);
    }
    expect(events.map((e) => e.type)).toEqual(
      expect.arrayContaining([
        'RUN_STARTED',
        'TEXT_MESSAGE_START',
        'TEXT_MESSAGE_CONTENT',
        'ACTIVITY_SNAPSHOT',
        'TEXT_MESSAGE_END',
        'RUN_FINISHED',
      ]),
    );
  });

  test('the text arrives unchanged, and the view also as an A2UI surface that draws', async () => {
    const events = await collect(createUiStream(pieces(reply)));
    const text = events
      .filter((e) => e.type === 'TEXT_MESSAGE_CONTENT')
      .map((e) => (e as unknown as { delta: string }).delta)
      .join('');
    expect(text).toBe(reply);
    const snapshots = events.filter((e) => e.type === 'ACTIVITY_SNAPSHOT') as unknown as {
      messageId: string;
      content: { a2ui_operations: unknown[] };
      metadata: { ligax_in_text: boolean };
    }[];
    expect(snapshots.length).toBeGreaterThan(1); // it streams, surface by surface
    const last = snapshots.at(-1)!;
    expect(last.messageId).toBe('a2ui-surface-emi-check');
    expect(last.metadata.ligax_in_text).toBe(true);
    const processor = new A2uiSurfaceProcessor();
    processor.applyAll(last.content.a2ui_operations as never);
    expect(processor.takeErrors()).toEqual([]);
    expect(processor.surface('emi-check')!.definition.title).toBe('Loan affordability');
  });

  test('stripBlocks leaves the view out of the text for activity-only clients', async () => {
    const events = await collect(createUiStream(pieces(reply, 3), { stripBlocks: true }));
    const text = events
      .filter((e) => e.type === 'TEXT_MESSAGE_CONTENT')
      .map((e) => (e as unknown as { delta: string }).delta)
      .join('');
    expect(text).not.toMatch(/ligax-ui|"t":"slider"/);
    expect(text).toMatch(/affordability check/);
    expect(text).toMatch(/FOIR fall/);
  });

  test('a failing model stream ends as RUN_ERROR, not a thrown exception', async () => {
    async function* broken() {
      yield 'Hello';
      throw new Error('upstream closed');
    }
    const events = await collect(createUiStream(broken()));
    const last = events.at(-1)! as unknown as { type: string; message: string };
    expect(last.type).toBe('RUN_ERROR');
    expect(EventSchemas.safeParse(last).success).toBe(true);
  });

  test('over SSE and back through the AG-UI adapter, the reply is the same and drawn once', async () => {
    const body = toSseStream(createUiStream(pieces(reply)));
    const text = await finalText(fromAgUi(new Response(body)));
    expect(text).toBe(reply);
    expect(messageParts(text).filter((p) => p.kind === 'block')).toHaveLength(1);
  });
});

describe('the AG-UI adapter with another agent', () => {
  test('an A2UI-only agent (surfaces as activities) draws its surface where it arrived', async () => {
    const operations = [
      {
        version: A2UI_VERSION,
        createSurface: {
          surfaceId: 'booking',
          catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
        },
      },
      {
        version: A2UI_VERSION,
        updateComponents: {
          surfaceId: 'booking',
          components: [{ id: 'root', component: 'Text', text: 'Table for two' }],
        },
      },
    ];
    async function* events() {
      yield { type: 'RUN_STARTED', threadId: 't', runId: 'r' };
      yield { type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant' };
      yield { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'I found a table.' };
      yield {
        type: 'ACTIVITY_SNAPSHOT',
        messageId: 'a2ui-surface-booking',
        activityType: 'a2ui-surface',
        content: { a2ui_operations: operations.slice(0, 1) },
        replace: true,
      };
      yield {
        type: 'ACTIVITY_SNAPSHOT',
        messageId: 'a2ui-surface-booking',
        activityType: 'a2ui-surface',
        content: { a2ui_operations: operations },
        replace: true,
      };
      yield { type: 'TEXT_MESSAGE_END', messageId: 'm1' };
      yield { type: 'RUN_FINISHED', threadId: 't', runId: 'r' };
    }
    const text = await finalText(readUiEvents(events() as never));
    const blocks = messageParts(text).filter((p) => p.kind === 'block');
    expect(text.startsWith('I found a table.')).toBe(true);
    expect(blocks).toHaveLength(1); // replaced in place, not appended twice
    const processor = new A2uiSurfaceProcessor();
    for (const line of (blocks[0] as { source: string }).source.split('\n'))
      processor.apply(JSON.parse(line));
    expect(processor.takeErrors()).toEqual([]);
    expect(processor.surface('booking')).toBeDefined();
  });

  test('an observable (HttpAgent.run) is read the same way, and an error ends the stream', async () => {
    const observable = {
      subscribe(observer: {
        next: (v: unknown) => void;
        error: (e: unknown) => void;
        complete: () => void;
      }) {
        queueMicrotask(() => {
          observer.next({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm', delta: 'Partial' });
          observer.next({ type: 'RUN_ERROR', message: 'agent crashed' });
          observer.complete();
        });
        return { unsubscribe() {} };
      },
    };
    await expect(finalText(fromAgUi(observable as never))).rejects.toThrow('agent crashed');
  });

  test('a person’s action goes back as the binding’s forwardedProps', () => {
    const input = agUiActionInput(
      { surfaceId: 'desk', sourceId: 'a', action: 'Refer', values: { applicationId: 'APP-7' } },
      'Refer it',
    );
    expect(input.forwardedProps.a2uiAction.userAction).toMatchObject({
      name: 'Refer',
      surfaceId: 'desk',
      sourceComponentId: 'a',
      context: { applicationId: 'APP-7' },
      userMessage: 'Refer it',
    });
  });
});

describe('model and platform adapters', () => {
  const sse = (frames: object[]) =>
    new Response(frames.map((f) => encodeSse(f)).join('') + 'data: [DONE]\n\n');

  test('your own model: OpenAI-compatible chat completions', async () => {
    const frames = [...reply].reduce<string[]>(
      (acc, ch, i) => (i % 9 ? ((acc[acc.length - 1] += ch), acc) : [...acc, ch]),
      [],
    );
    const text = await finalText(
      fromModelStream(
        sse(
          frames.map((content) => ({
            id: 'c',
            object: 'chat.completion.chunk',
            choices: [{ index: 0, delta: { content } }],
          })),
        ),
      ),
    );
    expect(text).toBe(reply);
  });

  test('your own model: Anthropic Messages', async () => {
    const text = await finalText(
      fromModelStream(
        new Response(
          [
            encodeSse({ type: 'message_start', message: {} }, { event: 'message_start' }),
            encodeSse(
              { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hi ' } },
              { event: 'content_block_delta' },
            ),
            encodeSse(
              {
                type: 'content_block_delta',
                index: 0,
                delta: { type: 'text_delta', text: 'there' },
              },
              { event: 'content_block_delta' },
            ),
            encodeSse({ type: 'message_stop' }, { event: 'message_stop' }),
          ].join(''),
        ),
      ),
    );
    expect(text).toBe('Hi there');
  });

  test('the Vercel AI SDK UI message stream, as the SDK itself writes it', async () => {
    const response = createUIMessageStreamResponse({
      stream: createUIMessageStream({
        execute: ({ writer }) => {
          writer.write({ type: 'text-start', id: 't1' });
          for (let i = 0; i < reply.length; i += 11)
            writer.write({ type: 'text-delta', id: 't1', delta: reply.slice(i, i + 11) });
          writer.write({ type: 'text-end', id: 't1' });
        },
      }),
    });
    expect(await finalText(fromAiSdk(response))).toBe(reply);
  });

  test('a LigaX public API run: only the answer text, every frame to onEvent', async () => {
    const seen: string[] = [];
    const frames = [
      { v: 1, type: 'run.start', seq: 1, run: { id: 'run_1' }, payload: {} },
      {
        v: 1,
        type: 'part.start',
        seq: 2,
        run: { id: 'run_1' },
        payload: { part_id: 'p1', kind: 'text' },
      },
      {
        v: 1,
        type: 'text.delta',
        seq: 3,
        run: { id: 'run_1' },
        payload: { part_id: 'p1', text: 'Approved ' },
      },
      {
        v: 1,
        type: 'text.delta',
        seq: 4,
        run: { id: 'run_1' },
        payload: { part_id: 'p1', text: 'with conditions.' },
      },
      { v: 1, type: 'run.end', seq: 5, run: { id: 'run_1' }, payload: { status: 'succeeded' } },
    ];
    const body = frames.map((f) => encodeSse(f, { event: f.type, id: String(f.seq) })).join('');
    const text = await finalText(
      fromLigaxRun(new Response(body), { onEvent: (e) => seen.push(e.type) }),
    );
    expect(text).toBe('Approved with conditions.');
    expect(seen).toEqual(['run.start', 'part.start', 'text.delta', 'text.delta', 'run.end']);
  });

  test('a failed LigaX run ends with the platform wording', async () => {
    const body = encodeSse({
      type: 'run.end',
      payload: { error: { code: 'timeout', message: 'The run took too long and was stopped.' } },
    });
    await expect(finalText(fromLigaxRun(new Response(body)))).rejects.toThrow('took too long');
  });

  test('plain text passes through', async () => {
    expect(await finalText(fromText(new Response(reply)))).toBe(reply);
  });

  test('SSE parsing copes with CRLF, comments and split chunks', async () => {
    async function* chunks() {
      yield ': keep-alive\r\n\r\nevent: x\r\nda';
      yield 'ta: {"a":1}\r\ndata: {"b":2}\r\n\r\n';
    }
    const out = await collect(parseSse(textChunks(chunks())));
    expect(out).toEqual([{ event: 'x', data: '{"a":1}\n{"b":2}' }]);
  });
});
