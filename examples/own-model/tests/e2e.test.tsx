/**
 * AT-5 (c): "your own model" — an OpenAI-compatible text stream — through the real server handler
 * (guidance in, AG-UI out) and into the browser, drawn by the same library.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { clearSurfaceStores } from '@ligaxai/genui-react';

import { handleChat } from '../server/handler';
import { App } from '../src/App';

const ROOT = process.cwd().endsWith('own-model') ? '.' : 'examples/own-model';
const recorded = readFileSync(join(ROOT, 'recorded/openai-chat.sse'), 'utf8');

/** The model, answering from the recording in small pieces. */
const model = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
  const pieces = recorded.match(/[\s\S]{1,64}/g)!;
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
  );
});

const send = (message: string) =>
  handleChat(
    new Request('http://local/api/chat', { method: 'POST', body: JSON.stringify({ message }) }),
    {
      MODEL_BASE_URL: 'https://models.example.com/v1/',
      MODEL_API_KEY: 'test-key',
      MODEL_NAME: 'own-model',
    },
    model as unknown as typeof fetch,
  );

afterEach(() => {
  cleanup();
  clearSurfaceStores();
  model.mockClear();
});

describe('your own model', () => {
  test('the model is asked with the drawing guidance in its system prompt', async () => {
    await (await send('Can I afford it?')).text();
    const [url, init] = model.mock.calls[0]!;
    expect(String(url)).toBe('https://models.example.com/v1/chat/completions');
    const body = JSON.parse(String(init!.body)) as {
      stream: boolean;
      messages: { role: string; content: string }[];
    };
    expect(body.stream).toBe(true);
    expect(body.messages[0]!.role).toBe('system');
    expect(body.messages[0]!.content).toMatch(/```ligax-ui/);
    expect(body.messages[1]).toEqual({ role: 'user', content: 'Can I afford it?' });
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer test-key');
  });

  test('the answer streams in, and its view draws with computed figures', async () => {
    render(<App send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(screen.getByText('Loan affordability')).toBeTruthy(), {
      timeout: 8000,
    });
    expect(screen.getByText(/the loan fits/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/FOIR stays under/)).toBeTruthy(), {
      timeout: 8000,
    });
    expect(screen.getByText('Monthly EMI')).toBeTruthy();
    for (const label of ['Monthly income', 'Loan amount', 'Tenure', 'Interest rate']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(/could not be shown/)).toBeNull();
  });
});
