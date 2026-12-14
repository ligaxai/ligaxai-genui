import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsdown';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// One entry per subpath in package.json "exports" (add one here and there together).
// `platform: 'neutral'` keeps the core free of Node and DOM assumptions: it runs in browsers,
// Node, Bun, Deno and edge workers alike.
export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      server: 'src/server/index.ts',
      adapters: 'src/adapters/index.ts',
    },
    format: ['esm', 'cjs'],
    fixedExtension: true,
    platform: 'neutral',
    target: 'es2022',
    dts: true,
    sourcemap: true,
    clean: true,
    // The version is stamped from package.json so it can never drift from what was published.
    define: { __PKG_VERSION__: JSON.stringify(pkg.version) },
  },
  // The `genui` bin (`npx @ligaxai/genui init`): Node only, ESM only, no types. Its own config so the
  // core above stays platform-neutral. The source's `#!/usr/bin/env node` is kept at the top of
  // `dist/cli.mjs`, which package.json "bin" points at. It does not clean: the first config owns that.
  {
    entry: { cli: 'src/cli/bin.ts' },
    format: ['esm'],
    fixedExtension: true,
    platform: 'node',
    target: 'node22',
    dts: false,
    sourcemap: false,
    clean: false,
  },
]);
