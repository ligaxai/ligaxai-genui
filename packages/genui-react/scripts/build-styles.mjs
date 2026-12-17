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
// Every utility applies only inside what the library draws. Tailwind emits plain `.flex`,
// `.hidden`, `.grid-cols-2` at the same specificity as an app's own; this file loads after the
// app's CSS, so its copy won over the app's responsive variants — a host's
// `grid-cols-2 md:grid-cols-3 lg:grid-cols-6` stayed two columns on a wide screen, and a
// `hidden md:flex` menu stayed hidden (BankingOS loan desk, 2026-12-17). Each utility's subject is
// now limited to elements inside a `[data-lgx-ui]` root (the message, each view's frame, and every
// popup the library portals to the body). `:where()` adds no specificity, so inside a view nothing
// changes. Tailwind's theme variables (`:root,:host{--spacing:…}`) move onto the same roots, so an
// app's own `@theme` values are not overridden either.
const SCOPE = '[data-lgx-ui]';
const IN_SCOPE = `:where(${SCOPE},${SCOPE} *)`;
const PSEUDO_ELEMENT = /^(?::(?:before|after|first-line|first-letter)|::[\w-]+(?:\([^)]*\))?)$/;
let scoped = 0;
// Top-level split: commas and pseudo-element starts outside (), [] and escapes.
function splitTop(text, at) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\\') i += 1;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (depth === 0 && at(text, i)) {
      parts.push(text.slice(from, i));
      from = i + (text[i] === ',' ? 1 : 0);
    }
  }
  parts.push(text.slice(from));
  return parts;
}
// The subject compound is the end of the selector; a trailing pseudo-element must stay last.
function scopeSelector(selector) {
  const pieces = splitTop(
    selector,
    (t, i) => t[i] === ':' && t[i - 1] !== ':' && t[i - 1] !== '\\',
  );
  let tail = '';
  while (pieces.length > 1 && PSEUDO_ELEMENT.test(':' + pieces.at(-1).replace(/^:/, ''))) {
    const last = pieces.pop();
    tail = last + tail;
  }
  scoped += 1;
  return pieces.join('') + IN_SCOPE + tail;
}
const scopeList = (prelude) =>
  splitTop(prelude, (t, i) => t[i] === ',')
    .map(scopeSelector)
    .join(',');
// Walks the minified sheet block by block, knowing which layer each style rule sits in.
function scopeSheet(text) {
  let out = '';
  const stack = [];
  let i = 0;
  let start = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const close = text.indexOf(ch, i + 1);
      i = close + 1;
      continue;
    }
    if (ch === '{') {
      const prelude = text.slice(start, i);
      const trimmed = prelude.trim();
      const layer = stack.findLast((b) => b.layer)?.layer ?? null;
      let written = prelude;
      let kind = 'at';
      if (trimmed.startsWith('@layer ')) {
        stack.push({ layer: trimmed.slice(7).trim() });
      } else if (trimmed.startsWith('@')) {
        stack.push({});
      } else {
        kind = 'style';
        if (layer === 'utilities') written = scopeList(prelude);
        else if (layer === 'theme' && /^(?::root|:host)(?:,(?::root|:host))*$/.test(trimmed)) {
          written = `:where(${SCOPE})`;
          scoped += 1;
        }
        stack.push({ style: true });
      }
      out += written + '{';
      i += 1;
      start = i;
      // A style rule's body is copied as is (declarations, no nested rules in this output).
      if (kind === 'style') {
        const close = text.indexOf('}', i);
        out += text.slice(i, close + 1);
        stack.pop();
        i = close + 1;
        start = i;
      }
      continue;
    }
    if (ch === '}') {
      out += text.slice(start, i + 1);
      stack.pop();
      i += 1;
      start = i;
      continue;
    }
    if (ch === ';' && stack.length === 0) {
      out += text.slice(start, i + 1);
      i += 1;
      start = i;
      continue;
    }
    i += 1;
  }
  return out + text.slice(start);
}
css = scopeSheet(css);
if (!css.includes(SCOPE)) throw new Error('styles.css: no utility was scoped to [data-lgx-ui]');

// The layer order, stated first. Tailwind drops `styles/index.css`'s own order statement from the
// build, and without one layers rank by first appearance — so an app's `@layer base` reset imported
// *after* this file would rank above our utilities and strip every view's spacing again (review of
// AT-8, 2026-12-10). This is Tailwind v4's own order, so a Tailwind host's layers line up unchanged.
const LAYER_ORDER = '@layer properties;@layer theme,base,components,utilities;';
css = LAYER_ORDER + css;
writeFileSync(out, css);
console.log(
  `styles.css: ${css.length} bytes, ${scoped} rules scoped to ${SCOPE}, ${rewritten.size} tokens read as --lgx-* (${[...rewritten].sort().join(' ')})`,
);
