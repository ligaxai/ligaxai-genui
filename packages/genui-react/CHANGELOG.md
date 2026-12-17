# @ligaxai/genui-react

## 0.2.0

### Minor Changes

- 019c170: Opt-in extra components (`approval`, `gantt`, `heatmap`, `fishbone`, `avatar`, `photo`) that cost
  nothing in the always-on guidance; chart zones, thresholds and event markers plus a `waterfall`
  kind; chart colours themed by `--lgx-chart-*` tokens; table row selection and row buttons; and
  `useLiveSurface` / `encodeLive` for A2UI updates pushed over SSE without a new run.

### Patch Changes

- Updated dependencies [019c170]
  - @ligaxai/genui@0.2.0

## 0.1.2

### Patch Changes

- c272514: The stylesheet's classes now apply only inside what the library draws. It is built with Tailwind, so
  it contains `.flex`, `.hidden`, `.grid-cols-2` and the like. It loads after an app's CSS, so those
  copies used to beat the app's own responsive variants on the app's page:
  `grid-cols-2 md:grid-cols-3` stayed two columns, and `hidden md:flex` stayed hidden. Every rule is
  now limited to elements marked `data-lgx-ui` (the answer, each view and each popup menu), and
  Tailwind's theme variables are declared there instead of on `:root`. Views look exactly as before.

## 0.1.1

### Patch Changes

- 18c84cb: New package READMEs: install, a complete first example, and links to the new guides (quick start,
  any model or agent, your own components, styling, API reference, troubleshooting).
- 8515172: The stylesheet no longer declares any variable your app might use. Before, it set `--background` and
  `--ring` on every `[data-slot]` element, which recoloured shadcn/ui buttons, inputs and cards
  outside any view. It also set `--shadow-*`, `--ease-*`, `--container-*`,
  `--radius-btn`/`card`/`panel`/`composer` and `--color-black`/`white` on `:root` outside any layer,
  overriding a Tailwind app's own theme. Every one is now `--lgx-*`, and the views look exactly as
  before.
- Updated dependencies [18c84cb]
  - @ligaxai/genui@0.1.1

## 0.1.0

### Minor Changes

- 1aadd49: First public release on npm, under Apache-2.0.

### Patch Changes

- Updated dependencies [1aadd49]
  - @ligaxai/genui@0.1.0
