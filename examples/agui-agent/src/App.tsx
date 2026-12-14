/**
 * A reply from an AG-UI agent, drawn as it streams. The agent here is ag-ui-adk driving Gemini,
 * recorded live (see README): it sends its A2UI surfaces as `a2ui-surface` activities, which
 * `fromAgUi` places in the reply and replaces in place as new snapshots arrive.
 *
 * With a live agent, `load` would be `() => fetch(agentUrl, { method: 'POST', body })`, or pass
 * `new HttpAgent({ url }).run(input)` (an observable) straight to `fromAgUi`.
 */
import * as React from 'react';

import { agUiActionInput, fromAgUi } from '@ligaxai/genui/adapters';
import { GenUiMessage, GenUiProvider, useGenUiStream } from '@ligaxai/genui-react';

export function App({
  load = () => fetch('/api/agent?run=create', { method: 'POST' }),
}: {
  load?: () => Promise<Response>;
}) {
  const [source, setSource] = React.useState<ReturnType<typeof fromAgUi> | null>(null);
  React.useEffect(() => {
    let live = true;
    void load().then((response) => live && setSource(fromAgUi(response)));
    return () => {
      live = false;
    };
  }, [load]);
  const { text, done, error } = useGenUiStream(source);
  return (
    <GenUiProvider
      scope="agui-agent"
      // The person's action goes back to the agent as the A2UI binding's forwardedProps.
      onAsk={(event, message) => console.info('next run input', agUiActionInput(event, message))}
    >
      <main style={{ maxWidth: 720, margin: '2rem auto', fontFamily: 'system-ui' }}>
        <GenUiMessage text={text} streaming={!done} />
        {error ? <p role="alert">{error.message}</p> : null}
      </main>
    </GenUiProvider>
  );
}
