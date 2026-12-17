/**
 * Live surfaces (REQ-2026-12-17 R3.4): A2UI updates pushed by a server change a surface on screen
 * without a new agent run, and what the person changed stays theirs.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { compileToA2ui, parseSurface } from '@ligaxai/genui';
import { LIVE_EVENT, encodeLive, liveValue } from '@ligaxai/genui/server';

import {
  GenUiProvider,
  GenUiSurface,
  clearSurfaceStores,
  useLiveSurface,
  type LiveSurface,
} from '../src/index';

const snapshot = compileToA2ui(
  parseSurface(
    [
      '{"v":1,"id":"tile","title":"Press 1","state":{"rms":2.1,"limit":4.5}}',
      '{"id":"root","t":"stack","c":["now","lim"]}',
      '{"id":"now","t":"stat","label":"Vibration","value":"=rms","fmt":"num"}',
      '{"id":"lim","t":"number","label":"Alarm at","bind":"limit"}',
    ].join('\n'),
  ),
);

let live: LiveSurface;
function Tile({ onMessage }: { onMessage?: (m: unknown) => void }) {
  live = useLiveSurface('tile', { initial: snapshot, onMessage });
  return live.definition ? <GenUiSurface definition={live.definition} /> : <p>Waiting</p>;
}

afterEach(() => {
  cleanup();
  clearSurfaceStores();
});

describe('useLiveSurface', () => {
  test('draws the snapshot at once, then follows pushed values without a run', () => {
    const seen = vi.fn();
    render(
      <GenUiProvider scope="live">
        <Tile onMessage={seen} />
      </GenUiProvider>,
    );
    expect(screen.getByText('2.1')).toBeTruthy();
    act(() => live.apply(liveValue('tile', '/rms', 5.2)));
    expect(screen.getByText('5.2')).toBeTruthy();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(live.updates).toBe(1);
  });

  test('a value the person changed is not overwritten by the next push', () => {
    render(
      <GenUiProvider scope="live">
        <Tile />
      </GenUiProvider>,
    );
    const box = screen.getByLabelText('Alarm at') as HTMLInputElement;
    fireEvent.change(box, { target: { value: '3' } });
    fireEvent.blur(box);
    act(() => live.apply(liveValue('tile', '/', { rms: 6.4, limit: 9 })));
    expect(screen.getByText('6.4')).toBeTruthy();
    expect((screen.getByLabelText('Alarm at') as HTMLInputElement).value).toBe('3');
  });

  test('a message for a surface it does not hold changes nothing', () => {
    render(
      <GenUiProvider scope="live">
        <Tile />
      </GenUiProvider>,
    );
    act(() => live.apply(liveValue('other', '/rms', 99)));
    expect(screen.queryByText('99')).toBeNull();
  });
});

describe('the server side of a live update', () => {
  test('one A2UI message per SSE event named a2ui, resumable by id', () => {
    const frame = encodeLive(liveValue('tile', '/rms', 5.2), '42');
    expect(frame).toBe(
      `event: ${LIVE_EVENT}\nid: 42\ndata: {"version":"1.0","updateDataModel":{"surfaceId":"tile","path":"/rms","value":5.2}}\n\n`,
    );
  });
});
