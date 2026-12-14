# @ligaxai/genui

The framework-free core of LigaX interactive answers. It reads a model's answer, finds the views in
it, checks them against a component catalogue, runs their formulas (a small built-in language, never
`eval`) and their declared actions.

- `@ligaxai/genui`: catalogues (`LIGAX_CATALOG`, `defineCatalog`, `combineCatalogs`, `a2uiCatalog`,
  `sanitizeInlineCatalog`), the parser and A2UI v1.0 (`compileToA2ui`, `A2uiSurfaceProcessor`).
- `@ligaxai/genui/server`: `genuiInstructions()` for your system prompt, `createUiStream` to send an
  answer on as AG-UI events (each view also as an A2UI surface), `toSseStream`.
- `@ligaxai/genui/adapters`: read a stream from LigaX (`fromLigaxRun`), an AG-UI agent (`fromAgUi`),
  an OpenAI-compatible model (`fromModelStream`) or the Vercel AI SDK (`fromAiSdk`); keep what the
  person changed (`ligaxViewState`, `localViewState`).

Draw the views in React with `@ligaxai/genui-react`. Start with `npx @ligaxai/genui init`, or follow
the three-minute start in the repository README.
