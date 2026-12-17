/**
 * @ligaxai/genui-react — generated views in React.
 *
 * ```tsx
 * <GenUiProvider onAsk={(event, message) => send(message, event)}>
 *   <GenUiMessage text={reply} streaming={!done} />
 * </GenUiProvider>
 * ```
 *
 * The LigaX catalogue is drawn with the LigaX look (`@ligaxai/genui-react/styles.css`); an app's own
 * components (`defineCatalog` + `components`) are drawn headless, with the app's look.
 */
export { PROTOCOLS, VERSION } from '@ligaxai/genui';
export { GenUiVersion } from './version-badge.js';

export {
  DEFAULT_RENDERERS,
  GenUiProvider,
  useGenUiConfig,
  withBridge,
  type GenUiConfig,
  type GenUiProviderProps,
} from './provider.js';
export { GenUiMessage } from './message.js';
export { GenUiSurface, type GenUiSurfaceProps } from './renderer/GenUiSurface.js';
export {
  GenUiHostProvider,
  useGenUiHost,
  type FlowCase,
  type FlowClock,
  type FlowRenderProps,
  type FlowStepDetail,
  type ApprovalDecision,
  type ApprovalOutcome,
  type GenUiAction,
  type GenUiHost,
} from './renderer/host.js';
export {
  SurfaceContext,
  TONE_BAR,
  TONE_SOFT,
  TONE_TEXT,
  lookupIn,
  useResolvers,
  useSurface,
  type SurfaceContextValue,
  type Tone,
} from './renderer/context.js';
export {
  NodeList,
  NodeView,
  RenderersContext,
  useRenderers,
  type NodeRenderer,
} from './renderer/node.js';
export { EXTRA_RENDERERS, LIGAX_RENDERERS } from './renderer/ligax-renderers.js';
export {
  ApprovalNode,
  AvatarNode,
  FishboneNode,
  GanttNode,
  HeatmapNode,
  PhotoNode,
  ganttScale,
  heatCell,
  initialsOf,
} from './renderer/extras.js';
export { BASIC_ICONS, BASIC_RENDERERS } from './basic-renderers.js';
export { customRenderers, type GenUiComponentProps, type GenUiComponents } from './custom.js';
export { useLiveSurface, type LiveSurface, type LiveSurfaceOptions } from './live.js';
export {
  useGenUiAction,
  useGenUiStream,
  useSurfaceState,
  type GenUiStreamState,
  type StreamPiece,
  type TextSource,
} from './hooks.js';
export { ChartView, chartLabel, readChartTheme } from './renderer/chart.js';
// Building blocks for a host's own full-access renderers (the platform's page components).
export { ActionButton } from './renderer/actions.js';
export { Emphasis } from './renderer/content.js';
export { mergeDetails } from './renderer/flow.js';
export { clearSurfaceStores } from './renderer/surface-store.js';
export { hostMatches, httpsHost, imageAllowed, linkAllowed } from './security.js';
