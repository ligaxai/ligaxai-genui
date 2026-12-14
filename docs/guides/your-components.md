# Your own components

The 32 built-in components cover tables, charts, inputs and layout. Your app has things only it
knows how to show: a product, an order, a patient record, a loan application. Register those
components and the model learns when to use them. Your app draws them with its own look.

It takes three steps:

1. **Describe** each component in a catalogue: its name, what it is for, its props and its actions.
2. **Draw** it: give the provider the React component for each name.
3. **Teach** the model: send the catalogue with the run (LigaX) or put it in the instructions (your
   own model).

## 1. Describe your components

```ts
// lib/catalog.ts
import { LIGAX_CATALOG, defineCatalog } from '@ligaxai/genui';
import { z } from 'zod';

const components = {
  OrderCard: {
    description:
      'One customer order with its status and total. Use one per order when the person asks about their orders.',
    props: z.object({
      orderId: z.string().regex(/^ORD-\d{6}$/),
      status: z.enum(['pending', 'shipped', 'delivered', 'cancelled']),
      total: z.number().nonnegative(),
      items: z.number().int().min(1).max(500),
    }),
    actions: {
      track: 'Open the tracking page for this order.',
      reorder: 'Ask the assistant to place the same order again.',
    },
  },
};

/** Only your components: what you send to LigaX with a run. */
export const shopComponents = defineCatalog({ id: 'example.com:shop/v1', components });

/** Your components on top of the built-in ones: what the page draws with, and what your own model learns. */
export const catalog = defineCatalog({
  id: 'example.com:shop/v1',
  extends: LIGAX_CATALOG,
  components,
});
```

Why two? LigaX already knows the 32 built-in components and accepts at most 16 KB of yours. The
built-in set alone is larger than that, so a catalogue that `extends: LIGAX_CATALOG` is refused if
you send it. The page, on the other hand, needs both your components and the built-in ones. The
`genui init --wrap` command writes the same pair for you.

The fields:

| Field         | Meaning                                                                                                           |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| `id`          | A stable, namespaced id. Use a domain you own: `yourdomain.com:name/v1`.                                          |
| `extends`     | Start from another catalogue. `LIGAX_CATALOG` keeps all the built-in components available to the page.            |
| `description` | One or two sentences the model reads: what the component shows and **when** to use it.                            |
| `props`       | A zod object, a JSON Schema object, or any [Standard Schema](https://standardschema.dev). Checked before drawing. |
| `actions`     | Name → meaning. Only these actions can fire.                                                                      |
| `children`    | `true` if it holds other components (the model lists them in `c`).                                                |
| `input`       | `true` if it reads and writes one value, like an input (the model binds it with `bind`).                          |
| `aliases`     | Other names a model might use for it.                                                                             |

At the catalogue level, `instructions` adds guidance for the model about all your components, and
`title` names the catalogue.

### Write props the model gets right

The model only sees your descriptions and your prop rules, so make them precise:

- **Use enums for fixed values.** `z.enum(['low', 'medium', 'high'])` tells the model the exact
  words. A plain `z.string()` invites guesses like "Band B".
- **Bound numbers and strings.** `min`, `max` and `max(…)` lengths catch nonsense early.
- **Check ids with a pattern** when they become links or lookups: `z.string().regex(/^ORD-\d{6}$/)`.
- **Say when to use it** in the description, not only what it is.

A prop that fails its rule never reaches your component: the view shows a small "could not be shown"
note in its place, and the rest of the answer draws normally.

## 2. Draw them

A component receives `GenUiComponentProps`: the checked props, and functions to act.

```tsx
// components/order-card-view.tsx
'use client';
import type { GenUiComponentProps } from '@ligaxai/genui-react';

type OrderCardProps = {
  orderId: string;
  status: 'pending' | 'shipped' | 'delivered' | 'cancelled';
  total: number;
  items: number;
};

export function OrderCardView({ props, sendAction }: GenUiComponentProps<OrderCardProps>) {
  return (
    <article className="order-card">
      <h3>{props.orderId}</h3>
      <p>
        {props.items} items · ${props.total.toFixed(2)} · {props.status}
      </p>
      <button onClick={() => sendAction('track', { orderId: props.orderId })}>Track</button>
      <button onClick={() => sendAction('reorder', { orderId: props.orderId })}>Order again</button>
    </article>
  );
}
```

Then give the catalogue and the components to the provider:

```tsx
<GenUiProvider catalog={catalog} components={{ OrderCard: OrderCardView }} onAsk={…}>
  <GenUiMessage text={text} streaming={!done} />
</GenUiProvider>
```

Everything a component receives:

| Prop         | Meaning                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------- |
| `props`      | The props the model wrote, checked, with every formula and `{{template}}` already worked out. |
| `sendAction` | `sendAction(name, context?)`: fire one of the declared actions. Others are dropped.           |
| `value`      | The bound value, for an `input: true` component.                                              |
| `setValue`   | Change the bound value. Formulas that read it recalculate, and it is saved with the view.     |
| `children`   | The drawn children, for a `children: true` component.                                         |
| `streaming`  | `true` while the view is still arriving.                                                      |
| `id`, `type` | The component's id in the view and its catalogue name.                                        |

Your components are drawn **headless**: the library adds no styles, so they look exactly like the
rest of your app.

### Reuse components you already have

Do not restyle a component to fit. Wrap the one you have:

```tsx
import { OrderCard } from '@/components/order-card'; // your existing component

const OrderCardView = ({ props }: GenUiComponentProps<OrderCardProps>) => <OrderCard {...props} />;
```

`npx @ligaxai/genui init --wrap components/order-card.tsx` drafts the catalogue entry from the
component's props type. Read the draft and tighten its rules before you use it.

## 3. Handle actions

When a component calls `sendAction`, the library checks the name against the catalogue. Then:

- If your provider has `onAction` and it returns `true`, **your app handled it**. Use this for
  things the app does itself, like opening a page.
- Otherwise the action **goes to the agent** as the next turn, through `onAsk`, with its meaning and
  context.

```tsx
<GenUiProvider
  catalog={catalog}
  components={{ OrderCard: OrderCardView }}
  onAction={(action) => {
    if (action.name === 'track') {
      router.push(`/orders/${action.context.orderId}/tracking`);
      return true; // handled here; the agent is not asked
    }
    return false; // "reorder" goes to the agent
  }}
  onAsk={(event, message) => void ask(message, event)}
>
```

`action` carries `name`, `meaning` (from your catalogue), `component`, `sourceId`, `surfaceId` and
`context`. Treat `context` as input from the page: check it before you use it, as you would any form
field.

## 4. Teach the model

### With LigaX

Send **only your components** with each run, in the `ui` option of your server route. LigaX adds its
own built-in components itself:

```ts
import { a2uiCatalog } from '@ligaxai/genui';
import { shopComponents } from '@/lib/catalog';

// in the body of POST /api/public/v1/runs:
ui: { mode: 'auto', inline_catalog: a2uiCatalog(shopComponents) },
```

Give the full `catalog` (with `extends`) to `GenUiProvider`, so the page can draw both kinds.

- The API profile's **Interactive answers in your app** switch must be on. With it off, a run that
  sends a catalogue is refused (`ui_not_enabled`) rather than dropping your components silently.
- Up to 16 KB once serialised. Sending `a2uiCatalog(catalog)` with `extends: LIGAX_CATALOG` goes
  over it and is refused (`ui_inline_catalog_invalid`). LigaX treats it as untrusted data: it strips
  it to plain text and keeps it apart from the agent's own instructions.
- On a shared name, the LigaX components win, so a catalogue cannot replace a built-in component.

### With your own model

Pass the catalogue to the instructions:

```ts
import { genuiInstructions } from '@ligaxai/genui/server';

const system = `You are a shop assistant.\n\n${genuiInstructions({ catalogs: [catalog] })}`;
```

Because the catalogue `extends: LIGAX_CATALOG`, the model learns the built-in components and yours.

## Combining catalogues

`combineCatalogs(id, [a, b])` merges catalogues into one; on a shared name, the later one wins. Use
it when components come from several places, such as a shared design system plus one product's own.

## Checklist

- [ ] Each description says when to use the component.
- [ ] Fixed values are enums; numbers and strings have bounds; ids have patterns.
- [ ] Only the actions you mean to allow are declared.
- [ ] `onAction` checks `context` before acting on it.
- [ ] The provider gets the full catalogue; with LigaX, the run gets only your components
      (`a2uiCatalog(shopComponents)`); with your own model, `genuiInstructions` gets the full one.

A real-world case: a lending app registers `ApplicationCard` and `DocumentCheck`, and its assistant
shows applications as the app's own cards next to built-in calculators. For more examples, see
[`define-catalog.test.ts`](../../packages/genui/tests/define-catalog.test.ts).
