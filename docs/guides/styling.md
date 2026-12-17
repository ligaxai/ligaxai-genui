# Styling and theming

Views come with the LigaX look: clean cards, clear figures, accessible colours in light and dark
mode. You can recolour them to match your brand, switch them to dark mode with your app, and draw
your own components entirely your way.

## The stylesheet

Import it once, in your root layout or entry file:

```ts
import '@ligaxai/genui-react/styles.css';
```

What it contains, and what it leaves alone:

- **Only what the built-in components need.** Its rules sit in CSS cascade layers
  (`theme, base, components, utilities`), so your own styles can override them.
- **No global reset.** It does not touch your page's `body`, headings, buttons or links outside a
  view.
- **No font.** Views use your page's font, so they match the rest of your app.
- **Its own variable names.** Every design token it declares on your page is named `--lgx-…`, so it
  never reads or changes your app's `--background`, `--ring`, `--shadow-…` or any other variable,
  including those of shadcn/ui components. (Before 0.1.1, `--background` and `--ring` were also set
  on every `[data-slot]` element, which recoloured shadcn/ui components.)
- **Its classes only work inside a view.** It is built with Tailwind, so it contains classes with
  the same names as yours (`flex`, `hidden`, `grid-cols-2`). Each one applies only inside an element
  marked `data-lgx-ui`, which the library puts on every answer, every view and every menu it opens,
  so your page's own `grid-cols-2 md:grid-cols-3` or `hidden md:flex` keeps working. (Before 0.1.2
  they applied everywhere, and because this file loads after your CSS, `md:` and `lg:` variants on
  your page lost to them.)

Your own components (registered with `defineCatalog`) are drawn **headless**: this stylesheet adds
no look of its own to them. They sit inside a view, though, so a Tailwind class they share with the
library gets the library's copy. Both are Tailwind's standard classes, so this changes nothing
unless your Tailwind theme changes a standard value.

## If views lose their spacing

**Symptom:** views draw, but everything is squashed together, with no padding or gaps.

**Cause:** your app has a global reset **outside** a cascade layer, such as Next.js's default:

```css
* {
  padding: 0;
  margin: 0;
}
```

In CSS, a rule outside any layer always beats a rule inside one, whatever the order. That reset
removes the spacing the view's layered rules set.

**Fix:** move the reset into a layer:

```css
@layer base {
  * {
    box-sizing: border-box;
    padding: 0;
    margin: 0;
  }
}
```

The package declares the layer order `theme, base, components, utilities` first, so your `base`
layer stays below its utilities, whichever stylesheet you import first. Do not do the opposite (move
the package's styles out of their layer): that would let them override your app.

`npx @ligaxai/genui init` detects a reset like this and tells you where it is.

## If buttons look like plain browser buttons

**Symptom:** buttons and table headers have grey borders and the browser's default font.

**Cause:** your page has no CSS reset at all. The stylesheet deliberately does not reset elements
outside its own rules, so it cannot change the rest of your app.

**Fix:** most apps already have a reset (Tailwind's preflight, Next.js's `globals.css`, a CSS
framework's base). If yours has none, add a small one in a layer:

```css
@layer base {
  *,
  ::before,
  ::after {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 0 solid;
  }
  button,
  input,
  select,
  textarea {
    font: inherit;
    color: inherit;
    background: transparent;
  }
}
```

## Match your brand

Set the `--lgx-…` tokens in a stylesheet you load **after** `@ligaxai/genui-react/styles.css`:

```css
:root {
  --lgx-primary: #0f766e; /* buttons, sliders, highlights */
  --lgx-primary-foreground: #ffffff; /* text on primary */
  --lgx-ring: #0f766e; /* keyboard focus outline */
  --lgx-radius: 8px; /* corner rounding */
}
```

The tokens you will most often change:

| Token                                                 | Used for                                                  |
| ----------------------------------------------------- | --------------------------------------------------------- |
| `--lgx-primary`, `--lgx-primary-foreground`           | Primary buttons, sliders, selected states, and their text |
| `--lgx-primary-hover`                                 | Primary buttons on hover                                  |
| `--lgx-background`, `--lgx-foreground`                | The view's background and main text                       |
| `--lgx-card`, `--lgx-card-foreground`                 | Cards and figure tiles                                    |
| `--lgx-muted-foreground`                              | Labels and secondary text                                 |
| `--lgx-border`                                        | Borders and dividers                                      |
| `--lgx-ring`                                          | The keyboard focus outline                                |
| `--lgx-success`, `--lgx-warning`, `--lgx-destructive` | Status colours (checks, tones, warnings)                  |
| `--lgx-radius`                                        | Corner rounding                                           |

The full list is in [`styles/tokens.css`](../../packages/genui-react/styles/tokens.css) (light) and
[`styles/theme-dark.css`](../../packages/genui-react/styles/theme-dark.css) (dark). Change the
**semantic** tokens above, not the numbered colour scales (`--lgx-blue-9`): the scales are raw
colours, and the semantic tokens decide where each one is used.

**Check contrast after a change.** Text on `--lgx-primary` must stay readable: aim for at least
4.5:1 for normal text (WCAG AA).

## Dark mode

Views follow a `dark` class on any ancestor, usually `<html>`:

```html
<html class="dark"></html>
```

Most theme switchers already set this class (for example `next-themes` with `attribute="class"`).
Switching is instant: every colour is a CSS variable, so nothing re-renders.

To change dark colours, set the tokens under `.dark`, again after the package stylesheet:

```css
.dark {
  --lgx-primary: #2dd4bf;
  --lgx-primary-foreground: #042f2e;
}
```

If your app uses another way to mark dark mode (a `data-theme` attribute, say), add the `dark` class
too when you switch.

![The calculator in dark mode](../images/loan-calculator-dark.png)

## Reduced motion

Animations respect the operating system's "reduce motion" setting. Chart animation and smooth
scrolling inside a view also follow an in-app setting: put `data-motion="reduce"` on `<html>` to
turn their animation off.

## Size and layout

- A view takes the full width of its container and adapts to it, not to the window. In a narrow chat
  column on a wide screen, it lays out as it would on a phone.
- Grids collapse to one column when there is not enough room.
- Wide tables scroll sideways inside the view, so they never push your layout wider.

To limit a view's width, limit the container you put `GenUiMessage` in.

## Your own components

Components you register with `defineCatalog` get no styles from the library. Style them as you style
the rest of your app: Tailwind classes, CSS modules, a component library. The simplest path is to
reuse components you already have; see
[Your own components](your-components.md#reuse-components-you-already-have).

## The app's own way of drawing markdown, diagrams and images

Give the provider your own renderers to match your app:

| Provider prop       | What it replaces                                                                  |
| ------------------- | --------------------------------------------------------------------------------- |
| `renderMarkdown`    | The text around views. Default: a small, safe markdown renderer with no raw HTML. |
| `renderDiagram`     | ` ```mermaid ` blocks. Default: shown as code.                                    |
| `allowedImageHosts` | Hosts an image component may load from. Default: none, and its description shows. |
| `locale`            | How numbers and dates are written. Default `en-US`.                               |

Your `renderMarkdown` must be as safe as the default: no raw HTML from the model.
