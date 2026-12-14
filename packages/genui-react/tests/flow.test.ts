import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const FIXTURES = join(
  existsSync('packages/genui-react') ? 'packages/genui-react' : '.',
  '../genui/tests/__fixtures__',
);
import { describe, test } from 'vitest';

import { parseSurface } from '@ligaxai/genui';

import { partialStringField } from '../src/renderer/flow';

describe('flow (the workflow simulator component)', () => {
  test('the simulator fixture parses with no issues and keeps every step detail', () => {
    const d = parseSurface(readFileSync(join(FIXTURES, 'loan-simulator.jsonl'), 'utf8'));
    assert.deepEqual(d.issues, []);
    const flow = d.components.flow;
    assert.equal(flow.type, 'flow');
    const props = flow.props as {
      d: Record<string, { n?: number; log?: string[] }>;
      path: Record<string, string>;
    };
    assert.equal(props.path.P, 'refer');
    assert.equal(props.d.A.n, 4);
    assert.equal(props.d.P.log?.length, 3);
  });

  test('old `diagram` views still draw, now as a flow; `details` is read as `d`; run:true means auto', () => {
    const d = parseSurface(
      [
        '{"v":1,"id":"a"}',
        '{"id":"x","t":"diagram","src":"flowchart LR\\nA-->B"}',
        '{"id":"y","t":"simulator","src":"flowchart LR\\nA-->B","details":{"A":{"out":{"rows":3},"log":"one line"}},"run":true}',
      ].join('\n'),
    );
    assert.deepEqual(d.issues, []);
    assert.equal(d.components.x.type, 'flow');
    const y = d.components.y.props as {
      d: Record<string, { out: Record<string, number>; log: string[] }>;
      run: string;
    };
    assert.equal(y.d.A.out.rows, 3);
    assert.deepEqual(y.d.A.log, ['one line']);
    assert.equal(y.run, 'auto');
  });

  test('a string field is read out of a JSON line still arriving', () => {
    assert.equal(
      partialStringField('{"id":"f","t":"flow","src":"flowchart TD\\nA[\\"One\\"] --> B', 'src'),
      'flowchart TD\nA["One"] --> B',
    );
    assert.equal(partialStringField('{"id":"f","src":"done"}', 'src'), 'done');
    assert.equal(partialStringField('{"id":"f"', 'src'), null);
    assert.equal(partialStringField('{"src":"caf\\u00e9', 'src'), 'café');
    assert.equal(partialStringField('{"src":"cut\\u00', 'src'), 'cut');
  });
});

describe('flow step details in the shapes models write (live on dev, 2026-11-16)', () => {
  test('kv, in and out as a list of {label, value} (LigaX Pro) read as one object', () => {
    const d = parseSurface(
      [
        '{"v":1,"id":"a"}',
        '{"id":"f","t":"flow","src":"flowchart LR\\nA-->B","d":{"A":{"kv":[{"label":"Fields complete","value":"24 / 24"},{"label":"Score","value":590}],"in":[["Amount","$15,000"]],"out":"PASS"}}}',
      ].join('\n'),
    );
    assert.deepEqual(d.issues, []);
    const props = d.components.f.props as {
      d: Record<string, { kv: Record<string, unknown>; in: Record<string, unknown> }>;
    };
    assert.deepEqual(props.d.A.kv, {
      'Fields complete': '24 / 24',
      Score: 590,
    });
    assert.deepEqual(props.d.A.in, { Amount: '$15,000' });
  });
});
