/**
 * App components drawn headless (M3 catalogues + M4 renderer), the whole-reply `GenUiMessage`, and
 * `useGenUiStream`.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';

import {
  LIGAX_CATALOG,
  compileToA2ui,
  defineCatalog,
  parseSurface,
  type AskEvent,
} from '@ligaxai/genui';

import {
  GenUiMessage,
  GenUiProvider,
  GenUiSurface,
  clearSurfaceStores,
  useGenUiStream,
  type GenUiComponentProps,
} from '../src/index';

afterEach(() => {
  cleanup();
  clearSurfaceStores();
});

const lines = (...rows: object[]) => rows.map((row) => JSON.stringify(row)).join('\n');

const bank = defineCatalog({
  id: 'acme.example:bank/v1',
  extends: LIGAX_CATALOG,
  components: {
    ApplicationCard: {
      description: 'One loan application.',
      props: z.object({
        applicationId: z.string(),
        amount: z.number(),
        status: z.string().optional(),
      }),
      actions: { open: 'Open the application page', refer: 'Refer it to a senior officer' },
    },
    Note: { description: 'A note.', props: z.object({ label: z.string() }), input: true },
    Panel: { description: 'A box.', props: z.object({ title: z.string() }), children: true },
  },
});

function ApplicationCard({
  props,
  sendAction,
}: GenUiComponentProps<{ applicationId: string; amount: number; status?: string }>) {
  return (
    <article aria-label={`Application ${props.applicationId}`}>
      <span>Amount {props.amount}</span>
      <button onClick={() => sendAction('open', { applicationId: props.applicationId })}>
        Open
      </button>
      <button
        onClick={() =>
          sendAction('refer', { applicationId: props.applicationId, extra: { no: 1 } })
        }
      >
        Refer
      </button>
      <button onClick={() => sendAction('delete', { applicationId: props.applicationId })}>
        Delete
      </button>
    </article>
  );
}

function Note({ props, value, setValue }: GenUiComponentProps<{ label: string }>) {
  return (
    <label>
      {props.label}
      <input value={String(value ?? '')} onChange={(e) => setValue?.(e.target.value)} />
    </label>
  );
}

function Panel({ props, children }: GenUiComponentProps<{ title: string }>) {
  return (
    <section aria-label={props.title}>
      <h3>{props.title}</h3>
      {children}
    </section>
  );
}

const desk = lines(
  { v: 1, id: 'desk', state: { base: 1000, note: '' } },
  { id: 'root', t: 'Panel', title: 'Queue', c: ['a', 'n', 'echo'] },
  { id: 'a', t: 'ApplicationCard', applicationId: 'APP-7', amount: '=base * 2' },
  { id: 'n', t: 'Note', bind: 'note', label: 'Why' },
  { id: 'echo', t: 'md', text: 'Note says {{note}}' },
);

describe('app components (headless)', () => {
  test('draw with the app look, resolved formulas, children and a bound value', async () => {
    render(
      <GenUiProvider scope="t" catalog={bank} components={{ ApplicationCard, Note, Panel }}>
        <GenUiSurface source={desk} complete />
      </GenUiProvider>,
    );
    expect(screen.getByRole('region', { name: 'Queue' })).toBeTruthy();
    expect(screen.getByText('Amount 2000')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'thin file' } });
    await waitFor(() => expect(screen.getByText(/Note says thin file/)).toBeTruthy());
  });

  test('a declared action goes to the agent with its context; an undeclared one is dropped', () => {
    const onAsk = vi.fn<(event: AskEvent, message: string) => void>();
    render(
      <GenUiProvider
        scope="t"
        catalog={bank}
        components={{ ApplicationCard, Note, Panel }}
        onAsk={onAsk}
      >
        <GenUiSurface source={desk} complete />
      </GenUiProvider>,
    );
    fireEvent.click(screen.getByText('Refer'));
    expect(onAsk).toHaveBeenCalledTimes(1);
    const [event, message] = onAsk.mock.calls[0]!;
    expect(message).toBe('ApplicationCard: Refer it to a senior officer');
    expect(event.surfaceId).toBe('desk');
    expect(event.sourceId).toBe('a');
    expect(event.values).toEqual({ applicationId: 'APP-7' }); // the object was not carried
    fireEvent.click(screen.getByText('Delete'));
    expect(onAsk).toHaveBeenCalledTimes(1);
  });

  test('the host may handle an action itself, and then the agent never sees it', () => {
    const onAsk = vi.fn();
    const onAction = vi.fn((action: { name: string }) => action.name === 'open');
    render(
      <GenUiProvider
        scope="t"
        catalog={bank}
        components={{ ApplicationCard, Note, Panel }}
        onAsk={onAsk}
        onAction={onAction}
      >
        <GenUiSurface source={desk} complete />
      </GenUiProvider>,
    );
    fireEvent.click(screen.getByText('Open'));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        component: 'ApplicationCard',
        name: 'open',
        context: { applicationId: 'APP-7' },
      }),
    );
    expect(onAsk).not.toHaveBeenCalled();
  });

  test('an app catalogue arriving as A2UI draws the same', () => {
    const messages = compileToA2ui(parseSurface(desk, { catalog: bank }), { catalog: bank });
    const text = [
      'Here is the queue:',
      '```a2ui',
      ...messages.map((m) => JSON.stringify(m)),
      '```',
    ].join('\n');
    render(
      <GenUiProvider scope="t" catalog={bank} components={{ ApplicationCard, Note, Panel }}>
        <GenUiMessage text={text} />
      </GenUiProvider>,
    );
    expect(screen.getByText('Here is the queue:')).toBeTruthy();
    expect(screen.getByText('Amount 2000')).toBeTruthy();
  });
});

describe('GenUiMessage', () => {
  test('markdown, a view and code, in order; a code block stays code', () => {
    const text = [
      'The **answer**:',
      '```ligax-ui',
      lines({ v: 1, id: 'v' }, { id: 'root', t: 'heading', text: 'A view' }),
      '```',
      'And code:',
      '```js',
      'const x = 1;',
      '```',
    ].join('\n');
    const { container } = render(<GenUiMessage text={text} />);
    expect(screen.getByText('answer').tagName).toBe('STRONG');
    expect(screen.getByText('A view')).toBeTruthy();
    expect(container.querySelector('code')?.textContent).toContain('const x = 1;');
  });

  test('a view still being written streams with placeholders', () => {
    const text = [
      'Working on it:',
      '```ligax-ui',
      '{"v":1,"id":"v","title":"Loading view"}',
      '{"id":"root","t":"stack","c":["a"]}',
    ].join('\n');
    const { container } = render(<GenUiMessage text={text} streaming />);
    expect(screen.getByText('Loading view')).toBeTruthy();
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
  });

  test('a diagram without a host renderer shows its source', () => {
    render(<GenUiMessage text={'```mermaid\nflowchart TD\nA-->B\n```'} />);
    expect(screen.getByText(/flowchart TD/)).toBeTruthy();
  });

  test('raw HTML in markdown is never rendered', () => {
    const { container } = render(
      <GenUiMessage text={'Hi <img src=x onerror="alert(1)"> <script>bad()</script>'} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });
});

describe('GenUiMessage markdown tables', () => {
  test('a wide table sits in its own keyboard-scrollable box, with header and cells styled', () => {
    const text =
      '| Id | Applicant | Grounds |\n|---|---|---|\n| A-7004 | Elena | ' + 'long '.repeat(80) + '|';
    const { container } = render(<GenUiMessage text={text} />);
    const box = container.querySelector('[role="region"][aria-label="Table"]');
    expect(box).not.toBeNull();
    expect(box!.className).toContain('overflow-x-auto');
    expect(box!.getAttribute('tabindex')).toBe('0');
    expect(box!.querySelector('table')).not.toBeNull();
    expect(box!.querySelectorAll('th')).toHaveLength(3);
    expect(box!.querySelector('td')!.className).toContain('px-3');
  });
});

describe('useGenUiStream', () => {
  function Reply({ source }: { source: AsyncIterable<string> | ReadableStream<string> }) {
    const { text, done } = useGenUiStream(source);
    return (
      <div data-done={done}>
        <GenUiMessage text={text} streaming={!done} />
      </div>
    );
  }

  test('reads an async iterable to the end', async () => {
    async function* pieces() {
      yield 'Hello ';
      yield '**world**';
    }
    const source = pieces();
    const { container } = render(<Reply source={source} />);
    await waitFor(() => expect(container.querySelector('[data-done="true"]')).toBeTruthy());
    expect(screen.getByText('world').tagName).toBe('STRONG');
  });

  test('reads a ReadableStream of bytes', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('Plain '));
        controller.enqueue(encoder.encode('text'));
        controller.close();
      },
    });
    const { container } = render(<Reply source={stream as unknown as ReadableStream<string>} />);
    await waitFor(() => expect(container.querySelector('[data-done="true"]')).toBeTruthy());
    expect(screen.getByText('Plain text')).toBeTruthy();
  });

  test('reads a fetch Response once under StrictMode (mount, unmount, mount)', async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode('Strict '));
        await new Promise((r) => setTimeout(r, 5));
        controller.enqueue(encoder.encode('mode'));
        controller.close();
      },
    });
    const source = new Response(body);
    function StrictReply() {
      const { text, done, error } = useGenUiStream(source);
      return (
        <div data-done={done} data-error={error ? error.message : ''}>
          {text}
        </div>
      );
    }
    const { container } = render(
      <React.StrictMode>
        <StrictReply />
      </React.StrictMode>,
    );
    await waitFor(() => expect(container.querySelector('[data-done="true"]')).toBeTruthy());
    expect(container.querySelector('[data-error]')?.getAttribute('data-error')).toBe('');
    expect(screen.getByText('Strict mode')).toBeTruthy();
  });

  test('two readers of one source share it', async () => {
    async function* pieces() {
      yield 'Shared ';
      yield 'reply';
    }
    const source = pieces();
    const { container } = render(
      <>
        <Reply source={source} />
        <Reply source={source} />
      </>,
    );
    await waitFor(() => expect(container.querySelectorAll('[data-done="true"]').length).toBe(2));
    expect(screen.getAllByText('Shared reply')).toHaveLength(2);
  });

  test('a reading stopped mid-stream shows as finished when mounted again', async () => {
    async function* slow() {
      yield 'partial';
      await new Promise((r) => setTimeout(r, 200));
      yield ' never';
    }
    const source = slow();
    const first = render(<Reply source={source} />);
    await waitFor(() => expect(screen.getByText('partial')).toBeTruthy());
    first.unmount();
    await act(async () => new Promise((r) => setTimeout(r, 10)));
    const { container } = render(<Reply source={source} />);
    expect(container.querySelector('[data-done="true"]')).toBeTruthy();
  });

  test('stops reading when unmounted', async () => {
    let pulled = 0;
    async function* forever() {
      while (true) {
        pulled++;
        yield 'x';
        await new Promise((r) => setTimeout(r, 5));
      }
    }
    const source = forever();
    const { unmount } = render(<Reply source={source} />);
    await act(async () => new Promise((r) => setTimeout(r, 30)));
    unmount();
    const at = pulled;
    await new Promise((r) => setTimeout(r, 40));
    expect(pulled - at).toBeLessThanOrEqual(1);
  });
});

void React;
