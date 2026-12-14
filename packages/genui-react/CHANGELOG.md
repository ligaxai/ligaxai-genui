# @ligaxai/genui-react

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
