/**
 * Real model answers from the live evaluations on dev (a LigaX test workspace, synthetic prompts; reviewed before
 * commit) — every shape a model actually wrote and we now accept stays accepted
 * (PLAN-2026-11-16-genui-diagrams-simulator, M12/A3). A new live-run failure that a fix covers joins
 * this folder in the same change as the fix.
 *
 * `models/` must parse cleanly; `models/rough/` holds answers with real model mistakes (a cut-off
 * expression, a 500-character nested `if`), which must only degrade — reported, never a crash.
 */
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'vitest';

import { parseSurface } from '../src/parse-pure';
import { EMPTY_RUNTIME, resolveValues } from '../src/store-pure';

const DIR = fileURLToPath(new URL('./__fixtures__/models', import.meta.url));
const fences = (text: string, lang: string) =>
  [...text.matchAll(new RegExp('```' + lang + '\\n([\\s\\S]*?)(?:\\n```|$)', 'g'))].map(
    (m) => m[1],
  );
const files = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.md'));

describe('real model answers', () => {
  test('there is a corpus', () => {
    assert.ok(files(DIR).length >= 9);
  });

  for (const file of files(DIR)) {
    test(`${file} parses with no errors`, () => {
      const text = readFileSync(join(DIR, file), 'utf8');
      for (const source of fences(text, 'ligax-ui')) {
        const d = parseSurface(source);
        assert.deepEqual(
          d.issues.filter((i) => i.level === 'error').map((i) => i.message),
          [],
          file,
        );
        assert.ok(d.order.length > 0, `${file} draws something`);
      }
    });
  }

  test('the loan lab computes the EMI exactly (₹16,396)', () => {
    for (const file of files(DIR).filter((f) => f.startsWith('loan-lab'))) {
      const d = parseSurface(fences(readFileSync(join(DIR, file), 'utf8'), 'ligax-ui')[0]);
      const values = resolveValues(d, EMPTY_RUNTIME).values;
      assert.ok(
        Object.values(values).some((v) => typeof v === 'number' && Math.round(v) === 16396),
        file,
      );
    }
  });

  for (const file of files(join(DIR, 'rough'))) {
    test(`${file} degrades without throwing`, () => {
      const text = readFileSync(join(DIR, 'rough', file), 'utf8');
      for (const source of fences(text, 'ligax-ui')) {
        const d = parseSurface(source);
        assert.ok(d.issues.length > 0, 'the problems are reported');
      }
    });
  }
});
