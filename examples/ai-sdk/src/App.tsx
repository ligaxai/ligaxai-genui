/** Ask an AI SDK backend; its UI message stream is read with `fromAiSdk` and drawn. */
import * as React from 'react';

import { fromAiSdk } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';

const ask = (message: string) =>
  fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message }),
  });

export function App({ send = ask }: { send?: (message: string) => Promise<Response> }) {
  const [source, setSource] = React.useState<AsyncIterable<string> | null>(null);
  const [draft, setDraft] = React.useState('Which plan suits a 20-person team?');
  const { text, done, error } = useGenUiStream(source);
  const submit = (message: string) =>
    void send(message).then((response) => setSource(fromAiSdk(response)));
  return (
    <GenUiProvider scope="ai-sdk" onAsk={(_event, message) => submit(message)}>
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
