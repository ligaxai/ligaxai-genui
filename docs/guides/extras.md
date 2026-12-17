# Approvals, schedules and more: the extra components

Some views need more than the LigaX catalogue: an approval inbox, a schedule board, a
cause-and-effect diagram. The **extra catalogue** (`EXTRA_CATALOG`) holds them:

| Type       | What it shows                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------------- |
| `approval` | A decision waiting for a named approver: amount, evidence, and Approve / Return with a reason       |
| `gantt`    | Rows (lines, cells, people) against time: bars, milestones, an at-risk style, before/after compare  |
| `heatmap`  | A grid of values coloured by size (assets by week, people by shift)                                 |
| `fishbone` | A cause-and-effect diagram: categories, causes marked likely / possible / ruled out, evidence links |
| `avatar`   | A person: name, role, certificates as badges, a photo from an allowed host (initials otherwise)     |
| `photo`    | A picture with a caption, from an allowed host                                                      |

Every prop is listed in [CATALOG-EXTRA.md](../CATALOG-EXTRA.md).

## Why they are opt-in

Every turn pays for the LigaX catalogue's guidance. These components matter a lot to some screens
and not at all to most chats, so the renderer always **draws** them, but a model **learns** only the
ones you name for that run. A technician's screen that never shows a schedule never pays for
`gantt`.

## Teach a model the ones you need

Add them to your own catalogue with `extrasFor`:

```ts
import {
  LIGAX_CATALOG,
  combineCatalogs,
  createCatalog,
  extrasFor,
  a2uiCatalog,
} from '@ligaxai/genui';

// What this screen's views may use: LigaX's components plus two extras.
export const plannerCatalog = combineCatalogs('acme.com:planner/v1', [
  LIGAX_CATALOG,
  createCatalog('acme.com:planner-extras/v1', extrasFor(['approval', 'gantt'])),
]);
```

- **In the browser**, give the same catalogue to `<GenUiProvider catalog={plannerCatalog}>` so views
  are checked against it.
- **Over the LigaX API**, send the extras as your inline catalogue, so the model learns them today
  whatever library version the platform runs:

  ```ts
  const inline = a2uiCatalog(
    createCatalog('acme.com:planner-extras/v1', extrasFor(['approval', 'gantt'])),
  );
  // POST /api/public/v1/runs { …, ui: { mode: 'on', inline_catalog: inline } }
  ```

  Each extra carries one-line rules for its props, which is what an inline catalogue keeps, so a
  model can write a `gantt` from that text alone. All six together are about 6 KB of the 16 KB
  limit.

## Approvals: the card asks, your server decides

The `approval` card never writes anything. Approve and Return call your host's `onApproval`, and
your server records the decision. Resolve with who decided and when; the card shows it at once.

```tsx
<GenUiProvider
  catalog={plannerCatalog}
  onApproval={async ({ ref, decision, reason }) => {
    const res = await fetch(`/api/approvals/${ref}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision, reason }),
    });
    if (!res.ok) throw new Error((await res.json()).message ?? 'Not saved');
    return res.json(); // { status: 'approved' | 'returned', by, at }
  }}
>
```

- Make the endpoint idempotent per `ref`: two tabs, or a retry after a dropped reply, can send the
  same decision twice.
- Throw to keep the card pending with your message (an approver over their limit, say).
- `canAct: false` shows the card read-only, naming the approver, for someone who may not decide.
- Keyboard: Return opens a reason box that takes focus; Escape cancels; Ctrl/⌘+Enter sends.
- An agent's own approval request (LigaX `interrupt.raised`) becomes the same card with
  `approvalFromInterrupt(payload)`; answer the interrupt from your server when the person decides.

## Charts: zones, limits and events

Any axis chart takes `bands` (tinted zones on the value axis), `lines` (dashed thresholds, `y`
across or `x` down) and `marks` (pinned events). They are drawn behind or above the data, never as
extra series, and the chart's accessible name lists their labels. `waterfall` builds a running total
from steps: the first value is the start, each next number a change, and `null` draws the total
there.

### Theme the charts with CSS

Chart colours are read from tokens at draw time, so restyling is plain CSS:

```css
[data-lgx-ui] {
  --lgx-chart-1: #2e6bff;
  --lgx-chart-2: #0e9f8e;
  --lgx-chart-tone-danger: #e0242f; /* bands, lines and marks with tone "danger" */
  --lgx-chart-text: #334155;
  --lgx-chart-grid: #e3e8f2;
}
.dark [data-lgx-ui] {
  --lgx-chart-1: #6e9bff;
}
```

Tokens: `--lgx-chart-1` … `--lgx-chart-8`, `--lgx-chart-text`, `--lgx-chart-grid` and
`--lgx-chart-tone-{neutral,info,success,warning,danger,brand}`. Anything unset falls back to the
built-in colours.

## Tables: pick rows and act on a row

`rowKey` names the column that identifies a row (default: the first). `select: "one" | "many"` adds
a radio or checkbox per row and writes the picked keys to `bind`. `rowActions` puts up to three
buttons on every row; an `ask` sends that row's values (as `row_<column>`) and names the row in the
message, by key, even after the person sorted or filtered the table.
