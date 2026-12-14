// Builds dist/styles.css: Tailwind compiles styles/index.css against the renderer's sources, then
// any platform token a source class names directly (`duration-(--dur-fast)`) gets an alias to its
// `--lgx-*` copy, so the class works without the app defining the platform's variable names.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';

// Invoke the Tailwind CLI by path, not bare `tailwindcss` on PATH: on Windows, pnpm's shim is
// `tailwindcss.cmd`, which `execFileSync` does not resolve without a shell (CI node 24 · windows).
const require = createRequire(import.meta.url);
const tailwindCli = path.join(
  path.dirname(require.resolve('@tailwindcss/cli/package.json')),
  'dist/index.mjs',
);

const out = 'dist/styles.css';
execFileSync(process.execPath, [tailwindCli, '-i', 'styles/index.css', '-o', out, '--minify'], {
  stdio: 'inherit',
});

let css = readFileSync(out, 'utf8');
const defined = new Set(
  [...readFileSync('styles/tokens.css', 'utf8').matchAll(/(--lgx-[\w-]+)\s*:/g)].map((m) => m[1]),
);
const aliases = [...new Set([...css.matchAll(/var\((--(?!lgx-)[\w-]+)/g)].map((m) => m[1]))]
  .filter((name) => defined.has(`--lgx-${name.slice(2)}`))
  .sort();
// Names an app is likely to define itself (shadcn-style `--background`, `--ring`, …) are aliased only
// on the library's own primitives (`[data-slot]`), never on `:root`, so an app's value is untouched.
const COMMON =
  /^--(background|foreground|ring|border|input|primary|secondary|muted|accent|card|popover|destructive)(-|$)/;
const rule = (selector, names) =>
  names.length ? `${selector}{${names.map((n) => `${n}:var(--lgx-${n.slice(2)})`).join(';')}}` : '';
// The layer order, stated first. Tailwind drops `styles/index.css`'s own order statement from the
// build, and without one layers rank by first appearance — so an app's `@layer base` reset imported
// *after* this file would rank above our utilities and strip every view's spacing again (review of
// AT-8, 2026-12-10). This is Tailwind v4's own order, so a Tailwind host's layers line up unchanged.
const LAYER_ORDER = '@layer properties;@layer theme,base,components,utilities;';
css =
  LAYER_ORDER +
  rule(
    ':root',
    aliases.filter((n) => !COMMON.test(n)),
  ) +
  rule(
    ':where([data-slot])',
    aliases.filter((n) => COMMON.test(n)),
  ) +
  css;
writeFileSync(out, css);
console.log(`styles.css: ${css.length} bytes, ${aliases.length} aliases (${aliases.join(' ')})`);
