# @ligaxai/genui-react

Interactive answers in React and Next.js: an agent's reply streams in with tables, charts,
calculators, steps and your own components, drawn in place.

```tsx
import { fromLigaxRun } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';
import '@ligaxai/genui-react/styles.css';

const { text, done } = useGenUiStream(
  fromLigaxRun(await fetch('/api/chat', { method: 'POST', body })),
);

<GenUiProvider onAsk={(_event, message) => ask(message)}>
  <GenUiMessage text={text} streaming={!done} />
</GenUiProvider>;
```

- Your own components: `defineCatalog` (in `@ligaxai/genui`) and
  `<GenUiProvider catalog components>`.
- React 18+, zod 4, ESM only. Keys stay on your server.
- For coding AIs: `AGENTS.md` and `llms.txt` in this package.

Start with `npx @ligaxai/genui init`, or the three-minute start in the repository README.
