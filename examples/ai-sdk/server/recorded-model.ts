/**
 * A stand-in model for running the example without a key: the AI SDK's own test model, answering
 * with `recorded/answer.md` in small text deltas. `streamText` and the UI message stream around it
 * are the real SDK — only the model's words are canned.
 */
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';

export function recordedModel(answer: string, chunkSize = 16): MockLanguageModelV4 {
  const deltas = answer.match(new RegExp(`[\\s\\S]{1,${chunkSize}}`, 'g')) ?? [];
  const tokens = { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 };
  return new MockLanguageModelV4({
    modelId: 'recorded',
    doStream: async () => ({
      stream: simulateReadableStream({
        chunkDelayInMs: 1,
        chunks: [
          { type: 'stream-start' as const, warnings: [] },
          { type: 'text-start' as const, id: 't1' },
          ...deltas.map((delta) => ({ type: 'text-delta' as const, id: 't1', delta })),
          { type: 'text-end' as const, id: 't1' },
          {
            type: 'finish' as const,
            finishReason: { unified: 'stop' as const, raw: 'stop' },
            usage: { inputTokens: tokens, outputTokens: { total: 0, text: 0, reasoning: 0 } },
          },
        ],
      }),
    }),
  });
}
