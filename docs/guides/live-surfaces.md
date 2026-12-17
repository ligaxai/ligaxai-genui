# Live surfaces: views that follow your data

A view on screen can change **without a new agent run**: a machine tile that follows its sensor, a
queue that fills as work arrives. Your server sends ordinary A2UI messages over Server-Sent Events,
and `useLiveSurface` applies them to the surface already drawn.

## In the browser

```tsx
'use client';
import { GenUiSurface, useLiveSurface } from '@ligaxai/genui-react';

export function MachineTile({ snapshot }: { snapshot: unknown[] }) {
  // `snapshot`: the server's `compileToA2ui(view)`, so the tile draws at once (and on the server).
  const live = useLiveSurface('press-1', {
    initial: snapshot,
    source: '/api/live?surface=press-1',
  });
  return live.definition ? <GenUiSurface definition={live.definition} /> : null;
}
```

- `apply(messages)` takes messages from anywhere else (a WebSocket, a fetch, a test).
- `onMessage` sees each message as it is applied, for a log.
- **What the person changed stays theirs.** A pushed value replaces the surface's state, and a value
  the person set on screen (an override) still wins, so a slider they moved does not jump back.
- Pushed values must be scalars or lists of scalars (that is what view state holds). To change a
  list of rows, send `updateComponents` with the component's new props.

## On the server (a Next.js route handler)

```ts
import { encodeLive, liveValue } from '@ligaxai/genui/server';

export async function GET(request: Request) {
  const surface = new URL(request.url).searchParams.get('surface') ?? '';
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      // Your own source of changes: a database notification, a message bus, a timer.
      const stop = onReading(surface, (rms: number) =>
        controller.enqueue(encoder.encode(encodeLive(liveValue(surface, '/rms', rms)))),
      );
      request.signal.addEventListener('abort', () => {
        stop();
        controller.close();
      });
    },
  });
  return new Response(stream, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
  });
}
```

- `liveValue(surfaceId, path, value)` is one `updateDataModel` (`/rms`, or `/` for the whole model);
  `liveComponents(surfaceId, components)` is one `updateComponents`.
- `encodeLive(message, id?)` writes one SSE event named `a2ui`; the id lets a browser resume.
- Check who is asking before you stream: a live stream is a read like any other.
- Behind a proxy, turn off response buffering for this route, or the events arrive in batches.
