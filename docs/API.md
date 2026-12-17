# API reference

Everything the two packages export, grouped by what you use it for. The functions most apps need
come first in each section; the rest are for advanced use. The TypeScript types in the packages are
the final word, and every export has a doc comment your editor shows.

| Import from                       | Use it for                                                 | Runs in                        |
| --------------------------------- | ---------------------------------------------------------- | ------------------------------ |
| `@ligaxai/genui`                  | Catalogues, checking views, formulas, ask events, A2UI     | Anywhere                       |
| `@ligaxai/genui/server`           | Model instructions and streams to the browser              | Server (Node, edge, Bun, Deno) |
| `@ligaxai/genui/adapters`         | Reading streams from LigaX, models and agents; saved state | Browser or server              |
| `@ligaxai/genui-react`            | Drawing views in React                                     | Browser (React 18+)            |
| `@ligaxai/genui-react/styles.css` | The LigaX look                                             | Browser                        |

Contents: [React](#ligaxaigenui-react) · [Adapters](#ligaxaigenuiadapters) ·
[Server](#ligaxaigenuiserver) · [Core](#ligaxaigenui) · [Command line](#command-line)

---

## `@ligaxai/genui-react`

### `<GenUiProvider>`

Connects the views inside it to your app. Put one around each answer, or around the whole chat.

```tsx
<GenUiProvider onAsk={(event, message) => send(message, event)} busy={!done}>
  <GenUiMessage text={text} streaming={!done} />
</GenUiProvider>
```

| Prop                | Type                                                 | Default         | Meaning                                                                                                                         |
| ------------------- | ---------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `onAsk`             | `(event: AskEvent, message: string) => void`         | —               | A button asked the agent. Send `message` as the next question and `event` to your server. Without it, ask buttons are disabled. |
| `busy`              | `boolean`                                            | `false`         | An answer is in progress; ask buttons wait.                                                                                     |
| `catalog`           | `Catalog`                                            | `LIGAX_CATALOG` | The components views may use. Pass your `defineCatalog` result.                                                                 |
| `components`        | `Record<string, ComponentType<GenUiComponentProps>>` | —               | React components for your own catalogue entries, by name.                                                                       |
| `onAction`          | `(action: GenUiAction) => boolean \| void`           | —               | One of your components sent an action. Return `true` if your app handled it; otherwise it goes to `onAsk`.                      |
| `messageId`         | `string`                                             | —               | The answer these views belong to. Saved state is kept per answer.                                                               |
| `savedState`        | `(viewId) => { overrides, ui } \| undefined`         | —               | Saved state to restore for a view. See [saving state](guides/saving-state.md).                                                  |
| `onPersist`         | `(viewId, { overrides, ui }) => void`                | —               | Save a view's state. Already debounced.                                                                                         |
| `scope`             | `string`                                             | `'local'`       | Keeps view state apart between conversations or areas of your app.                                                              |
| `allowedLinkHosts`  | `string[]`                                           | any https host  | Sites links may open (`'example.com'`, `'*.example.com'`). When set, only these.                                                |
| `allowedImageHosts` | `string[]`                                           | none            | Sites images may load from. Without it, no image loads.                                                                         |
| `locale`            | `string`                                             | `'en-US'`       | How numbers and dates are written.                                                                                              |
| `renderMarkdown`    | `(text: string) => ReactNode`                        | built-in, safe  | Draw the text around views your way. Must not render raw HTML.                                                                  |
| `renderDiagram`     | `(source: string, streaming?: boolean) => ReactNode` | shown as code   | Draw ` ```mermaid ` blocks.                                                                                                     |
| `renderFlow`        | `(props: FlowRenderProps) => ReactNode`              | `renderDiagram` | Draw runnable `flow` workflows.                                                                                                 |
| `panel`             | `{ activeId, target, open, close }`                  | —               | Lend views a side panel; enables the Expand action.                                                                             |
| `onFix`             | `(viewId, problems: string[]) => void`               | —               | Offer to ask the agent to repair a view that did not fully draw.                                                                |
| `exportImage`       | `(element, mode, title?) => Promise<…>`              | —               | Offer copying or saving a view as an image.                                                                                     |
| `frame`             | `'card' \| 'none'`                                   | `'card'`        | `none` drops the view's own border and background, for a page that frames it.                                                   |
| `renderers`         | `Record<string, NodeRenderer>`                       | —               | Advanced: renderers with full access to the view. Most apps want `components`.                                                  |
| `activity`          | `RunActivity`                                        | —               | Advanced: live helper-agent activity for `steps` with `source: "run"`.                                                          |

### `<GenUiMessage>`

Draws one answer: its markdown and every view in it.

| Prop        | Type      | Meaning                                                                                         |
| ----------- | --------- | ----------------------------------------------------------------------------------------------- |
| `text`      | `string`  | The answer so far.                                                                              |
| `streaming` | `boolean` | More is coming. A half-arrived view shows as loading.                                           |
| `className` | `string`  | Replaces the wrapper's default classes (`min-w-0 space-y-3`); include them to keep the spacing. |

### `useGenUiStream(source)`

Reads a stream into React state for `GenUiMessage`.

```ts
const { text, done, error } = useGenUiStream(source);
```

- `source`: a `Response`, a `ReadableStream`, an async iterable from an adapter, or `null` before
  the first question.
- Returns `{ text, done, error }`. With no source, `done` is `true`.
- Give it a **new** source for each question. It reads each source once, so it is safe under React
  StrictMode, and stops reading a source nothing uses any more.

### `GenUiComponentProps<P>`

What your own components receive. See [Your own components](guides/your-components.md#2-draw-them).

| Field        | Type                                       | Meaning                                                 |
| ------------ | ------------------------------------------ | ------------------------------------------------------- |
| `props`      | `P`                                        | Checked props, with formulas and templates worked out.  |
| `sendAction` | `(name: string, context?: object) => void` | Fire a declared action. Others are dropped.             |
| `value`      | `Value \| undefined`                       | The bound value (`input: true` components).             |
| `setValue`   | `(value: Value) => void`                   | Change the bound value.                                 |
| `children`   | `ReactNode`                                | Drawn children (`children: true` components).           |
| `streaming`  | `boolean`                                  | The view is still arriving.                             |
| `id`, `type` | `string`                                   | The component's id in the view, and its catalogue name. |

### `GenUiAction`

What `onAction` receives: `{ surfaceId, sourceId, component, name, meaning, context }`.

### `useLiveSurface(surfaceId, options?)`

A surface that follows A2UI messages pushed by your server, without a new run:
`{ definition, apply, connected, updates }`. Options: `initial` (a snapshot), `source` (an SSE URL),
`catalog`, `onMessage`, `onErrors`. See [Live surfaces](guides/live-surfaces.md).

### Other React exports

| Export                                                                                                                 | Use                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `GenUiSurface`                                                                                                         | Draw one view outside a message, from its `ligax-ui` source text or a parsed definition. |
| `useSurfaceState()`                                                                                                    | Inside a custom renderer: the view's values and a way to change them.                    |
| `useGenUiAction(sourceId)`                                                                                             | Inside a custom renderer: send an ask to the agent.                                      |
| `ChartView`                                                                                                            | Draw a chart from a chart spec.                                                          |
| `GenUiVersion`, `VERSION`, `PROTOCOLS`                                                                                 | The library version and the protocol versions it speaks (`a2ui`, `agui`).                |
| `LIGAX_RENDERERS`, `BASIC_RENDERERS`, `DEFAULT_RENDERERS`                                                              | The built-in renderer sets.                                                              |
| `customRenderers`                                                                                                      | Turn a `components` map into renderers.                                                  |
| `GenUiHostProvider`, `useGenUiHost`, `useGenUiConfig`, `withBridge`                                                    | Advanced: host plumbing behind `GenUiProvider`.                                          |
| `SurfaceContext`, `useSurface`, `useResolvers`, `lookupIn`, `NodeView`, `NodeList`, `RenderersContext`, `useRenderers` | Advanced: building full-access renderers.                                                |
| `ActionButton`, `Emphasis`, `mergeDetails`, `clearSurfaceStores`                                                       | Advanced: building blocks for custom page renderers.                                     |
| `TONE_BAR`, `TONE_SOFT`, `TONE_TEXT`                                                                                   | Tone class names (`neutral`, `info`, `success`, `warning`, `danger`, `brand`).           |
| `hostMatches`, `httpsHost`, `linkAllowed`, `imageAllowed`                                                              | The link and image checks, for your own renderers.                                       |

---

## `@ligaxai/genui/adapters`

Turn a stream into the text `useGenUiStream` reads.

| Function                                            | Reads                                                                                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fromLigaxRun(source, { onEvent? })`                | The LigaX public API's run stream. `onEvent` receives every run event, text included (approvals, sources, artifacts). A failed run ends with its error. |
| `fromAgUi(source)`                                  | AG-UI events: a `Response`, a byte stream, an async iterable of events, or an observable (`HttpAgent.run(…)`). Places A2UI surfaces in the reply.       |
| `fromModelStream(source)`                           | A raw model stream: OpenAI-compatible (`choices[0].delta.content`) or Anthropic Messages.                                                               |
| `fromAiSdk(source)`                                 | The Vercel AI SDK's UI message stream (`toUIMessageStreamResponse()`).                                                                                  |
| `fromText(source)`                                  | A plain text stream.                                                                                                                                    |
| `fromObservable(observable)`                        | Any observable of AG-UI events.                                                                                                                         |
| `agUiEventsFromSse(source)`, `readUiEvents(source)` | Lower-level AG-UI readers.                                                                                                                              |
| `agUiActionInput(event, message?)`                  | Build the next AG-UI run input for a button press: `{ forwardedProps: { a2uiAction: { userAction } } }`.                                                |

Saved view state ([guide](guides/saving-state.md)):

| Function                                                | Keeps state in                                                                                                   |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `ligaxViewState({ url, headers?, endUserId?, fetch? })` | A LigaX run, through `url` (your server route, or LigaX with a client token). Refuses a secret key in a browser. |
| `localViewState(key, storage?)`                         | The browser's `localStorage`.                                                                                    |

Both return a `ViewStateStore`:
`{ load(): Promise<Record<string, SavedView>>, save(viewId, state) }`, where `SavedView` is
`{ overrides, ui }`.

---

## `@ligaxai/genui/server`

For the code that talks to the model. No React; runs on Node, edge runtimes, Bun and Deno.

### `genuiInstructions(options?)`

Returns the text to add to your system prompt so the model can draw views: the components, the
format and worked examples. Generated from the catalogue, so it always matches what your app draws.

| Option     | Type                        | Default           | Meaning                                                        |
| ---------- | --------------------------- | ----------------- | -------------------------------------------------------------- |
| `catalogs` | `Catalog[]`                 | `[LIGAX_CATALOG]` | The catalogues views may use. Later ones win on a shared name. |
| `level`    | `'interactive' \| 'visual'` | `'interactive'`   | `visual`: diagrams and charts only.                            |
| `force`    | `boolean`                   | `false`           | The person asked for a visual answer this turn.                |

### `createUiStream(text, options?)`

Turns the model's text (an async iterable of strings, such as `fromModelStream(response)`) into
AG-UI events. Each view is also sent as an A2UI surface (`ACTIVITY_SNAPSHOT`), so any AG-UI client
can draw it.

| Option                           | Meaning                                                                |
| -------------------------------- | ---------------------------------------------------------------------- |
| `catalogs`                       | The catalogues to check views against.                                 |
| `threadId`, `runId`, `messageId` | Ids to put on the events.                                              |
| `stripBlocks`                    | Leave the view lines out of the text events (the surfaces carry them). |
| `bare`                           | Send no `RUN_STARTED` / `RUN_FINISHED` (you frame the run yourself).   |

### `toSseStream(events)`

AG-UI events as a Server-Sent Events byte stream, ready for a `Response` body.

```ts
return new Response(toSseStream(createUiStream(fromModelStream(upstream))), {
  headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
});
```

### Live updates

`liveValue(surfaceId, path, value)` and `liveComponents(surfaceId, components)` build A2UI messages;
`encodeLive(message, id?)` writes one as an SSE event named `a2ui` (`LIVE_EVENT`).

### Other server exports

`encodeSse`, `parseSse`, `textChunks` (Server-Sent Events helpers), `surfaceActivityId`,
`agUiActionInput`.

---

## `@ligaxai/genui`

The core, with no framework.

### Catalogues

| Export                                                                                                         | Use                                                                              |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `defineCatalog({ id, components, extends?, title?, instructions? })`                                           | Describe your own components. [Guide](guides/your-components.md).                |
| `LIGAX_CATALOG`, `LIGAX_CATALOG_ID`                                                                            | The 32 built-in components; id `ligax.ai:genui/ligax/v1`.                        |
| `combineCatalogs(id, catalogs)`                                                                                | Merge catalogues; later ones win on a shared name.                               |
| `a2uiCatalog(catalog)`                                                                                         | A catalogue as A2UI catalogue JSON: what LigaX's `inline_catalog` takes.         |
| `sanitizeInlineCatalog(raw, options?)`                                                                         | Check and strip an untrusted catalogue (what LigaX does to an `inline_catalog`). |
| `INLINE_CATALOG_MAX_BYTES`                                                                                     | 16 KB.                                                                           |
| `zodFromJsonSchema(schema)`                                                                                    | A zod schema from a JSON Schema object.                                          |
| `createCatalog`, `extendCatalog`, `catalogSchemas`, `resolveType`, `componentName`, `CATALOG`, `CATALOG_TYPES` | Lower-level catalogue tools.                                                     |

### Button presses (ask events)

| Export                                                                        | Use                                                                                  |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `parseAskEvent(raw)`                                                          | On your server: check an event from the browser. Returns `{ event }` or `{ error }`. |
| `askEventForModel(event)`                                                     | On your server: the text the model reads about the press.                            |
| `ASK_EVENT_MAX_BYTES`                                                         | 8 KB.                                                                                |
| `buildAskEvent`, `askMessage`, `askEventSchema`, `includedValues`, `copyText` | Lower-level helpers the renderer uses.                                               |

### Reading views

| Export                                                                                                               | Use                                                                                   |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `messageParts(text)`                                                                                                 | Split an answer into markdown and drawn blocks (`DRAWN_FENCES`).                      |
| `parseSurface(source, options?)`                                                                                     | Parse one `ligax-ui` block into a view definition, with any issues.                   |
| `SurfaceParser`                                                                                                      | The same, fed a growing text while it streams.                                        |
| `resolveValues(definition, runtime)`                                                                                 | Every value of a view: starting values, the person's changes, then calculated values. |
| `reduceRuntime`, `EMPTY_RUNTIME`, `coerce`, `persistable`, `rebaseOverrides`, `PERSIST_LIMIT_BYTES`, `HISTORY_LIMIT` | The view state machine.                                                               |
| `SURFACE_LIMITS`                                                                                                     | Size limits (64 KB, 200 components, 120 values, 120 calculated values).               |

### Formulas and formats

| Export                                                                             | Use                                    |
| ---------------------------------------------------------------------------------- | -------------------------------------- |
| `evaluate(expression, lookup)`, `tryEvaluate`, `compile`                           | Run a formula. Never uses `eval`.      |
| `FUNCTION_NAMES`, `payment`, `truthy`, `ExprError`                                 | The formula functions and helpers.     |
| `formatValue(value, fmt?, locale?)`, `FORMAT_NAMES`, `isFormatName`, `EMPTY_VALUE` | Format a value as a view shows it.     |
| `renderTemplate`, `hasTemplate`, `templateExpressions`, `displayValue`             | `{{ }}` templates.                     |
| `planDerived`, `resolveDerived`                                                    | Calculated values in dependency order. |

### A2UI

| Export                                                                            | Use                                                |
| --------------------------------------------------------------------------------- | -------------------------------------------------- |
| `compileToA2ui(definition, options?)`                                             | A view as A2UI v1.0 messages, for any A2UI client. |
| `A2uiSurfaceProcessor`                                                            | Apply incoming A2UI messages to build a surface.   |
| `A2UI_VERSION`, `BASIC_CATALOG_ID`, `A2UI_MESSAGE_MAX_BYTES`                      | Protocol constants.                                |
| `actionMessage`, `rendererCapabilities`, and the pointer and data-binding helpers | Lower-level A2UI tools.                            |

### Model guidance

`uiGuidance`, `uiReference`, `specCatalogTable`, `customComponentNotes`, `UI_PATTERNS` (the worked
examples) and related constants: the parts `genuiInstructions` is built from. Use
`genuiInstructions` unless you are assembling a prompt by hand.

### Charts, workflows and the rest

`chartSchema`, `chartOption`, `parseChartBlock`, `CHART_KINDS`, `seriesPerCategory`, `sliderRange`,
`isNumberList` (charts) · `bindSteps`, `helperStatus`, `stepsTimeline`, `stepStateAt`,
`timeForPlayedCount`, `STEP_MS` (workflows) · `inlineEmphasis` · `ACTION_KINDS`, `actionSchema`,
`TONES` · `VERSION`, `PROTOCOLS`.

---

## Command line

```bash
npx @ligaxai/genui init [options]
```

Sets up interactive answers in a Next.js (App Router) or React app: a server route, a chat
component, the environment variable names, and optionally a draft catalogue of your components. It
never writes a secret value.

| Option                           | Meaning                                                                             |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| `--source <ligax\|ag-ui\|model>` | Where answers come from. Default `ligax`.                                           |
| `--wrap <path>`                  | A component file to draft a catalogue entry from, using its props type. Repeatable. |
| `--yes`, `-y`                    | Accept every default; ask nothing.                                                  |
| `--force`                        | Overwrite files that already exist (otherwise they are skipped).                    |
| `--cwd <dir>`                    | The app's folder. Default: the current folder.                                      |
| `--help`, `-h`                   | Show the help.                                                                      |
