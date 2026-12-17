/**
 * The generated docs match the catalogue: `docs/CATALOG.md` and the component table in
 * `docs/SPEC.md` §3. Both are written by `pnpm docs:catalog` (scripts/docs-catalog.ts) and formatted
 * with the repository's Prettier config, so the comparison is against the formatted output.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import {
  CATALOG_PATH,
  EXTRA_PATH,
  REGENERATE,
  catalogDoc,
  catalogMarkdown,
  formatMarkdown,
} from '../../../scripts/docs-catalog';
import { EXTRA_CATALOG } from '../src/extras';
import { LIGAX_CATALOG } from '../src/catalog';

describe('docs/CATALOG.md', () => {
  test(`is the generated reference (run \`${REGENERATE}\` after changing the catalogue)`, async () => {
    const committed = readFileSync(CATALOG_PATH, 'utf8');
    const generated = await catalogDoc();
    expect(
      committed === generated,
      `docs/CATALOG.md is out of date. Run \`${REGENERATE}\` and commit the result.`,
    ).toBe(true);
  });

  test('has a section for every LigaX component and every prop', () => {
    const doc = readFileSync(CATALOG_PATH, 'utf8');
    for (const entry of LIGAX_CATALOG.entries.values()) {
      expect(doc, entry.type).toContain(`### \`${entry.type}\``);
      for (const prop of Object.keys(entry.props.shape))
        expect(doc, `${entry.type}.${prop}`).toContain(`| \`${prop}\``);
    }
  });
});

describe('docs/CATALOG-EXTRA.md', () => {
  test(`is the generated reference for the extra catalogue (run \`${REGENERATE}\`)`, async () => {
    const committed = readFileSync(EXTRA_PATH, 'utf8');
    const generated = await formatMarkdown(catalogMarkdown(EXTRA_CATALOG), EXTRA_PATH);
    expect(
      committed === generated,
      `docs/CATALOG-EXTRA.md is out of date. Run \`${REGENERATE}\`.`,
    ).toBe(true);
  });
});
