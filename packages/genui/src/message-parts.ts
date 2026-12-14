/**
 * A model's reply → its markdown and its fenced blocks, as it streams.
 *
 * A view (```ligax-ui), a chart (```ligax-chart), a diagram (```mermaid) or an A2UI message stream
 * (```a2ui, one JSON message per line) is drawn; every other fence stays inside the markdown, so code
 * blocks render as code. A fence still open at the end of the text is a block still arriving
 * (`complete: false`), so a renderer can draw it as it streams.
 */

export const DRAWN_FENCES = ['ligax-ui', 'ligax-chart', 'mermaid', 'a2ui'] as const;
export type DrawnFence = (typeof DRAWN_FENCES)[number];

export type MessagePart =
  | { kind: 'markdown'; text: string }
  | { kind: 'block'; lang: DrawnFence; source: string; complete: boolean; index: number };

const OPEN = /^( {0,3})(`{3,}|~{3,})[ \t]*([\w-]*)[^\n]*$/;

/** Splits `text` into markdown and drawn blocks, in order. Pure; cheap enough to run on every token. */
export function messageParts(text: string): MessagePart[] {
  const parts: MessagePart[] = [];
  const lines = text.split('\n');
  let markdown: string[] = [];
  let index = 0;
  const flush = () => {
    const joined = markdown.join('\n');
    if (joined.trim()) parts.push({ kind: 'markdown', text: joined });
    markdown = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const open = OPEN.exec(line);
    if (!open) {
      markdown.push(line);
      continue;
    }
    const fence = open[2]!;
    const lang = open[3]!.toLowerCase();
    // Find the closing fence: same character, at least as long, nothing after it.
    const close = new RegExp(`^ {0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`);
    let end = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if (close.test(lines[j]!)) {
        end = j;
        break;
      }
    }
    const body = lines.slice(i + 1, end === -1 ? lines.length : end);
    if ((DRAWN_FENCES as readonly string[]).includes(lang)) {
      flush();
      parts.push({
        kind: 'block',
        lang: lang as DrawnFence,
        source: body.join('\n'),
        complete: end !== -1,
        index: index++,
      });
    } else {
      markdown.push(line, ...body);
      if (end !== -1) markdown.push(lines[end]!);
    }
    if (end === -1) break;
    i = end;
  }
  flush();
  return parts;
}
