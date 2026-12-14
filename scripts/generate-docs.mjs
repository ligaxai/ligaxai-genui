#!/usr/bin/env node
/**
 * Regenerate docs/CATALOG.md and the component table in docs/SPEC.md §3.
 *
 *   pnpm docs:catalog
 *
 * The generator is TypeScript (scripts/docs-catalog.ts) because it reads the catalogue's source,
 * which imports without file extensions. Vite, already a dev dependency, loads it through its
 * module runner, so no extra TypeScript runner is needed. (This file is not named docs-catalog.mjs:
 * Vite resolves `.mjs` before `.ts`, and the drift tests import the generator without an extension.)
 */
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const { module } = await runnerImport(
  fileURLToPath(new URL('./docs-catalog.ts', import.meta.url)),
  {
    configFile: false,
    logLevel: 'error',
  },
);
for (const path of await module.writeDocs()) console.log(`${path}: regenerated`);
