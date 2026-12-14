// Builds dist/styles.css: Tailwind compiles styles/index.css against the renderer's sources, then
// any platform token a source class names directly (`duration-(--dur-fast)`) is rewritten to its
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
// A source class that names a platform token directly (`duration-(--dur-fast)`,
// `shadow-[0_0_0_2px_var(--background)]`) is rewritten to read the `--lgx-*` copy. Earlier builds
// declared aliases instead (`:root{--dur-fast:…}`, `:where([data-slot]){--background:…}`), and
// shadcn/ui puts `data-slot` on every one of its components, so importing this file recoloured an
// app's own buttons and inputs outside any view (docs review, 2026-12-14). A rewrite declares nothing
// on the app's elements, and still reaches the popups our menus open in a portal outside the view.
// Only `var(` in a value matches: the same text inside a class selector is escaped (`var\(`).
const rewritten = new Set();
css = css.replace(/var\((--(?!lgx-|tw-)[\w-]+)(?=[,)])/g, (match, name) => {
  if (!defined.has(`--lgx-${name.slice(2)}`)) return match;
  rewritten.add(name);
  return `var(--lgx-${name.slice(2)}`;
});
// The layer order, stated first. Tailwind drops `styles/index.css`'s own order statement from the
// build, and without one layers rank by first appearance — so an app's `@layer base` reset imported
// *after* this file would rank above our utilities and strip every view's spacing again (review of
// AT-8, 2026-12-10). This is Tailwind v4's own order, so a Tailwind host's layers line up unchanged.
const LAYER_ORDER = '@layer properties;@layer theme,base,components,utilities;';
css = LAYER_ORDER + css;
writeFileSync(out, css);
console.log(
  `styles.css: ${css.length} bytes, ${rewritten.size} tokens read as --lgx-* (${[...rewritten].sort().join(' ')})`,
);
