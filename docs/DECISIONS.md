# Decisions

Newest first. Each entry: the decision, why, and what it rules out.

## 2026-12-11 — Going public: `ligaxai/ligaxai-genui`, Apache-2.0, npm with trusted publishing

Owner: "lets make it public also now with a securly" (2026-12-11).

- **The public home is the `ligaxai` organisation, beside the SDKs**, as the base-setup entry
  planned. `ligax-ai` cannot hold it: none of its repositories are public, and its accounts cannot
  contribute to `ligaxai`. The owner creates `ligaxai/ligaxai-genui` and pushes `dev` and `main`;
  the internal repository is archived after that.
- **The public repository starts from one fresh commit; the internal history is not published.**
  Every commit, pull request description and review comment was scanned before going public. No
  secret was found (keys, tokens, private keys, LigaX key prefixes, internal hosts, project ids),
  but the history names a LigaX workspace in a catalogue id and a test comment, and the internal
  account logins. Those are removed from the tree (`acme.example` is the example catalogue id now),
  and a public history cannot be recalled, so the internal repository stays, archived, as the full
  record. The recorded runs hold no real ids (the LigaX run's ids were replaced; the ADK capture is
  a public sample).
- **Apache-2.0**, like A2UI and the LigaX SDKs: a patent grant, and the licence the standards we
  implement use. `NOTICE` lists the third-party files kept for tests and examples (A2UI spec files,
  Apache-2.0; ADK sample streams, MIT); none of them ships in a package. Each package tarball
  carries `LICENSE` and `NOTICE`, and CI checks that they match the repository's.
- **npm, released exactly as ligaxai-typescript releases** (`release.yml` and
  `scripts/publish-packages.mjs` copied): a `dev` dist-tag from `dev`, `latest` from a versioned
  `dev` → `main` pull request, npm trusted publishing (no npm token exists), provenance on every
  CI-published version, a publish job that installs and builds nothing, branch-restricted
  environments, and a required approval before a stable publish. The first publish is a manual
  `0.1.0-dev.0` under `dev` only, because npm attaches a trusted publisher only to a package that
  exists; `latest` is first set by CI, with provenance.
- **Only collaborators may open pull requests**; anyone may open an issue. Workflows, `CODEOWNERS`
  and the release scripts are owned by the repository owner. (Amended 2026-12-14: this was first a
  `pull_request_target` workflow closing pull requests from logins outside `.github/CONTRIBUTORS`,
  copied from the SDK. GitHub blocks `pull_request_target` in public repositories by default since
  2026-12-02, so the workflow could no longer start; the repository's own "Pull requests:
  Collaborators only" setting does the same with no workflow at all.)
- **Retired:** the GitHub Packages dev channel, the `@ligax-ai/*` rename (`scripts/registry.mjs`)
  and, once 0.1.0 is on npm, the packed tarballs in the LigaX apps. This supersedes "No public npm
  channel and no public links yet" and the GitHub Packages bullet of the base-setup entry.
- **Ruled out:** publishing the internal history (above); a token-based publish (the 2025–2026 npm
  worms spread through stolen tokens).

## 2026-12-11 — Which AG-UI events we emit, and the LigaX API example

- **`createUiStream` emits `RUN_*`, `TEXT_MESSAGE_*` and one `ACTIVITY_SNAPSHOT` per surface, and
  nothing else, on purpose.** Its input is a model's plain text, which holds no tool calls, so there
  is no `TOOL_CALL_*` to send; an AG-UI backend that has tool calls sends its own, and `fromAgUi`
  reads around them. A surface is re-sent whole with `replace: true`, which is the shape the AG-UI
  A2UI middleware itself uses (`a2ui-middleware/src/index.ts`), so `ACTIVITY_DELTA` would add a
  patch format no A2UI client needs. View state belongs to the browser (`ViewStateStore`), not the
  run, so `STATE_SNAPSHOT`/`STATE_DELTA` would describe nothing the server knows. The REQ listed all
  three (R2); this entry is why they are absent, and an AG-UI client that understands `a2ui-surface`
  draws everything we send.
- **The AG-UI round trip is tested on a captured ADK stream, not a live agent** (D7: recorded
  streams by default, so CI spends no credit and does not depend on a third party being up).
- **`examples/ligax-api` is the LigaX public API path (R4 path 1)** with an e2e on a real recorded
  run (a dev run of a loan agent, ids replaced): the route `genui init` writes, with the caller
  check filled in, and `fromLigaxRun` in the page. It tests that the key, the signed-in user and
  `ui` are set on the server; that a cross-site or anonymous request never reaches LigaX; that the
  term change recomputes on the page with no new call; that the next question continues the
  conversation; and that a LigaX refusal shows in its own words.

## 2026-12-09 — LigaX public API: views for API runs, and where they are saved (M7)

- **The platform builds the guidance, never the app.** A run's `ui` option names catalogues (ours by
  id, plus an inline A2UI catalogue); the platform turns them into `genuiInstructions` text inside
  the run's instructions. No response carries it, so a browser holding a client token never sees it.
- **A run narrows, the profile decides.** "Interactive answers in your app" is off by default;
  `mode: on` on a profile with views off is refused (`ui_not_enabled`), not quietly answered in
  text.
- **An inline catalogue is listed before ours**, so a caller cannot redefine one of our components
  by reusing its name (later catalogues win in `combineCatalogs`).
- **View state for API answers lives on the run** (`GET`/`POST /runs/{run_id}/ui_state`), because
  API runs have no stored chat message. `ligaxViewState` calls it; `localViewState` is for demos;
  any other backend implements `ViewStateStore`.

## 2026-12-09 — The platform uses the library (M6)

- **`@ligaxai/genui-react` is ESM only.** Its markdown dependencies are ESM-only, and the CommonJS
  build passed their whole namespace as the default export, so a CommonJS host (the platform's
  `tsx --test` suite) failed on the first markdown part. Next.js, Vite and Node's `require(esm)` all
  load the ESM build; `tests/require.test.ts` loads it the way a CommonJS host does. The core stays
  dual.
- **`ActionButton`, `Emphasis` and `mergeDetails` are exported** for a host's own full-access
  renderers (the platform's page components).

## 2026-12-09 — Server, adapters and the three example apps (M5)

- **The wire is AG-UI 1.0; a view also travels as an A2UI surface.** `createUiStream` turns any text
  stream into AG-UI events and puts each ligax-ui block in an `ACTIVITY_SNAPSHOT` (`a2ui-surface`,
  `a2ui_operations`), the shape the AG-UI A2UI middleware uses. The text keeps its block too, marked
  `ligax_in_text`, so a reader draws it once; `stripBlocks` sends the surface only. Every event we
  emit validates against `@ag-ui/core`'s own schemas in the tests.
- **An action goes back as `forwardedProps.a2uiAction.userAction`** (the A2UI action object), as the
  AG-UI A2UI middleware expects (`agUiActionInput`). No LigaX-specific channel.
- **Every adapter yields text** (`AsyncIterable<string>`): `fromAgUi`, `fromModelStream` (OpenAI
  chat completions and Anthropic messages), `fromAiSdk` (UI message stream), `fromLigaxRun` (the
  public API), `fromText`. A surface from an agent that never writes ligax-ui is placed in the text
  as an `a2ui` fence, so one renderer (`GenUiMessage`) draws all of them; `useGenUiStream` also
  takes `{snapshot}` pieces for a surface replaced in place.
- **Server code is a separate entry** (`@ligaxai/genui/server`, `@ligaxai/genui/adapters`); the core
  entry stays free of `@ag-ui/core`.
- **AT-5 examples, real vs written — stated in each README:** `a2ui-example` draws three official
  A2UI v1.0 examples copied unchanged; `agui-agent` replays a real AG-UI capture (ag-ui-adk with
  Gemini, from AG-UI's own test fixtures); `own-model`'s OpenAI stream is **written** in the exact
  chunk format, with `scripts/record.mjs` to capture a real one; `ai-sdk` runs the real `streamText`
  with the SDK's test model speaking a written answer.
- **A2UI money keeps LigaX's style:** `formatCurrency` from an A2UI example renders whole units at
  1,000 and above (`$12,458`, not `$12,458.32`). Recorded, not changed: it is the platform's rule.
- **`styles.css` is not nested under a `.lgx-genui` class** as the plan said: Base UI portals
  (menus, dialogs) render outside any wrapper and would lose their styles. Tokens are `--lgx-*` and
  the common aliases are scoped to `[data-slot]` instead.

## 2026-12-09 — The React renderer (M4)

- **The platform's renderer moved as it is.** Its host seam (`GenUiHost`: ask, save, panel,
  markdown, diagrams, flows) was built to become a package, so the 13 chat files moved with only
  their imports rewritten, and the platform's own renderer tests came with them. The page-only
  renderers (business, decision, journey) stay in the platform and are added through `renderers`.
- **Renderers are per provider, not a module registry.** Two providers on one page (LigaX in a chat,
  an app's own catalogue in a copilot) must not see each other's components. `GenUiSurface` outside
  any provider draws the LigaX and bridge types, so a host that lends only `GenUiHostProvider` (the
  platform today) keeps working.
- **App components are headless.** They get resolved props, children, a bound value and
  `sendAction`; undeclared actions are dropped. An action goes to `onAction` first (the app may
  handle it, e.g. open a page) and otherwise to the agent through the existing `onAsk`, as an
  `AskEvent` — no second channel to the agent.
- **Allow-lists:** links are https only and confirmed; with `allowedLinkHosts` nothing else opens
  (checked on click, not only on the button). Images and media load only from `allowedImageHosts`;
  the default is none, with the alt text shown. Markdown images never load.
- **A type nobody draws says so** ("could not be shown") instead of drawing nothing.
- **Diagrams and the flow simulator stay host-provided** (`renderDiagram`, `renderFlow`). Drawing
  Mermaid means injecting its SVG, which the boundary test forbids; the platform keeps its own
  canvases, and without one the source is shown as code. Revisit with a sanitised SVG path if an app
  needs diagrams.
- **Charts load lazily from inside the package** (a separate chunk, ECharts as a dependency) rather
  than through a `charts` subpath: the same behaviour as the platform, with nothing for an app to
  wire.
- **`styles.css`** compiles the platform's tokens and theme (copied, every token renamed `--lgx-*`)
  and only the utilities the renderer uses, with no preflight and no OS-preference dark fallback, so
  an app's own element defaults, `--background` and `color-scheme` are untouched. The platform will
  not import it: it adds an `@source` for the package and keeps its own theme (pixel parity).
- **`'use client'` is a banner on the bundle**, since per-file directives do not survive bundling.
  The core has none and stays server-safe.
- **The copied renderer keeps the platform's TypeScript settings** (`exactOptionalPropertyTypes` and
  `noUncheckedIndexedAccess` off in genui-react) so the moved code is the code that ran in
  production.
- **`messageParts` (core) splits a reply into markdown and drawn blocks** (`ligax-ui`,
  `ligax-chart`, `mermaid`, `a2ui`); other fences stay markdown. `GenUiMessage` draws a whole reply
  from it.

## 2026-12-09 — Bring-your-own catalogues (M3)

- **One definition per app component** (`defineCatalog`): a description and props schema teach the
  model, validate what it writes and generate the A2UI catalogue JSON. Props may be zod, a JSON
  Schema subset, or any Standard Schema (with `sig` written by hand, since its shape cannot be
  read). zod is checked before Standard Schema because zod 4 implements both.
- **Every top-level prop also takes `=formula`**, so an app component binds to live values like
  ours. Nested props do not: a formula there would need the renderer to walk the app's types.
- **`children: true` and `input: true` map to our own `c` and `bind`**, so the parser, the A2UI
  compiler and the processor treat app components exactly like LigaX ones (no second code path).
- **Declared `actions` are the whole list** an app component may send; the model is told them, and
  the React renderer (M4) drops anything else.
- **A malformed definition throws at start-up.** It is the developer's code; failing early beats a
  model learning a component the app cannot draw.
- **An API caller's inline catalogue is untrusted** (`sanitizeInlineCatalog`): refused over 16 KB;
  reduced to component and prop names, types, enums and one-line descriptions with markup and
  control characters removed; its `instructions`, `functions` and `$ref`s are dropped. The guidance
  fences what is left inside `<app-components>` and says it is data. Rejected: passing its
  instructions through (a prompt-injection path straight into every turn).
- **The LigaX guidance is byte-identical** with the new `custom` category: empty categories are left
  out, so the cached prompt prefix does not change.

## 2026-12-09 — A2UI v1.0 on the wire (M2)

- **One internal model, two wire directions.** The renderer keeps drawing the parser's definition.
  `compileToA2ui` emits standard messages from it; `A2uiSurfaceProcessor` reads any A2UI surface by
  translating it into our lines and feeding **the same parser**, so schema checks, size limits and
  "a bad part costs only itself" hold on every path. Rejected: a renderer that draws A2UI natively
  (rewrites the proven renderer, and derive/templates would still need an extension).
- **What A2UI has no field for rides in its extension points**, which conforming peers ignore:
  `createSurface.metadata.extensions.ligax_surface` (title, subtitle, display, h, derive) and the
  LigaX catalogue functions `expr` / `template`. A synthesised root is marked `ligax_synthetic`.
- **Actions:** `ask` → `event` (context = the included values as `@path` / `expr`); `link` →
  `openUrl` (declared in the LigaX catalogue too, user activation required); `set`, `reset`, `undo`,
  `run`, `copy`, `expand`, `goto` → renderer-only functions. `run` plays a simulation locally, so it
  is a function, not an event (the requirement's draft said event). `include: "all"` is kept as a
  LigaX button field beside the expanded context, so values added later are still sent by our
  renderer.
- **Data model ↔ state:** `/loan` is the key `loan` (shared with formulas); a nested pointer becomes
  an identifier key (`user__name`) with the reverse map on the definition (`paths`). Lists of
  objects are reached only through list templates, expanded one copy per item (50 at most).
- **Refusals:** a catalogue we were not given → nothing drawn + `CATALOG_NOT_SUPPORTED`; a message
  over 256 KB → `MESSAGE_TOO_LARGE` before parsing; an agent's `callRendererFunction` →
  `FUNCTION_NOT_ALLOWED` (all our functions are renderer-only); a basic `TextField` with
  `variant: "obscured"` is never drawn (generated views do not collect secrets).
- **Catalogue JSON is generated** (`a2uiCatalog`): each prop is a `DynamicValue` with its name and
  required-ness; buttons are declared in full. Exact value rules stay in the zod schemas the parser
  enforces on receipt, rather than in a second schema language that would drift.
- **Measured (M0):** our lines are 1.4–1.7× smaller than the same surface as A2UI JSON (5 patterns);
  the always-on guidance is 4.2k characters vs 18k for the catalogue JSON. Models keep our format.
- **Official spec files are vendored for tests only** (`tests/a2ui-spec/`, Apache-2.0, unchanged,
  excluded from Prettier, never packed).

## 2026-12-09 — The core moves in (genui-library lane, M1)

- **Catalogues are values, not a global.** `createCatalog` / `extendCatalog` return a `Catalog`; the
  parser (`new SurfaceParser(maxBytes, catalog)`, `parseSurface(src, { catalog })`) and the prompt
  generator take one, with `LIGAX_CATALOG` as the default. The 16 page-only types of the LigaX
  platform stay in the platform as its own catalogue built with the same API, so the
  custom-catalogue path is used by our own product first. The old global names (`CATALOG`,
  `resolveType`) remain as views of the LigaX catalogue so the moved code reads as before.
- **A2UI component names are PascalCase** (`componentName(entry)`: `stat` → `Stat`), like the basic
  catalogue; models keep writing our lowercase types and aliases, and the parser accepts all three.
- **Catalogue ids use the spec's domain-prefix form** (`ligax.ai:genui/ligax/v1`), so no URL appears
  in code or metadata (no-links rule).
- **zod is a peer dependency** (`^4`), so a host with zod 4 (the platform) runs one copy.
- **`noUncheckedIndexedAccess` is off for `packages/genui`.** The moved code was written and tested
  without it on eight models' output; turning it on meant about 165 `!` assertions that add noise
  and no safety. `exactOptionalPropertyTypes` stays on: the public types say `| undefined` where
  they mean it.
- **Tests moved to Vitest** unchanged in substance; the character-split fixture test gets a 60 s
  timeout (node:test had none). The Mermaid half of the model-corpus test stays in the platform,
  which owns the diagram parser.

## 2026-12-09 — Repository and base setup

- **The repository lives in `ligax-ai`, visibility _internal_.** It sits beside ligax-enterprise,
  where it is consumed first. Internal means every member of the enterprise can read it and its
  packages; nobody outside can. The public SDKs live in the separate `ligaxai` org; this library
  moves or mirrors there only if and when it goes public.
- **Two packages: `@ligaxai/genui` (core) and `@ligaxai/genui-react`.** The core is framework-free,
  so an Angular renderer can follow on the same core.
- **Dev builds go to GitHub Packages, renamed to `@ligax-ai/*` on the packed copy only.** GitHub
  Packages requires the owning org's scope. Keeping `@ligaxai/*` in source, and aliasing in
  consumers (`"@ligaxai/genui": "npm:@ligax-ai/genui@…"`), means going public changes one line per
  consumer and no imports. The alternative, routing the `@ligaxai` scope to GitHub Packages in a
  consumer's `.npmrc`, was rejected: it breaks `@ligaxai/sdk` from public npm in the same project.
- **No public npm channel and no public links yet** (owner: "first achieve the dev version").
  `license` is `UNLICENSED` with a proprietary LICENSE. Recommended at go-public: Apache-2.0, like
  A2UI and the LigaX SDKs.
- **Tooling copied from ligaxai-typescript** (pnpm 10, tsdown, Vitest, publint `--strict`,
  Changesets, SHA-pinned actions, a publish job that installs nothing, zizmor, Dependabot with a
  cool-down), so both libraries are maintained the same way.
- **Rulesets mirror ligax-enterprise**: `dev` and `main` require a pull request with one code-owner
  approval, last-push approval and `ci-gate`; `main` also requires resolved threads and an
  up-to-date branch. Both block deletion and force-push. The two approvers may bypass, but only
  through a pull request.
- **jsdom 29, not 30.** jsdom 30 needs Node ≥ 24.15. jsdom 29 runs on every Node 22.13+/24 that the
  packages support.

## 2026-12-09 — M10: docs, the init command, and one hook fix

- **SPEC v2 follows the code, not v1.** Ten places where the platform's v1 disagreed with the
  library are corrected and marked **v2:** in `docs/SPEC.md` (fences, operator precedence, currency
  locales, chart limits, the "8 surfaces" and "AI-generated label" claims that the library never
  enforced). Two residual risks are recorded instead of claimed: no AI-generated label, and markdown
  links open without a confirmation (link buttons confirm).
- **`CATALOG.md` and the SPEC table are generated** (`pnpm docs:catalog`, through Prettier's API so
  the output is stable) and drift-tested, like the platform's own SPEC table.
- **`init` writes names, never values**, never overwrites without `--force`, and for LigaX sends a
  bare `ui: { mode: 'auto' }` unless the app wraps its own components: naming catalogues with the
  profile switch off is a refusal (`ui_not_enabled`), and a first run should not fail on a setting
  the developer has not met yet.
- **`AGENTS.md` and `llms.txt` ship in `genui-react`**, the package an app installs, not in the
  core.
- **`useGenUiStream` owns a source's reading** (one per source, `useSyncExternalStore`, stopped a
  microtask after its last reader): reading in the effect broke under StrictMode, found building the
  BankingOS copilot.

## 2026-12-17 — Extra catalogue, chart reference parts, live surfaces

- **New components go into an opt-in `EXTRA_CATALOG`, not `LIGAX_CATALOG`.** Every turn pays for the
  LigaX guidance, and these (approval, gantt, heatmap, fishbone, avatar, photo) matter to some
  screens only. They are drawn by default and validated and mapped to A2UI like any built-in, but a
  model learns them only when a host adds `extrasFor([...])` to its own catalogue. A platform that
  builds guidance from its own library copy (LigaX's public API pins one) reaches them through the
  host's inline catalogue today, which is why each extra spells its props out in `propRules`.
  Rejected: adding them to `LIGAX_CATALOG` (over budget; after a platform upgrade its entry would
  shadow the app's inline description) and `surfaceOnly` (no model could ever learn them).
- **The always-on guidance budget moves from 4,200 to 4,400 characters** for the chart reference
  parts and table row props, which are props on existing types and so must be in the signatures.
- **The approval card never writes.** It calls the host's `onApproval`; the host records the
  decision on its server and returns who and when. An agent's interrupt becomes the same card
  (`approvalFromInterrupt`). This keeps SPEC §4's rule that no action writes to a connected system.
- **Chart colours come from `--lgx-chart-*` tokens read at draw time.** ECharts cannot resolve
  `var()`, so the renderer reads computed styles off the chart's element and passes literal colours;
  the constants are the fallback and a test keeps them equal to the token files.
- **Live surfaces are plain A2UI over SSE** (`useLiveSurface`, `encodeLive`): no new wire format,
  overrides kept because the store is keyed by surface id and an override beats state.
