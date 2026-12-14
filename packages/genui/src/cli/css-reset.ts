/**
 * Finds a global stylesheet's **unlayered** reset of `padding` or `margin` on every element.
 *
 * `@ligaxai/genui-react/styles.css` keeps its spacing in `@layer utilities`, so the host's own cascade
 * layers can still override it. The catch is CSS's layer rule: a declaration outside any layer beats
 * every layered one, whatever its specificity. `create-next-app`'s default `globals.css` opens with
 * `* { box-sizing: border-box; padding: 0; margin: 0; }`, unlayered, so on a fresh app every card lost
 * its inner spacing (AT-8, 2026-12-10). Shipping the stylesheet unlayered instead would let it override
 * a Tailwind host's own utilities, so the fix is the host's one line: put that reset in `@layer base`
 * (the package states the order `theme, base, components, utilities` first, so `base` ranks below its
 * utilities whichever file loads first). `init` never edits a file it did not write, so it reports the
 * rule and the fix; it does not rewrite.
 *
 * A heuristic, not a CSS parser: quoted strings are not tokenised, so a `}` or a comment marker inside
 * `content: "…"` can hide a rule. It only decides whether to print a note.
 */

/** A selector that matches every element: `*`, `*:where(…)`, `:where(*)`, `html *`. */
const EVERY_ELEMENT = /^(?:html\s+)?(?:\*(?::where\(.*\))?|:where\(\s*\*\s*\))$/i;
/** `padding`/`margin` and their side and logical longhands, or a property wipe with `all`. */
const SPACING =
  /(^|[;{\s])(?:(?:padding|margin)(?:-(?:block|inline|top|right|bottom|left)(?:-(?:start|end))?)?\s*:|all\s*:\s*(?:unset|initial|revert)\b)/i;

/** The selector lists of top-level rules that reset spacing on every element, outside any `@layer`. */
export function unlayeredResets(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ';') {
      start = i + 1; // `@import …;`, `@charset …;`, `@layer a, b;`
    } else if (ch === '{') {
      const prelude = text.slice(start, i).trim();
      const close = matchingBrace(text, i);
      // A top-level at-rule (`@layer`, `@media`, `@supports`, …) is skipped whole: inside `@layer`
      // the reset is already layered, and a reset inside `@media` is rare enough not to guess about.
      if (!prelude.startsWith('@')) {
        // The rule's own declarations only: a nested rule (`& > p { margin: 0 }`) resets something else.
        const own = withoutNestedBlocks(text.slice(i + 1, close));
        const everyElement = selectorList(prelude).some((selector) =>
          EVERY_ELEMENT.test(selector.trim()),
        );
        if (everyElement && SPACING.test(own)) found.push(prelude);
      }
      i = close;
      start = close + 1;
    }
  }
  return found;
}

function matchingBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  return text.length;
}

/** A selector list split on its top-level commas: `*:where(:not(html, iframe))` stays one selector. */
function selectorList(prelude: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < prelude.length; i++) {
    if (prelude[i] === '(') depth++;
    else if (prelude[i] === ')') depth = Math.max(0, depth - 1);
    else if (prelude[i] === ',' && depth === 0) {
      parts.push(prelude.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(prelude.slice(from));
  return parts;
}

function withoutNestedBlocks(body: string): string {
  let out = '';
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '{') {
      i = matchingBrace(body, i);
      out += ';';
    } else out += body[i];
  }
  return out;
}

/** The global stylesheets worth checking, relative to the project root, in the order they are tried. */
export function globalStylesheets(kind: 'next' | 'react', base: string, appDir?: string): string[] {
  return kind === 'next' && appDir
    ? [`${appDir}/globals.css`, `${base}styles/globals.css`]
    : [`${base}index.css`, `${base}App.css`, `${base}styles/globals.css`];
}
