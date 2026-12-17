---
'@ligaxai/genui-react': patch
---

The stylesheet's classes now apply only inside what the library draws. It is built with Tailwind, so
it contains `.flex`, `.hidden`, `.grid-cols-2` and the like. It loads after an app's CSS, so those
copies used to beat the app's own responsive variants on the app's page:
`grid-cols-2 md:grid-cols-3` stayed two columns, and `hidden md:flex` stayed hidden. Every rule is
now limited to elements marked `data-lgx-ui` (the answer, each view and each popup menu), and
Tailwind's theme variables are declared there instead of on `:root`. Views look exactly as before.
