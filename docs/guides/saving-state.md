# Keeping what people change

A person moves a slider to 48 months, picks a scenario, opens the second tab. Then they reload the
page, or come back tomorrow. Without saving, the view starts again from the model's values. With
saving, it shows exactly what they left.

## What is saved

For each view, two small things:

- **`overrides`**: the values the person changed (`{ "months": 48 }`), not the whole view.
- **`ui`**: view state that is not a value, such as the chosen tab, scenario or workflow step.

The view itself is never saved again: it is already in the answer text. At most 16 KB per view; a
larger state is not saved, and the view still works.

## Choose where to save

| Store                     | Where it keeps the state                    | Use it for                                               |
| ------------------------- | ------------------------------------------- | -------------------------------------------------------- |
| `ligaxViewState({ url })` | On the LigaX run, through your server route | LigaX apps: the state follows the person across devices. |
| `localViewState(key)`     | The browser's `localStorage`                | Demos and prototypes. It never leaves the device.        |
| Your own                  | Anywhere: your database, your API           | Anything else. Implement `load` and `save`.              |

All three have the same shape (`ViewStateStore`):

```ts
interface ViewStateStore {
  load(): Promise<Record<string, SavedView>>; // every saved view of one answer, by view id
  save(surfaceId: string, state: SavedView): Promise<void>; // one view
}
```

## Connect a store to an answer

Wrap each answer in its own provider, load its saved views once, and pass them in:

```tsx
'use client';
import * as React from 'react';
import { ligaxViewState, type SavedView } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider } from '@ligaxai/genui-react';

export function Answer(props: {
  runId: string;
  text: string;
  done: boolean;
  onAsk: (event: unknown, message: string) => void;
}) {
  const { runId, text, done, onAsk } = props;
  const store = React.useMemo(
    () => ligaxViewState({ url: `/api/runs/${runId}/ui_state` }),
    [runId],
  );
  const [saved, setSaved] = React.useState<Record<string, SavedView> | null>(null);

  React.useEffect(() => {
    store.load().then(setSaved, () => setSaved({}));
  }, [store]);

  if (!saved) return null; // a moment, while the saved views load

  return (
    <GenUiProvider
      messageId={runId}
      savedState={(viewId) => saved[viewId]}
      onPersist={(viewId, view) => void store.save(viewId, view).catch(() => {})}
      onAsk={onAsk}
      busy={!done}
    >
      <GenUiMessage text={text} streaming={!done} />
    </GenUiProvider>
  );
}
```

- `messageId` ties the state to one answer, so two answers with a view of the same id keep their own
  values.
- `onPersist` is called after the person changes something, already debounced.
- The run id comes from the `x-run-id` header your chat route passes on (see the
  [LigaX quick start](quickstart-ligax.md#step-4-write-the-server-route)):
  `response.headers.get('x-run-id')`.

For a demo with no backend, swap the store: `localViewState(\`answer:${runId}\`)`.

## The server route for LigaX

LigaX keeps the state on the run, at `/api/public/v1/runs/{run_id}/ui_state`. Your page must not
call it with your secret key, so add a small route that forwards, and that names the signed-in user
as the run's end user:

```ts
// app/api/runs/[runId]/ui_state/route.ts
const LIGAX = process.env.LIGAX_BASE_URL;
const KEY = process.env.LIGAX_API_KEY;

async function currentUserId(request: Request): Promise<string | null> {
  return null; // your sign-in check, as in the chat route
}

type Context = { params: Promise<{ runId: string }> };

export async function GET(request: Request, { params }: Context) {
  const userId = await currentUserId(request);
  if (!userId) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const { runId } = await params;
  const url = `${LIGAX}/api/public/v1/runs/${encodeURIComponent(runId)}/ui_state?end_user_id=${encodeURIComponent(userId)}`;
  const upstream = await fetch(url, { headers: { authorization: `Bearer ${KEY}` } });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'content-type': 'application/json' },
  });
}

export async function POST(request: Request, { params }: Context) {
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host)
    return Response.json({ error: 'Cross-site request refused.' }, { status: 403 });
  const userId = await currentUserId(request);
  if (!userId) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const { runId } = await params;
  const body = await request.json().catch(() => null);
  if (typeof body?.surface_id !== 'string' || typeof body?.state !== 'object')
    return Response.json({ error: 'Send { surface_id, state }.' }, { status: 400 });

  const upstream = await fetch(
    `${LIGAX}/api/public/v1/runs/${encodeURIComponent(runId)}/ui_state`,
    {
      method: 'POST',
      headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      // The end user comes from your session, never from the browser.
      body: JSON.stringify({ surface_id: body.surface_id, state: body.state, end_user_id: userId }),
    },
  );
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'content-type': 'application/json' },
  });
}
```

Because the route names the signed-in user, a person can only read and save the views of their own
answers. LigaX answers `404 run_not_found` for someone else's run, a wrong end user, or a run that
does not exist, so a caller cannot tell them apart.

### LigaX limits

| Limit          | Value        | Error                      |
| -------------- | ------------ | -------------------------- |
| Size of a view | 16 KB        | `ui_state_too_large` (400) |
| Views          | 8 per answer | `ui_state_full` (400)      |

A view already saved can always be overwritten. Two views of one answer save independently, so one
never overwrites the other.

`ligaxViewState` refuses to send a secret key (`lgx_sk_…`) from a browser and throws instead.

## Your own store

Implement `load` and `save` against your own backend:

```ts
import type { ViewStateStore } from '@ligaxai/genui/adapters';

export function myViewState(answerId: string): ViewStateStore {
  return {
    async load() {
      const response = await fetch(`/api/answers/${answerId}/views`);
      return response.ok ? response.json() : {};
    },
    async save(viewId, state) {
      await fetch(`/api/answers/${answerId}/views/${viewId}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(state),
      });
    },
  };
}
```

Check on your server that the person owns the answer before you read or write its views, and cap the
size you accept (16 KB per view is plenty).
