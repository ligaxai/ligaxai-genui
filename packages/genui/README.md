# @ligaxai/genui

**The core of LigaX interactive answers, with no framework.** It reads the views a model writes in
its answer, checks them against a catalogue of allowed components, runs their formulas safely (never
`eval`), and streams them to the browser. Draw them in React with
[`@ligaxai/genui-react`](https://www.npmjs.com/package/@ligaxai/genui-react).

## Install

```bash
npm install @ligaxai/genui zod
```

Node 22 or later on the server; runs on edge runtimes, Bun and Deno too. zod 4.

## Three entry points

| Import                    | Use it for                                                                                                                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ligaxai/genui`          | Catalogues (`LIGAX_CATALOG`, `defineCatalog`, `a2uiCatalog`), checking button presses (`parseAskEvent`, `askEventForModel`), formulas, A2UI.                                                          |
| `@ligaxai/genui/server`   | `genuiInstructions()` for your system prompt; `createUiStream` and `toSseStream` to send an answer as AG-UI events.                                                                                   |
| `@ligaxai/genui/adapters` | Read a stream from LigaX (`fromLigaxRun`), a model (`fromModelStream`), an AG-UI agent (`fromAgUi`) or the Vercel AI SDK (`fromAiSdk`); keep what people change (`ligaxViewState`, `localViewState`). |

## Your own model, in one route

```ts
import { LIGAX_CATALOG } from '@ligaxai/genui';
import { fromModelStream } from '@ligaxai/genui/adapters';
import { createUiStream, genuiInstructions, toSseStream } from '@ligaxai/genui/server';

const system = `You are a helpful assistant.\n\n${genuiInstructions({ catalogs: [LIGAX_CATALOG] })}`;

export async function POST(request: Request) {
  // In a real route, check origin and sign-in first: this route spends your model budget.
  const { message } = await request.json();
  // MODEL_BASE_URL ends in /v1, e.g. http://localhost:11434/v1 for Ollama.
  const upstream = await fetch(`${process.env.MODEL_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${process.env.MODEL_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.MODEL_NAME,
      stream: true,
      messages: [
        { role: 'system', content: system },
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

The full route, with the origin and sign-in checks, input limits and the page that reads it, is in
[Any model or agent](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/any-model.md#your-own-model-openai-compatible).

## Your own components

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

Give this catalogue to `GenUiProvider` and to `genuiInstructions`. To send your components to a
LigaX run, send a second catalogue **without** `extends`: LigaX adds its built-in components itself,
and the inline limit is 16 KB.
[Details](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/your-components.md#with-ligax).

## Documentation

- [Repository and overview](https://github.com/ligaxai/ligaxai-genui)
- [Any model or agent](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/any-model.md)
- [Your own components](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/your-components.md)
- [How views work](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/guides/how-views-work.md)
- [API reference](https://github.com/ligaxai/ligaxai-genui/blob/main/docs/API.md)

Start an app in one command: `npx @ligaxai/genui init`.

Apache-2.0 · [GitHub](https://github.com/ligaxai/ligaxai-genui) ·
[Report a security issue](https://github.com/ligaxai/ligaxai-genui/blob/main/SECURITY.md)
