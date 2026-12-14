/** Ask your own model; its answer streams in with any view it draws. */
import * as React from 'react';

import { fromAgUi } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';

const ask = (message: string) =>
  fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message }),
  });

export function App({ send = ask }: { send?: (message: string) => Promise<Response> }) {
  const [source, setSource] = React.useState<ReturnType<typeof fromAgUi> | null>(null);
  const [draft, setDraft] = React.useState('Can I afford a ₹6 lakh loan on ₹1 lakh a month?');
  const { text, done, error } = useGenUiStream(source);
  const submit = (message: string) =>
    void send(message).then((response) => setSource(fromAgUi(response)));
  return (
    <GenUiProvider scope="own-model" onAsk={(_event, message) => submit(message)}>
      <main style={{ maxWidth: 760, margin: '2rem auto', fontFamily: 'system-ui' }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(draft);
          }}
        >
          <input
            aria-label="Message"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            style={{ width: '80%' }}
          />
          <button type="submit">Ask</button>
        </form>
        <GenUiMessage text={text} streaming={!done} />
        {error ? <p role="alert">{error.message}</p> : null}
      </main>
    </GenUiProvider>
  );
}
