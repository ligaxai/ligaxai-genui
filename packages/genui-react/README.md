# @ligaxai/genui-react

**Interactive AI answers in React and Next.js.** An agent's reply streams in with tables, charts,
calculators, comparisons and your own components, drawn in place and working on the spot.

<img alt="A loan repayment calculator drawn inside an AI answer, with sliders for the amount and the term, the monthly payment and the total interest" src="https://raw.githubusercontent.com/ligaxai/ligaxai-genui/main/docs/images/loan-calculator.png" width="600">

## Install

```bash
npm install @ligaxai/genui @ligaxai/genui-react zod
```

React 18 or later, zod 4. ESM only. Works with LigaX agents, any OpenAI-compatible model, AG-UI
agents and the Vercel AI SDK.

## Use

```tsx
'use client';
import * as React from 'react';
import { fromLigaxRun } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';
import '@ligaxai/genui-react/styles.css';

export function Chat() {
  const [source, setSource] = React.useState<AsyncIterable<string> | null>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  const { text, done, error } = useGenUiStream(source);

  // Your own server route holds the key and calls the agent.
  const ask = async (message: string, event?: unknown) => {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message, ask: event }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setFailure(body?.error ?? `Something went wrong (${response.status}).`);
      return;
    }
    setFailure(null);
    setSource(fromLigaxRun(response));
  };

  return (
    <GenUiProvider onAsk={(event, message) => void ask(message, event)} busy={!done}>
      <button
        disabled={!done}
        onClick={() => void ask('Make a repayment calculator for a $25,000 loan at 7%')}
      >
        Ask
      </button>
      <GenUiMessage text={text} streaming={!done} />
      {(failure ?? error?.message) && <p role="alert">{failure ?? error?.message}</p>}
    </GenUiProvider>
  );
}
```

- **`GenUiMessage`** draws one answer: its text and every view in it.
- **`useGenUiStream`** reads the stream into state. Give it a new source per question.
- **`GenUiProvider`** connects views to your app: `onAsk` runs when a person presses a button that
  asks the agent.

`/api/chat` is your own server route: it checks the user is signed in, holds the key and calls the
agent. Copy it from
[the quick start, step 4](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/quickstart-ligax.md#step-4-write-the-server-route),
or run `npx @ligaxai/genui init` to write the route and the component for you.

## Your own components

```tsx
<GenUiProvider catalog={catalog} components={{ ProductCard }}>
  …
</GenUiProvider>
```

Describe them with `defineCatalog` from `@ligaxai/genui`; they are drawn with your app's own look.

## Documentation

- [Quick start with LigaX](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/quickstart-ligax.md)
- [Any model or agent](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/any-model.md)
- [Your own components](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/your-components.md)
- [Styling and theming](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/styling.md)
- [API reference](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/API.md)
- [Troubleshooting](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/TROUBLESHOOTING.md)

**For coding AIs:** this package ships `AGENTS.md` and `llms.txt`, a guide a coding assistant can
follow from one prompt.

Apache-2.0 · [GitHub](https://github.com/ligaxai/ligaxai-genui) ·
[Report a security issue](https://github.com/ligaxai/ligaxai-genui/blob/main/SECURITY.md)
