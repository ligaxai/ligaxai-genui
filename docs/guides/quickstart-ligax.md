# Quick start with LigaX

By the end of this guide, your Next.js app has a chat in which a LigaX agent answers with
interactive views: tables, charts, calculators and buttons that work on the spot. It takes about ten
minutes.

Not using LigaX? Read [Any model or agent](any-model.md) instead. The drawing side is the same.

## What you need

- A **Next.js app** (App Router) or another React app with a server you control. Node 22 or later.
- A **LigaX workspace** where you can manage keys, and an **agent** to answer.
- A way to **sign your users in**. The route you write spends your workspace's credit and can run
  your agent's tools, so it must only answer your own signed-in users.

## How the pieces fit

```mermaid
sequenceDiagram
  participant B as Browser (your page)
  participant S as Your server route
  participant L as LigaX
  B->>S: POST /api/chat { message }
  S->>S: Check sign-in and origin
  S->>L: POST /api/public/v1/runs (secret key, ui option)
  L-->>S: Event stream: text and views
  S-->>B: The same stream
  B->>B: GenUiMessage draws text and views as they arrive
```

The browser never sees your secret key. It talks only to your route, and your route talks to LigaX.

## Step 1: Set up LigaX

1. **Create a secret key.** In LigaX, open **Organisation settings → Developers** and create a key.
   It starts with `lgx_sk_`. Copy it now; it is shown once.
2. **Create an API profile for your agent.** Open the agent, go to its **API & Integrations** tab
   and add a profile. In the profile, switch on **Interactive answers in your app**, then save. Copy
   the profile's id (it starts with `prf_`).
3. **Note your LigaX address**, the one you sign in at, for example `https://your-ligax.example`.

> Without **Interactive answers in your app**, the agent answers in plain text. That is safe, but it
> is the most common reason for "I see no views". See [Troubleshooting](../TROUBLESHOOTING.md).

## Step 2: Install the packages

```bash
npm install @ligaxai/genui @ligaxai/genui-react zod
```

(Or `pnpm add …` or `yarn add …`.) `@ligaxai/genui` is the core; `@ligaxai/genui-react` draws views
in React. `zod` checks props.

## Step 3: Add the environment variables

Add the three names to `.env.local`, and fill in the values from step 1:

```bash
LIGAX_BASE_URL=        # your LigaX address, for example https://your-ligax.example
LIGAX_API_KEY=         # the lgx_sk_… key
LIGAX_PROFILE_ID=      # the prf_… profile id
```

Never put the key in a `NEXT_PUBLIC_` variable or in client code. Add the same three names, with no
values, to `.env.example` so your team knows what to set.

## Step 4: Write the server route

Create `app/api/chat/route.ts`:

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

What each part does:

| Part                            | Why it is there                                                                                                                                                                                                                                                       |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Origin check                    | Another website cannot make your users' browsers post to your route.                                                                                                                                                                                                  |
| Settings check                  | A missing variable gives a clear error instead of a request to `undefined/api/…`.                                                                                                                                                                                     |
| `currentUserId`                 | Only your signed-in users can spend your credit. **Replace the placeholder** with your auth check before you deploy.                                                                                                                                                  |
| `parseAskEvent`                 | When someone presses a button in a view, the browser sends the values they set. The server checks them and writes the text the agent reads (`askEventForModel`), so a button press reaches the agent as quoted, size-limited values, never as free-form instructions. |
| `end_user: { id }`              | LigaX keeps each user's conversations and saved views apart.                                                                                                                                                                                                          |
| `ui: { mode: 'auto' }`          | Ask for views. `auto` follows the profile's switch; see [the `ui` option](#the-ui-option).                                                                                                                                                                            |
| `x-run-id`, `x-conversation-id` | The page uses the conversation id to continue a conversation, and the run id to save what the person changed.                                                                                                                                                         |

## Step 5: Write the chat component

Create `app/chat.tsx`:

```tsx
'use client';
import * as React from 'react';
import { fromLigaxRun } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';
import '@ligaxai/genui-react/styles.css';

export function Chat() {
  const [draft, setDraft] = React.useState('');
  const [source, setSource] = React.useState<AsyncIterable<string> | null>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [sending, setSending] = React.useState(false);
  const conversationId = React.useRef<string | undefined>(undefined);
  const { text, done, error } = useGenUiStream(source);
  const busy = sending || !done;

  const ask = async (message: string, event?: unknown) => {
    setSending(true);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message, ask: event, conversationId: conversationId.current }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setFailure(body?.error ?? `Something went wrong (${response.status}).`);
        return;
      }
      setFailure(null);
      conversationId.current = response.headers.get('x-conversation-id') ?? conversationId.current;
      setSource(fromLigaxRun(response));
    } catch {
      setFailure('Could not reach the server.');
    } finally {
      setSending(false);
    }
  };

  return (
    <GenUiProvider onAsk={(event, message) => void ask(message, event)} busy={busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
          setDraft('');
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Your question"
        />
        <button type="submit" disabled={busy || !draft.trim()}>
          Ask
        </button>
      </form>
      <GenUiMessage text={text} streaming={!done} />
      {(failure ?? error?.message) && <p role="alert">{failure ?? error?.message}</p>}
    </GenUiProvider>
  );
}
```

Then show it on a page, for example in `app/page.tsx`:

```tsx
import { Chat } from './chat';

export default function Page() {
  return <Chat />;
}
```

How it works:

- `fromLigaxRun(response)` reads LigaX's event stream and yields the answer's text as it grows.
- `useGenUiStream(source)` turns that into React state: `text` so far, `done`, and `error`. Give it
  a **new** source for each question. This component shows only the latest answer; to keep every
  answer on screen, see [A whole conversation](#a-whole-conversation).
- `GenUiMessage` draws the text as markdown and every view in it. `streaming` tells it more is
  coming, so a half-arrived view shows as loading.
- `GenUiProvider` connects views to your app. `onAsk` runs when someone presses a button that asks
  the agent; `busy` disables those buttons while a question is being sent or an answer is arriving.

## Step 6: Fix the CSS reset, if you have one

The styles sit in a CSS cascade layer, so your own styles can override them. One side effect: a CSS
rule **outside** any layer always wins over a layered one. Next.js's default `globals.css` has such
a reset (`* { padding: 0; margin: 0 }`), and it strips the spacing from every view.

Wrap your reset in a layer:

```css
@layer base {
  * {
    box-sizing: border-box;
    padding: 0;
    margin: 0;
  }
}
```

More in [Styling and theming](styling.md).

## Step 7: Try it

Start your app (`npm run dev`), sign in, and ask:

> Make a repayment calculator for a $25,000 loan at 7% a year, with a slider for the term from 12 to
> 72 months.

You should see the answer stream in, then a calculator. Drag the term slider: the figures change
straight away, with no new request. Press a button that asks the agent, and a new answer streams in.

Plain questions still get plain answers. The agent draws a view only when one helps.

## A whole conversation

The component in step 5 shows one answer at a time. A real chat keeps every question and answer on
screen. Three rules make that work:

- **One stream per answer.** A stream can be read only once, so each answer owns its source and
  keeps its text for as long as it stays on screen. Give each answer a stable React `key`.
- **One provider per answer, keyed by its run.** `messageId` keeps each answer's saved values apart
  (see [Keeping what people change](saving-state.md)). The run id comes from the `x-run-id` header.
- **One question at a time.** Every answer's buttons are disabled while the newest one is arriving.

Replace `app/chat.tsx` with:

```tsx
'use client';
import * as React from 'react';
import { fromLigaxRun } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';
import '@ligaxai/genui-react/styles.css';

type Turn = { id: string; question: string; source: AsyncIterable<string> };
type Ask = (message: string, event?: unknown) => void;

export function Chat() {
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [draft, setDraft] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);
  const conversationId = React.useRef<string | undefined>(undefined);
  const settle = React.useCallback(() => setBusy(false), []);

  const ask: Ask = async (message, event) => {
    setBusy(true);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message, ask: event, conversationId: conversationId.current }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setFailure(body?.error ?? `Something went wrong (${response.status}).`);
        setBusy(false);
        return;
      }
      setFailure(null);
      conversationId.current = response.headers.get('x-conversation-id') ?? conversationId.current;
      const id = response.headers.get('x-run-id') ?? crypto.randomUUID();
      // The newest answer calls `settle` when it has finished arriving.
      setTurns((all) => [...all, { id, question: message, source: fromLigaxRun(response) }]);
    } catch {
      setFailure('Could not reach the server.');
      setBusy(false);
    }
  };

  return (
    <div>
      {turns.map((turn) => (
        <Answer key={turn.id} turn={turn} busy={busy} ask={ask} onDone={settle} />
      ))}
      {failure && <p role="alert">{failure}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
          setDraft('');
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Your question"
        />
        <button type="submit" disabled={busy || !draft.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}

function Answer(props: { turn: Turn; busy: boolean; ask: Ask; onDone: () => void }) {
  const { text, done, error } = useGenUiStream(props.turn.source);
  const { onDone } = props;
  React.useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);

  return (
    <article>
      <p>
        <strong>You:</strong> {props.turn.question}
      </p>
      <GenUiProvider
        messageId={props.turn.id}
        busy={props.busy}
        onAsk={(event, message) => void props.ask(message, event)}
      >
        <GenUiMessage text={text} streaming={!done} />
      </GenUiProvider>
      {error && <p role="alert">{error.message}</p>}
    </article>
  );
}
```

A button pressed in an older answer still continues the same conversation: the route sends the same
`conversation_id`, so the agent continues from the earlier turns.

This keeps the conversation only while the page is open. To show it again after a reload, store each
question with its finished `text` and run id in your own database, then draw stored answers with
`<GenUiMessage text={storedText} />` and no stream. Add [saved state](saving-state.md) so the views
also keep what the person changed.

## Next steps

- **Keep what people change**, so a reload shows the same slider values:
  [Keeping what people change](saving-state.md).
- **Add your own components**, so the agent can show your products, orders or records:
  [Your own components](your-components.md).
- **Match your brand**: [Styling and theming](styling.md).
- **Before you go live**: [Going to production](production.md).

## Reference

### The `ui` option

The `ui` object on a run decides whether the agent may draw views:

| Field            | Meaning                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`           | `auto` (default): follow the profile's **Interactive answers in your app** switch. `on`: insist (refused if the switch is off). `off`: no views.  |
| `catalogs`       | 1–4 catalogue ids the agent may use. Default: every catalogue available to the run.                                                               |
| `inline_catalog` | Only your own components, as `a2uiCatalog(yourComponents)` (no `extends`). Up to 16 KB. See [Your own components](your-components.md#with-ligax). |

Errors you may see:

| Error                       | Status | Cause                                                                                       |
| --------------------------- | ------ | ------------------------------------------------------------------------------------------- |
| `ui_not_enabled`            | 422    | The profile's switch is off, and the run used `mode: "on"`, `catalogs` or `inline_catalog`. |
| `ui_catalog_unknown`        | 400    | A `catalogs` id is neither LigaX's nor your inline catalogue's.                             |
| `ui_inline_catalog_invalid` | 400    | The inline catalogue is over 16 KB, not an object, or has no usable components.             |
| `ui_too_large`              | 422    | Only with `mode: "on"`: the drawing instructions did not fit beside the agent's own.        |

LigaX builds the drawing instructions on its server and never returns them, so your app never ships
the prompt.

### A working example

[`examples/ligax-api`](../../examples/ligax-api) is this guide as a runnable app, with a real
recorded LigaX answer so it works without a key, and end-to-end tests.
