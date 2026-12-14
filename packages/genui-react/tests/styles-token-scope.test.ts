/**
 * The built stylesheet declares nothing an app might use itself. It once set `--background` and
 * `--ring` on every `[data-slot]` element (shadcn/ui puts `data-slot` on its components, so an app's
 * own buttons were recoloured), and `--shadow-*`, `--ease-*`, `--container-*` and `--color-*` on
 * `:root` outside any layer, which beat a Tailwind app's own theme (docs review, 2026-12-14).
 * `pnpm check` builds before it tests, so `dist/` is the shipped file.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const built = join(__dirname, '..', 'dist', 'styles.css');

/** Every custom-property declaration with its enclosing selector and cascade layer. */
function declarations(css: string): { name: string; selector: string; layer: string | null }[] {
  const out: { name: string; selector: string; layer: string | null }[] = [];
  const stack: string[] = [];
  for (const m of css.matchAll(/([^{};]+)\{|\}|(--[\w-]+)\s*:/g)) {
    if (m[1] !== undefined) stack.push(m[1].trim());
    else if (m[0] === '}') stack.pop();
    else
      out.push({
        name: m[2]!,
        selector: stack.at(-1) ?? '',
        layer: stack.find((s) => s.startsWith('@layer')) ?? null,
      });
  }
  return out;
}

/** Selectors that only match the renderer's own elements, never an app's. */
const OWN_ELEMENTS = /\[data-kpi-card\]|\.home-composer/;

describe.runIf(existsSync(built))('dist/styles.css token scope', () => {
  const css = existsSync(built) ? readFileSync(built, 'utf8') : '';
  const all = declarations(css);

  test('outside a layer, only --lgx-* (and Tailwind --tw-*) names are declared on shared selectors', () => {
    const leaks = all.filter(
      (d) => d.layer === null && !/^--(lgx|tw)-/.test(d.name) && !OWN_ELEMENTS.test(d.selector),
    );
    expect(leaks.map((d) => `${d.selector} { ${d.name} }`)).toEqual([]);
  });

  test('nothing is declared on [data-slot]', () => {
    expect(all.filter((d) => d.selector.includes('[data-slot]'))).toEqual([]);
  });

  test('every token with an --lgx-* copy is read through that copy', () => {
    const defined = new Set(all.map((d) => d.name).filter((n) => n.startsWith('--lgx-')));
    const unread = [...css.matchAll(/var\((--(?!lgx-|tw-)[\w-]+)(?=[,)])/g)]
      .map((m) => m[1]!)
      .filter((n) => defined.has(`--lgx-${n.slice(2)}`));
    expect([...new Set(unread)]).toEqual([]);
  });

  test('every --lgx-* token read is defined', () => {
    const defined = new Set(all.map((d) => d.name));
    const missing = [...css.matchAll(/var\((--lgx-[\w-]+)/g)]
      .map((m) => m[1]!)
      .filter((n) => !defined.has(n));
    expect([...new Set(missing)]).toEqual([]);
  });
});
