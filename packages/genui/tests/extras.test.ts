/**
 * The extra catalogue and the chart and table additions (REQ-2026-12-17 R3): what a model is taught,
 * what the parser accepts, what the chart option draws, and the A2UI round trip.
 */
import { describe, expect, test } from 'vitest';

import { A2uiSurfaceProcessor, compileToA2ui } from '../src/a2ui';
import { LIGAX_CATALOG } from '../src/catalog';
import { a2uiCatalog } from '../src/catalog-json';
import { uiGuidance } from '../src/catalog-prompt';
import { chartOption, waterfallBars, type ChartTheme } from '../src/chart-spec';
import { combineCatalogs, sanitizeInlineCatalog } from '../src/define-catalog';
import { EXTRA_CATALOG, approvalFromInterrupt, extrasFor } from '../src/extras';
import { parseSurface } from '../src/parse-pure';

const theme: ChartTheme = { palette: ['#111111', '#222222'], text: '#333', line: '#444' };
const withExtras = combineCatalogs('app:test/v1', [LIGAX_CATALOG, EXTRA_CATALOG]);

const view = (lines: unknown[]) =>
  [{ v: 1, id: 't' }, ...lines].map((line) => JSON.stringify(line)).join('\n');

describe('the extra catalogue', () => {
  test('costs nothing in the always-on guidance', () => {
    const text = uiGuidance();
    for (const type of EXTRA_CATALOG.types) expect(text).not.toContain(`${type}{`);
  });

  test('never shares a type name with the LigaX catalogue or the basic bridge', () => {
    for (const type of EXTRA_CATALOG.types) {
      expect(LIGAX_CATALOG.get(type), type).toBeUndefined();
      expect(['image', 'icon', 'media', 'modal']).not.toContain(type);
    }
  });

  test('every signature names only props its schema has, and every required prop', () => {
    for (const entry of EXTRA_CATALOG.entries.values()) {
      const shape = entry.props.shape as Record<string, { isOptional?: () => boolean }>;
      const named = entry.sig
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => token.replace(/[?:].*$/, ''));
      for (const key of named) expect(key in shape, `${entry.type}.${key}`).toBe(true);
      for (const [key, schema] of Object.entries(shape))
        if (!(schema.isOptional?.() ?? false)) expect(named, `${entry.type}.${key}`).toContain(key);
      for (const key of Object.keys(entry.propRules ?? {}))
        expect(key in shape, `${entry.type} rule for ${key}`).toBe(true);
    }
  });

  test('extrasFor picks entries and refuses a typo', () => {
    expect(extrasFor(['gantt', 'approval']).map((e) => e.type)).toEqual(['gantt', 'approval']);
    expect(() => extrasFor(['ganttt' as never])).toThrow(/no extra component/);
  });

  test('as an inline catalogue it fits the 16 KB limit and keeps each prop rule for the model', () => {
    const inline = a2uiCatalog(combineCatalogs('app:inline/v1', [EXTRA_CATALOG]));
    expect(JSON.stringify(inline).length).toBeLessThan(16 * 1024);
    const { catalog, dropped } = sanitizeInlineCatalog(inline);
    expect(dropped).toEqual([]);
    // Inline components arrive under their A2UI names (`Gantt`); the browser resolves them back.
    expect(catalog.types.map((t) => withExtras.resolve(t)).sort()).toEqual(
      [...EXTRA_CATALOG.types].sort(),
    );
    // The model reads a rule like "list of {label, bars: […]}" for gantt.rows from the inline text alone.
    expect(JSON.stringify(inline.components.Gantt)).toContain('list of {label, bars');
  });

  test('parses each component, and refuses a bad one alone', () => {
    const def = parseSurface(
      view([
        { id: 'root', t: 'stack', c: ['a', 'g', 'h', 'f', 'p', 'bad'] },
        {
          id: 'a',
          t: 'approval',
          title: 'Approve repair',
          amount: 9600,
          approver: 'Planner',
          ref: 'apr_1',
        },
        {
          id: 'g',
          t: 'gantt',
          rows: [{ label: 'Cell 3', bars: [{ start: 0, end: 8, label: 'Arm', risk: true }] }],
          marks: [{ at: 6, label: 'Call-off' }],
        },
        {
          id: 'h',
          t: 'heatmap',
          x: ['W1', 'W2'],
          y: ['Press', 'Robot'],
          values: [
            [1, 2],
            [3, null],
          ],
        },
        {
          id: 'f',
          t: 'fishbone',
          effect: 'Gearbox fails',
          categories: [
            {
              name: 'Method',
              causes: [{ text: 'No laser alignment', weight: 'likely', ev: 'WO notes' }],
            },
          ],
        },
        { id: 'p', t: 'avatar', name: 'Dana Ortiz', badges: ['LOTO'] },
        { id: 'bad', t: 'gantt', rows: [] },
      ]),
      { catalog: withExtras },
    );
    expect(def.components.a!.type).toBe('approval');
    expect(def.components.g!.type).toBe('gantt');
    expect(def.components.f!.type).toBe('fishbone');
    expect(def.components.bad!.type).toBe('invalid');
  });

  test('the A2UI round trip keeps every extra component', () => {
    const original = parseSurface(
      view([
        { id: 'root', t: 'stack', c: ['a', 'g'] },
        {
          id: 'a',
          t: 'approval',
          title: 'Approve expedite',
          amount: 4800,
          evidence: [{ label: 'Lead time', value: '48 h' }],
          status: 'pending',
        },
        {
          id: 'g',
          t: 'gantt',
          compare: true,
          rows: [
            {
              label: 'WC-3',
              bars: [
                { start: '2026-12-18T14:00:00Z', end: '2026-12-18T22:00:00Z', before: true },
                { start: '2026-12-18T14:00:00Z', end: '2026-12-19T02:00:00Z' },
              ],
            },
          ],
        },
      ]),
      { catalog: withExtras },
    );
    const processor = new A2uiSurfaceProcessor({ catalogs: [withExtras] });
    processor.applyAll(compileToA2ui(original, { catalog: withExtras }));
    const back = processor.surface('t')!.definition;
    expect(back.components.a!.props).toEqual(original.components.a!.props);
    expect(back.components.g!.props).toEqual(original.components.g!.props);
    expect(processor.takeErrors()).toEqual([]);
  });
});

describe('approvalFromInterrupt', () => {
  test('an agent interrupt becomes a pending approval with its id as ref', () => {
    expect(
      approvalFromInterrupt({
        interrupt_id: 'int_9',
        prompt: 'Insert a purchase request?',
        tool_call: { tool_name: 'postgres_insert_row' },
      }),
    ).toEqual({
      title: 'Insert a purchase request?',
      ref: 'int_9',
      evidence: [{ label: 'Step', value: 'postgres_insert_row' }],
      status: 'pending',
    });
  });

  test('missing fields still give a card a person can read', () => {
    expect(approvalFromInterrupt({}).title).toBe('Allow this step?');
  });
});

describe('chart reference parts', () => {
  const spec = parseSurface(
    view([
      {
        id: 'root',
        t: 'chart',
        kind: 'line',
        x: ['a', 'b', 'c'],
        series: [{ data: [1, 5, 3] }],
        bands: [{ from: 4.5, to: 7.1, label: 'C', tone: 'warning' }],
        lines: [
          { y: 4.5, label: 'Alarm' },
          { x: 'b', label: 'Stop' },
        ],
        marks: [{ x: 'c', label: 'Collision', tone: 'danger' }],
      },
    ]),
  ).components.root!.props;

  test('bands, lines and markers ride on the first series, with the tone colours', () => {
    const option = chartOption(spec as never, { ...theme, tones: { warning: '#ffaa00' } });
    const first = (option.series as Record<string, unknown>[])[0]!;
    const area = (first.markArea as { data: unknown[][] }).data[0]!;
    expect(area[0]).toMatchObject({ yAxis: 4.5, name: 'C', itemStyle: { color: '#ffaa00' } });
    expect(area[1]).toEqual({ yAxis: 7.1 });
    const lines = (first.markLine as { data: Record<string, unknown>[] }).data;
    expect(lines[0]).toMatchObject({ yAxis: 4.5 });
    expect(lines[1]).toMatchObject({ xAxis: 'b' });
    const marks = (first.markPoint as { data: Record<string, unknown>[] }).data;
    expect(marks[0]).toMatchObject({ coord: ['c', 5], value: 'Collision' });
  });

  test('a threshold can follow a value in the view', () => {
    const option = chartOption(
      { ...(spec as object), lines: [{ y: '=limit' }] } as never,
      theme,
      (n) => (n === 'limit' ? 6 : undefined),
    );
    const first = (option.series as Record<string, unknown>[])[0]!;
    expect((first.markLine as { data: Record<string, unknown>[] }).data[0]).toMatchObject({
      yAxis: 6,
    });
  });

  test('a chart without them is unchanged (no mark keys)', () => {
    const option = chartOption({ kind: 'bar', series: [{ data: [1, 2] }] } as never, theme);
    expect(Object.keys((option.series as Record<string, unknown>[])[0]!)).not.toContain('markArea');
  });
});

describe('waterfall', () => {
  test('a loss bridge: start, falls, and a total', () => {
    const bars = waterfallBars([100, -10, -5, null]);
    expect(bars.total).toEqual([100, null, null, 85]);
    expect(bars.down).toEqual([null, 10, 5, null]);
    expect(bars.base).toEqual([null, 90, 85, null]);
    expect(bars.ends).toEqual([100, 90, 85, 85]);
  });

  test('rises sit on the running total', () => {
    const bars = waterfallBars([10, 5, -3]);
    expect(bars.base).toEqual([null, 10, 12]);
    expect(bars.up).toEqual([null, 5, null]);
  });

  test('the option stacks an invisible base under the visible steps', () => {
    const option = chartOption(
      {
        kind: 'waterfall',
        x: ['Plan', 'Stops', 'Good'],
        series: [{ data: [10, -2, null] }],
      } as never,
      theme,
    );
    const series = option.series as Record<string, unknown>[];
    expect(series.map((s) => s.name)).toEqual(['base', 'Total', 'Increase', 'Decrease']);
    expect(series.every((s) => s.stack === 'waterfall')).toBe(true);
    expect((series[0]!.itemStyle as { color: string }).color).toBe('transparent');
  });
});

describe('waterfall below zero', () => {
  test('a bridge that crosses zero stacks on a negative base', () => {
    const bars = waterfallBars([10, -15, 3, null]);
    expect(bars.base).toEqual([null, -5, -5, null]);
    expect(bars.ends).toEqual([10, -5, -2, -2]);
    const option = chartOption(
      {
        kind: 'waterfall',
        x: ['a', 'b', 'c', 'd'],
        series: [{ data: [10, -15, 3, null] }],
      } as never,
      theme,
    );
    // 'samesign' (the ECharts default) would start the +3 bar at zero instead of on -5.
    expect(
      (option.series as Record<string, unknown>[]).every((s) => s.stackStrategy === 'all'),
    ).toBe(true);
  });

  test('zones, limits and events are drawn on a waterfall too', () => {
    const option = chartOption(
      {
        kind: 'waterfall',
        x: ['Plan', 'Stops', 'Good'],
        series: [{ data: [10, -2, null] }],
        lines: [{ y: 9, label: 'Target' }],
      } as never,
      theme,
    );
    const total = (option.series as Record<string, unknown>[])[1]!;
    expect(total.markLine).toBeTruthy();
  });
});

describe('table selection state', () => {
  test('picked rows bound to an undeclared value start as an empty list', () => {
    const def = parseSurface(
      view([
        {
          id: 'root',
          t: 'table',
          rowKey: 'id',
          select: 'many',
          bind: 'picked',
          cols: [{ key: 'id', label: 'Id' }],
          rows: [{ id: 'A' }, { id: 'B' }],
        },
      ]),
    );
    expect(def.issues).toEqual([]);
    expect(def.state.picked).toEqual([]);
  });

  test('a bound value that is not a list, and a repeated key column, are warned about', () => {
    const def = parseSurface(
      [
        { v: 1, id: 't', state: { picked: '' } },
        {
          id: 'root',
          t: 'table',
          select: 'one',
          bind: 'picked',
          cols: [{ key: 'shift', label: 'Shift' }],
          rows: [{ shift: 'Day' }, { shift: 'Day' }],
        },
      ]
        .map((line) => JSON.stringify(line))
        .join('\n'),
    );
    const words = def.issues.map((i) => i.message).join(' | ');
    expect(words).toMatch(/must start as a list/);
    expect(words).toMatch(/"shift" repeats/);
  });
});

describe('table rows', () => {
  test('row actions and selection parse, and survive A2UI', () => {
    const original = parseSurface(
      view([
        {
          id: 'root',
          t: 'table',
          rowKey: 'id',
          select: 'one',
          cols: [{ key: 'id', label: 'Id' }],
          rows: [{ id: 'A' }],
          rowActions: [{ label: 'Why', do: 'ask', prompt: 'Why?' }],
        },
      ]),
    );
    expect(original.issues).toEqual([]);
    const processor = new A2uiSurfaceProcessor();
    processor.applyAll(compileToA2ui(original));
    expect(processor.surface('t')!.definition.components.root!.props).toEqual(
      original.components.root!.props,
    );
  });

  test('more than three row buttons is refused', () => {
    const def = parseSurface(
      view([
        {
          id: 'root',
          t: 'table',
          cols: [{ key: 'id', label: 'Id' }],
          rows: [],
          rowActions: Array.from({ length: 4 }, (_, i) => ({ label: `B${i}`, do: 'ask' })),
        },
      ]),
    );
    expect(def.components.root!.type).toBe('invalid');
  });
});
