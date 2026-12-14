# Threat model

This library draws screens from text a model wrote, inside a product people trust. This page says
what we protect, where trust stops, what can go wrong, and which code stops it. The rules every
change keeps are in [SECURITY.md](../SECURITY.md); the format is in [SPEC.md](SPEC.md).

## Assets

- **The person's trust in the screen.** A view sits inside a real product, so a fake login form or a
  link to a look-alike site inside it would be believed.
- **The person's browser and data.** Nothing a model writes may run code, read the page or send data
  somewhere the person did not choose.
- **Keys.** An app's LigaX secret key (`lgx_sk_…`) and its model provider keys.
- **The prompt.** The guidance the platform builds for a run, and the agent's own instructions.
- **Connected systems.** Whatever the agent can write to through its tools.
- **Saved view state.** What an end user changed in an answer, which may hold their figures.

## Trust boundaries

1. **Model output is untrusted.** Every ` ```ligax-ui `, ` ```ligax-chart `, ` ```a2ui ` block and
   every A2UI message from any agent is input to validate, never code to run.
2. **An API caller's inline catalogue is untrusted.** Its names and descriptions reach a model.
3. **The browser is untrusted for keys.** Anything shipped to a page can be copied.
4. **The app's own code is trusted.** A catalogue from `defineCatalog`, a host's renderers and its
   `onAction` handler are the developer's code and run with the app's rights.

## Threats and controls

| Threat                                             | Control                                                                                                                                                                                                                                                                                                                                                                            | Where                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Script or markup injected through model text       | No component accepts HTML. Markdown is drawn with raw HTML skipped and `img` disallowed. Nothing uses `dangerouslySetInnerHTML`, `eval` or `new Function`; a test scans the renderer's source for them.                                                                                                                                                                            | `genui-react/src/renderer/content.tsx`, `message.tsx`, `tests/renderer.test.tsx`        |
| Code run through a formula                         | Formulas are a closed language: a hand-written parser and a tree-walking evaluator. No member access, no assignment, no loops, no user functions. Names resolve only to the view's values (own properties only), functions to a fixed list.                                                                                                                                        | `genui/src/expr/parse.ts`, `evaluate.ts`, `functions.ts`                                |
| Script injected through a chart                    | A model writes only data and a few choices, validated by `chartSchema`. The ECharts option, including every formatter, is built by library code.                                                                                                                                                                                                                                   | `genui/src/chart-spec.ts`                                                               |
| A component the app never meant to draw            | Only catalogue types draw. An unknown type, or props that fail the type's schema, become an error node; nothing is guessed.                                                                                                                                                                                                                                                        | `genui/src/parse-pure.ts` (`applyComponent`)                                            |
| A phishing form inside the product                 | An input whose label or placeholder asks for a password, one-time code, PIN, card number, CVV, national id, API key or secret is removed. An A2UI `TextField` with `variant: "obscured"` is never drawn.                                                                                                                                                                           | `parse-pure.ts` (`CREDENTIAL_LABEL`), `a2ui/process.ts`                                 |
| A link to a hostile site                           | Links are https only. A link button always confirms, naming the host. With `allowedLinkHosts`, no other host opens, checked again on click.                                                                                                                                                                                                                                        | `genui-react/src/security.ts`, `renderer/actions.tsx`, `catalog.ts` (`href`)            |
| Tracking pixels and data leaks through images      | Images and media load only from `allowedImageHosts`; the default is none, and the alt text is shown. Markdown images never load.                                                                                                                                                                                                                                                   | `security.ts` (`imageAllowed`), `basic-renderers.tsx`                                   |
| A view that writes to a system or calls a tool     | No action calls a tool. LigaX buttons have a fixed set of kinds; app components send only their declared actions, and anything else is dropped. A write is an `ask`: the agent proposes it and its approval step applies. Agents cannot call renderer functions over A2UI (`FUNCTION_NOT_ALLOWED`).                                                                                | `catalog.ts` (`ACTION_KINDS`), `genui-react/src/custom.tsx`, `a2ui/process.ts`          |
| A forged click that tells the model what to do     | The `ask` event is validated on the server (`parseAskEvent`, 8 KB) and the server writes the text the model reads (`askEventForModel`): labels quoted and cut, values formatted. A2UI action contexts are capped the same way.                                                                                                                                                     | `genui/src/actions-pure.ts`, `a2ui/messages.ts`                                         |
| Prompt injection through an inline catalogue       | `sanitizeInlineCatalog`: refused over 16 KB; reduced to names, types, enums, bounds and short one-line descriptions; markup, braces, brackets, backticks and control characters removed; instructions, functions and `$ref`s dropped. The guidance fences it in `<app-components>` as data. The platform lists it before the LigaX catalogue, so it cannot replace our components. | `genui/src/define-catalog.ts`, `catalog-prompt.ts`                                      |
| Resource exhaustion from a huge or deep view       | A view is cut at 64 KB, 200 components, 120 state and 120 derived values. Formulas stop at 500 characters, depth 32 and 10,000 steps. A2UI messages over 256 KB are refused before parsing; list templates expand at most 50 items.                                                                                                                                                | `parse-pure.ts` (`SURFACE_LIMITS`), `expr/ast.ts` (`LIMITS`), `a2ui/process.ts`         |
| A secret key copied out of a page                  | `ligaxViewState` throws in a browser if any header holds `lgx_sk_`. The documented pattern keeps keys on the app's server: a server route, or a short-lived client token (`lgx_ct_…`).                                                                                                                                                                                             | `genui/src/adapters/view-state.ts`                                                      |
| Anyone spending the key through the app's route    | The route that holds the key answers only the app's signed-in users, refuses cross-site POSTs and runs each user as their own LigaX end user, so one user cannot continue another's conversation by its id. `genui init` writes it that way and refuses every request until `currentUserId` is filled in; the README and `AGENTS.md` teach the same.                               | `src/cli/templates.ts`; `tests/cli-init.test.ts` (runs the generated route)             |
| The guidance prompt read from the browser          | The LigaX platform builds the guidance from the run's `ui` option on its server and puts it in the run's instructions. No response returns it; the run keeps only which catalogues were used.                                                                                                                                                                                      | ligax-enterprise `src/lib/public-api/run-ui-pure.ts`                                    |
| Reading or overwriting another user's saved views  | `ui_state` is scoped like reading the run: the key's workspace and profile, a client token's own end user, and a secret key must name the run's end user. A mismatch looks like no run (404). 16 KB per view, 8 views per answer.                                                                                                                                                  | ligax-enterprise `src/lib/public-api/run-ui-state.ts`, `src/lib/genui/ui-state-pure.ts` |
| Saved state that smuggles markup or prototype keys | Saved values are scalars or flat lists, keys match an identifier pattern, and the library reads back only well-formed `{ overrides, ui }` objects. Restored overrides are re-coerced to the current view (`rebaseOverrides`).                                                                                                                                                      | `ui-state-pure.ts`, `view-state.ts`, `genui/src/store-pure.ts`                          |

## Residual risks

These are not solved by the library. A host should know them.

- **A model can be asked to repeat its instructions.** The guidance never appears in an API
  response, but a person can ask the agent to recite what it was told, and a model may comply. The
  guidance holds nothing secret (it describes the components); put nothing secret in an inline
  catalogue either.
- **Model text can still mislead.** A view can state something false, or a button's label and
  `prompt` can be worded to steer the next turn. The person sees the label before clicking, and
  writes still need approval, but the words are the model's.
- **Links open to any https host by default.** Without `allowedLinkHosts`, a link button opens any
  https host after its confirmation, and a link inside markdown text opens in a new tab with no
  confirmation. Set `allowedLinkHosts` where that matters.
- **An inline catalogue's words are still the caller's.** Sanitising removes markup and drops
  instructions, and the guidance fences the rest as data, but a short description can still carry
  words aimed at the model. Fencing lowers the risk; it does not prove it away.
- **Diagrams are the host's.** The library never draws Mermaid itself (`renderDiagram`); a host that
  does must run it in strict security mode.
- **Host code is trusted.** A host's own renderers, `renderMarkdown` and `onAction` are outside
  these controls. A host that renders markdown its own way takes over the HTML and image rules.
- **The secret-key check is narrow.** It looks for `lgx_sk_` in the headers `ligaxViewState` sends,
  in a browser. It cannot stop a key bundled into a page another way.
- **Local saves are plain text on the device.** `localViewState` is for demos; anyone with the
  browser profile can read it.
- **No cap on a whole reply.** Limits apply per view and per message; the length of the reply around
  them is bounded by the model and the host, not by this library.
- **No AI-generated label.** The library's renderer does not label a view as AI-made; a host that
  needs one adds it.
