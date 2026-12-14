import assert from 'node:assert/strict';
import { test } from 'vitest';

import { inlineEmphasis } from '../src/inline-emphasis-pure';

test("Haiku's callout reads as bold (live on dev, 2026-11-16)", () => {
  assert.deepEqual(inlineEmphasis('Applicant is **50 points below** the 640 minimum.'), [
    { kind: 'text', text: 'Applicant is ' },
    { kind: 'strong', text: '50 points below' },
    { kind: 'text', text: ' the 640 minimum.' },
  ]);
});

test('italic, code and underscore forms', () => {
  assert.deepEqual(inlineEmphasis('*may* use `score >= 640` or __never__'), [
    { kind: 'em', text: 'may' },
    { kind: 'text', text: ' use ' },
    { kind: 'code', text: 'score >= 640' },
    { kind: 'text', text: ' or ' },
    { kind: 'strong', text: 'never' },
  ]);
  assert.deepEqual(inlineEmphasis('an _important_ note'), [
    { kind: 'text', text: 'an ' },
    { kind: 'em', text: 'important' },
    { kind: 'text', text: ' note' },
  ]);
});

test('text that only looks like markers stays as written', () => {
  for (const text of [
    'credit_score_min is 640',
    '5 * 3 = 15 and 2 * 4',
    'rate is 4.5% ** not set',
    'plain text',
  ])
    assert.deepEqual(inlineEmphasis(text), [{ kind: 'text', text }], text);
});
