/**
 * The built stylesheet's utilities apply only inside what the library draws. Tailwind emits plain
 * `.flex`, `.hidden`, `.grid-cols-2`; this file loads after the app's CSS, so those copies beat the
 * app's own responsive variants — a host's `grid-cols-2 md:grid-cols-3 lg:grid-cols-6` stayed two
 * columns on a wide screen (BankingOS loan desk, 2026-12-17). Every utility is now limited to
 * `[data-lgx-ui]` roots, so every element the library puts on the page outside another such root
 * must carry the mark. `pnpm check` builds before it tests, so `dist/` is the shipped file.
 */
import { cleanup, render } from '@testing-library/react';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';
import { afterEach, describe, expect, test } from 'vitest';

import { GenUiMessage, clearSurfaceStores } from '../src/index';

afterEach(() => {
  cleanup();
  clearSurfaceStores();
});

const built = join(__dirname, '..', 'dist', 'styles.css');
const IN_SCOPE = ':where([data-lgx-ui],[data-lgx-ui] *)';

/** Every style rule's selector list, with the cascade layer it sits in. */
function styleRules(css: string): { selector: string; layer: string | null }[] {
  const out: { selector: string; layer: string | null }[] = [];
  const stack: string[] = [];
  for (const m of css.matchAll(/([^{};]+)\{|\}/g)) {
    if (m[1] === undefined) {
      stack.pop();
      continue;
    }
    const prelude = m[1].trim();
    if (!prelude.startsWith('@'))
      out.push({
        selector: prelude,
        layer:
          [...stack]
            .reverse()
            .find((s) => s.startsWith('@layer'))
            ?.slice(7) ?? null,
      });
    stack.push(prelude);
  }
  return out;
}

describe.runIf(existsSync(built))('dist/styles.css utility scope', () => {
  const css = existsSync(built) ? readFileSync(built, 'utf8') : '';
  const rules = styleRules(css);

  test('every selector of every utility is limited to [data-lgx-ui]', () => {
    const utilities = rules.filter((r) => r.layer === 'utilities');
    expect(utilities.length).toBeGreaterThan(300);
    // A comma inside :where()/:is() is not a list separator; count marks against top-level parts.
    const unscoped = utilities.filter((r) => {
      let depth = 0;
      let parts = 1;
      // An escaped character (`\,` `\(` in an arbitrary-value class name) is part of the name.
      for (const ch of r.selector.replaceAll(IN_SCOPE, '').replace(/\\./g, '_')) {
        if (ch === '(') depth += 1;
        else if (ch === ')') depth -= 1;
        else if (ch === ',' && depth === 0) parts += 1;
      }
      return r.selector.split(IN_SCOPE).length - 1 !== parts;
    });
    expect(unscoped.map((r) => r.selector)).toEqual([]);
  });

  test('the utility for a plain class name does not match an app element', () => {
    for (const cls of ['flex', 'hidden', 'grid-cols-2', 'p-4']) {
      expect(css).not.toMatch(new RegExp(`(^|[{},])\\.${cls}\\{`));
      expect(css).toContain(`.${cls}${IN_SCOPE}{`);
    }
  });

  test("Tailwind's theme variables are declared on the library's roots, not on :root", () => {
    const theme = rules.filter((r) => r.layer === 'theme');
    expect(theme.map((r) => r.selector)).toEqual([':where([data-lgx-ui])']);
  });
});

describe('every element the library puts on the page carries [data-lgx-ui]', () => {
  test('the message, and a view inside it', () => {
    const text = [
      'Intro',
      '```ligax-ui',
      JSON.stringify({ v: 1, id: 'v', title: 'A view' }),
      JSON.stringify({ id: 'root', t: 'heading', text: 'Hello' }),
      '```',
    ].join('\n');
    const { container } = render(<GenUiMessage text={text} />);
    expect((container.firstElementChild as HTMLElement).dataset.lgxUi).toBe('');
    expect(container.querySelector('section')?.getAttribute('data-lgx-ui')).toBe('');
  });

  test('the message keeps the mark when the app replaces its classes', () => {
    const { container } = render(<GenUiMessage text="Hi" className="my-answer" />);
    expect((container.firstElementChild as HTMLElement).dataset.lgxUi).toBe('');
  });

  test('every popup positioner (portalled to the body) is marked', () => {
    const dir = join(__dirname, '..', 'src', 'ui');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsx'))) {
      const source = readFileSync(join(dir, file), 'utf8');
      for (const m of source.matchAll(/<\w+Primitive\.Positioner\b[^>]*>/gs)) {
        expect(m[0], `${file}: ${m[0]}`).toContain('data-lgx-ui');
      }
    }
  });
});
