/** Ask a LigaX agent through your own server route; the answer streams in with any view it draws. */
import * as React from 'react';

import { fromLigaxRun } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';

type Send = (body: {
  message: string;
  conversationId?: string;
  ask?: unknown;
}) => Promise<Response>;

const ask: Send = (body) =>
  fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

export function App({ send = ask }: { send?: Send }) {
  const [source, setSource] = React.useState<ReturnType<typeof fromLigaxRun> | null>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState(
    'Show me a repayment calculator for a 35,000 auto loan at 7.9% with a term slider.',
  );
  // Continue the same LigaX conversation on the next question.
  const conversation = React.useRef<string | undefined>(undefined);
  const { text, done, error } = useGenUiStream(source);
  const submit = (message: string, event?: unknown) =>
    void send({
      message,
      ...(conversation.current ? { conversationId: conversation.current } : {}),
      ...(event !== undefined ? { ask: event } : {}),
    }).then(async (response) => {
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setFailure(body?.error ?? `The server answered ${response.status}.`);
        return;
      }
      setFailure(null);
      conversation.current = response.headers.get('x-conversation-id') ?? conversation.current;
      setSource(fromLigaxRun(response));
    });
  return (
    <GenUiProvider scope="ligax-api" onAsk={(event, message) => submit(message, event)}>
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
        {failure ? <p role="alert">{failure}</p> : null}
      </main>
    </GenUiProvider>
  );
}
