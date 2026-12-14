# Example: Vercel AI SDK

An AI SDK backend drawing LigaX views, with no LigaX code on the wire.

- `server/handler.ts`: `streamText` with `genuiInstructions()` in the system prompt, returned as
  `toUIMessageStreamResponse()` — the SDK's own stream format.
- `src/App.tsx`: `fromAiSdk(response)` reads that stream; `GenUiMessage` draws the answer.

```sh
AI_MODEL=openai/gpt-5 AI_GATEWAY_API_KEY=... pnpm dev   # a real model through the AI Gateway
pnpm dev                                                # the recorded answer
pnpm test                                               # e2e
```

**About the recording.** `recorded/answer.md` is a **written** answer (the view is LigaX's worked
"Comparison" pattern). It stands in for the model only: `server/recorded-model.ts` feeds it through
the AI SDK's own test model, so `streamText` and the UI message stream are the real SDK. Swap in any
AI SDK model in `handleChat` to see it with yours.
