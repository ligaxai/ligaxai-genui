import assert from 'node:assert/strict';
import { describe, test } from 'vitest';

import { bindSteps, helperStatus } from '../src/run-activity';

const steps = [
  { title: 'Intake', agent: 'Intake agent' },
  { title: 'Verify', agent: 'Document verifier' },
  { title: 'Report', agent: 'Decision agent' },
];

describe('bindSteps', () => {
  test('steps follow the helpers that name their agent, whatever order they ran in', () => {
    const bound = bindSteps(steps, {
      live: true,
      helpers: [
        { key: 'document-verifier', status: 'running' },
        { key: 'intake-agent', status: 'done', preview: '6 documents received' },
      ],
    });
    assert.deepEqual(bound, [
      { state: 'done', out: '6 documents received' },
      { state: 'running' },
      { state: 'queued' },
    ]);
  });

  test('unnamed helpers fill the remaining steps in order; the first unreached step is next while live', () => {
    const bound = bindSteps([{ title: 'A' }, { title: 'B' }, { title: 'C' }], {
      live: true,
      helpers: [{ key: 'x', status: 'done' }],
    });
    assert.deepEqual(
      bound.map((b) => b.state),
      ['done', 'next', 'queued'],
    );
  });

  test('a finished turn has nothing next', () => {
    const bound = bindSteps([{ title: 'A' }, { title: 'B' }], {
      live: false,
      helpers: [{ key: 'x', status: 'failed' }],
    });
    assert.deepEqual(
      bound.map((b) => b.state),
      ['failed', 'queued'],
    );
  });

  test('engine statuses map to three', () => {
    assert.equal(helperStatus('running'), 'running');
    assert.equal(helperStatus('completed'), 'done');
    assert.equal(helperStatus('failed'), 'failed');
    assert.equal(helperStatus('canceled'), 'failed');
  });
});
