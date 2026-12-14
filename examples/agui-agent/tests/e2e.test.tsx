/**
 * AT-5 (b): a live AG-UI agent's stream (ag-ui-adk + Gemini, recorded), drawn by the same library.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';

import { EventSchemas } from '@ag-ui/core/schemas';
import { clearSurfaceStores } from '@ligaxai/genui-react';

import { App } from '../src/App';

const ROOT = process.cwd().endsWith('agui-agent') ? '.' : 'examples/agui-agent';
const recording = (run: string) => readFileSync(join(ROOT, `recorded/adk-${run}.sse`), 'utf8');

/** The recording as the agent sent it: event by event. */
function replay(run: string): () => Promise<Response> {
  const events = recording(run)
    .split('\n\n')
    .filter((e) => e.trim());
  return () =>
    Promise.resolve(
      new Response(
        new ReadableStream<string>({
          async start(controller) {
            for (const event of events) {
              controller.enqueue(event + '\n\n');
              await new Promise((r) => setTimeout(r, 2));
            }
            controller.close();
          },
        }).pipeThrough(new TextEncoderStream()),
      ),
    );
}

afterEach(() => {
  cleanup();
  clearSurfaceStores();
});

describe('a live AG-UI agent, replayed', () => {
  test('the recording is real AG-UI: every event validates against @ag-ui/core', () => {
    for (const run of ['create', 'update'])
      for (const block of recording(run)
        .split('\n\n')
        .filter((e) => e.trim())) {
        const event = JSON.parse(block.replace(/^data: /, ''));
        expect(EventSchemas.safeParse(event).success, block.slice(0, 80)).toBe(true);
      }
  });

  test('the create run: the surface the agent built, with its list, and its text', async () => {
    render(<App load={replay('create')} />);
    await waitFor(() => expect(screen.getByText('CPK187_CREATE')).toBeTruthy(), { timeout: 8000 });
    expect(screen.getByText('Alpha')).toBeTruthy();
    expect(screen.getByText('Beta')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Done')).toBeTruthy(), { timeout: 8000 });
    expect(screen.queryByText(/could not be shown/)).toBeNull();
  });

  test('the update run: a later snapshot replaces the surface in place', async () => {
    render(<App load={replay('update')} />);
    await waitFor(() => expect(screen.getByText('Gamma')).toBeTruthy(), { timeout: 8000 });
    expect(screen.getByText('CPK187_UPDATED')).toBeTruthy();
    expect(screen.queryByText('Alpha')).toBeNull();
    expect(screen.getAllByText('CPK187_UPDATED')).toHaveLength(1);
  });
});
