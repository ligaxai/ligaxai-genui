# LigaX GenUI

Let an AI agent answer with **real, interactive screens**, not just text: cards, tables, charts,
calculators, steps and buttons, drawn by your app from a short description the model writes.

> **Status: early (0.x).** Published on npm as `@ligaxai/genui` and `@ligaxai/genui-react` under
> Apache-2.0. The API may change between minor versions until 1.0; see [STATUS](docs/STATUS.md) and
> [SECURITY.md](SECURITY.md).

## The idea in one minute

1. The agent writes a small description of a screen in its answer ("a table of these 5 loans, with
   an Approve button on each").
2. This library checks it against a **catalogue**, the list of components your app allows, and drops
   anything unknown or unsafe.
3. Your React app draws it, with the LigaX components or **your own**.
4. When the person changes a value, the screen recalculates on the spot. When they press a button,
   the library sends it back to the agent as the next turn.

It follows two open standards, so it works with more than LigaX:

- **A2UI** (v1.0) is the format for describing a screen. Any A2UI surface draws here, and every view
  we draw can be sent on as A2UI.
- **AG-UI** is how an agent and an app talk while a run is in progress.

## When to use it, and when not

Use it when an answer is easier to **use** than to read: comparing options, a what-if calculator, a
checklist, a decision with its reasons, a form to confirm.

You do not need it for plain questions and answers. Text is faster to write and read; the model only
draws a view when it helps, and a reply without one renders as normal markdown.

## The packages

| Package                | What it is                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `@ligaxai/genui`       | The core, no framework: reads, checks and runs a screen description; catalogues; A2UI; server helpers and stream adapters.   |
| `@ligaxai/genui-react` | The React and Next.js renderer: `GenUiMessage`, `GenUiProvider`, the LigaX components and their styles. ESM only, React 18+. |

Angular is coming, on the same core.

## Start in three minutes (Next.js and LigaX)

You need a LigaX workspace secret key (Settings → Developers) and a published API profile for your
agent with **Interactive answers in your app** ticked (the agent's API tab).

```bash
pnpm add @ligaxai/genui @ligaxai/genui-react zod
```

Put the names in `.env.local` (the values come from LigaX; the key never goes to the browser):

```bash
LIGAX_BASE_URL=
LIGAX_API_KEY=
LIGAX_PROFILE_ID=
```

**One server route**, `app/api/chat/route.ts`. It holds the key, so it answers only your signed-in
users, runs each one as their own end user, and writes a view's button press for the agent itself:

```ts
import { askEventForModel, parseAskEvent } from '@ligaxai/genui';

// Your signed-in user, from your session or auth library. Never leave this route open: it spends
// your workspace's credit and runs the agent with its tools.
async function currentUserId(request: Request): Promise<string | null> {
  return null; // e.g. (await auth())?.user?.id ?? null
}

export async function POST(request: Request) {
  // A browser post from another site is refused: its Origin names another host.
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host)
    return new Response('Cross-site request refused', { status: 403 });
  const userId = await currentUserId(request);
  if (!userId) return new Response('Sign in first', { status: 401 });
  const { message, conversationId, ask } = await request.json();
  // A button pressed in a view: checked here, and the values the person set written for the agent.
  const checked = ask === undefined ? null : parseAskEvent(ask);
  if (checked && 'error' in checked) return new Response('Bad view event', { status: 400 });
  const input = checked ? `${askEventForModel(checked.event)}\n\n${message}` : message;

  const upstream = await fetch(`${process.env.LIGAX_BASE_URL}/api/public/v1/runs`, {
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
      conversation_id: conversationId ?? undefined,
      ui: { mode: 'auto' },
    }),
  });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'content-type': upstream.headers.get('content-type') ?? 'text/event-stream',
      'x-conversation-id': upstream.headers.get('x-conversation-id') ?? '',
    },
  });
}
```

**One component** that streams the answer in, views and all:

```tsx
'use client';
import * as React from 'react';
import { fromLigaxRun } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';
import '@ligaxai/genui-react/styles.css';

export function Chat() {
  const [source, setSource] = React.useState<AsyncIterable<string> | null>(null);
  const { text, done, error } = useGenUiStream(source);
  const ask = async (message: string, event?: unknown) => {
    const body = JSON.stringify({ message, ask: event });
    setSource(fromLigaxRun(await fetch('/api/chat', { method: 'POST', body })));
  };
  return (
    <GenUiProvider onAsk={(event, message) => void ask(message, event)} busy={!done}>
      <button onClick={() => void ask('Compare a 36 and a 60 month loan of $20,000')}>Ask</button>
      <GenUiMessage text={text} streaming={!done} />
      {error && <p role="alert">{error.message}</p>}
    </GenUiProvider>
  );
}
```

**One line of CSS, if your app has a global reset.** The styles sit in a cascade layer so your own
layers can override them, and CSS lets any rule outside a layer win over every layered one.
Next.js's default `globals.css` resets `padding` and `margin` on `*` outside a layer, which strips
the spacing from every view. Put that reset in a layer (the package declares the order
`theme, base, components, utilities` first, so your `base` stays below its utilities whichever
stylesheet you import first):

```css
@layer base {
  * {
    box-sizing: border-box;
    padding: 0;
    margin: 0;
  }
}
```

That is all. Or let the init command write both files and the env names for you:

```bash
npx @ligaxai/genui init
```

It detects Next.js or React, asks where the answers come from (LigaX, an AG-UI agent or your own
model), and never writes a secret value, only the names. It also points out a global reset like the
one above, and leaves your stylesheet for you to change. Its route refuses every request until you
fill in `currentUserId`, and refuses cross-site posts.

A working copy of this whole path, with a real recorded LigaX answer and its tests, is in
`examples/ligax-api`.

## Your own components

Register your components next to the LigaX ones. The model learns their names, props and what they
are for; your app draws them with its own look.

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
import { GenUiProvider, type GenUiComponentProps } from '@ligaxai/genui-react';

function ProductCard({
  props,
  sendAction,
}: GenUiComponentProps<{ name: string; price: number; sku: string }>) {
  return (
    <div className="card">
      {props.name} · ${props.price}
      <button onClick={() => sendAction('addToCart', { sku: props.sku })}>Add</button>
    </div>
  );
}

<GenUiProvider catalog={catalog} components={{ ProductCard }}>
  …
</GenUiProvider>;
```

- Props are checked before a component draws; a bad prop never reaches your code.
- Only declared actions can fire.
- With LigaX, send the catalogue with the run so the agent knows it:
  `ui: { mode: 'auto', inline_catalog: a2uiCatalog(catalog) }` (`a2uiCatalog` is in
  `@ligaxai/genui`). The LigaX components always win on a shared name. Sending a catalogue needs the
  profile switch on; with it off, LigaX refuses the run (`ui_not_enabled`) rather than drop your
  components silently.
- `init` can draft a catalogue from your existing components' props types ("Wrap your existing
  components?"). Review the draft before using it.

## Your own model or agent

LigaX is not required.

- **Any OpenAI-compatible model** (vLLM, Ollama, OpenRouter, a gateway): put `genuiInstructions()`
  in the system prompt, read the model's stream with `fromModelStream`, and send it on with
  `createUiStream` (AG-UI events, each view also as an A2UI surface). See `examples/own-model`.
- **An AG-UI agent** (for example Google ADK): read its events with `fromAgUi`. See
  `examples/agui-agent`.
- **The Vercel AI SDK**: `fromAiSdk`. See `examples/ai-sdk`.
- **A2UI from anywhere**: `GenUiSurface` draws a parsed A2UI surface. See `examples/a2ui-example`.

## Saving what the person changed

A tab, a filter or a what-if value the person set can be kept, so a reload shows the same view.

- With LigaX: `ligaxViewState({ url })` saves it on the run (through your server route, which
  forwards to `/api/public/v1/runs/{run_id}/ui_state`). Up to 8 views per answer, 16 KB each.
- Without a backend: `localViewState(key)` keeps it in the browser.

Give the store to the provider around one answer:

```tsx
<GenUiProvider messageId={runId} savedState={(id) => saved[id]} onPersist={(id, view) => store.save(id, view)}>
```

## Security in one page

- **The model never runs code.** Formulas use a small built-in language, never `eval`.
- **Only what the catalogue allows is drawn**, with checked props, and only declared actions fire.
- **Markdown is safe**: no raw HTML, no images; links are https only, and only to the sites you list
  when you set `allowedLinkHosts`. A link button asks before it opens.
- **Keys stay on your server.** A LigaX secret key (`lgx_sk_…`) is refused in a browser; the page
  talks to your route, or uses a short-lived client token.
- **A caller's own catalogue is untrusted data**: LigaX caps it at 16 KB, strips it to inert text
  and fences it off from the agent's instructions.

The full threat model is in [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md), the format in
[docs/SPEC.md](docs/SPEC.md) and every component in [docs/CATALOG.md](docs/CATALOG.md).

## For coding AIs

`AGENTS.md` and `llms.txt` ship in `@ligaxai/genui-react`: a short guide a coding AI can follow from
one prompt, such as "add LigaX interactive answers to my app and register my ProductCard".

## Working on this repository

```bash
pnpm install
pnpm check     # build, typecheck, format, tests, package lint: the same gate CI runs
```

You need Node 24.12 or later (see `.nvmrc`) and pnpm 10. Branches and releases are covered in
[CONTRIBUTING.md](CONTRIBUTING.md) and [docs/RELEASE.md](docs/RELEASE.md).

## Licence

[Apache License 2.0](LICENSE). Third-party files kept in this repository for tests and examples keep
their own licences; see [NOTICE](NOTICE).
