/**
 * An official A2UI v1.0 example (from the spec's basic catalogue examples, unchanged), drawn by the
 * LigaX renderer. Nothing here knows about LigaX's own format: the messages go in as an ```a2ui block.
 */
import * as React from 'react';

import { GenUiMessage, GenUiProvider } from '@ligaxai/genui-react';

import accountBalance from '../recorded/account-balance.json';
import coffeeOrder from '../recorded/coffee-order.json';
import flightStatus from '../recorded/flight-status.json';

export const EXAMPLES = {
  'Flight status': flightStatus,
  'Account balance': accountBalance,
  'Coffee order': coffeeOrder,
} as const;
export type ExampleName = keyof typeof EXAMPLES;

/** The example's messages as a reply an agent might send: one A2UI message per line. */
export function replyFor(name: ExampleName): string {
  const { description, messages } = EXAMPLES[name] as { description: string; messages: unknown[] };
  return [`${description}`, '', '```a2ui', ...messages.map((m) => JSON.stringify(m)), '```'].join(
    '\n',
  );
}

export function App({ initial = 'Flight status' as ExampleName }) {
  const [name, setName] = React.useState<ExampleName>(initial);
  return (
    <GenUiProvider scope="a2ui-example" onAsk={(event) => console.info('action', event)}>
      <main style={{ maxWidth: 720, margin: '2rem auto', fontFamily: 'system-ui' }}>
        <label>
          Example{' '}
          <select value={name} onChange={(e) => setName(e.target.value as ExampleName)}>
            {Object.keys(EXAMPLES).map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </label>
        <GenUiMessage key={name} text={replyFor(name)} />
      </main>
    </GenUiProvider>
  );
}
