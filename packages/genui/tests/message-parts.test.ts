import { describe, expect, test } from 'vitest';

import { messageParts } from '../src/message-parts';

describe('messageParts', () => {
  test('markdown, drawn blocks and plain code, in order', () => {
    const parts = messageParts(
      [
        'Intro',
        '```ligax-ui',
        '{"v":1}',
        '```',
        'Middle',
        '```js',
        'x()',
        '```',
        '~~~mermaid',
        'flowchart TD',
        '~~~',
      ].join('\n'),
    );
    expect(parts.map((p) => (p.kind === 'block' ? `${p.lang}:${p.complete}` : 'md'))).toEqual([
      'md',
      'ligax-ui:true',
      'md',
      'mermaid:true',
    ]);
    expect(parts[2]).toEqual({ kind: 'markdown', text: 'Middle\n```js\nx()\n```' });
  });

  test('an open block at the end is still arriving', () => {
    const parts = messageParts('Here:\n```ligax-chart\n{"kind":"bar"');
    expect(parts[1]).toMatchObject({
      kind: 'block',
      lang: 'ligax-chart',
      complete: false,
      source: '{"kind":"bar"',
    });
  });

  test('a closing fence must be at least as long as the opening one', () => {
    const parts = messageParts('````a2ui\n```\n{"x":1}\n````\nafter');
    expect(parts[0]).toMatchObject({
      kind: 'block',
      lang: 'a2ui',
      source: '```\n{"x":1}',
      complete: true,
    });
    expect(parts[1]).toEqual({ kind: 'markdown', text: 'after' });
  });

  test('blocks are numbered in order so a renderer can key them', () => {
    const parts = messageParts('```ligax-ui\na\n```\n```ligax-ui\nb\n```');
    expect(parts.map((p) => (p.kind === 'block' ? p.index : -1))).toEqual([0, 1]);
  });
});
