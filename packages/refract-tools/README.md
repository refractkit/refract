# @refractkit/tools

Command-line tools for Refract, 0.2 (experimental until M2.1). They plug into core's `refract` bin: install the package in the
project and `refract audit` and `refract explain` work. Without it, they say which package to install.

```sh
npm install -D @refractkit/tools
npx refract audit
```

## `refract audit`

Lists the text/background pairings whose contrast is too low, in every part, state and mode. It loads the project the way
`refract check` does (same config, includes and in-memory build, nothing written, no adapter needed) and reads the pairings from
`checksReport(model)` of `@theme-registry/refract/query`.

```
theme diffract (WCAG 2)
8078 pairings in 12 parts: 6 problems (816 contexts), 192 disabled exempt, 578 not measurable
#ffc8c0 on #e03931  2.97:1 (needs 4.5)  text colors.danger.text[theme=dark]  background colors.danger.pressed  — button.root, 24 contexts, e.g. [theme=dark,tone=danger,kind=outline,pressed]
```

- One line per problem: the text token cell, the background token cell and the colour pair, worst first. The token cell is the colour token
  and the mode cell it was read in: the one to edit. A colour written as a literal has no token, so its raw-theme path is printed.
- The verdict uses the text's resolved size (`fontSize`, `fontWeight`). Large text (24px, or 18.66px and bold) needs 3:1 (WCAG 2) or
  |Lc| 60 (`--apca`); other text needs 4.5:1 or |Lc| 75. A size core cannot know is judged as other text and the line says "size unknown".
- Disabled contexts (`disabled` state or `aria-disabled="true"`) are exempt (WCAG 1.4.3): counted, never a problem.
- "Not measurable": a pairing core cannot know (`currentColor` text, a background image, nothing opaque under a translucent layer).
- `--verbose` lists every context under its problem, the exempt contexts and the pairings that could not be measured.
- `--theme <name>` limits the run to one theme, by the theme's name (not an adapter instance's).
- `--json` prints core's one envelope (`refract`, `command`, `ok`, `counts`, `messages`, `findings`, `result`; see the CLI reference), with `result` as `{ themes: [{ theme, method, checked, parts, rows, problems, exempt, skipped }] }`: every row as `checks` returns it plus
  `verdict` (`pass`, `fail`, `exempt`), `needs`, `size` and `weight`, and the grouped problems. Each theme has `built`. `messages` holds every message of the model-only load (the config's and each theme's notes, warnings and errors, each with its `theme`); what an adapter says and what `check` finds in the project are not in it, so `counts` can be lower than `check --json`'s. A usage error (exit 2) has no `result`.
- Ratios are floored to two decimals (4.499 is 4.49), as core measures them; colours are judged as the build prints them.
- Exit 0 when nothing is a problem, 1 when a pairing is a problem, a theme does not build or the project has an error (an adapter's message
  never counts), 2 for a usage error or a theme name that is no theme.
- No AAA level and no Lc 90 yet.

## `refract explain`

Takes a name the theme printed (a CSS variable, a class or a selector) and answers from the model where it came from. It loads the project
as `audit` does (`loadProject` of `@theme-registry/refract/node`, with `manifest: true` for the printed names; nothing written, no adapter needed)
and reads the part queries of `@theme-registry/refract/query`, never the printed files.

```sh
npx refract explain --variable --acme-color-surface      # the dashes and the prefix are optional: color-surface
npx refract explain '.acme-button[data-acme-button-kind="soft"]:hover'
npx refract explain --class acme-button --state hover --mode theme=dark
```

```
--acme-color-surface = #ffffff (defaults)  from colors.surface
[theme=dark]  #16181d  from colors.surface.modes.theme.dark
[island blue][theme=light]  #ddefff  from colors.blue.ladder  via colors.blue.100
read by
  button.root  background  band base
  button.root  background  band interactive  [hover,not disabled,kind=soft]
```

- A variable: its value at the defaults, one line per mode cell where it differs with the raw-theme path it comes from (`via` the aliases followed to the entry
  that holds the value), the islands that override it (`[island blue]`), and what reads it (the parts, aliases followed to the end, with property, band and
  condition, and the tokens). `--mode theme=dark` names the one cell: the given modes, every other mode the token varies by at its default, said in the line.
  A generated `--_...` variable, a component-local variable (`--acme-card-pad`) and a private padding property name their owner; a mode toggle
  (`--acme-theme-dark`) names its mode and the tokens that vary by it. They come from the manifest's `variables`.
- A class, a class list or a selector (a selector list answers each selector): the part, the context it holds in (axes, states, modes, aria; the parts before it
  are ancestors, with their states) and each declaration that wins there, grouped by band (the non-base bands first) as `property  value  from <raw-theme path>`,
  an inherited one marked, and the token it reads. Properties print as CSS names (`background-color`) and times with their unit. The states are read from the
  state vocabulary's own printed forms (`:hover`, `[aria-pressed="true"]`, the `:where(:disabled, [disabled], [aria-disabled="true"])` list, the `:not(...)` the printer adds).
  `--state hover` and `--mode theme=dark` (both repeatable) add to the context; `--property background` filters.
- An island's attribute in a selector (`[data-acme-brand="blue"] .acme-button`) or `--theme blue` answers from the island's model; an island's axis attributes are
  answered at the axis defaults and said so (the island's model has no axes registry).
- Anything in a selector the theme does not name (`:not(...)`, an unknown pseudo-class or attribute, a tag, a value the axis does not have, a sibling `+`/`~`) is listed as
  `ignored: ...`, never guessed. A name that matches nothing exits 2 with the nearest names.
- A project with several themes answers from each theme that has the name, under `theme <name>`; `--theme <name>` limits the run.
- `--json` prints core's one envelope (`refract`, `command`, `ok`, `counts`, `messages`, `findings`, `result`; see the CLI reference), with `result` as `{ themes: [{ theme, built, island? }], nearest?, answers: [{ theme, island?, target: { kind, text, matched }, context, value?, from?, cells?, islands?, readers?, part?, declarations?, generated?, tokens?, ignored? }] }`; every `when` is an object. `messages` holds every message of the model-only load (the config's and each theme's notes, warnings and errors, each with its `theme`); what an adapter says and what `check` finds in the project are not in it, so `counts` can be lower than `check --json`'s; a theme with an error makes the exit 1 (the answers of the themes that built are kept), so `ok: true` never sits beside an error. A class list with a name that is none still answers the others (exit 0): a `warning` message per name that matched nothing, with the nearest names in its `fix`, and `result.nearest` lists them. When nothing at all matched, that is a usage error (exit 2, no `result`) and the nearest names are in the message's `fix` when there are any.
- Exit 0 when answered, 2 for a usage error, a name that matches nothing or a project that cannot start, 1 when no theme builds.
- Not yet: source maps, global elements (named, not explained).
