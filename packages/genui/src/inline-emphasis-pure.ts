/**
 * Bold, italic and code inside a one-line view text — a callout's body — read as what they mean, not
 * shown as asterisks. Claude Haiku 4.5 wrote "Applicant is **50 points below** the 640 minimum" in a
 * callout, which drew the asterisks (live on dev, 2026-11-16).
 *
 * Deliberately small: emphasis and code only. No links, images or HTML — a view's text comes from a
 * model, and the full markdown renderer is the `md` component's job.
 */

export type InlinePiece = {
  kind: 'text' | 'strong' | 'em' | 'code';
  text: string;
};

// `code` first, then **strong** / __strong__, then *em* / _em_ (an underscore only at a word edge, so
// snake_case_names stay as written). Each needs non-space just inside its markers, as CommonMark does.
const INLINE =
  /`([^`\n]+)`|\*\*(?=\S)([^*\n]+?)(?<=\S)\*\*|(?<![\w_])__(?=\S)([^_\n]+?)(?<=\S)__(?![\w_])|(?<![*\w])\*(?=\S)([^*\n]+?)(?<=\S)\*(?!\*)|(?<![\w_])_(?=\S)([^_\n]+?)(?<=\S)_(?![\w_])/g;

export function inlineEmphasis(text: string): InlinePiece[] {
  if (!/[*_`]/.test(text)) return [{ kind: 'text', text }];
  const pieces: InlinePiece[] = [];
  let from = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > from) pieces.push({ kind: 'text', text: text.slice(from, index) });
    const [, code, strong, strongUnderscore, em, emUnderscore] = match;
    if (code !== undefined) pieces.push({ kind: 'code', text: code });
    else if (strong !== undefined || strongUnderscore !== undefined)
      pieces.push({ kind: 'strong', text: strong ?? strongUnderscore });
    else pieces.push({ kind: 'em', text: em ?? emUnderscore });
    from = index + match[0].length;
  }
  if (from < text.length) pieces.push({ kind: 'text', text: text.slice(from) });
  return pieces;
}
