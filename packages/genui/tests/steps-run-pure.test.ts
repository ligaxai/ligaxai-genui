import assert from 'node:assert/strict';
import { describe, test } from 'vitest';

import { stepStateAt, stepsTimeline, timeForPlayedCount } from '../src/steps-run-pure';

describe('steps-run-pure', () => {
  test('one after another, then a parallel group that waits for its slowest step', () => {
    const tl = stepsTimeline([{}, { par: 'a' }, { par: 'a', ms: 1200 }, {}], 500);
    assert.deepEqual(tl.start, [0, 500, 500, 1700]);
    assert.deepEqual(tl.end, [500, 1000, 1700, 2200]);
    assert.equal(tl.total, 2200);
  });

  test('states over time', () => {
    const tl = stepsTimeline([{}, {}], 200);
    assert.deepEqual(
      [0, 1].map((i) => stepStateAt(tl, i, -1)),
      ['next', 'queued'],
    );
    assert.deepEqual(
      [0, 1].map((i) => stepStateAt(tl, i, 50)),
      ['running', 'next'],
    );
    assert.deepEqual(
      [0, 1].map((i) => stepStateAt(tl, i, 400)),
      ['done', 'done'],
    );
  });

  test('a saved count of played steps maps onto the timeline', () => {
    const tl = stepsTimeline([{}, {}, {}], 200);
    assert.equal(timeForPlayedCount(tl, 0), -1);
    assert.equal(timeForPlayedCount(tl, 2), 400);
    assert.equal(timeForPlayedCount(tl, 9), 600);
  });
});
