/**
 * The extra components and the table, chart and theme additions (REQ-2026-12-17 R3), drawn: the
 * approval card's whole keyboard path, the schedule board's words for screen readers, the heatmap's
 * table, the fishbone's evidence links, the allow-listed avatar, and table rows that keep their
 * identity through sorting.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { EXTRA_CATALOG, LIGAX_CATALOG, combineCatalogs, type AskEvent } from '@ligaxai/genui';

import {
  EXTRA_RENDERERS,
  GenUiProvider,
  GenUiSurface,
  chartLabel,
  clearSurfaceStores,
  ganttScale,
  heatCell,
  initialsOf,
  readChartTheme,
  type ApprovalDecision,
  type GenUiHost,
} from '../src/index';
import { CHART_PALETTE_DARK, CHART_PALETTE_LIGHT } from '../src/ui/chart-palette';

const ROOT = existsSync('packages/genui-react') ? 'packages/genui-react' : '.';
const catalog = combineCatalogs('app:test/v1', [LIGAX_CATALOG, EXTRA_CATALOG]);

const lines = (...rows: object[]) =>
  [{ v: 1, id: 'v' }, ...rows].map((row) => JSON.stringify(row)).join('\n');

function draw(source: string, host: Partial<Omit<GenUiHost, 'scope'>> = {}) {
  return render(
    <GenUiProvider catalog={catalog} scope="test" {...host}>
      <GenUiSurface source={source} complete />
    </GenUiProvider>,
  );
}

afterEach(() => {
  cleanup();
  clearSurfaceStores();
});

describe('the extra catalogue and its renderers agree', () => {
  test('every extra type has a renderer, and every renderer an extra type', () => {
    expect(Object.keys(EXTRA_RENDERERS).sort()).toEqual([...EXTRA_CATALOG.types].sort());
  });
});

/** The card's own status line (a surface has other live regions). */
const cardStatus = () =>
  within(screen.getByRole('region', { name: /Approve Saturday repair/ })).getByRole('status');

describe('approval', () => {
  const card = (extra: object = {}) =>
    lines({
      id: 'root',
      t: 'approval',
      title: 'Approve Saturday repair',
      ref: 'apr_7',
      amount: 9600,
      approver: 'Planner',
      evidence: [{ label: 'Expected cost if it runs', value: '$77k' }],
      ...extra,
    });

  test('one click approves through the host, then shows who and when', async () => {
    const onApproval = vi.fn(async (_d: ApprovalDecision) => ({
      status: 'approved' as const,
      by: 'Priya N.',
      at: '10:42',
    }));
    draw(card(), { onApproval });
    expect(screen.getByText(/\$9,600/)).toBeTruthy();
    expect(cardStatus().textContent).toMatch(/Waiting for a decision/);
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(cardStatus().textContent).toMatch(/Approved · Priya N. · 10:42/));
    expect(onApproval).toHaveBeenCalledWith(
      expect.objectContaining({
        ref: 'apr_7',
        decision: 'approve',
        title: 'Approve Saturday repair',
      }),
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    // Focus follows the decision to the status, not to the page.
    expect(document.activeElement).toBe(cardStatus());
  });

  test('a decision survives the card remounting', async () => {
    const onApproval = vi.fn(async () => ({ status: 'approved' as const, by: 'Priya N.' }));
    const view = (
      <GenUiProvider catalog={catalog} scope="test" onApproval={onApproval}>
        <GenUiSurface source={card()} complete />
      </GenUiProvider>
    );
    const { unmount } = render(view);
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(cardStatus().textContent).toMatch(/Approved/));
    unmount();
    render(view);
    expect(cardStatus().textContent).toMatch(/Approved · Priya N./);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  test('Return asks for a reason by keyboard: focus moves in, Escape backs out, Ctrl+Enter sends', async () => {
    const onApproval = vi.fn(async () => undefined);
    draw(card(), { onApproval });
    const back = screen.getByRole('button', { name: 'Return' });
    fireEvent.click(back);
    const box = screen.getByLabelText('Why is it going back?');
    expect(document.activeElement).toBe(box);
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.queryByLabelText('Why is it going back?')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Return' }));

    fireEvent.click(screen.getByRole('button', { name: 'Return' }));
    const again = screen.getByLabelText('Why is it going back?');
    expect(screen.getByRole('button', { name: 'Send back' })).toHaveProperty('disabled', true);
    fireEvent.change(again, { target: { value: 'Use the spare from stores' } });
    await act(async () => {
      fireEvent.keyDown(again, { key: 'Enter', ctrlKey: true });
    });
    await waitFor(() => expect(cardStatus().textContent).toMatch(/Returned/));
    expect(onApproval).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'return', reason: 'Use the spare from stores' }),
    );
    expect(screen.getByText(/Use the spare from stores/)).toBeTruthy();
  });

  test('a failed save stays pending and says so', async () => {
    draw(card(), { onApproval: async () => Promise.reject(new Error('Over your limit')) });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Over your limit/));
    expect(cardStatus().textContent).toMatch(/Waiting/);
  });

  test('without a host, or for someone who may not decide, the card is read-only and says why', () => {
    draw(card({ canAct: false, approver: 'Plant manager' }), { onApproval: vi.fn() });
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Waiting for the plant manager')).toBeTruthy();
    cleanup();
    draw(card());
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Decisions are made in the app')).toBeTruthy();
  });

  test('a decided card from the server shows its outcome and no buttons', () => {
    draw(
      card({ status: 'returned', by: 'Alex K.', at: 'Mon 09:10', reason: 'Wait for the window' }),
    );
    expect(cardStatus().textContent).toMatch(/Returned · Alex K. · Mon 09:10/);
    expect(screen.getByText(/Wait for the window/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Return' })).toBeNull();
  });
});

describe('gantt', () => {
  test('numbers are hours; dated schedules read ISO times and hours after start', () => {
    const plain = ganttScale({ rows: [{ label: 'A', bars: [{ start: 0, end: 10 }] }] });
    expect(plain.pct(5)).toBe(50);
    const dated = ganttScale({
      start: '2026-12-18T00:00:00Z',
      end: '2026-12-19T00:00:00Z',
      rows: [{ label: 'A', bars: [{ start: 6, end: '2026-12-18T18:00:00Z' }] }],
    });
    expect(dated.dated).toBe(true);
    expect(dated.pct(6)).toBe(25);
    expect(dated.pct('2026-12-18T18:00:00Z')).toBe(75);
    expect(dated.pct('not a time')).toBeNull();
  });

  test('hours quoted as strings stay hours, not dates', () => {
    const scale = ganttScale({ rows: [{ label: 'A', bars: [{ start: '8', end: '16' }] }] });
    expect(scale.dated).toBe(false);
    expect(scale.pct('8')).toBe(0);
    expect(scale.pct('16')).toBe(100);
  });

  test('each bar says its row, label, times and risk in words; compare shows a legend', () => {
    draw(
      lines({
        id: 'root',
        t: 'gantt',
        title: 'Recovery plan',
        compare: true,
        rows: [
          {
            label: 'Weld cell 3',
            bars: [
              { start: 0, end: 8, label: 'Front arm', before: true },
              { start: 0, end: 12, label: 'Front arm + overtime', risk: true },
            ],
          },
        ],
        marks: [{ at: 10, label: 'OEM North call-off' }],
      }),
    );
    expect(screen.getByRole('table', { name: 'Recovery plan' })).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /Weld cell 3, Front arm, 0 h to 8 h, before the change/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /Front arm \+ overtime, 0 h to 12 h, at risk/ }),
    ).toBeTruthy();
    expect(screen.getByText('Before')).toBeTruthy();
    expect(screen.getByText('OEM North call-off')).toBeTruthy();
    // Wider than a phone: the scroll box is a named region a keyboard can focus (axe: scrollable-region-focusable).
    const box = screen.getByRole('region', { name: 'Recovery plan (scrolls sideways)' });
    expect(box.getAttribute('tabindex')).toBe('0');
  });
});

describe('heatmap', () => {
  test('cell strength grows with the value; dark cells take light text', () => {
    expect(heatCell(null, 10)).toBeNull();
    expect(heatCell(0, 10)).toEqual({ strength: 10, light: false });
    expect(heatCell(10, 10)).toEqual({ strength: 85, light: true });
  });

  test('is a real table: rows, columns and every value readable', () => {
    draw(
      lines({
        id: 'root',
        t: 'heatmap',
        title: 'Alerts by week',
        x: ['W1', 'W2'],
        y: ['Press 1', 'Robot 4'],
        values: [
          [1, 6],
          [0, null],
        ],
      }),
    );
    expect(screen.getByRole('rowheader', { name: 'Robot 4' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'W2' })).toBeTruthy();
    expect(screen.getByTitle('Press 1 · W2: 6')).toBeTruthy();
    expect(screen.getByTitle('Robot 4 · W2: No data')).toBeTruthy();
    const box = screen.getByRole('region', { name: 'Alerts by week (scrolls sideways)' });
    expect(box.getAttribute('tabindex')).toBe('0');
  });
});

describe('fishbone', () => {
  const source = lines({
    id: 'root',
    t: 'fishbone',
    effect: 'Gearbox GB-3 fails',
    categories: [
      {
        name: 'Method',
        causes: [{ text: 'No laser alignment', weight: 'likely', ev: 'WO-4411 notes' }],
      },
      {
        name: 'Material',
        causes: [
          { text: 'Wrong oil', weight: 'possible' },
          { text: 'Bad batch', weight: 'ruled-out' },
        ],
      },
    ],
  });

  test('weights are words, not only colours', () => {
    draw(source);
    expect(screen.getByText('Likely')).toBeTruthy();
    expect(screen.getByText('Possible')).toBeTruthy();
    expect(screen.getByText('Ruled out')).toBeTruthy();
  });

  test('evidence opens through the host, or is asked of the agent when the host does not take it', () => {
    const onAction = vi.fn(() => true);
    draw(source, { onAction });
    fireEvent.click(screen.getByRole('button', { name: /Evidence for No laser alignment/ }));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'evidence',
        context: { ev: 'WO-4411 notes', cause: 'No laser alignment' },
      }),
    );
    cleanup();
    clearSurfaceStores();
    const onAsk = vi.fn<(event: AskEvent, message: string) => void>();
    draw(source, { onAsk });
    fireEvent.click(screen.getByRole('button', { name: /Evidence for No laser alignment/ }));
    expect(onAsk.mock.calls[0]![1]).toBe(
      'Show the evidence for "No laser alignment" (WO-4411 notes).',
    );
  });
});

describe('avatar and photo', () => {
  test('initials stand in unless the photo host is allowed', () => {
    expect(initialsOf('Dana Ortiz')).toBe('DO');
    expect(initialsOf('Sam')).toBe('S');
    const source = lines({
      id: 'root',
      t: 'avatar',
      name: 'Dana Ortiz',
      src: 'https://img.example.com/d.jpg',
      badges: ['LOTO'],
    });
    const { container } = draw(source);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('DO')).toBeTruthy();
    cleanup();
    clearSurfaceStores();
    const allowed = draw(source, { allowedImageHosts: ['img.example.com'] });
    expect(allowed.container.querySelector('img')?.getAttribute('referrerpolicy')).toBe(
      'no-referrer',
    );
  });

  test('a photo from a site the app does not allow shows its alt text', () => {
    draw(
      lines({
        id: 'root',
        t: 'photo',
        src: 'https://elsewhere.test/a.jpg',
        alt: 'Bearing kit at bin B-12',
      }),
    );
    expect(screen.getByText('Bearing kit at bin B-12')).toBeTruthy();
  });
});

describe('table rows', () => {
  const source = lines({
    id: 'root',
    t: 'table',
    rowKey: 'id',
    select: 'many',
    cols: [
      { key: 'id', label: 'Order' },
      { key: 'cost', label: 'Cost' },
    ],
    rows: [
      { id: 'WO-1', cost: 50 },
      { id: 'WO-2', cost: 10 },
    ],
    rowActions: [{ label: 'Explain', do: 'ask', prompt: 'Why this order?' }],
  });

  test('a row button sends that row (by key, after sorting) and names it', () => {
    const onAsk = vi.fn<(event: AskEvent, message: string) => void>();
    draw(source, { onAsk });
    // Sort by cost ascending: WO-2 is now the first row.
    fireEvent.click(screen.getByRole('button', { name: /Cost/ }));
    fireEvent.click(screen.getAllByRole('button', { name: /Explain/ })[0]!);
    expect(onAsk.mock.calls[0]![1]).toBe('Why this order? (WO-2)');
    expect(onAsk.mock.calls[0]![0].values).toMatchObject({ row_id: 'WO-2', row_cost: 10 });
  });

  test('picked rows bound to a value the header never declared stay picked', () => {
    const bound = JSON.parse(source.split('\n')[1]!);
    draw(lines({ ...bound, bind: 'picked' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick WO-2' }));
    expect(screen.getByRole('checkbox', { name: 'Pick WO-2' })).toHaveProperty('checked', true);
  });

  test('a repeated key value still gives one pick per row', () => {
    draw(
      lines({
        id: 'root',
        t: 'table',
        select: 'many',
        cols: [{ key: 'shift', label: 'Shift' }],
        rows: [{ shift: 'Day' }, { shift: 'Day' }],
      }),
    );
    const boxes = screen.getAllByRole('checkbox', { name: 'Pick Day' });
    fireEvent.click(boxes[0]!);
    expect(boxes[0]).toHaveProperty('checked', true);
    expect(boxes[1]).toHaveProperty('checked', false);
  });

  test('picking rows marks them selected, by row key', () => {
    draw(source);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick WO-2' }));
    expect(screen.getByRole('checkbox', { name: 'Pick WO-2' })).toHaveProperty('checked', true);
    expect(screen.getByRole('checkbox', { name: 'Pick WO-1' })).toHaveProperty('checked', false);
  });
});

describe('chart theme from tokens', () => {
  test('reads --lgx-chart-* off the element and falls back for anything unset', () => {
    const element = document.createElement('div');
    element.style.setProperty('--lgx-chart-1', '#2e6bff');
    element.style.setProperty('--lgx-chart-tone-danger', '#e0242f');
    element.style.setProperty('--lgx-chart-text', '#0b1220');
    document.body.append(element);
    const theme = readChartTheme(element, false);
    expect(theme.palette[0]).toBe('#2e6bff');
    expect(theme.palette[1]).toBe(CHART_PALETTE_LIGHT[1]);
    expect(theme.tones?.danger).toBe('#e0242f');
    expect(theme.text).toBe('#0b1220');
    expect(readChartTheme(null, true).palette).toEqual(CHART_PALETTE_DARK);
    element.remove();
  });

  test('the accessible name carries zones, limits and events', () => {
    expect(
      chartLabel({
        kind: 'line',
        title: 'Vibration',
        series: [{ data: [1] }],
        bands: [{ from: 0, to: 1, label: 'A' }],
        lines: [{ y: 1, label: 'Alarm' }],
        marks: [{ x: 'Tue', label: 'Collision' }],
      }),
    ).toBe('Vibration. zones: A. limits: Alarm. events: Collision at Tue');
  });

  test('the fallback constants mirror the token files', () => {
    const tokens = readFileSync(join(ROOT, 'styles/tokens.css'), 'utf8');
    const dark = readFileSync(join(ROOT, 'styles/theme-dark.css'), 'utf8');
    CHART_PALETTE_LIGHT.forEach((hex, i) =>
      expect(tokens, `light ${i + 1}`).toContain(`--lgx-chart-${i + 1}: ${hex};`),
    );
    CHART_PALETTE_DARK.forEach((hex, i) =>
      expect(dark, `dark ${i + 1}`).toContain(`--lgx-chart-${i + 1}: ${hex};`),
    );
  });
});
