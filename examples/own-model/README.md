# Example: your own model

Any OpenAI-compatible model (vLLM, Ollama, LM Studio, OpenRouter, a gateway) drawing LigaX views.

- `server/handler.ts` puts `genuiInstructions()` in the system prompt, reads the model's stream with
  `fromModelStream`, and sends it on as AG-UI events with `createUiStream` (each view also as an
  A2UI surface).
- `src/App.tsx` reads it with `fromAgUi` and draws it with `GenUiMessage`.

```sh
MODEL_BASE_URL=http://localhost:11434/v1 MODEL_NAME=llama3.1 pnpm dev   # your model
pnpm dev                                                                 # the recording
pnpm test                                                                # e2e on the recording (AT-5 c)
```

**About the recording.** `recorded/openai-chat.sse` is **constructed, not captured**: it is an
answer written in the exact `chat.completion.chunk` wire format (the view is LigaX's own worked
"Calculator with policy checks" pattern), cut into 12-character deltas. Capture a real one from your
model with `node scripts/record.mjs "your question"` (same env names); the test then runs on it.
