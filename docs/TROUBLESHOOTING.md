# Troubleshooting

Find the symptom, then the fix. If none of these helps, open an
[issue](https://github.com/ligaxai/ligaxai-genui/issues) with your versions, your source (LigaX,
your own model, AG-UI, AI SDK) and the answer text.

## The answer is plain text, with no views

1. **LigaX: the profile switch is off.** Open the agent's **API & Integrations** tab, edit the API
   profile, and switch on **Interactive answers in your app**. With `ui: { mode: 'auto' }`, a
   profile with the switch off answers in plain text, on purpose.
2. **Your own model: the instructions are missing.** Check that the system prompt includes
   `genuiInstructions()`.
3. **The question did not need a view.** The model draws only when a view helps. Ask for one
   directly: "show this as a table", "make a calculator with a slider".
4. **The model is too small** to follow the format reliably. Try a larger model.

To see what the model actually wrote, log `text` from `useGenUiStream`: a view is a ` ```ligax-ui `
block in it.

## "ui_not_enabled" (422) from LigaX

The run asked for views with `mode: "on"`, `catalogs` or `inline_catalog`, but the API profile has
**Interactive answers in your app** off. Switch it on, or use `mode: "auto"` with no catalogue to
get plain text instead.

## "ui_inline_catalog_invalid" (400) or "ui_catalog_unknown" (400)

- `ui_inline_catalog_invalid`: the catalogue you sent is over 16 KB, not an object, or has no usable
  components. Send only your own components: build a catalogue **without** `extends: LIGAX_CATALOG`
  and send `a2uiCatalog(thatCatalogue)`. The built-in set alone is over 16 KB, and LigaX adds it
  anyway. Keep descriptions short. See [Your own components](guides/your-components.md#with-ligax).
- `ui_catalog_unknown`: a `catalogs` id is neither `ligax.ai:genui/ligax/v1` nor your inline
  catalogue's id. Check the spelling.

## "This part of the view could not be shown"

One component's props did not pass their rules, or its type is not in your catalogue. The rest of
the view still draws.

- For **your own component**: the model wrote a prop your schema refuses. Make the rule clearer to
  the model: use an enum for fixed values, and say what each prop means in the description. See
  [Write props the model gets right](guides/your-components.md#write-props-the-model-gets-right).
- Check that the component is in the catalogue you give the provider (`catalog={…}`) **and** has a
  React component (`components={{ … }}`).

## A figure shows "—"

A formula failed: a typo, a name that does not exist, a division by zero, or a loop between two
calculated values. Only that value shows "—". Look at the formula in the answer text.

## A percentage looks 100 times too small (for example 0.1%)

The value is a fraction (0.114) but the format is `pct`, which expects a percentage (11.4). Use the
`ratio` format for fractions, or multiply by 100 in the formula. If your agent writes the formula,
tell it which one to use.

## Views have no spacing

Your app has a global CSS reset outside a cascade layer, and it overrides the view's styles. Wrap it
in `@layer base { … }`. See [Styling](guides/styling.md#if-views-lose-their-spacing).

## Buttons look like plain browser buttons

Your page has no CSS reset at all. Add a small one in a layer. See
[Styling](guides/styling.md#if-buttons-look-like-plain-browser-buttons).

## Dark mode does not apply

Views follow a `dark` class on an ancestor, usually `<html class="dark">`. If your app marks dark
mode another way (a `data-theme` attribute), add the class too.

## Buttons that ask the agent are greyed out

- The provider has no `onAsk`. Without it, there is nowhere to send the question.
- `busy` is `true`: an answer is still arriving. With `busy={!done}`, they come back when it ends.

## The answer does not appear, or stops part-way

- `useGenUiStream` reads each source once. Give it a **new** source for each question:
  `setSource(fromLigaxRun(await fetch(…)))`.
- Use the adapter that matches your stream: `fromLigaxRun` for LigaX, `fromAgUi` for AG-UI and for
  `createUiStream`, `fromAiSdk` for the AI SDK, `fromModelStream` for a raw model stream.
- Check `error` from `useGenUiStream`, and your route's status: a 401, 403 or 502 from your own
  route is not a library problem.
- A proxy or host that buffers responses can delay a stream until it ends. Send
  `cache-control: no-store` and check your host's streaming settings.

## The view resets when the page reloads

Nothing is saving it. Add a store: see [Keeping what people change](guides/saving-state.md).

## "ligaxViewState: a secret key (lgx_sk_) must never be used in a browser"

You passed a secret key in `headers` from browser code. Point `url` at your own server route, which
adds the key on the server. See
[the server route](guides/saving-state.md#the-server-route-for-ligax).

## Import or build errors

- **`ERR_REQUIRE_ESM` or "require() of ES Module"**: `@ligaxai/genui-react` is ESM only. Import it
  from ESM code; in Next.js this works as is.
- **Type errors on props**: both packages need zod 4 (`zod@^4`).
- **React 17 or older**: React 18 or later is required.
- **Two versions installed**: `@ligaxai/genui` and `@ligaxai/genui-react` must be the same version.
  Check with `npm ls @ligaxai/genui`.

## A link does not open

- Only https links open.
- If you set `allowedLinkHosts`, links to other sites are blocked.
- A link button asks before it opens; the person must confirm.

## Images do not show

- **An image component in a view** loads only from hosts you list in `allowedImageHosts` on the
  provider. Otherwise its description is shown in its place.
- **An image written in the answer's markdown text** is never loaded by the built-in markdown,
  whatever the list says: its description is shown. To draw those, pass your own `renderMarkdown`.

## Still stuck

Run one of the [examples](../examples) with its recording (`pnpm dev` with no keys). If the example
works and your app does not, compare the two. If the example fails too, please open an issue.
