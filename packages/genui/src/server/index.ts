/**
 * @ligaxai/genui/server — for the code that talks to the model: the prompt text, and the stream back
 * to the browser as AG-UI events (with every view also an A2UI surface).
 *
 * Framework-free and runtime-neutral (Node, edge workers, Bun, Deno). Nothing here is React.
 */
export { genuiInstructions, type GenuiInstructionsOptions } from './instructions';
export { createUiStream, surfaceActivityId, toSseStream, type UiStreamOptions } from './ui-stream';
export { encodeSse, parseSse, textChunks, type SseMessage } from './sse';
export { agUiActionInput } from '../adapters/ag-ui';
export { LIVE_EVENT, encodeLive, liveComponents, liveValue } from './live';
