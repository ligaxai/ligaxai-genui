/**
 * @ligaxai/genui — the framework-free core of interactive answers.
 *
 * Parse the compact lines a model writes (```ligax-ui), validate them against a catalogue, compute
 * their values with a small formula language (never `eval`), keep the person's changes, and build the
 * events a view sends back to the agent. Nothing here imports a framework, touches the DOM at module
 * level, or runs code a model wrote.
 *
 * Moved from ligax-enterprise `src/lib/genui` (2026-12-09), where it was proven on eight models and every
 * interactive screen of the LigaX platform. Spec: `docs/SPEC.md`.
 */
export { VERSION } from './version.js';

/** The protocol versions this build speaks. */
export const PROTOCOLS = { a2ui: '1.0', agui: '1.0' } as const;

export type { Scalar, Value } from './expr/ast';
export { ExprError } from './expr/ast';
export { compile, evaluate, tryEvaluate, type Lookup } from './expr/evaluate';
export { FUNCTION_NAMES, payment, truthy } from './expr/functions';
export {
  ACTION_KINDS,
  CATALOG,
  CATALOG_TYPES,
  CHART_KINDS,
  LIGAX_CATALOG,
  LIGAX_CATALOG_ID,
  TONES,
  actionSchema,
  catalogSchemas,
  chartSchema,
  componentName,
  createCatalog,
  extendCatalog,
  resolveType,
  seriesPerCategory,
  sliderRange,
  type ActionKind,
  type ActionSpec,
  type Catalog,
  type CatalogEntry,
  type Category,
  type ChartSpec,
} from './catalog';
export { EMPTY_VALUE, FORMAT_NAMES, formatValue, isFormatName } from './format';
export { displayValue, hasTemplate, renderTemplate, templateExpressions } from './template';
export {
  SURFACE_LIMITS,
  SurfaceParser,
  expressionsIn,
  parseSurface,
  topLevel,
  type ComponentNode,
  type Issue,
  type SurfaceDefinition,
} from './parse-pure';
export { planDerived, resolveDerived, type Resolved } from './derive-pure';
export {
  EMPTY_RUNTIME,
  HISTORY_LIMIT,
  PERSIST_LIMIT_BYTES,
  coerce,
  persistable,
  rebaseOverrides,
  reduceRuntime,
  resolveValues,
  type RuntimeAction,
  type SurfaceRuntime,
} from './store-pure';
export {
  ASK_EVENT_MAX_BYTES,
  askEventForModel,
  askEventSchema,
  askMessage,
  buildAskEvent,
  copyText,
  includedValues,
  parseAskEvent,
  type AskEvent,
} from './actions-pure';
export {
  DEFAULT_TONES,
  chartOption,
  isNumberList,
  parseChartBlock,
  waterfallBars,
  type ChartTheme,
} from './chart-spec';
export {
  bindSteps,
  helperStatus,
  type RunActivity,
  type RunHelper,
  type StepBinding,
} from './run-activity';
export {
  STEP_MS,
  stepStateAt,
  stepsTimeline,
  timeForPlayedCount,
  type StepRunState,
  type StepsTimeline,
} from './steps-run-pure';
export { inlineEmphasis, type InlinePiece } from './inline-emphasis-pure';
export {
  SPEC_CATALOG_END,
  SPEC_CATALOG_START,
  UI_FORCE_LINE,
  UI_PATTERNS,
  UI_SKILL_SLUG,
  customComponentNotes,
  specCatalogTable,
  uiGuidance,
  uiReference,
  type UiLevel,
} from './catalog-prompt';

export * from './a2ui';
export {
  APPROVAL_STATUSES,
  EXTRA_CATALOG,
  EXTRA_CATALOG_ID,
  FISHBONE_WEIGHTS,
  approvalFromInterrupt,
  extraSchemas,
  extrasFor,
  type ApprovalStatus,
  type ExtraType,
} from './extras';
export { a2uiCatalog, type A2uiCatalogDefinition } from './catalog-json';
export {
  INLINE_CATALOG_MAX_BYTES,
  combineCatalogs,
  defineCatalog,
  inertText,
  sanitizeInlineCatalog,
  zodFromJsonSchema,
  type CatalogDefinition,
  type ComponentDefinition,
  type InlineCatalogResult,
  type JsonSchemaObject,
  type StandardSchemaV1,
} from './define-catalog';
export { DRAWN_FENCES, messageParts, type DrawnFence, type MessagePart } from './message-parts';
