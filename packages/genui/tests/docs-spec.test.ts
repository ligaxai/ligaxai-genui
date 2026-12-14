/**
 * `docs/SPEC.md` §3 holds the generated component table, between the `catalog:start` / `catalog:end`
 * markers, exactly as `pnpm docs:catalog` writes it (formatted by Prettier). Mirrors the platform's
 * check on its own copy of the spec.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { REGENERATE, SPEC_PATH, specTable, specTableSection } from '../../../scripts/docs-catalog';
import { CHART_KINDS, LIGAX_CATALOG, LIGAX_CATALOG_ID } from '../src/catalog';
import { FORMAT_NAMES } from '../src/format';
import { FUNCTION_NAMES } from '../src/expr/functions';

const doc = readFileSync(SPEC_PATH, 'utf8');

describe('docs/SPEC.md', () => {
  test(`its component table is the generated one (run \`${REGENERATE}\` after changing the catalogue)`, async () => {
    const section = specTableSection(doc);
    expect(
      section === (await specTable()),
      `The component table in docs/SPEC.md §3 is out of date. Run \`${REGENERATE}\` and commit the result.`,
    ).toBe(true);
  });

  test('the table lists every LigaX type', () => {
    const section = specTableSection(doc);
    for (const type of LIGAX_CATALOG.types) expect(section, type).toContain(`\`${type}\``);
  });

  // The prose sections are hand-written; these keep their vocabularies honest against the code.
  test('names every format, chart kind and formula function the code has', () => {
    for (const name of FORMAT_NAMES) expect(doc, `format ${name}`).toContain(`\`${name}\``);
    for (const kind of CHART_KINDS) expect(doc, `chart kind ${kind}`).toContain(`\`${kind}\``);
    for (const fn of FUNCTION_NAMES)
      expect(doc, `function ${fn}`).toMatch(new RegExp(`\\b${fn}\\b`));
    expect(doc).toContain(LIGAX_CATALOG_ID);
  });
});
