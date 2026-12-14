/**
 * R4 path 1: a LigaX agent through the public API — the app's own server route (key on the server,
 * signed-in user as `end_user`, `ui` set there) and the run's event stream drawn by the same library.
 * The stream is a real one, recorded from a dev run (ids replaced), so CI spends no credit.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { clearSurfaceStores } from '@ligaxai/genui-react';

import { handleChat } from '../server/handler';
import { App } from '../src/App';

const ROOT = process.cwd().endsWith('ligax-api') ? '.' : 'examples/ligax-api';
const recorded = readFileSync(join(ROOT, 'recorded/run.sse'), 'utf8');
const ENV = {
  LIGAX_BASE_URL: 'https://ligax.example.com/',
  LIGAX_API_KEY: 'lgx_sk_test',
  LIGAX_PROFILE_ID: 'prf_test',
};

/** LigaX, answering from the recording in small pieces. */
const ligax = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
  const pieces = recorded.match(/[\s\S]{1,96}/g)!;
  return new Response(
    new ReadableStream<string>({
      async start(controller) {
        for (const piece of pieces) {
          controller.enqueue(piece);
          await new Promise((r) => setTimeout(r, 1));
        }
        controller.close();
      },
    }).pipeThrough(new TextEncoderStream()),
    { headers: { 'content-type': 'text/event-stream', 'x-conversation-id': 'conv_recorded' } },
  );
});

const request = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://app.local/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
const signedIn = async () => 'user-1';
const send = (body: { message: string; conversationId?: string; ask?: unknown }) =>
  handleChat(request(body), ENV, signedIn, ligax as unknown as typeof fetch);

afterEach(() => {
  cleanup();
  clearSurfaceStores();
  ligax.mockClear();
});

describe('a LigaX agent through the public API', () => {
  test('the route starts a streamed run with the key, the signed-in user and views on', async () => {
    await (await send({ message: 'Show me a calculator' })).text();
    const [url, init] = ligax.mock.calls[0]!;
    expect(String(url)).toBe('https://ligax.example.com/api/public/v1/runs');
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer lgx_sk_test');
    expect(JSON.parse(String(init!.body))).toEqual({
      profile_id: 'prf_test',
      input: 'Show me a calculator',
      mode: 'stream',
      end_user: { id: 'user-1' },
      ui: { mode: 'auto' },
    });
  });

  test('the answer streams in and its calculator draws with computed figures', async () => {
    render(<App send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(screen.getByText('Auto Loan Repayment Calculator')).toBeTruthy(), {
      timeout: 10_000,
    });
    expect(screen.getByText(/Key Repayment Benchmarks/)).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('Monthly Payment').length).toBeGreaterThan(0), {
      timeout: 10_000,
    });
    // 35,000 at 7.9% over the starting 60 months, computed in the browser from the view's formula:
    // $708.00. The agent's own prose says $708.01, so this can only match the computed figure.
    await waitFor(() => expect(screen.getAllByText(/\$708\.00(?!\d)/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/could not be shown/)).toBeNull();
  });

  test('changing the term recomputes the payment in the browser, with no new call to LigaX', async () => {
    render(<App send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    const exact = await screen.findByLabelText('Loan Term (Months), exact value', undefined, {
      timeout: 10_000,
    });
    await waitFor(() => expect(screen.getAllByText(/\$708\.00(?!\d)/).length).toBeGreaterThan(0));
    fireEvent.change(exact, { target: { value: '66' } });
    fireEvent.blur(exact);
    // 66 months is a term the agent's prose never mentions: $655.54 can only come from the view's formula.
    await waitFor(() => expect(screen.getAllByText(/\$655\.54/).length).toBeGreaterThan(0));
    expect(screen.queryAllByText(/\$708\.00(?!\d)/)).toHaveLength(0);
    expect(ligax).toHaveBeenCalledTimes(1);
  });

  test('the next question continues the same LigaX conversation', async () => {
    render(<App send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(screen.getByText('Auto Loan Repayment Calculator')).toBeTruthy(), {
      timeout: 10_000,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(ligax.mock.calls.length).toBe(2));
    expect(JSON.parse(String(ligax.mock.calls[1]![1]!.body)).conversation_id).toBe('conv_recorded');
  });

  test('a cross-site POST and a caller who is not signed in never reach LigaX', async () => {
    const cross = await handleChat(
      request({ message: 'hi' }, { origin: 'https://evil.example' }),
      ENV,
      signedIn,
      ligax as unknown as typeof fetch,
    );
    expect(cross.status).toBe(403);
    const anonymous = await handleChat(
      request({ message: 'hi' }),
      ENV,
      async () => null,
      ligax as unknown as typeof fetch,
    );
    expect(anonymous.status).toBe(401);
    expect(ligax).not.toHaveBeenCalled();
  });

  test("LigaX's refusal reaches the page in its own words, and nothing of the key", async () => {
    const refusing = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'ui_not_enabled',
              message: 'Interactive answers are off for this profile.',
            },
          }),
          { status: 409, headers: { 'content-type': 'application/json' } },
        ),
    );
    render(
      <App
        send={(body) =>
          handleChat(request(body), ENV, signedIn, refusing as unknown as typeof fetch)
        }
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Interactive answers are off for this profile.');
    expect(document.body.innerHTML).not.toContain('lgx_sk_test');
  });
});
