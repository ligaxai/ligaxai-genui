/**
 * The Vercel AI SDK UI message stream — produced by the real `streamText` — read with `fromAiSdk`
 * and drawn by the same library. Only the model's words come from a recording.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';

import { clearSurfaceStores } from '@ligaxai/genui-react';

import { handleChat } from '../server/handler';
import { recordedModel } from '../server/recorded-model';
import { App } from '../src/App';

const ROOT = process.cwd().endsWith('ai-sdk') ? '.' : 'examples/ai-sdk';
const answer = readFileSync(join(ROOT, 'recorded/answer.md'), 'utf8');

const ask = (model = recordedModel(answer)) => ({
  model,
  send: (message: string) =>
    handleChat(
      new Request('http://local/api/chat', { method: 'POST', body: JSON.stringify({ message }) }),
      model,
    ),
});

afterEach(() => {
  cleanup();
  clearSurfaceStores();
});

describe('AI SDK', () => {
  test('the model gets the drawing guidance; the wire is the SDK UI message stream', async () => {
    const { model, send } = ask();
    const wire = await (await send('Which plan?')).text();
    const prompt = JSON.stringify(model.doStreamCalls[0]!.prompt);
    expect(prompt).toMatch(/```ligax-ui/);
    expect(wire).toMatch(/data: \{"type":"text-delta"/);
    expect(wire).toMatch(/data: \[DONE\]/);
  });

  test('the answer streams in and its view draws', async () => {
    render(<App send={ask().send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(screen.getByText('Plan options')).toBeTruthy(), { timeout: 8000 });
    await waitFor(() => expect(screen.getByText(/move up when you pass 25 seats/)).toBeTruthy(), {
      timeout: 8000,
    });
    expect(screen.getByText(/Team fits a 20-person group/)).toBeTruthy();
    expect(screen.getByText('Recommended')).toBeTruthy();
    expect(screen.getByText('Unlimited')).toBeTruthy();
    expect(screen.queryByText(/```/)).toBeNull();
    expect(screen.queryByText(/could not be shown/)).toBeNull();
  });
});
