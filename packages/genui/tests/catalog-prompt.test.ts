import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { z } from 'zod';

import { CATALOG, LIGAX_CATALOG, extendCatalog } from '../src/catalog';
import { UI_PATTERNS, specCatalogTable, uiGuidance, uiReference } from '../src/catalog-prompt';
import { parseSurface } from '../src/parse-pure';
import { EMPTY_RUNTIME, resolveValues } from '../src/store-pure';

/** What chat models are offered: every LigaX type (page-only types live in a host's own catalogue). */
const offered = [...CATALOG.values()]
  .filter((entry) => !entry.surfaceOnly)
  .map((entry) => entry.type);
const held = [...CATALOG.values()].filter((entry) => entry.surfaceOnly).map((entry) => entry.type);

describe('model guidance generated from the catalog', () => {
  test('every pattern the model learns from is a valid view with no issues and no failing values', () => {
    for (const pattern of UI_PATTERNS) {
      const def = parseSurface(pattern.source);
      assert.deepEqual(def.issues, [], pattern.name);
      assert.deepEqual(resolveValues(def, EMPTY_RUNTIME).errors, {}, pattern.name);
    }
  });

  test('the always-on guidance names every component and stays compact', () => {
    const text = uiGuidance();
    for (const type of offered) assert.ok(text.includes(`${type}{`), type);
    // Every turn pays for this section (cached). A budget, so growth is a decision, not drift:
    // 4,200 → 4,400 on 2026-12-17 for chart reference parts and table rows (DECISIONS.md).
    assert.ok(text.length <= 4400, `guidance is ${text.length} characters`);
  });

  test('the guidance is byte-stable, so it stays in the cached prompt prefix', () => {
    assert.equal(uiGuidance(), uiGuidance());
  });

  test('the reference documents every component and carries every pattern', () => {
    const text = uiReference();
    for (const type of offered) assert.ok(text.includes(`| \`${type}\` |`), type);
    for (const pattern of UI_PATTERNS) assert.ok(text.includes(pattern.source), pattern.name);
  });
});

describe('server-compiled-only components stay out of chat', () => {
  // The LigaX catalogue offers every one of its types to models; a host's page-only types (the LigaX
  // platform's verdict, walkthrough, decisions …) are added with `surfaceOnly` and must never be taught.
  const page = extendCatalog(LIGAX_CATALOG, 'test:page/v1', [
    {
      type: 'verdict',
      category: 'content',
      summary: 'A decision with how sure it is.',
      sig: 'value',
      props: z.object({ value: z.string() }),
      surfaceOnly: true,
    },
  ]);

  test('the LigaX catalogue holds nothing back', () => {
    assert.deepEqual(held, []);
  });

  test('a surface-only entry is drawn but neither the guidance nor the reference names it', () => {
    assert.equal(page.resolve('verdict'), 'verdict');
    assert.ok(!uiGuidance('interactive', { catalog: page }).includes('verdict{'));
    assert.ok(!uiReference(page).includes('| `verdict` |'));
    assert.ok(
      specCatalogTable(page).includes('| `verdict` |'),
      'the spec table still documents it',
    );
  });
});
