# LigaX GenUI

**Let an AI answer with screens people can use, not only text.** Tables, charts, calculators with
sliders, comparisons, checklists, step-by-step workflows and your own components stream into the
reply and work on the spot.

[![npm: @ligaxai/genui](https://img.shields.io/npm/v/@ligaxai/genui?label=%40ligaxai%2Fgenui)](https://www.npmjs.com/package/@ligaxai/genui)
[![npm: @ligaxai/genui-react](https://img.shields.io/npm/v/@ligaxai/genui-react?label=%40ligaxai%2Fgenui-react)](https://www.npmjs.com/package/@ligaxai/genui-react)
[![CI](https://github.com/ligaxai/ligaxai-genui/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ligaxai/ligaxai-genui/actions/workflows/ci.yml)
[![Licence: Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/loan-calculator-dark.png">
  <img alt="A loan repayment calculator drawn inside an AI answer: two sliders for the amount and the term, the monthly payment and the total interest, and two buttons" src="docs/images/loan-calculator.png" width="640">
</picture>

_The person asked for a loan calculator. The model wrote eight short lines; this library drew them.
Dragging a slider recalculates in the browser, with no new AI call. "Explain these numbers" sends
the values back to the agent as the next question._

It is two npm packages: `@ligaxai/genui`, which works in any JavaScript runtime, and
`@ligaxai/genui-react`, which draws views in React and Next.js. It was built for LigaX, an AI agent
platform, but **LigaX is optional**: any model or agent works.

## Why use it

- **Answers people can act on.** Comparing options, trying a what-if, checking a policy or
  confirming a form is faster on a screen than in a paragraph.
- **Safe by design.** The model never runs code. It can only use components you allow, every prop is
  checked before anything draws, and only the actions you declare can fire.
- **Your components, your look.** Register your own React components next to the 32 built-in ones.
  The model learns when to use them; your app draws them in its own style.
- **Any model, any agent.** It works with LigaX agents, any OpenAI-compatible model (vLLM, Ollama,
  OpenRouter, gateways), AG-UI agents such as Google ADK, and the Vercel AI SDK. It follows the open
  [A2UI](https://a2ui.org) (views) and [AG-UI](https://docs.ag-ui.com) (agent events) standards.
- **Built for streaming.** Views appear as the answer arrives, keep what the person changed across
  reloads (with a store), and work on phones, in dark mode and with a keyboard.

## How it works

```mermaid
flowchart LR
  P([Person]) -->|asks| App[Your app]
  App -->|your server route| M[Agent or model]
  M -->|an answer with a short view description| App
  App -->|checked against your catalogue| V[The view, drawn]
  V -->|slider moved: recalculated in the browser| V
  V -->|button pressed: the next question| App
```

1. The model writes its answer as normal text, plus a few lines that describe a screen.
2. The library checks those lines against a **catalogue**, the list of components your app allows,
   and drops anything unknown or unsafe.
3. Your React app draws the screen, using the LigaX components or your own.
4. When the person moves a slider or picks an option, formulas recalculate on the spot. When they
   press a button, the library sends the values to the agent as the next turn.

## The packages

| Package                                                                      | Use it for                                                                                                      |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [`@ligaxai/genui`](https://www.npmjs.com/package/@ligaxai/genui)             | The core, with no framework: reading and checking views, catalogues, formulas, server helpers, stream adapters. |
| [`@ligaxai/genui-react`](https://www.npmjs.com/package/@ligaxai/genui-react) | Drawing views in React and Next.js: `GenUiMessage`, `GenUiProvider`, the built-in components and their styles.  |

Requirements: React 18 or later, zod 4, Node 22 or later on the server. `@ligaxai/genui-react` is
ESM only.

## Quick start

Pick where your AI answers come from. Each guide takes about ten minutes, end to end.

| Your answers come from                                          | Start here                                                                  |
| --------------------------------------------------------------- | --------------------------------------------------------------------------- |
| A **LigaX** agent                                               | [Quick start with LigaX](docs/guides/quickstart-ligax.md)                   |
| Your **own model** (OpenAI-compatible: vLLM, Ollama, a gateway) | [Your own model](docs/guides/any-model.md#your-own-model-openai-compatible) |
| An **AG-UI** agent (for example Google ADK)                     | [An AG-UI agent](docs/guides/any-model.md#an-ag-ui-agent)                   |
| The **Vercel AI SDK**                                           | [The Vercel AI SDK](docs/guides/any-model.md#the-vercel-ai-sdk)             |
| Any **A2UI** source                                             | [A2UI surfaces](docs/guides/any-model.md#a2ui-surfaces-from-anywhere)       |

Or let the setup command write the files for you, in a Next.js or React app:

```bash
npx @ligaxai/genui init
```

It asks where your answers come from, then writes a server route, a chat component and the names of
the environment variables it needs. It never writes a secret value.

### The shortest path, with LigaX

**1. Install**

```bash
npm install @ligaxai/genui @ligaxai/genui-react zod
```

**2. Add three names to `.env.local`.** The values come from LigaX: a secret key from **Organisation
settings → Developers**, and the id of an API profile from your agent's **API & Integrations** tab,
with **Interactive answers in your app** switched on.

```bash
LIGAX_BASE_URL=
LIGAX_API_KEY=
LIGAX_PROFILE_ID=
```

**3. Add one server route** at `app/api/chat/route.ts`. It holds the key, so the key never reaches
the browser. **Replace `currentUserId` with your sign-in check before you try it:** until you do,
every request is refused with 401.

```ts
import { askEventForModel, parseAskEvent } from '@ligaxai/genui';

// Your signed-in user's id, from your session or auth library.
// Until you replace it, every request is refused with 401 "Sign in first.".
async function currentUserId(request: Request): Promise<string | null> {
  return null; // for example: (await auth())?.user?.id ?? null
}

// A browser post from another website carries an Origin header that is not yours.
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false; // for example "Origin: null" from a sandboxed frame
  }
}

export async function POST(request: Request) {
  // 1. Refuse a post from another website.
  if (!sameOrigin(request))
    return Response.json({ error: 'Cross-site request refused.' }, { status: 403 });

  // 2. Answer only your signed-in users.
  const userId = await currentUserId(request);
  if (!userId) return Response.json({ error: 'Sign in first.' }, { status: 401 });

  const baseUrl = process.env.LIGAX_BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl || !process.env.LIGAX_API_KEY || !process.env.LIGAX_PROFILE_ID)
    return Response.json({ error: 'The server is missing its LigaX settings.' }, { status: 503 });

  // 3. Read the question, and any button press from a view.
  const body = await request.json().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 8000)
    return Response.json({ error: 'Send a message of up to 8,000 characters.' }, { status: 400 });
  let input = message;
  if (body.ask !== undefined) {
    const checked = parseAskEvent(body.ask);
    if ('error' in checked) return Response.json({ error: checked.error }, { status: 400 });
    input = `${askEventForModel(checked.event)}\n\n${message}`;
  }

  // 4. Start a streamed run of your agent.
  const upstream = await fetch(`${baseUrl}/api/public/v1/runs`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.LIGAX_API_KEY}`,
      'content-type': 'application/json',
      accept: 'text/event-stream',
    },
    body: JSON.stringify({
      profile_id: process.env.LIGAX_PROFILE_ID,
      input,
      mode: 'stream',
      end_user: { id: userId },
      ...(typeof body.conversationId === 'string' ? { conversation_id: body.conversationId } : {}),
      ui: { mode: 'auto' },
    }),
  });
  if (!upstream.ok || !upstream.body) {
    const failure = await upstream.json().catch(() => null);
    return Response.json(
      { error: failure?.error?.message ?? `LigaX answered ${upstream.status}.` },
      { status: 502 },
    );
  }

  // 5. Pass the stream through, with the ids the page needs.
  const headers = new Headers({ 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
  for (const name of ['x-run-id', 'x-conversation-id']) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { headers });
}
```

**4. Add one component** at `app/chat.tsx` that sends a question and draws the answer as it streams
in, then render `<Chat />` from `app/page.tsx`:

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

**5. Check the styles.** If your app has a global CSS reset outside a cascade layer (Next.js's
default `globals.css` does), wrap it in `@layer base { … }`. Otherwise it removes the spacing from
every view. [Why, and how](docs/guides/styling.md#if-views-lose-their-spacing).

Run your app and press **Ask**. The [full LigaX guide](docs/guides/quickstart-ligax.md) adds a text
box, [a whole conversation](docs/guides/quickstart-ligax.md#a-whole-conversation) and saved view
state, and explains each line.

## What a view looks like to the model

The model writes a fenced `ligax-ui` block of JSON lines inside its normal answer. This is the whole
description behind the calculator at the top of this page:

```ligax-ui
{"v":1,"id":"loan","title":"Loan repayment","state":{"amount":25000,"rate":7,"months":36}}
{"derive":{"monthly":"pmt(rate / 1200, months, amount)","interest":"monthly * months - amount"}}
{"id":"root","t":"stack","c":["inputs","figures","acts"]}
{"id":"inputs","t":"grid","cols":2,"c":["amount","months"]}
{"id":"amount","t":"slider","bind":"amount","label":"Loan amount","min":5000,"max":100000,"step":1000,"fmt":"usd"}
{"id":"months","t":"slider","bind":"months","label":"Term","min":12,"max":72,"step":6,"fmt":"months"}
{"id":"figures","t":"stats","items":[{"label":"Monthly payment","value":"=monthly","fmt":"usd"},{"label":"Total interest","value":"=interest","fmt":"usd"}]}
{"id":"acts","t":"actions","items":[{"label":"Explain these numbers","do":"ask","include":["amount","months","monthly"],"variant":"primary"},{"label":"Reset","do":"reset","variant":"ghost"}]}
```

You rarely write these yourself: the library generates the instructions that teach a model the
format (`genuiInstructions()`), and LigaX adds them for you.
[How views work](docs/guides/how-views-work.md) explains each line in plain words.

## The built-in components

32 components in five groups, all themeable and accessible:

| Group   | Components                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------ |
| Layout  | `stack`, `grid`, `card`, `section`, `tabs`, `collapsible`, `divider`                             |
| Content | `md`, `heading`, `callout`, `badge`, `kv`, `stat`, `stats`, `progress`                           |
| Data    | `table`, `chart` (10 kinds), `timeline`, `steps`, `checklist`, `compare`, `flow`                 |
| Inputs  | `slider`, `number`, `text`, `select`, `segmented`, `toggle`, `checkbox`, `date`, `presets`       |
| Actions | `actions`: ask the agent, set or reset values, undo, run a workflow, copy, open a link, and more |

<table>
  <tr>
    <td><img alt="A dashboard view with two headline figures, a line chart and a table" src="docs/images/dashboard.png" width="380"></td>
    <td><img alt="A loan affordability calculator with four sliders, figures, a limit bar and a policy check" src="docs/images/policy-calculator.png" width="380"></td>
  </tr>
  <tr>
    <td><img alt="Two plans compared side by side, one marked Recommended" src="docs/images/comparison.png" width="380"></td>
    <td>Every prop of every component, with its allowed values, is in the
    <a href="docs/CATALOG.md">component reference</a>.</td>
  </tr>
</table>

## Your own components

Teach the model your components, and draw them your way:

```ts
import { LIGAX_CATALOG, defineCatalog } from '@ligaxai/genui';
import { z } from 'zod';

export const catalog = defineCatalog({
  id: 'example.com:shop/v1',
  extends: LIGAX_CATALOG,
  components: {
    ProductCard: {
      description: 'One product with its price. Use one per product to show or compare them.',
      props: z.object({ name: z.string(), price: z.number(), sku: z.string() }),
      actions: { addToCart: 'Add this product to the cart.' },
    },
  },
});
```

```tsx
<GenUiProvider catalog={catalog} components={{ ProductCard }}>
  …
</GenUiProvider>
```

Props are checked before your component draws, and only declared actions can fire.
[The full guide](docs/guides/your-components.md) covers sending the catalogue to the model, reusing
components you already have, and handling actions in your app.

More: [approvals, schedules and more](docs/guides/extras.md) (opt-in components, chart zones and
themes, table rows) and [live surfaces](docs/guides/live-surfaces.md) (views that follow your data).

## Documentation

| Guide                                                     | What it covers                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Quick start with LigaX](docs/guides/quickstart-ligax.md) | From an empty Next.js app to a working chat with interactive answers.    |
| [Any model or agent](docs/guides/any-model.md)            | Your own model, AG-UI agents, the Vercel AI SDK and A2UI surfaces.       |
| [Your own components](docs/guides/your-components.md)     | Catalogues, props, actions, and reusing the components you already have. |
| [How views work](docs/guides/how-views-work.md)           | What the model writes: values, formulas, formats, actions and limits.    |
| [Keeping what people change](docs/guides/saving-state.md) | Saving slider values, tabs and choices so a reload shows the same view.  |
| [Styling and theming](docs/guides/styling.md)             | Colours, dark mode, fonts, CSS resets and your own look.                 |
| [Going to production](docs/guides/production.md)          | The checklist: keys, sign-in, links, limits and monitoring.              |
| [API reference](docs/API.md)                              | Every export of both packages.                                           |
| [Troubleshooting](docs/TROUBLESHOOTING.md)                | Common problems and how to fix them.                                     |

For the details behind the design: the [format specification](docs/SPEC.md), the
[component reference](docs/CATALOG.md), the [threat model](docs/THREAT-MODEL.md) and the
[design decisions](docs/DECISIONS.md).

**For coding AIs:** `@ligaxai/genui-react` ships `AGENTS.md` and `llms.txt`, a guide a coding
assistant can follow from one prompt, such as "add LigaX interactive answers to my app".

## Security

- **The model never runs code.** Formulas use a small built-in language, never `eval`.
- **Only what your catalogue allows is drawn**, with checked props, and only declared actions fire.
- **Markdown is safe**: no raw HTML, links are https only, and link buttons ask before they open.
  Image components load only from hosts you allow; images in markdown text are never loaded.
- **Keys stay on your server.** Every guide calls LigaX from your server route, and `ligaxViewState`
  refuses to send a secret key (`lgx_sk_…`) from a browser.

Read [SECURITY.md](SECURITY.md) to report a vulnerability, and the
[threat model](docs/THREAT-MODEL.md) for the full analysis.

## Status and versions

Version 0.x: the API may change between minor versions until 1.0, and each change is listed in the
package changelogs. Every release is published from GitHub Actions with a signed
[provenance](https://docs.npmjs.com/generating-provenance-statements) statement, which you can check
with `npm audit signatures`. Angular support is planned on the same core.

## Contributing

Issues are welcome from everyone. Pull requests are open to collaborators; see
[CONTRIBUTING.md](CONTRIBUTING.md). To work on the code:

```bash
pnpm install
pnpm check   # build, typecheck, format, tests and package checks: the same gate CI runs
```

You need Node 24.12 or later (see `.nvmrc`) and pnpm 10.

## Licence

[Apache License 2.0](LICENSE). Third-party files kept for tests and examples keep their own
licences; see [NOTICE](NOTICE).
