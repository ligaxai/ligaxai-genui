---
'@ligaxai/genui-react': patch
---

The stylesheet no longer declares any variable your app might use. Before, it set `--background` and
`--ring` on every `[data-slot]` element, which recoloured shadcn/ui buttons, inputs and cards
outside any view. It also set `--shadow-*`, `--ease-*`, `--container-*`,
`--radius-btn`/`card`/`panel`/`composer` and `--color-black`/`white` on `:root` outside any layer,
overriding a Tailwind app's own theme. Every one is now `--lgx-*`, and the views look exactly as
before.
