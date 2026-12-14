# Adding interactive answers with @ligaxai/genui (guide for coding agents)

Goal: an app's AI answers can contain interactive views (tables, charts, calculators, steps, the
app's own components) that stream in with the text. Follow these steps in order; keep changes small.

## 1. Install

```bash
pnpm add @ligaxai/genui @ligaxai/genui-react zod   # or npm i / yarn add
```

React 18+ and zod 4. `@ligaxai/genui-react` is ESM only. Import `@ligaxai/genui-react/styles.css`
once. Its rules are in a cascade layer, so a global reset outside any layer (Next.js's default
`globals.css`: `* { padding: 0; margin: 0 }`) beats them and strips every view's spacing: wrap that
reset in `@layer base { ... }`. Never move the package's styles out of their layer instead.

## 2. Pick the source and write ONE server route

Never put a key in client code or in a `NEXT_PUBLIC_` variable. Write env NAMES to `.env.example`;
never write a value.

Every route MUST (it holds a key; an open route lets anyone spend it and run the agent's tools):

1. answer only the app's signed-in user — reuse the app's auth (session, `auth()`, a cookie check);
   return 401 otherwise. **No auth in the app yet?** Say so to the developer; a placeholder that
   returns a fixed id is for local testing only, marked `TODO` — never ship the route open;
2. refuse a cross-site POST:
   `const origin = request.headers.get('origin'); if (origin && new URL(origin).host !== new URL(request.url).host) return new Response('Cross-site request refused', { status: 403 });`
   (behind a proxy that rewrites the host, compare with the app's public host instead);
3. if the body has `ask` (a view's button press), validate it with `parseAskEvent(ask)` from
   `@ligaxai/genui` (400 on `error`) and send the model `askEventForModel(event) + '\n\n' + message`
   — never trust text the browser wrote about a click.

**LigaX** (env `LIGAX_BASE_URL`, `LIGAX_API_KEY`, `LIGAX_PROFILE_ID`). Next.js
`app/api/chat/route.ts`: POST `${LIGAX_BASE_URL}/api/public/v1/runs` with
`Authorization: Bearer ${LIGAX_API_KEY}` and JSON
`{ profile_id, input, mode: 'stream', conversation_id?, end_user: { id: signedInUserId }, ui: { mode: 'auto' } }`
(the end user keeps each person's conversations apart), with `content-type: application/json` and
`accept: text/event-stream`. If `!upstream.ok`, return that status with a short message and log the
reason server-side. Otherwise return `upstream.body` as the response body and pass on the `x-run-id`
and `x-conversation-id` headers. The agent's profile must have "Interactive answers in your app" on.
With it off, a bare `{ mode: 'auto' }` answers in plain text, while `mode: 'on'`, `catalogs` or
`inline_catalog` is refused (`ui_not_enabled`).

**Own OpenAI-compatible model** (env `MODEL_BASE_URL`, `MODEL_API_KEY`, `MODEL_NAME`):

```ts
import { LIGAX_CATALOG } from '@ligaxai/genui';
import { fromModelStream } from '@ligaxai/genui/adapters';
import { createUiStream, genuiInstructions, toSseStream } from '@ligaxai/genui/server';
// system prompt: `${yourPrompt}\n\n${genuiInstructions({ catalogs: [LIGAX_CATALOG] })}`
// POST {MODEL_BASE_URL}/chat/completions with stream: true, then:
return new Response(toSseStream(createUiStream(fromModelStream(upstream))), {
  headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
});
```

**AG-UI agent** (env `AGUI_URL`): forward the request to the agent and return its event stream.

## 3. Draw the answer (client component)

```tsx
'use client';
import * as React from 'react';
import { fromLigaxRun } from '@ligaxai/genui/adapters'; // own model / AG-UI: fromAgUi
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
      <GenUiMessage text={text} streaming={!done} />
      {error && <p role="alert">{error.message}</p>}
    </GenUiProvider>
  );
}
```

- Pass a NEW source per question; `useGenUiStream` reads each source once (safe under StrictMode).
  With no source yet, `done` is `true`, so `busy={!done}` is correct before the first question.
- To continue a conversation, read `x-conversation-id` from the `/api/chat` response and send it as
  `conversationId` on the next question (the route passes it on as `conversation_id`).
- For a chat history, render one `GenUiMessage` per answer; keep the finished text, not the stream.
- `onAsk(event, message)` fires when the person presses a button in a view: send both as a new turn
  (`event` carries the values they set; the server validates and writes it, step 2, rule 3).

## 4. Register the app's own components (when asked)

```ts
import { LIGAX_CATALOG, a2uiCatalog, defineCatalog } from '@ligaxai/genui';
import { z } from 'zod';

const components = {
  ProductCard: {
    description: 'What it shows and when to use it — the model reads this.',
    props: z.object({ name: z.string(), price: z.number(), sku: z.string() }),
    actions: { addToCart: 'Add this product to the cart.' }, // name → meaning; only these fire
  },
};
const id = 'yourdomain.com:app/v1'; // stable, namespaced id
/** Only the app's components: sent to LigaX (it adds its own built-in set). */
export const appComponents = defineCatalog({ id, components });
/** The app's components on top of the built-in ones: for the provider and an own model. */
export const catalog = defineCatalog({ id, extends: LIGAX_CATALOG, components });
```

- Client: `<GenUiProvider catalog={catalog} components={{ ProductCard }}>`. A component gets
  `{ props, sendAction, value, setValue, children, streaming }` (`GenUiComponentProps<P>`); props
  are already validated. Reuse the app's existing component through a small adapter; do not restyle
  it:
  `const ProductCardView = ({ props }: GenUiComponentProps<ProductCardProps>) => <ProductCard {...props} />;`
  then `components={{ ProductCard: ProductCardView }}`.
- Server (LigaX): add `inline_catalog: a2uiCatalog(appComponents)` to `ui` (16 KB max). Never send
  the `extends: LIGAX_CATALOG` one: the built-in set alone is over 16 KB and is refused. Own model:
  pass the catalogue to `genuiInstructions({ catalogs: [catalog] })`.
- Keep schemas small: strings with max lengths, enums for statuses, ids validated with a regex when
  they become links.

## 5. Keep what the person changed (optional)

```ts
import { ligaxViewState, localViewState } from '@ligaxai/genui/adapters';
// LigaX: ligaxViewState({ url: `/api/runs/${runId}/ui_state` }) — your route forwards to
// GET/POST /api/public/v1/runs/{run_id}/ui_state with the key and end_user_id.
// No backend: localViewState(`answer:${runId}`)
```

Load once (`await store.load()`), then
`<GenUiProvider messageId={runId} savedState={(id) => saved[id]} onPersist={(id, v) => void store.save(id, v)}>`.

## Checks before you finish

- The key is only read in server code; `grep -r "NEXT_PUBLIC_.*KEY"` finds nothing new.
- `.env.example` lists the names (if you may not touch env files, tell the developer the names); no
  `.env*` file was given a value.
- The app builds; asking "compare two options in a table" draws a table, and plain questions still
  answer as text.

This file and the package's types are everything needed. The full format spec and component list
(`docs/SPEC.md`, `docs/CATALOG.md`) live in the source repository and are not shipped in the
package.
