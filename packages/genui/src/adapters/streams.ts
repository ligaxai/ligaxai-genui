/**
 * Model and platform streams → the plain text `GenUiMessage` draws (and `createUiStream` takes). Each adapter reads one wire
 * format and yields only the answer's text; everything else on the wire is ignored.
 */

import { parseSse, textChunks, type SseMessage } from '../server/sse';

type ByteSource =
  Response | ReadableStream<Uint8Array | string> | AsyncIterable<string | Uint8Array>;

/** A plain text stream (a `Response` body, a stream, or the AI SDK's `textStream`), unchanged. */
export function fromText(source: ByteSource): AsyncIterable<string> {
  return textChunks(source);
}

function parseJson(data: string): Record<string, unknown> | null {
  if (data === '[DONE]') return null;
  try {
    const value = JSON.parse(data) as unknown;
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function* messages(source: ByteSource): AsyncIterable<SseMessage> {
  yield* parseSse(textChunks(source));
}

/**
 * Your own model, streamed in either common shape: OpenAI-compatible chat completions
 * (`choices[0].delta.content`, which vLLM, Ollama, LM Studio, OpenRouter and most gateways speak) or
 * Anthropic Messages (`content_block_delta` with a `text_delta`). An error frame ends the stream with
 * the provider's message.
 */
export async function* fromModelStream(source: ByteSource): AsyncIterable<string> {
  for await (const message of messages(source)) {
    const frame = parseJson(message.data);
    if (!frame) continue;
    if (frame.error) {
      const error = frame.error as { message?: unknown };
      throw new Error(
        typeof error.message === 'string' ? error.message : 'The model returned an error.',
      );
    }
    const choices = frame.choices as { delta?: { content?: unknown } }[] | undefined;
    const content = choices?.[0]?.delta?.content;
    if (typeof content === 'string' && content) {
      yield content;
      continue;
    }
    if (frame.type === 'content_block_delta') {
      const delta = frame.delta as { type?: unknown; text?: unknown } | undefined;
      if (delta?.type === 'text_delta' && typeof delta.text === 'string' && delta.text)
        yield delta.text;
    }
  }
}

/**
 * The Vercel AI SDK's UI message stream (`toUIMessageStreamResponse()` /
 * `createUIMessageStreamResponse()`): the text of its `text-delta` parts. For `streamText`'s plain
 * `textStream` or `toTextStreamResponse()`, use `fromText`.
 */
export async function* fromAiSdk(source: ByteSource): AsyncIterable<string> {
  for await (const message of messages(source)) {
    const frame = parseJson(message.data);
    if (!frame) continue;
    if (frame.type === 'text-delta' && typeof frame.delta === 'string' && frame.delta)
      yield frame.delta;
    else if (frame.type === 'error')
      throw new Error(
        typeof frame.errorText === 'string' ? frame.errorText : 'The model stream failed.',
      );
  }
}

export interface LigaxRunEvent {
  type: string;
  payload: Record<string, unknown>;
}

/**
 * A LigaX public API run's event stream (`POST /api/public/v1/runs` with streaming, or
 * `GET …/runs/{id}/events`): the answer's `text.delta` frames. Every frame is also handed to
 * `onEvent` (approvals, sources, artifacts) for an app that shows them. A failed run ends the stream
 * with the platform's wording.
 */
export async function* fromLigaxRun(
  source: ByteSource,
  options: { onEvent?: (event: LigaxRunEvent) => void } = {},
): AsyncIterable<string> {
  for await (const message of messages(source)) {
    const frame = parseJson(message.data);
    if (!frame) continue;
    const type = typeof frame.type === 'string' ? frame.type : (message.event ?? '');
    const payload = (
      frame.payload && typeof frame.payload === 'object' ? frame.payload : {}
    ) as Record<string, unknown>;
    options.onEvent?.({ type, payload });
    if (type === 'text.delta' && typeof payload.text === 'string' && payload.text)
      yield payload.text;
    else if (type === 'run.end' && payload.error && typeof payload.error === 'object') {
      const error = payload.error as { message?: unknown };
      throw new Error(
        typeof error.message === 'string' ? error.message : 'The run could not be completed.',
      );
    }
  }
}
