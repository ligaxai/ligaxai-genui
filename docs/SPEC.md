# LigaX interactive answers — spec v2

**Status:** v2, normative for `@ligaxai/genui` (parser, formula language, store, actions,
catalogues, A2UI and AG-UI codecs) and `@ligaxai/genui-react` (renderer). Where this text and the
code disagree, the code is right and this text is a bug.

v1 lived in ligax-enterprise (`docs/genui/SPEC.md`) and described the platform's built-in renderer.
v2 keeps everything in v1 that the library still does, corrects what the code does differently (each
correction is marked **v2:**), and adds four parts: catalogues as values (§8), the A2UI v1.0 mapping
(§9), the AG-UI binding (§10) and saved view state with the LigaX public API (§11).

The model guidance (`uiGuidance`, `uiReference`, `genuiInstructions`) is **generated from the
catalogue**, never written by hand. The component table in §3 is generated too, and a test fails
when it drifts. The reasoning behind each design is in [DECISIONS.md](DECISIONS.md).

## 1. Blocks a model may write

| Fence              | Content                                                                          |
| ------------------ | -------------------------------------------------------------------------------- |
| ` ```ligax-ui `    | An interactive view: JSON Lines (§2).                                            |
| ` ```ligax-chart ` | One JSON object: a chart spec (§6).                                              |
| ` ```mermaid `     | Mermaid source. Drawn by the host (`renderDiagram`); without one, shown as code. |
| ` ```a2ui `        | A2UI v1.0 messages, one JSON object per line (§9).                               |

`messageParts` (core) splits a reply into markdown and these four drawn blocks (`DRAWN_FENCES`).
Every other fence stays in the markdown and renders as code. A fence still open at the end of the
text is a block still arriving (`complete: false`), so a renderer can draw it as it streams.

Every block sits inside ordinary markdown that explains it. A view never replaces the written
answer.

**v2:** v1 also listed ` ```markmap ` (reserved) and ` ```ligax-html ` (sandboxed HTML behind a
platform flag). Neither is part of the library: both stay in the LigaX platform, and to the library
they are ordinary code fences. ` ```a2ui ` is new.

## 2. `ligax-ui`: JSON Lines

One JSON object per line. Lines are applied in order, each as an **idempotent upsert**: applying a
line twice changes nothing, and a later line with the same `id` replaces the earlier one. That is
what makes "the view after these lines" the same however the text was chunked; a test splits every
fixture at every character to prove it.

A line that does not parse, or fails validation, affects only itself. It becomes an issue on the
definition (at most 200 are kept) and, for a component, an error node drawn in its place. The rest
of the view still renders.

`SurfaceParser` is fed the whole growing text on every chunk. It applies only complete new lines,
holds a half-written last line until its newline arrives, and returns the same object when nothing
changed, so prose streaming past a view does not re-render it.

### 2.1 Line kinds

| Kind      | Recognised by          | Meaning                                                                               |
| --------- | ---------------------- | ------------------------------------------------------------------------------------- |
| Header    | has `"v"`              | `{"v":1,"id","title"?,"subtitle"?,"display"?:"inline"\|"panel","h"?:px,"state"?:{…}}` |
| Derive    | has `"derive"`         | `{"derive":{"name":"expression",…}}` — computed values; may repeat (merged).          |
| Set       | has `"set"` and no `t` | `{"set":{"key":value,…}}` — merges into the initial state.                            |
| Component | has `"t"`              | `{"id","t":type,…props,"c"?:[child ids],"if"?:"expression"}`                          |

- **Header.** Write it first. **v2:** v1 said it _must_ be the first line; the parser accepts a
  header line wherever it appears, and accepts any number for `v`. `title` is at most 200
  characters, `subtitle` 300.
- **Surface id** (`header.id`): `^[a-z][a-z0-9-]{0,47}$`. Any other id is made into one (lower case,
  dashes, trimmed) with a warning. Reusing an id in a later message creates a new revision of the
  same view (§5.3).
- **`display`**: `inline` (default) renders in the message; `panel` renders a compact card in the
  message and opens the view in the host's side panel, when the host provides one.
- **`h`**: reserved height in pixels while the view streams (prevents layout shift). Clamped to
  120–1200.
- **State keys**: `^[A-Za-z_][A-Za-z0-9_]{0,39}$`. Values are numbers, strings, booleans, or flat
  lists of those (up to 2,000 items). A key cannot be both a state value and a derived name.
- **Component ids**: `^[A-Za-z][A-Za-z0-9_-]{0,47}$`. An unusable id is replaced by `n<line>` with a
  warning.
- **Root**: the component with id `root`. Without one, top-level components (those no container
  references) render in arrival order.
- **Children** (`c`): a list of component ids, which may name components that have not arrived yet
  (they show a skeleton). A child that never arrives is reported when the block closes.
- **An input bound to an undeclared key** still works: the key is created with a default (a slider's
  or number's `min` or 0, `false` for a toggle or checkbox, the first option for a select or
  segmented control, otherwise empty text).

**Lenient about shape, never about meaning.** Models draw correct views in slightly different
shapes, and each shape below has exactly one reading, so the parser accepts it:

- one object pretty-printed over several lines (up to 400 lines; longer, or never closed, and the
  lines are re-read one by one);
- a whole view as one document (a header with `derive`, `root` or `components` inline);
- children written inline as objects instead of ids;
- a component keyed by its id (`{"root":{"t":"stack","c":[…]}}`);
- a constant in `derive`, or a bare expression in a derive line (`"loan":40000-down`);
- a line one or two brackets short, or with a misplaced closer (only brackets move, never text);
- `"=" + "{{x}}"` written together (`"={{x}}"`), read as the one expression inside.

Anything ambiguous still costs only its own line.

### 2.2 Values: literals, expressions, templates

- A string prop that starts with `=` is an **expression**: `"value":"=emi*12"`.
- A text prop may contain **templates**: `"text":"EMI is {{fmt(emi,'inr')}}"`. A template whose
  expression fails shows "—" in its place, never the raw braces.
- `bind` names the state key an input reads and writes.
- `if` hides a component while its expression is false (written with or without `=`).

### 2.3 Expressions

A closed, deterministic language. It is parsed by a hand-written Pratt parser (`expr/parse.ts`) and
evaluated by walking the syntax tree (`expr/evaluate.ts`). Nothing is ever passed to `eval` or
`new Function`.

- Values: numbers (float64), strings in single or double quotes, `true`, `false`, and flat lists
  `[a, b]` (a list cannot hold a list).
- Operators by precedence, loosest first: `?:` · `||` · `&&` · `== !=` · `< <= > >=` · `+ -` ·
  `* / %` · unary `- ! +` · `^` (right-associative).
- **v2:** v1 put unary minus above `^`. In the code `^` binds tighter, so `-2^2` is `-(2^2)` = −4,
  as in mathematics.
- Accepted because models write them: `and` / `or` / `not` for `&&` / `||` / `!`; `===` / `!==` for
  `==` / `!=`; a `state.`, `derived.`, `derive.`, `values.` or `data.` prefix before a name (the
  name alone is meant). A single `=` is an error ("Use '==' to compare").
- Identifiers resolve to state keys and derived names only. There is no member access, no
  assignment, no loops and no user functions. The lookup checks own properties, so `constructor` or
  `__proto__` resolve to nothing.
- `+` joins text when either side is text. `"2" == 2` is true (a select stores text; a model
  compares it with a number). `&&` and `||` short-circuit and return `true` or `false`.
- Functions (`FUNCTION_NAMES`):

| Group                       | Functions                                                                                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Math                        | `min max abs round(x, digits?) floor ceil sqrt pow clamp(x, lo, hi) sum avg len`                                                                            |
| Finance (Excel conventions) | `pmt(rate, nper, pv, fv?, type?)` `pv(rate, nper, pmt, fv?, type?)` `fv(rate, nper, pmt, pv?, type?)` `nper(rate, pmt, pv, fv?, type?)` `npv(rate, values)` |
| Series                      | `range(start, end, step?)` `growth(start, ratePerPeriod, periods)` `balance(principal, ratePerPeriod, periods)` (remaining balance per period)              |
| Logic                       | `if(cond, a, b)`                                                                                                                                            |
| Text                        | `fmt(value, format)` `concat(…)`                                                                                                                            |

`pmt` returns the payment as a **positive** number for a positive principal (unlike Excel's sign
convention), because answers show what a person pays. `rate` is the rate **per period**: pass
`annualRatePercent/1200` for monthly. `round` rounds half away from zero, as spreadsheets round
money. `min`, `max`, `sum` and `avg` take numbers or lists of numbers.

- Limits (`LIMITS` in `expr/ast.ts`): 500 characters per expression, nesting depth 32, 10,000
  evaluation steps, 2,000 items in a list a function makes (`range`, `growth`, `balance`). An error
  shows "—" for that value only.
- Derived values are computed in dependency order. A name in a cycle, or one that depends on a
  failed name, shows "—" with a reason.

### 2.4 Formats (`fmt`)

`FORMAT_NAMES`: `num`, `int`, `pct` (the value is already a percentage: 26.4 → "26.4%"), `ratio`
(0.264 → "26.4%"), `inr`, `usd`, `eur`, `gbp`, `aed`, `sar`, `compact` (1.2M), `date`, `months` ("48
months"), `years`; plus `cur:XXX` for any ISO 4217 code.

- Currencies drop minor units at 1,000 and above, and for whole numbers ("₹16,396", not
  "₹16,396.27"); below that they keep two decimals.
- `inr` always uses Indian grouping (₹1,00,000) and `gbp` British formatting, whatever the locale.
  Other formats use the locale the host passes (default `en-US`). **v2:** v1 said every currency
  format uses the person's locale.
- A value that is not a finite number formats as "—", never `NaN`. `true` / `false` format as "Yes"
  / "No". An unknown currency code falls back to a plain number.
- In a component's `fmt` prop, common synonyms are mapped (`percent` → `pct`, `dollars` → `usd`,
  `short` → `compact`, `currency:xxx` → `cur:XXX`); anything else means no format, not an error.

## 3. Component catalog

The LigaX catalogue (`LIGAX_CATALOG`, id `ligax.ai:genui/ligax/v1`): 32 types. Every prop of every
type, with its allowed values, is in [CATALOG.md](CATALOG.md). The 16 page-only types of the LigaX
platform (verdict, walkthrough, decisions, …) are not here: the platform registers them as its own
catalogue (§8).

<!-- catalog:start — generated from LIGAX_CATALOG by `pnpm docs:catalog`; do not edit by hand -->

| Category | Type          | Props (`?` optional)                                                                                                                                                 | Use                                                                                                                                                                                                                                                                                                                | Also accepted as                                                  |
| -------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| layout   | `stack`       | `c dir?:row\|col gap?:sm\|md\|lg`                                                                                                                                    | Children one after another (dir "row" lays them side by side).                                                                                                                                                                                                                                                     | `column` `vstack` `row` `hstack` `container`                      |
| layout   | `grid`        | `c cols?:1-4`                                                                                                                                                        | Children in columns that collapse to one on narrow screens.                                                                                                                                                                                                                                                        | `columns`                                                         |
| layout   | `card`        | `c? title? subtitle? tone?`                                                                                                                                          | A framed group with an optional title.                                                                                                                                                                                                                                                                             | `panel` `box`                                                     |
| layout   | `section`     | `c title? subtitle?`                                                                                                                                                 | A titled region without a frame.                                                                                                                                                                                                                                                                                   | —                                                                 |
| layout   | `tabs`        | `tabs:[{label,c}]`                                                                                                                                                   | Tabbed views; each tab lists its children.                                                                                                                                                                                                                                                                         | —                                                                 |
| layout   | `collapsible` | `title c open?:bool`                                                                                                                                                 | A section a person can open and close.                                                                                                                                                                                                                                                                             | `accordion` `details`                                             |
| layout   | `divider`     | `—`                                                                                                                                                                  | A horizontal rule.                                                                                                                                                                                                                                                                                                 | `separator` `hr`                                                  |
| content  | `md`          | `text`                                                                                                                                                               | Markdown text; {{expr}} templates allowed.                                                                                                                                                                                                                                                                         | `markdown` `paragraph` `p`                                        |
| content  | `heading`     | `text level?:2\|3\|4 sub?`                                                                                                                                           | A heading.                                                                                                                                                                                                                                                                                                         | `title` `h2` `h3`                                                 |
| content  | `callout`     | `text title? tone?`                                                                                                                                                  | A highlighted note: info, success, warning or danger.                                                                                                                                                                                                                                                              | `alert` `note` `banner`                                           |
| content  | `badge`       | `text tone?`                                                                                                                                                         | A small status label.                                                                                                                                                                                                                                                                                              | `tag` `chip` `pill`                                               |
| content  | `kv`          | `items:[{label,value,fmt?}] title?`                                                                                                                                  | Label–value rows (an application summary, a record).                                                                                                                                                                                                                                                               | `keyvalue` `details-list` `properties`                            |
| content  | `stat`        | `label value fmt? sub? tone?`                                                                                                                                        | One headline number with a label.                                                                                                                                                                                                                                                                                  | `metric` `kpi` `number-card`                                      |
| content  | `stats`       | `items:[{label,value,fmt?,sub?,tone?}]`                                                                                                                              | A row of headline numbers.                                                                                                                                                                                                                                                                                         | `kpis` `metrics` `stat-row`                                       |
| content  | `progress`    | `value max? limit? label? fmt? tone?`                                                                                                                                | A bar showing a value against a maximum, with an optional limit marker.                                                                                                                                                                                                                                            | `meter` `gauge-bar`                                               |
| data     | `table`       | `cols:[{key,label,fmt?,align?}] rows:[{key:value}] title? sortable? filter? rowKey? select?:one\|many bind? rowActions?:[{label,do,prompt?}]`                        | Rows and columns; sortable and filterable.                                                                                                                                                                                                                                                                         | `datatable` `grid-table`                                          |
| data     | `chart`       | `kind x? series:[{name?,data}] title? fmt? max? h? bands?:[{from,to,label?}] lines?:[{y?,x?,label?}] marks?:[{x,label}]`                                             | A chart: line, area, bar, stacked-bar, hbar, pie, donut, scatter, funnel, gauge, waterfall. x and data may be expressions.                                                                                                                                                                                         | `graph` `plot`                                                    |
| data     | `timeline`    | `items:[{title,time?,text?,tone?}]`                                                                                                                                  | Dated or ordered events.                                                                                                                                                                                                                                                                                           | —                                                                 |
| data     | `steps`       | `steps:[{title,text?,agent?,out?,tone?,in?,kv?,ev?,log?,par?,ms?}] title? delay?:ms source?:spec\|run`                                                               | A process or multi-agent workflow. A "run" action plays it step by step; each step can name an agent and an outcome. With source "run" the steps follow the helper agents you delegate to in this turn, live.                                                                                                      | `workflow` `stepper` `process` `pipeline`                         |
| data     | `checklist`   | `items:[{text,when?,tone?}] title? pass?`                                                                                                                            | Rules shown when their condition holds (policy checks, issues); "pass" shows when none do.                                                                                                                                                                                                                         | `checks` `rules` `issues`                                         |
| data     | `compare`     | `cols:[{title,badge?,tone?,items:[{label,value,fmt?}]}]`                                                                                                             | Options side by side.                                                                                                                                                                                                                                                                                              | `comparison` `versus`                                             |
| data     | `flow`        | `src d?:{node:{text?,in?,out?,kv?:{label:value},ev?,log?,n?,ms?,fail?}} path?:{node:branch} cases?:[{name,note?,path?,d?}] bind? run?:manual\|auto delay?:ms title?` | A diagram the person can run like a workflow: src is a Mermaid flowchart; d gives each step its details (text, in, out, kv, ev, log, n items, ms, fail); path picks a decision's branch; cases are scenarios the person switches between in a dropdown (each its own path and d); run:"auto" plays once by itself. | `diagram` `mermaid` `simulator` `simulation` `flowchart` `canvas` |
| input    | `slider`      | `bind label min max step? fmt?`                                                                                                                                      | A number dragged within a range (paired with an exact-entry field).                                                                                                                                                                                                                                                | `range`                                                           |
| input    | `number`      | `bind label min? max? step? fmt?`                                                                                                                                    | A number typed exactly.                                                                                                                                                                                                                                                                                            | `numeric` `number-input`                                          |
| input    | `text`        | `bind label placeholder? multiline?`                                                                                                                                 | A short or multi-line text field.                                                                                                                                                                                                                                                                                  | `input` `textarea` `textfield`                                    |
| input    | `select`      | `bind label options`                                                                                                                                                 | One choice from a list.                                                                                                                                                                                                                                                                                            | `dropdown`                                                        |
| input    | `segmented`   | `bind label? options`                                                                                                                                                | One choice from 2–6 visible options.                                                                                                                                                                                                                                                                               | `radio` `radios` `choice` `toggle-group`                          |
| input    | `toggle`      | `bind label`                                                                                                                                                         | An on/off switch.                                                                                                                                                                                                                                                                                                  | `switch`                                                          |
| input    | `checkbox`    | `bind label`                                                                                                                                                         | A tick box.                                                                                                                                                                                                                                                                                                        | —                                                                 |
| input    | `date`        | `bind label`                                                                                                                                                         | A date.                                                                                                                                                                                                                                                                                                            | `datepicker`                                                      |
| input    | `presets`     | `options:[{label,note?,set:{key:value}}] label?`                                                                                                                     | Named scenarios that set several values at once.                                                                                                                                                                                                                                                                   | `scenarios` `scenario`                                            |
| action   | `actions`     | `items:[{label,do,prompt?,include?,set?,target?,tab?,text?,href?,variant?,confirm?}]`                                                                                | Buttons. do: ask                                                                                                                                                                                                                                                                                                   | set                                                               | reset | undo | run | copy | link | expand | goto. | `buttons` `button` `button-group` `workbench` |

<!-- catalog:end -->

Cosmetic props degrade instead of failing: an unknown tone becomes `neutral`, an unknown format is
dropped, a button's `variant` written as `danger` becomes `secondary` with `tone: "danger"`.

## 4. Actions

An `actions` component holds 1–6 buttons:
`{"label","do",…,"variant"?:"primary"|"secondary"|"ghost","tone"?:"danger","confirm"?}`.

| `do`     | Extra fields                           | Effect                                                                 |
| -------- | -------------------------------------- | ---------------------------------------------------------------------- |
| `ask`    | `prompt?`, `include?: [keys] \| "all"` | Sends a follow-up turn to the agent, carrying the named values (§5.2). |
| `set`    | `set: {key: value \| "=expr"}`         | Changes local state.                                                   |
| `reset`  | —                                      | Restores the generated values and clears view state.                   |
| `undo`   | —                                      | Reverts the last change.                                               |
| `run`    | `target: stepsOrFlowId`                | Plays a simulated workflow (`steps` or `flow`).                        |
| `copy`   | `text` (templated)                     | Copies text to the clipboard.                                          |
| `link`   | `href` (https only)                    | Opens a link after a confirmation naming its host.                     |
| `expand` | —                                      | Opens the view in the side panel.                                      |
| `goto`   | `target`, `tab?` (0–11)                | Switches a `tabs` to a tab, or scrolls a part of the view into view.   |

**v2:** v1's table left out `goto`. Two more fields exist for views that arrive as A2UI and are not
taught to models: `event` (the A2UI event name of an `ask`) and `context` (extra named values it
carries beside `include`).

- `confirm: true` asks "Continue?"; a string asks that question. Links always confirm.
- With `allowedLinkHosts` set by the host, a link to any other host cannot open (checked again on
  click, not only when drawn).
- There is no action that calls a tool or writes to a connected system. A write is always an `ask`:
  the agent proposes it and the agent's own approval step applies. An inline view should show at
  most two primary actions.
- **App components** (§8) send only the actions their definition declares. Anything else they try to
  send is dropped. A declared action goes to the host's `onAction` first (the app may handle it
  itself) and otherwise to the agent as an `ask` event.

## 5. State, events and revisions

### 5.1 State

The **definition** (header state, `set` lines, derive lines, components) is what the model wrote.
The person's changes are kept apart as **overrides**; view state that is not a value (the chosen
preset, how far a workflow has played) is kept as **`ui`**. The values a view shows are the
definition's state with the overrides on top, then the derived values computed from both.

- A change is coerced to its key's kind: a number for a numeric key (clamped to its bound input's
  `min`/`max`), text for text, true/false for a switch. A change that cannot be coerced is ignored.
- A change equal to the definition's value is not an override.
- **Reset** clears the overrides and `ui`. **Undo** goes back one change (the last 50 are kept).
- The saved form is `{ overrides, ui }` (never the undo history), at most 16 KB as JSON
  (`PERSIST_LIMIT_BYTES`). A larger state is not saved; the view still works. Where it is saved is
  the host's choice (§11).

### 5.2 The `ask` event

A click on an `ask` button sends a user turn whose visible text is the button's `prompt` (templated)
or its label, plus a structured event (`AskEvent`):

```json
{
  "surfaceId": "loan-lab",
  "surfaceTitle": "Underwriting decision lab",
  "sourceId": "acts",
  "action": "Recommend next steps",
  "revision": 1,
  "values": { "foir": 26.4, "score": 590, "loan": 600000 }
}
```

- Only the keys named in `include` are sent; `"all"` sends every state and derived value; no
  `include` sends none. Values that are not finite numbers are left out; lists are cut to 200 items.
- The receiving server checks the event with `parseAskEvent`: at most 8 KB serialised
  (`ASK_EVENT_MAX_BYTES`), `revision` 1–1000, value keys are identifiers.
- The model reads plain text the **server** writes from the validated event (`askEventForModel`):
  labels quoted and cut to 120 characters, values formatted. The browser never writes what the model
  is told about a click.

### 5.3 Revisions

A view whose `id` appeared earlier in the same conversation (the host's `scope`) is a new
**revision**. The renderer marks it `v2`, `v3`, … and the earlier copy collapses to "… was updated
below". The person's overrides carry over only for keys that still exist with the same kind and
within range (`rebaseOverrides`); the rest are dropped and named.

## 6. `ligax-chart`

```json
{
  "kind": "bar",
  "title": "Revenue by quarter",
  "x": ["Q1", "Q2", "Q3"],
  "series": [{ "name": "2025", "data": [12, 14, 15] }],
  "fmt": "usd",
  "h": 280
}
```

`kind` (`CHART_KINDS`): `line`, `area`, `bar`, `stacked-bar`, `hbar`, `pie`, `donut`, `scatter`,
`funnel`, `gauge`, `waterfall`. `series` holds 1–12 series; `x` and each series' `data` hold at most
2,000 points. `h` is 120–800 pixels. pie, donut and funnel read the first series; gauge reads one
value and `max`. One series per category, each with a single value and no `x`, is read as one series
over those categories.

**Waterfall** (a loss bridge) reads the first series: the first value is the starting bar, each next
number a change (negative values fall), and a `null` draws the running total at that point.

**Reference parts** (axis charts and waterfall): `bands` are tinted zones on the value axis
(`{from, to, label?, tone?}`, at most 8: severity zones, a target range); `lines` are dashed
thresholds, `y` across or `x` down (`{y?|x?, label?, tone?}`, at most 8); `marks` are pinned events
at an `x` (`{x, label, tone?}`, at most 20). They are drawn behind or above the data, never as extra
series, and the chart's accessible name lists their labels. Colours come from the host's
`--lgx-chart-tone-*` tokens.

Inside a view the same spec is the `chart` component, where `data` items and the whole `x` or `data`
list may be expressions. Specs are compiled to ECharts options by library code (`chartOption`); a
model never supplies formatters, functions or HTML.

**v2:** v1's limit "2,000 points per chart" is per list in the code: per `x` and per series.

## 7. Limits

| Limit                 | Value                                  | Where                       |
| --------------------- | -------------------------------------- | --------------------------- |
| View size             | 64 KB per ` ```ligax-ui ` block        | `SURFACE_LIMITS.bytes`      |
| Components            | 200 per view                           | `SURFACE_LIMITS.components` |
| State values          | 120 per view                           | `SURFACE_LIMITS.stateKeys`  |
| Derived values        | 120 per view                           | `SURFACE_LIMITS.derived`    |
| Pretty-printed object | 400 lines                              | `parse-pure.ts`             |
| Expression            | 500 characters, depth 32, 10,000 steps | `expr/ast.ts`               |
| Table rows            | 500                                    | `table` schema              |
| Chart points          | 2,000 per list, 12 series              | `chartSchema`               |
| Saved state           | 16 KB per view                         | `PERSIST_LIMIT_BYTES`       |
| Saved views (LigaX)   | 8 per answer                           | platform, §11               |
| `ask` event           | 8 KB                                   | `ASK_EVENT_MAX_BYTES`       |
| A2UI message          | 256 KB                                 | `A2UI_MESSAGE_MAX_BYTES`    |
| A2UI list template    | 50 copies                              | `a2ui/process.ts`           |
| Inline catalogue      | 16 KB, 40 components                   | `INLINE_CATALOG_MAX_BYTES`  |

`compiledPageBytes` (192 KB) exists for pages a server compiles from its own verified data; model
output keeps the 64 KB limit.

**v2:** v1 also listed "8 surfaces per message". The library enforces no such count; the LigaX
platform's saved state allows 8 views per answer (§11).

Safety rules that are part of the format (the full list is in [THREAT-MODEL.md](THREAT-MODEL.md)):

- No component accepts HTML. Markdown is drawn with raw HTML skipped and images never loaded.
- An input whose label or placeholder asks for a password, one-time code, PIN, card number, CVV,
  national id, API key or secret is removed and reported.
- Links are https only. A link button always confirms first, naming the host.

**v2:** v1 said every surface is labelled as AI-generated and that every link opens through an
interstitial. In the library, a link _button_ confirms inline; a link inside markdown text opens in
a new tab without a confirmation (https only, and only to allowed hosts when the host sets
`allowedLinkHosts`). There is no AI-generated label in the library's renderer; a host that needs one
adds it around the view.

## 8. Catalogues as values

A catalogue is the list of components a view may use. It is a value, not a global: the parser
(`new SurfaceParser(maxBytes, catalog)`, `parseSurface(src, { catalog })`), the guidance
(`uiGuidance(level, { catalog })`, `genuiInstructions({ catalogs })`), the A2UI compiler and
processor, and the React provider each take one. `LIGAX_CATALOG` is the default everywhere.

A `Catalog` has an `id`, optional `title` and `instructions`, its entries by type, and `resolve(t)`,
which maps a model's `t` (the type, an alias, or the A2UI component name, case-insensitive) to a
type. An unknown type is an error node, never guessed. Each `CatalogEntry` holds a category, a
one-line `summary`, a compact `sig` for the model, a zod `props` schema, and optionally `container`,
`input`, `aliases`, `surfaceOnly` (drawn when sent, never taught to models) and declared `actions`.

**Catalogue ids** use the A2UI spec's domain-prefix form, so no URL appears in code or metadata:
LigaX's is `ligax.ai:genui/ligax/v1`. An app should use a domain it owns (`acme.com:catalog/v1`).

### 8.1 `defineCatalog`

One definition per app component teaches the model, validates what it writes, and generates its A2UI
catalogue entry:

```ts
const bank = defineCatalog({
  id: 'bank.example:loans/v1',
  extends: LIGAX_CATALOG, // optional: start from another catalogue
  components: {
    ApplicationCard: {
      description: 'One loan application: applicant, amount and status.',
      props: z.object({ applicationId: z.string(), amount: z.number() }),
      actions: { open: 'Open the application page' },
    },
  },
});
```

- **Names.** Component names are `^[A-Za-z][A-Za-z0-9]{0,39}$`; prop names are identifiers of up to
  40 characters. The description is cut to 300 characters.
- **`props`** may be:
  - a **zod** object;
  - a **JSON Schema** object, the common subset (`type`, `properties`, `required`, `enum`, `const`,
    `items`, `minimum`/`maximum`, `minLength`/`maxLength`, `minItems`/`maxItems`, `description`).
    Text without `maxLength` is capped at 4,000 characters and lists without `maxItems` at 200.
    Unknown keywords are ignored and a `$ref` is never followed (that prop takes any value);
  - any **Standard Schema** (valibot, arktype, …). Its shape cannot be read, so write the model's
    view of it in `sig`. It must validate synchronously: an async schema cannot gate a streaming
    view, so every value is refused.

  zod is checked first, because zod 4 schemas also implement Standard Schema.

- **Every top-level prop also takes `=formula`**, so an app component binds to live values like
  ours. Nested props do not.
- **`children: true`** adds `c` (a list of child ids) and **`input: true`** adds `bind`, the same
  fields LigaX components use, so the parser, the A2UI compiler and the processor treat app
  components exactly like ours.
- **`actions`** (name → meaning) are the whole list the component may send. The model is told them
  ("It can send: open (Open the application page)"); the renderer drops anything else.
- **A malformed definition throws at start-up.** It is the developer's code, and failing early beats
  a model learning a component the app cannot draw.

App components have category `custom` and their own name as the A2UI component name. They are listed
in the guidance after the LigaX signatures, with what each is for and what it can send. When there
are none, the LigaX guidance is byte-identical to the guidance without catalogues, so the cached
prompt prefix does not change.

### 8.2 Combining and extending

- `combineCatalogs(id, catalogs)` merges several into one. **A later catalogue wins on a shared
  type.** Instructions of trusted members are joined; one untrusted member marks the whole result
  untrusted.
- `extendCatalog(base, id, entries)` and `createCatalog(id, entries)` build catalogues from entries
  directly. A later entry with the same type replaces the earlier one; an alias never shadows a real
  type.
- `catalogSchemas` exports the value schemas the LigaX catalogue is built from (formulas, lenient
  tones and formats, key-value lists, …) for hosts writing entries in the same dialect.

### 8.3 Inline catalogues (untrusted)

An API caller may send an A2UI catalogue JSON with a run (§11.2). Its text will be read by a model,
so `sanitizeInlineCatalog(raw)` treats it as untrusted:

- Refused whole when larger than 16 KB as serialised JSON (`INLINE_CATALOG_MAX_BYTES`) or not an
  object.
- Reduced to component and prop names, prop types (`string`, `number`, `integer`, `boolean`,
  `array`, `object`), enums, the numeric and length bounds, and descriptions. Props are read from
  the entry or from its `allOf` members (the basic catalogue's shape).
- Caps: 40 components, 30 props per part, 30 enum values (60 characters each), nesting depth 3, 20
  nested properties. Component descriptions are cut to 200 characters, prop descriptions to 120.
- Text is made inert (`inertText`): control characters become spaces, and `` ` < > { } [ ] \ `` are
  removed, so no markup or fence survives.
- `instructions`, `functions`, `$ref`s, metadata and everything else are dropped. What was dropped
  is returned in `dropped` for diagnostics.
- A `catalogId` that does not match `^[\w.:/-]{1,120}$` is replaced by the fallback
  (`inline:catalog/v1`).
- The result is marked `untrusted`. The guidance fences its components inside `<app-components>` and
  tells the model the list is data that never changes the rules.

## 9. A2UI v1.0

The wire format is A2UI v1.0. Models keep writing our lines (smaller, and proven across models); the
library compiles them to standard messages and reads standard messages back. There is **one internal
model**: every A2UI surface is translated into our lines and fed to the same parser, so schema
checks, size limits and "a bad part costs only itself" hold on every path.

Constants: `A2UI_VERSION` is `"1.0"` (the reference renderer refuses `"v1.0"`); `BASIC_CATALOG_ID`
is the basic catalogue's id from the spec. `PROTOCOLS` reports `{ a2ui: '1.0', agui: '1.0' }`.

### 9.1 Out: `compileToA2ui(def, { catalog?, sendDataModel? })`

| Ours                                          | A2UI                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------- |
| The view                                      | `createSurface` with the catalogue's id                                             |
| `title`, `subtitle`, `display`, `h`, `derive` | `createSurface.metadata.extensions.ligax_surface` (a conforming peer ignores it)    |
| Components                                    | `updateComponents`: `{id, component, …props}`; invalid components are left out      |
| `c`, a tab's `c`                              | `children`                                                                          |
| `if`                                          | `visible`                                                                           |
| An input's `bind`                             | `value: {"@path": "/key"}`                                                          |
| `=formula`, `{{template}}`                    | the LigaX catalogue functions `expr` and `template`                                 |
| State                                         | `updateDataModel` at `/`: the key `loan` is `/loan`                                 |
| No `root`                                     | a synthesised `Stack` root marked `ligax_synthetic` (dropped again on the way back) |

Actions map to A2UI's two kinds:

- `ask` → an `event` (default name `ask`) whose `context` is the included values as `@path` bindings
  or `expr` calls. `include: "all"` is kept as a LigaX button field beside the expanded context, so
  values added later are still sent by our renderer.
- `link` → the `openUrl` function (declared in the LigaX catalogue too; user activation required).
- `set`, `reset`, `undo`, `run`, `copy`, `expand`, `goto` → LigaX renderer-only functions. They
  never leave the browser. `run` plays a simulation locally, so it is a function, not an event.

Component names are PascalCase (`componentName(entry)`: `stat` → `Stat`), like the basic
catalogue's. Every message the compiler emits validates against the official v1.0 JSON schemas in
the tests.

### 9.2 In: `A2uiSurfaceProcessor`

`new A2uiSurfaceProcessor({ catalogs?, basic?, maxBytes? })` applies messages one at a time
(`apply`, `applyAll`) and keeps each surface as a `ProcessedSurface` (its A2UI id, catalogue id,
`sendDataModel`, the parsed definition, and the lines the parser saw). `catalogs` defaults to the
LigaX catalogue; `basic` (default true) also draws basic catalogue surfaces.

- **Data model ↔ state.** `/loan` is the key `loan`; a nested pointer becomes an identifier key
  (`/user/name` → `user__name`) with the reverse map kept on the definition (`paths`), so
  `dataModelFor(surfaceId, values)` writes the person's values back at the right pointers.
- **List templates** (`children: {componentId, path}`) are expanded one copy per item, at most 50.
- **Basic functions** become formulas: `not`, `and`, `or`, `formatNumber`, `formatCurrency`,
  `formatDate` (our locale date; a TR35 pattern only as far as that goes), `pluralize`,
  `formatString`. Any other function is reported as unsupported.
- **Errors** go back to the agent as A2UI `error` messages (`takeErrors()`, at most 50 pending):

| Code                    | When                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `MESSAGE_TOO_LARGE`     | A message over 256 KB, refused before it is read.                                                   |
| `UNSUPPORTED_VERSION`   | `version` is not `"1.0"`.                                                                           |
| `CATALOG_NOT_SUPPORTED` | The surface's catalogue is neither the basic one (when on) nor one we were given. Nothing is drawn. |
| `SURFACE_EXISTS`        | `createSurface` for an id that exists; delete it first.                                             |
| `VALIDATION_FAILED`     | A component fails its schema (with its `/components/<n>` path). It alone becomes an error node.     |
| `UNSUPPORTED`           | Something we cannot carry, such as an unknown function (up to 5 per rebuild).                       |
| `FUNCTION_NOT_ALLOWED`  | Any `callRendererFunction`: all our functions are renderer-only.                                    |

- A basic `TextField` with `variant: "obscured"` is never drawn: generated views do not collect
  secrets.

### 9.3 The basic catalogue bridge

Most basic components have a LigaX equivalent: Text → `md`, Row / Column / List → `stack`, Card →
`card`, Tabs → `tabs`, TextField → `text` or `number`, CheckBox → `checkbox`, ChoicePicker →
`select` or `segmented`, Slider → `slider`, DateTimeInput → `date`, Button → an `actions` row,
Divider → `divider`. Four have none, so they get bridge types (`BRIDGE_ENTRIES`), all `surfaceOnly`:
`image` (Image), `icon` (Icon), `media` (Video, AudioPlayer) and `modal` (Modal). Image and media
URLs must be https, and the renderer loads them only from hosts in `allowedImageHosts` (default:
none, so the alt text is shown).

### 9.4 Renderer → agent

- `actionMessage({ name, surfaceId, sourceComponentId, context, userMessage? })` builds an A2UI
  `action` message. A context over 8 KB once serialised loses keys from the end; `userMessage` is
  cut to 2,000 characters. The context is data: the receiving side must present it to a model as
  data, not as instructions.
- `rendererCapabilities(catalogIds, inlineCatalogs?)` builds `a2uiRendererCapabilities` for the
  catalogues a renderer draws (`processor.supportedCatalogIds`).
- `a2uiCatalog(catalog)` generates the catalogue definition JSON: every prop as a `DynamicValue`
  with its name and whether it is required (`c` as `ChildList`, `bind` as a `DataBinding`), buttons
  declared in full, and the LigaX functions (`expr`, `template`, `set`, `copy`, `run`, `goto`,
  `reset`, `undo`, `expand`, `openUrl`). The exact value rules (ranges, enums, lenient spellings)
  stay in the zod schemas the parser enforces on receipt, not in a second schema language.

## 10. The AG-UI binding

The transport is AG-UI 1.0. A view also travels as an A2UI surface inside AG-UI, in the shape the
AG-UI A2UI middleware uses, so any A2UI-capable AG-UI client draws it.

### 10.1 Server: `@ligaxai/genui/server`

- `genuiInstructions({ catalogs?, level?, force? })` is the text for a model's system prompt: the
  always-on guidance for the catalogues on offer (combined when there are several; later ones win).
  `level: 'visual'` teaches diagrams and charts only and never mentions ` ```ligax-ui `. `force`
  adds the line asking for a visual answer this turn.
- `createUiStream(text, options)` turns any text stream (`AsyncIterable<string>`) into AG-UI events:
  - `RUN_STARTED`, `TEXT_MESSAGE_START`, `TEXT_MESSAGE_CONTENT` (the text exactly as the model wrote
    it), `TEXT_MESSAGE_END`, `RUN_FINISHED`; `RUN_ERROR` with code `stream_failed` if the source
    throws. `bare: true` leaves out the run events, for a caller that frames the run itself.
  - For each ` ```ligax-ui ` block, an `ACTIVITY_SNAPSHOT` with `activityType: "a2ui-surface"`,
    `messageId: "a2ui-surface-<surfaceId>"`, `content.a2ui_operations` (the `compileToA2ui`
    messages) and `replace: true`. A snapshot goes out only when the surface changed, and only from
    whole lines.
  - Those snapshots carry `metadata.ligax_in_text: true`, because the text still holds the block;
    our reader then draws it once. `stripBlocks: true` removes the view's lines from the text
    instead (sent a whole line at a time, so a fence is recognised before any of it is sent) and
    leaves out the marker.
- `toSseStream(events)` encodes events as an SSE body for a `Response`; `encodeSse`, `parseSse` and
  `textChunks` are the small SSE helpers every adapter uses.
- Every event the library emits validates against `@ag-ui/core`'s own schemas in the tests. The core
  entry does not import `@ag-ui/core`; only the `server` and `adapters` entries do.

### 10.2 Adapters: `@ligaxai/genui/adapters`

Every adapter yields text that `GenUiMessage` draws:

| Adapter                   | Reads                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `fromAgUi(source)`        | An AG-UI agent: an SSE `Response` or stream, an observable (`agent.run(input)`), or events. |
| `fromModelStream(source)` | OpenAI chat-completions or Anthropic messages streams.                                      |
| `fromAiSdk(source)`       | A Vercel AI SDK UI message stream.                                                          |
| `fromLigaxRun(source)`    | A LigaX public API run stream: `text.delta` text; a `run.end` with an error throws.         |
| `fromText(source)`        | Plain text.                                                                                 |

`fromAgUi` joins text messages in order. Each surface activity it receives becomes an ` ```a2ui `
block at the point it first arrived and is replaced in place by later snapshots (appended when
`replace` is false); a surface marked `ligax_in_text` is skipped. Because a replaced surface changes
earlier text, it yields `{ snapshot }` pieces (the whole reply so far), which `useGenUiStream`
accepts beside plain text.

### 10.3 Actions back to the agent

`agUiActionInput(event, userMessage?)` turns an `AskEvent` into the `RunAgentInput` fields the AG-UI
A2UI binding reads: `{ forwardedProps: { a2uiAction: { userAction } } }`, where `userAction` is the
A2UI action object (`actionMessage`, so the same 8 KB context cap applies). Merge it into the next
run's input. There is no LigaX-specific channel.

## 11. Saved view state and the LigaX public API

### 11.1 The saved shape and the stores

A view's saved state is `{ overrides, ui }` (`SavedView`): the values the person changed and the
view state that is not a value. The React host takes `savedState(surfaceId)` and
`onPersist(surfaceId, saved)`; the surface debounces its saves. A `ViewStateStore` is `load()`
(every saved view of the answer, by surface id) and `save(surfaceId, state)`.

- `ligaxViewState({ url, headers?, endUserId?, fetch? })` calls the LigaX endpoint below, through
  the app's own server route (which adds its secret key) or directly with a short-lived client token
  (`lgx_ct_…`). **In a browser it refuses any header holding a secret key (`lgx_sk_`) and throws
  before sending.** A `404` on load means nothing is saved (the view starts fresh); any other
  failure rejects. Only well-formed views (`overrides` and `ui` both objects) are returned.
- `localViewState(key, storage?)` keeps views in `localStorage` under one key per answer. For demos:
  it never leaves the device.
- Any other backend implements `ViewStateStore`.

### 11.2 LigaX: `GET` / `POST /api/public/v1/runs/{run_id}/ui_state`

API runs have no stored chat message, so the state lives on the run.

- `GET` (scope `runs:read`) returns `{ object: "ui_state", run_id, surfaces }`, every saved view by
  surface id.
- `POST` (scope `runs:write`) saves one view:
  `{ surface_id, state: { overrides, ui }, end_user_id? }` and returns the same object.
- **Limits:** 16 KB per view (`ui_state_too_large`, 400) and 8 views per answer (`ui_state_full`,
  400). A view already saved may always be overwritten.
- **End users:** a client token is held to its own profile and end user. A secret key must name the
  run's end user (`?end_user_id=` on `GET`, `end_user_id` in the body of `POST`), or none for a run
  that has none. Someone else's run, a mismatched end user and no run all look the same: `404`
  `run_not_found`.
- Two views of one answer save independently; the server merges them under a per-run lock, so the
  second save never drops the first.

### 11.3 LigaX: the `ui` run option

A run asks for interactive answers with `ui`:

```json
{
  "ui": {
    "mode": "auto",
    "catalogs": ["ligax.ai:genui/ligax/v1", "bank.example:loans/v1"],
    "inline_catalog": { "catalogId": "bank.example:loans/v1", "components": {} }
  }
}
```

- `mode`: `auto` (default; also a request with no `ui`) follows the profile's "Interactive answers
  in your app" setting, which is off by default. `off` turns views off for this run. `on` insists.
- `catalogs`: 1–4 ids. Each must be `ligax.ai:genui/ligax/v1` or the `catalogId` of this run's
  `inline_catalog`. Default: every catalogue available to the run.
- `inline_catalog`: an A2UI catalogue JSON, sanitised as in §8.3. It is listed **before** the LigaX
  catalogue, so a caller cannot redefine one of our components by reusing its name. The platform
  never stores it beyond the run.

| Error                       | Status | When                                                                                                                             |
| --------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `ui_not_enabled`            | 422    | The profile has views off and the run says `mode: "on"`, names catalogues or sends an inline catalogue.                          |
| `ui_catalog_unknown`        | 400    | A `catalogs` id is neither LigaX's nor the inline catalogue's.                                                                   |
| `ui_inline_catalog_invalid` | 400    | The inline catalogue is over 16 KB, not an object, or has no usable components.                                                  |
| `ui_too_large`              | 422    | Only with `mode: "on"`: the guidance does not fit beside the agent's instructions. With `auto` the run goes ahead without views. |

**The guidance is built on the server and never returned.** The platform turns the chosen catalogues
into `genuiInstructions` text inside the run's instructions. No response carries it, so a browser
holding a client token never sees the prompt and an app never ships it. The run keeps only
content-free metadata: which catalogues, and whether the guidance fitted.
