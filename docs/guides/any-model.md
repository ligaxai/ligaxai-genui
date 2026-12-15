# Any model or agent

LigaX is not required. Views work with any model that can follow instructions, and with agents that
speak the open AG-UI or A2UI standards. This guide covers each source.

| Your answers come from                                                        | Server side                                                | Browser side   |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------- |
| [Your own model](#your-own-model-openai-compatible) (vLLM, Ollama, a gateway) | `genuiInstructions` + `fromModelStream` + `createUiStream` | `fromAgUi`     |
| [The Vercel AI SDK](#the-vercel-ai-sdk)                                       | `genuiInstructions` in `streamText`                        | `fromAiSdk`    |
| [An AG-UI agent](#an-ag-ui-agent) (for example Google ADK)                    | Your agent, unchanged                                      | `fromAgUi`     |
| [A2UI surfaces](#a2ui-surfaces-from-anywhere)                                 | Anything that produces A2UI v1.0                           | `GenUiMessage` |
| [A LigaX agent](quickstart-ligax.md)                                          | The LigaX public API                                       | `fromLigaxRun` |

Whatever the source, the browser side ends the same way: an adapter turns the stream into text,
`useGenUiStream` holds it in state, and `GenUiMessage` draws it.

Install the packages first:

```bash
npm install @ligaxai/genui @ligaxai/genui-react zod
```

## Your own model (OpenAI-compatible)

Any server that speaks the OpenAI chat completions format works: vLLM, Ollama, LM Studio,
OpenRouter, LiteLLM and most AI gateways.

Two things make it draw views:

1. **Teach the model the format.** `genuiInstructions()` returns the text to add to your system
   prompt: the components it may use, how to write a view, and worked examples. It is generated from
   the catalogue, so it always matches what your app can draw.
2. **Send the answer on as events.** `createUiStream` turns the model's text into AG-UI events, and
   adds each view as an A2UI surface too, so any AG-UI client can show it.

### Settings

Add three names to `.env.local`. The base URL is the address that ends in `/v1`, the part before
`/chat/completions`:

```bash
MODEL_BASE_URL=http://localhost:11434/v1   # for example, Ollama on your machine
MODEL_API_KEY=                             # leave empty for a local model with no key
MODEL_NAME=llama3.1                        # the model name your server expects
```

### The server route

```ts
// app/api/chat/route.ts
import { LIGAX_CATALOG } from '@ligaxai/genui';
import { fromModelStream } from '@ligaxai/genui/adapters';
import { createUiStream, genuiInstructions, toSseStream } from '@ligaxai/genui/server';

const SYSTEM_PROMPT = `You are a helpful assistant.

${genuiInstructions({ catalogs: [LIGAX_CATALOG] })}`;

export async function POST(request: Request) {
  // Check origin and sign-in here, exactly as in the LigaX route
  // (quickstart-ligax.md, step 4): this route spends your model budget.
  const body = await request.json().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 8000)
    return Response.json({ error: 'Send a message of up to 8,000 characters.' }, { status: 400 });

  const baseUrl = process.env.MODEL_BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl || !process.env.MODEL_NAME)
    return Response.json({ error: 'The server is missing its model settings.' }, { status: 503 });

  const upstream = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(process.env.MODEL_API_KEY
        ? { authorization: `Bearer ${process.env.MODEL_API_KEY}` }
        : {}),
    },
    body: JSON.stringify({
      model: process.env.MODEL_NAME,
      stream: true,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: message },
      ],
    }),
  });
  if (!upstream.ok || !upstream.body)
    return Response.json({ error: `The model answered ${upstream.status}.` }, { status: 502 });

  return new Response(toSseStream(createUiStream(fromModelStream(upstream))), {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
  });
}
```

`fromModelStream` reads both common stream shapes: OpenAI-style `choices[0].delta.content` and
Anthropic-style text deltas.

### The page

```tsx
'use client';
import * as React from 'react';
import { fromAgUi } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';
import '@ligaxai/genui-react/styles.css';

export function Chat() {
  const [source, setSource] = React.useState<ReturnType<typeof fromAgUi> | null>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  const { text, done, error } = useGenUiStream(source);

  const ask = async (message: string) => {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    // An error answer is JSON, not a stream: show it rather than an empty answer.
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setFailure(body?.error ?? `Something went wrong (${response.status}).`);
      return;
    }
    setFailure(null);
    setSource(fromAgUi(response));
  };

  return (
    <GenUiProvider onAsk={(_event, message) => void ask(message)} busy={!done}>
      <button
        disabled={!done}
        onClick={() => void ask('Compare a 36 and a 60 month loan of $20,000')}
      >
        Ask
      </button>
      <GenUiMessage text={text} streaming={!done} />
      {(failure ?? error?.message) && <p role="alert">{failure ?? error?.message}</p>}
    </GenUiProvider>
  );
}
```

### Conversations and button presses

- **History.** This route sends one message. For a conversation, keep the earlier turns (your
  database or the page's state) and send them in `messages`, as you would with any chat model. Store
  the finished answer text; it already contains the views. On the page, keep one stream and one
  provider per answer, as in [A whole conversation](quickstart-ligax.md#a-whole-conversation) (swap
  `fromLigaxRun` for `fromAgUi`, and use your own id per answer).
- **Button presses.** When someone presses a button that asks the agent, `onAsk` gets an `event`
  with the values they set. Send it to your route, check it with `parseAskEvent`, and put
  `askEventForModel(event)` before the message, exactly as in the
  [LigaX route](quickstart-ligax.md#step-4-write-the-server-route). Never trust text the browser
  wrote about a click.
- **Plain text instead?** If you do not need AG-UI events, you can skip `createUiStream`: return the
  model's text stream and read it in the page with `fromModelStream`, or with `fromText` for a plain
  text stream.

### Which models work well

Views need a model that follows formatting instructions closely. Current frontier and mid-size
models do this well. Small local models may write broken lines; the library drops a broken line and
draws the rest, so the answer still reads correctly. Test with your model and your questions.

Working example: [`examples/own-model`](../../examples/own-model).

## The Vercel AI SDK

Add the instructions to `streamText` and return the SDK's own stream. Nothing else changes on the
server. The model id below goes through the Vercel AI Gateway, which needs `AI_GATEWAY_API_KEY` in
your server environment; with a provider package instead (for example `@ai-sdk/openai`), pass its
model and set that provider's key:

```ts
// app/api/chat/route.ts
import { streamText } from 'ai';
import { LIGAX_CATALOG } from '@ligaxai/genui';
import { genuiInstructions } from '@ligaxai/genui/server';

const SYSTEM_PROMPT = `You are a helpful assistant.\n\n${genuiInstructions({ catalogs: [LIGAX_CATALOG] })}`;

export async function POST(request: Request) {
  // Check origin and sign-in here, exactly as in the LigaX route (quickstart-ligax.md, step 4).
  const body = await request.json().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 8000)
    return Response.json({ error: 'Send a message of up to 8,000 characters.' }, { status: 400 });
  return streamText({
    model: 'openai/gpt-5',
    system: SYSTEM_PROMPT,
    prompt: message,
  }).toUIMessageStreamResponse();
}
```

In the page, read the response with `fromAiSdk` instead of `fromAgUi`:

```tsx
import { fromAiSdk } from '@ligaxai/genui/adapters';
// …
setSource(fromAiSdk(await fetch('/api/chat', { method: 'POST', body })));
```

Any AI SDK model works: a provider package, or a gateway id such as `'openai/gpt-5'`.

Working example: [`examples/ai-sdk`](../../examples/ai-sdk).

## An AG-UI agent

[AG-UI](https://docs.ag-ui.com) is an open protocol for an agent talking to an app during a run.
Agents built with Google ADK and other frameworks speak it. If your agent sends A2UI surfaces (AG-UI
`ACTIVITY_SNAPSHOT` events with `activityType: "a2ui-surface"`), they draw here with no change to
the agent.

```tsx
import { fromAgUi } from '@ligaxai/genui/adapters';
// …
setSource(fromAgUi(await fetch('/api/agent', { method: 'POST', body })));
```

`fromAgUi` accepts a `Response`, a byte stream, an async iterable of events, or an observable such
as `new HttpAgent({ url }).run(input)` from the AG-UI client. It places each surface in the reply
and replaces it in place when the agent updates it.

**Sending a button press back.** An A2UI agent expects actions in a particular shape.
`agUiActionInput(event, message)` builds it:

```tsx
import { agUiActionInput } from '@ligaxai/genui/adapters';

<GenUiProvider onAsk={(event, message) => runAgent(agUiActionInput(event, message))}>
  …
</GenUiProvider>;
```

It returns `{ forwardedProps: { a2uiAction: { userAction } } }`, ready for the next run's input.

Working example, with a real recorded Google ADK run:
[`examples/agui-agent`](../../examples/agui-agent).

## A2UI surfaces from anywhere

[A2UI](https://a2ui.org) v1.0 is an open format for describing a screen. Any A2UI surface draws
here. Put the messages, one JSON object per line, in an `a2ui` fenced block in the reply text:

````md
Here is your flight:

```a2ui
{"createSurface": { … }}
{"updateComponents": { … }}
```
````

`GenUiMessage` draws it with the basic A2UI catalogue mapped onto the LigaX components. To work with
A2UI messages directly, `A2uiSurfaceProcessor` (in `@ligaxai/genui`) applies them and `GenUiSurface`
(in `@ligaxai/genui-react`) draws the result.

It works the other way too: `compileToA2ui(definition)` turns any LigaX view into A2UI messages, so
you can send views to other A2UI clients.

Working example, with three of the A2UI specification's own examples:
[`examples/a2ui-example`](../../examples/a2ui-example).

## Your own components, with any source

Pass your catalogue to the instructions, so the model learns your components:

```ts
genuiInstructions({ catalogs: [catalog] }); // a catalogue made with defineCatalog
```

and to the provider in the page. See [Your own components](your-components.md).
