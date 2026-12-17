# @ligaxai/genui

## 0.2.0

### Minor Changes

- 019c170: Opt-in extra components (`approval`, `gantt`, `heatmap`, `fishbone`, `avatar`, `photo`) that cost
  nothing in the always-on guidance; chart zones, thresholds and event markers plus a `waterfall`
  kind; chart colours themed by `--lgx-chart-*` tokens; table row selection and row buttons; and
  `useLiveSurface` / `encodeLive` for A2UI updates pushed over SSE without a new run.

### Patch Changes

- `A2uiSurfaceProcessor` turns a surface id into a slug in linear time. The old trim backtracked
  quadratically on an id with a long run of dashes (CodeQL js/polynomial-redos).

## 0.1.1

### Patch Changes

- 18c84cb: New package READMEs: install, a complete first example, and links to the new guides (quick start,
  any model or agent, your own components, styling, API reference, troubleshooting).

## 0.1.0

### Minor Changes

- 1aadd49: First public release on npm, under Apache-2.0.
