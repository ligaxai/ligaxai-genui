/**
 * The built stylesheet states its cascade-layer order before any layer is used. Without it, layers rank
 * by first appearance, and an app's `@layer base { * { padding: 0 } }` imported after this file would
 * rank above our utilities and strip every view's spacing (AT-8 review, 2026-12-10). `pnpm check`
 * builds before it tests, so `dist/` is the shipped file.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const built = join(__dirname, '..', 'dist', 'styles.css');

describe.runIf(existsSync(built))('dist/styles.css layer order', () => {
  const css = existsSync(built) ? readFileSync(built, 'utf8') : '';

  test('opens with Tailwind v4’s order, base below utilities', () => {
    expect(css.startsWith('@layer properties;@layer theme,base,components,utilities;')).toBe(true);
  });

  test('no layer block comes before the order statement', () => {
    const order = css.indexOf('@layer theme,base,components,utilities;');
    const firstBlock = css.search(/@layer [a-z-]+\{/);
    expect(order).toBeGreaterThanOrEqual(0);
    expect(firstBlock).toBeGreaterThan(order);
  });
});
