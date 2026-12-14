/**
 * Server-Sent Events, both ways. Small on purpose: every stream this library reads or writes (AG-UI,
 * the LigaX public API, OpenAI, Anthropic, the AI SDK) is SSE, and none needs more than this.
 */

export interface SseMessage {
  event?: string;
  data: string;
  id?: string;
}

/** One SSE message (`data: …` lines, a blank line after). Multi-line data is split as the spec says. */
export function encodeSse(data: unknown, options: { event?: string; id?: string } = {}): string {
  const text = typeof data === 'string' ? data : JSON.stringify(data);
  return [
    ...(options.event ? [`event: ${options.event}`] : []),
    ...(options.id ? [`id: ${options.id}`] : []),
    ...text.split('\n').map((line) => `data: ${line}`),
    '',
    '',
  ].join('\n');
}

/** Text chunks from a fetch `Response`, a byte or text `ReadableStream`, or an async iterable. */
export async function* textChunks(
  source: Response | ReadableStream<Uint8Array | string> | AsyncIterable<string | Uint8Array>,
): AsyncIterable<string> {
  const stream =
    typeof Response !== 'undefined' && source instanceof Response ? source.body : source;
  if (!stream) return;
  const decoder = new TextDecoder();
  if (typeof (stream as ReadableStream).getReader === 'function') {
    const reader = (stream as ReadableStream<Uint8Array | string>).getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        yield typeof value === 'string' ? value : decoder.decode(value, { stream: true });
      }
    } finally {
      reader.releaseLock();
    }
  } else {
    for await (const piece of stream as AsyncIterable<string | Uint8Array>)
      yield typeof piece === 'string' ? piece : decoder.decode(piece, { stream: true });
  }
  const tail = decoder.decode();
  if (tail) yield tail;
}

/** SSE messages from text chunks. Comments (`: keep-alive`) and empty messages are skipped. */
export async function* parseSse(chunks: AsyncIterable<string>): AsyncIterable<SseMessage> {
  let buffer = '';
  for await (const chunk of chunks) {
    buffer += chunk.replace(/\r\n?/g, '\n');
    let end: number;
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const message = parseBlock(block);
      if (message) yield message;
    }
  }
  const last = parseBlock(buffer);
  if (last) yield last;
}

function parseBlock(block: string): SseMessage | null {
  const data: string[] = [];
  let event: string | undefined;
  let id: string | undefined;
  for (const line of block.split('\n')) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
    if (field === 'data') data.push(value);
    else if (field === 'event') event = value;
    else if (field === 'id') id = value;
  }
  if (!data.length) return null;
  return { data: data.join('\n'), ...(event ? { event } : {}), ...(id ? { id } : {}) };
}
