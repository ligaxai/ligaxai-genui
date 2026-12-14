import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.ts' },
  // ESM only. Its markdown dependencies (react-markdown, remark-gfm) are ESM-only, and a CommonJS
  // build hands their whole namespace over as the default export — "element type is invalid" on the
  // first markdown part. Next.js, Vite and Node's require(esm) all load this build.
  format: ['esm'],
  fixedExtension: true,
  platform: 'browser',
  target: 'es2022',
  dts: true,
  sourcemap: true,
  clean: true,
  // React and the sibling core are resolved by the consumer's bundler, never inlined: two copies
  // of the core would mean two catalogs and two stores.
  // Every module here is client code; per-file directives do not survive bundling, so the output
  // carries one at the top (what Next.js's App Router reads). The core stays server-safe.
  banner: { js: "'use client';" },
  checks: { moduleLevelDirective: false },
  deps: {
    neverBundle: ['react', 'react/jsx-runtime', 'react-dom', /^@ligaxai\//],
  },
});
