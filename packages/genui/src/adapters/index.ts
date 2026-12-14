/**
 * @ligaxai/genui/adapters — any stream in, the text `GenUiMessage` draws out. Runs in the browser
 * or on a server; each adapter yields text (or, for AG-UI, snapshots of the whole reply).
 *
 * ```tsx
 * const { text, done } = useGenUiStream(fromAgUi(await fetch('/api/agent', { method: 'POST', body })));
 * ```
 */
export {
  agUiActionInput,
  agUiEventsFromSse,
  fromAgUi,
  fromObservable,
  readUiEvents,
  type StreamPiece,
  type Subscribable,
} from './ag-ui';
export { fromAiSdk, fromLigaxRun, fromModelStream, fromText, type LigaxRunEvent } from './streams';
export {
  ligaxViewState,
  localViewState,
  type LigaxViewStateOptions,
  type SavedView,
  type ViewStateStore,
} from './view-state';
