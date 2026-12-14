# How views work

This guide explains, in plain words, what a model writes to draw a view and what happens to it. You
do not need it to use the library: the instructions that teach a model the format are generated for
you. Read it when you want to understand an answer, write instructions for your own agent, or debug
a view that does not look right.

The complete, formal rules are in the [specification](../SPEC.md).

## A view is a few lines inside a normal answer

A model answers in markdown, as always. When a screen would help, it adds a fenced block:

````md
Here is the calculator. Move the sliders to try other amounts and terms.

```ligax-ui
{"v":1,"id":"loan","title":"Loan repayment","state":{"amount":25000,"rate":7,"months":36}}
{"derive":{"monthly":"pmt(rate / 1200, months, amount)","interest":"monthly * months - amount"}}
{"id":"root","t":"stack","c":["inputs","figures","acts"]}
{"id":"inputs","t":"grid","cols":2,"c":["amount","months"]}
{"id":"amount","t":"slider","bind":"amount","label":"Loan amount","min":5000,"max":100000,"step":1000,"fmt":"usd"}
{"id":"months","t":"slider","bind":"months","label":"Term","min":12,"max":72,"step":6,"fmt":"months"}
{"id":"figures","t":"stats","items":[{"label":"Monthly payment","value":"=monthly","fmt":"usd"},{"label":"Total interest","value":"=interest","fmt":"usd"}]}
{"id":"acts","t":"actions","items":[{"label":"Explain these numbers","do":"ask","include":["amount","months","monthly"],"variant":"primary"},{"label":"Reset","do":"reset","variant":"ghost"}]}
```

At 36 months the payment is about $772 a month.
````

![The view these lines draw](../images/loan-calculator.png)

A view never replaces the written answer. The text around it still explains the result, so the
answer makes sense even where views cannot be shown.

## Line by line

Each line is one JSON object. There are four kinds:

| Line                                        | Recognised by | What it does                                                              |
| ------------------------------------------- | ------------- | ------------------------------------------------------------------------- |
| `{"v":1,"id":"loan","title":…,"state":{…}}` | `"v"`         | The **header**: the view's id, title and starting values.                 |
| `{"derive":{"monthly":"…"}}`                | `"derive"`    | **Calculated values**, worked out from the starting values with formulas. |
| `{"set":{"key":value}}`                     | `"set"`       | More starting values.                                                     |
| `{"id":"amount","t":"slider",…}`            | `"t"`         | A **component**: its id, its type (`t`) and its props.                    |

In the example:

1. The **header** says the view is called `loan` and starts with `amount` 25,000, `rate` 7 and
   `months` 36.
2. The **derive** line works out `monthly` with the `pmt` payment formula, and `interest` from it.
3. `root` is a `stack` (one thing under another) holding three parts. `c` lists a component's
   children by id.
4. Two **sliders** are bound to `amount` and `months`. `bind` is the value a slider reads and
   changes.
5. **stats** shows two figures. `"=monthly"` starts with `=`, so it is a formula, not text.
6. **actions** holds two buttons: one asks the agent, one resets the sliders.

When the person drags the term slider, `months` changes, `monthly` and `interest` are worked out
again, and the figures update. All of this happens in the browser, with no new AI call.

## Values: plain, formula or template

A prop can hold three kinds of value:

| Kind     | Looks like                         | Example                                            |
| -------- | ---------------------------------- | -------------------------------------------------- |
| Plain    | Any JSON value                     | `"label":"Term"`, `"max":72`                       |
| Formula  | A string starting with `=`         | `"value":"=monthly * 12"`                          |
| Template | Text with `{{ }}` around a formula | `"text":"You pay {{fmt(monthly, 'usd')}} a month"` |

`if` hides a component while its formula is false: `"if":"months > 60"`.

## Formulas

Formulas use a small, safe language. It has no access to the page, the network or your data, and
nothing is ever run with `eval`.

- **Values:** numbers, text in quotes, `true`, `false`, and lists like `[1, 2, 3]`.
- **Operators:** `+ - * / % ^`, comparisons `== != < <= > >=`, logic `&& || !` (or `and`, `or`,
  `not`), and `condition ? a : b`.
- **Names:** any starting value or calculated value, by name.

Functions:

| Group   | Functions                                                                                                         |
| ------- | ----------------------------------------------------------------------------------------------------------------- |
| Math    | `min`, `max`, `abs`, `round(x, digits?)`, `floor`, `ceil`, `sqrt`, `pow`, `clamp(x, lo, hi)`, `sum`, `avg`, `len` |
| Finance | `pmt`, `pv`, `fv`, `nper`, `npv` (spreadsheet conventions; `pmt` returns a positive payment)                      |
| Series  | `range(start, end, step?)`, `growth(start, rate, periods)`, `balance(principal, rate, periods)`                   |
| Logic   | `if(condition, a, b)`                                                                                             |
| Text    | `fmt(value, format)`, `concat(…)`                                                                                 |

A rate in a finance function is **per period**. For a monthly payment at 7% a year, write
`rate / 1200` (7 ÷ 100 ÷ 12).

If a formula fails (a typo, a division by zero), that one value shows "—". The rest of the view
still works.

## Formats

`fmt` controls how a number is shown:

| Format                                    | Example              |
| ----------------------------------------- | -------------------- |
| `num`, `int`                              | 1,234.5 · 1,235      |
| `pct` (the value is already a percentage) | 26.4 → 26.4%         |
| `ratio` (the value is a fraction)         | 0.264 → 26.4%        |
| `usd`, `eur`, `gbp`, `inr`, `aed`, `sar`  | $771.93 · ₹1,00,000  |
| `cur:XXX` (any ISO 4217 currency code)    | `cur:JPY` → ¥120,000 |
| `compact`                                 | 1,200,000 → 1.2M     |
| `date`, `months`, `years`                 | 36 → 36 months       |

Currencies show cents below 1,000 and whole amounts from 1,000 up. Numbers use the locale you set on
the provider (`locale`, default `en-US`); `inr` always uses Indian grouping.

A common mistake: a percentage stored as a fraction (0.114) shown with `pct` appears as "0.1%". Use
`ratio` for fractions, or multiply by 100 in the formula.

## Buttons: the `actions` component

`actions` holds one to six buttons. Each has a `label` and a `do`:

| `do`     | What it does                                                                 |
| -------- | ---------------------------------------------------------------------------- |
| `ask`    | Sends a follow-up question to the agent, with the values named in `include`. |
| `set`    | Changes values in the view.                                                  |
| `reset`  | Goes back to the values the model wrote.                                     |
| `undo`   | Undoes the last change.                                                      |
| `run`    | Plays a `steps` or `flow` workflow, step by step.                            |
| `copy`   | Copies text to the clipboard.                                                |
| `link`   | Opens an https link, after asking the person.                                |
| `expand` | Opens the view in your app's side panel, if it has one.                      |
| `goto`   | Switches tabs, or scrolls to a part of the view.                             |

No button can call a tool or change a connected system directly. A change is always an `ask`: the
agent proposes it, and the agent's own approval rules apply.

### What the agent receives when someone presses "ask"

The library builds an **ask event**: which button, in which view, and the values named in `include`.
Your server checks it with `parseAskEvent` and writes it for the model with `askEventForModel`.
After the person moved the sliders to $30,000 over 48 months and pressed the button, the model
reads:

```text
[Interactive answer] The person pressed "Explain these numbers" in "Loan repayment" (loan).
Current values:
- amount: 30,000
- months: 48
- monthly: 718.39
```

followed by the question. The browser never writes that text itself, so a button press reaches the
agent as quoted, size-limited values, never as free-form instructions.

## Streaming

Views draw while they arrive. Lines are applied as each one completes, and a half-written line waits
for its end. Components named in `c` that have not arrived yet show a placeholder. A broken line
affects only itself: it is skipped and reported, and the rest of the view draws.

Because each line replaces any earlier line with the same `id`, a model can update a view later in
the same answer, and a new answer can update a view from an earlier one by reusing its id.

## Charts, diagrams and A2UI

Three other kinds of block draw too:

| Block              | What it is                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| ` ```ligax-chart ` | One chart, as one JSON object. The same charts as the `chart` component.                                     |
| ` ```mermaid `     | A Mermaid diagram. Drawn by your app's `renderDiagram`; without one, shown as code.                          |
| ` ```a2ui `        | A2UI v1.0 messages from any A2UI source. See [Any model or agent](any-model.md#a2ui-surfaces-from-anywhere). |

Every other code block is shown as code.

## Limits

Limits keep views fast and safe. When one is reached, the extra part is dropped and reported.

| Limit        | Value                                                  |
| ------------ | ------------------------------------------------------ |
| View size    | 64 KB per block                                        |
| Components   | 200 per view                                           |
| Values       | 120 starting values and 120 calculated values per view |
| Table rows   | 500                                                    |
| Chart points | 2,000 per list, 12 series                              |
| Formula      | 500 characters                                         |
| Saved state  | 16 KB per view                                         |
| Ask event    | 8 KB                                                   |

## Safety rules built into the format

- No component accepts HTML. Markdown is drawn with raw HTML skipped.
- An input that asks for a password, one-time code, PIN, card number, CVV, national id, API key or
  secret is removed. A view cannot be used to collect credentials.
- Links are https only. A link button always asks first, naming the site.

More in the [threat model](../THREAT-MODEL.md).

## Writing instructions for your own agent

You rarely need to. `genuiInstructions()` produces complete instructions from your catalogue, with
worked examples, and LigaX adds them for its agents. If you add your own guidance, keep it about
**when** to draw ("show a calculator whenever the person asks about repayments"), and leave **how**
to the generated instructions.
