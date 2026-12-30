# M1.T0.S10 trace: expected output of `derivations.json` and the `files: "components"` split

The theme is `theme/theme.ts` with the island `theme/brand-blue.ts`, prefix `df`. Records are `notes/adr-0.2/` and
`docs/steps/62-m1-t0-s10-derivations-components.md` in the notes repo, as read on 2026-12-16. Colour values are those
of `scratch/worked-example-0.2/check/colours.json`; `derivations.json` is written by
`scratch/worked-example-0.2/check/derivations-data.mjs` (run with the worktree path), which checks every ladder step,
alpha and contrast result against the printed CSS and `colours.json` and exits 1 on a mismatch. Run 62b covers
`derivations.json`; run 62c adds the components split; run 62d the review fixes (Q512–Q515).

The module's data has another shape since 2026-12-30, and `derivations.json` with it: a token has one `text` (a level per mode) for its `decls` and `refs`, `seed: true`, and no `variable` (`names` gives it); a cell has no
`chain`, and no `value` where the text says it; a ladder has no `labels` and `at`; the island's values are gone. It is the build's data, checked against `theme.css` by `test/derivations.test.ts`; the rows and picks below on those keys describe the first shape.

Legend: `A0006.3` = ADR 0006 (`notes/adr-0.2/`) decision 3; `C<n>` = a code in
`docs/steps/40-m1-t0-s3-conventions.md`; `Q<n>` = a question on the questions page; `P<n>` and `F<n>` are below.

## Trace: `derivations.json` (run 62b)

| Key group | Record |
|---|---|
| file, `{ data, functions }`, always listed | A0006.3 (ADR 0006 d3: `derivations.js` always listed); picks P1, P2 |
| `data.prefix`, `data.layer` | P10 order; A0010.6 prefix; the island's rules print in `refract.scopes.d1` and `retheme`'s in `refract.scopes.runtime` before it (C38: `runtime`, then a `.d1` after each `scopes` parent) |
| `data.modes` | A0003.1 mode registry (`theme`, `tone`, `size` in registry order); `bind` from `theme.ts` (`dark: "(prefers-color-scheme: dark)"`); `attribute` = `data-<prefix>-<mode>` (A0003.4 "Terms"); `default` is the first value when the registry gives none (finding F5) |
| `data.scopes` | A0001.9 / A0003.7: the island prints under `[data-df-brand="blue"]`, one scope depth (`depth: 1`). A runtime scope placed around an island (a new `colors.blue.base` inside it) is ADR 0003 d9's known limit (review 3), not modelled here |
| `data.seeds` | A0006.4 "a seed: a token whose value is a literal, or a generator parameter (a scale's `base` or `ratio`)"; P6 long-form raw paths (Q514: a structured value, a shadow, is an expression, not a seed); a ladder's `at` stop and a multiples factor map are not seeds. Every non-colour seed has `unit` (`px`, `rem`, `ms`, `null`; run 62d, review 1): `value` plus `unit` prints the token's root decl (rem: `value / 16`, via `px` 16), which the script checks |
| `tokens[p].seed` | run 62d, review 6: the raw path of the seed that names the token, after `form`, so a token and its seed are found from either side |
| `decls[].refs` (expression decls) | Q512: the tokens the text reads by `var(--df-…)`, in text order, no duplicates; `--df-theme-*` and `--df-tone-*` toggles are not refs. It lets `retheme` find the dependents of a moved seed without parsing `text`; the script checks each ref is a key of `tokens` |
| `data.tokens` (every form) | A0008.6 "for every token that depends on a seed, the variable name, its printed form … and the selector list it is declared under"; P3 (all tokens listed, toggles, `_pad`, `color-scheme` and `themeSurface` left out), P4, P5 |
| `form: "seed"` | a literal token printed as written or as the seed's printed value (`{ "value" }`, root only) |
| `form: "value"` | a resolved colour or a computed scale step (A0006.4 "plain scale steps recomputed in JS, Q302"); `{ "value" }`, root only |
| `form: "expression"` | an alias, a join (the `tone` toggle expressions) or a shadow; `{ "text" }` under every selector it is declared under |
| `dep` (test) | run 62d, review 4: the test derives `dep` from `theme.ts`'s own mode tables (a group's mode-first table spread to its children) plus the `dep` of the sources a resolved colour reads by value, for all 133 tokens; the decl-derived check stays as a second assertion |
| `dep` | A0003.4 `dep(t)` (own table modes plus `vary` of by-value sources); read from the decls as "the modes whose own blocks do not all print the same text" (finding F1); the nine `colors.tone*` are `["tone"]`, `effects.shadow.focus` `[]` |
| `data.resolved`, `fn: "ladder"` | A0008.6 "each ladder step's parameters (the curve evaluated at build: the step's lightness, chroma factor and hue offset; no generator code runs at runtime)"; A0002.9 curves `linear` (0.1's `labelL`, `at` pins win) and `table` (the default ladder, Q291; chroma taper 0.3 / 0.5 / 0.75 at 50 / 100 / 200); A0003.9 the anchor "stretches the ladder" |
| `data.resolved`, `fn: "alpha"` | A0002.9 derivations (`alpha`, 0–1); source `colors.neutral.900` |
| `data.resolved`, `fn: "contrast"` | A0002.9 / A0008.3 contrast pick between `inks` (WCAG 2, a tie takes the first); blue island cell after A0003.7 (the island's `accent` reads `colors.blue.400`) |
| `cells[]` | A0008.6 "source chain … per mode cell": one for the root, one per scope whose chain differs; values equal `colours.json` (`island.blue.colors.accent.on` for the blue cell) |
| `data.ladders` | A0008.6 "the `at` tables"; `blue` and `red` are `ladder: "oklch(…)"`, so `curve: "table"`, labels 50–950, `at: {}` |
| `data.scales` | A0002.9 / A0006.4 modular and multiples curves; P9 (`px` 16 and `precision` 0 are the defaults, Q274) |
| `functions` | A0008.6 "code: `retheme`, `retheme.apply`, and only the functions its derivations use"; P11 |
| export `"./derivations": "./derivations.js"` | A0006.3 package tree order (after `./components/*`, before `./raw`) |

## Trace: `files: "components"` (run 62c)

The build is `golden/refract.config.css-components.ts` (the CSS-only config with `files: "components"`). Only the files
that differ from `css-only/` are in `expected/css-components/` (P12); `scopes/blue.css` and the rest are `css-only/`'s.

| File | Record |
|---|---|
| `refract.config.css-components.ts` | A0010 (`files` option on the adapter instance); P12 |
| `components/button.css` | A0007.1 "`components/<name>.css` per component holding only that component's part rules (instance parts included)": the 31-name `@layer` statement of `css-only/theme.css` byte-equal ("every file starts with the same `@layer` statement", C38), then each button rule in its own layer block in `theme.css` order (`refract.base.parts`, `.interactive.parts`, `.selected.parts`, `.invalid-disabled.parts`, `.env.parts`), `@media` wrappers kept. The theme has no instance part, so none is in the file |
| `theme.css` | A0007.1 "`theme.css` then holds tokens, reset, globals, structures and utilities": the statement, `refract.tokens`, `refract.reset`, `refract.globals.rules`; the five `parts` blocks are gone, and so is `refract.env.parts`, left empty. The theme has no structures or utilities |
| `scopes/blue.css` (none here) | A0007.1 / Q145 "a brand island keeps all its rules in `scopes/<name>.css` in either layout": it is `css-only/scopes/blue.css`, so `css-components/` has no `scopes/` |
| `package.json` | A0005 line 142 / A0006.3 order: `"./components/*.css": "./components/*.css"` before `"./components/*"` |
| `manifest.json` | A0005.2 `outputs.css.options.files`: `"components"` (was `"single"`); nothing else differs |

## Picks (for skim or veto)

- **P1** The golden is data, not code: `expected/css-only/derivations.json` = `{ "data": …, "functions": […] }`.
  T4.S9 compares the module's data export to `data` per JSON path and the names of the functions it prints to
  `functions` as a set. `retheme`'s code is not hand-traced (T4.S9/T4.S10 test it by behaviour).
- **P2** `derivations.js` is always printed (ADR 0006 d3 lists it unconditionally; closes M0.T9 review question 1).
  Both `expected/css-only/` and `expected/full/` get the same `derivations.json` and the export line.
- **P3** `data.tokens` lists **every** token of the main sheet's tokens layer (in this theme every token is a seed or
  depends on one), keyed by token path, in `:root` order. Not listed: mode toggles (`--df-theme-light` …), padding
  (`--df-_pad-*`), `color-scheme`, `themeSurface` declarations.
- **P4** A token entry: `{ "variable", "form", "dep", "decls" }` (+ `"scale"` for a scale step). `form` is `"seed"`
  (a literal token), `"value"` (a resolved colour or a computed scale step) or `"expression"` (an alias, a join, a
  shadow). `dep` is `dep(t)` as mode names in registry order.
- **P5** Selectors are structured, not CSS strings, so `retheme` can re-target them under any `S`. A decl is
  `{ "text": "<printed text>" }` (expression) or `{ "value": "<printed colour or length>" }` (seed, value), plus:
  nothing for `:root`; `"mode": "theme", "modeValue": "dark"` for `[data-df-theme="dark"]`;
  `"bind": true` added for the `@media (prefers-color-scheme: dark) :root:not(:where([data-df-theme]))` block;
  `"scope": "blue"` for the island's rules (`[data-df-brand="blue"]`, and with `mode`/`modeValue` for its
  `:where([data-df-theme=…])` copies). Decls in sheet order: `theme.css` first, then `scopes/blue.css`.
- **P6** (reworded, Q514) `data.seeds` is keyed by the **long-form raw path** (a group's literal base → `<group>.base`, so
  `colors.neutral.base`, `colors.blue.base` for `blue: { ladder: "oklch(…)" }`, `typography.fontSize.base`,
  `layout.spacing.base`; a leaf literal → its path, `colors.white`, `borders.radius.sm`). Each: `{ "token": <token
  path> | null, "value": <the authored value as written in theme.ts>, "unit"?: … }`. A seed is a token whose whole
  value is a literal (strings included: font families, easing), or a generator parameter; a structured value (a
  shadow) is an expression, changed with `extends` (Q514). Non-colour seeds carry `unit` (`px`, `rem`, `ms`, `null`). Generator parameters: `typography.fontSize.scale.ratio` (`token: null`, value
  `1.25`, the long form of `"major-third"`). A multiples scale's factor map and a ladder's `at` pins are not seeds.
- **P7** `data.resolved` holds every resolved colour that is not a seed, keyed by token path:
  - ladder step: `{ "fn": "ladder", "source": "colors.violet", "l", "c", "h", "pin"?: true }` with `l` the step's
    lightness 0–1, `c` the chroma factor on the source's **normalised** chroma, `h` the hue offset (degrees);
    `pin: true` when the step comes from `at`. The `table` curve's anchor step (the seed taken as a step:
    `blue.500`, `red.500`) is `{ "fn": "ladder", "source", "anchor": true }` with no `l`/`c`/`h` (a moved seed moves
    the anchor; the other steps keep their built lightness: "stretches the ladder", ADR 0003 d9 limits);
  - `alpha`: `{ "fn": "alpha", "source": "colors.neutral.900", "args": [0.06] }`;
  - `contrast`: `{ "fn": "contrast", "source": "colors.accent", "args": [["colors.white", "colors.neutral.900"]] }`;
  - each also `"cells": [{ "chain": [...], "value": "<printed oklch>" }, …]`: one cell for the root, one per scope
    where the chain differs (`{ "scope": "blue", … }`); `chain` is the path from `source` through aliases to the
    first resolved or seed token, `source` included (`["colors.accent", "colors.violet.400"]`; a step's chain is
    `["colors.violet"]`). The blue cell of `colors.accent.on` is
    `colours.json`'s `island.blue.colors.accent.on` (equal to the root's, so `blue.css` doesn't print it).
- **P8** `data.ladders`: per seed with a ladder, `{ "curve": "linear" | "table", "labels": [...], "at": <the authored
  pins, as written> }` ("the `at` tables"); `blue` and `red` have `"at": {}`.
- **P9** `data.scales`: `"typography.fontSize": { "curve": "modular", "base": "typography.fontSize.base", "ratio":
  "typography.fontSize.scale.ratio", "unit": "rem", "px": 16, "precision": 0, "steps": { "xs": -2, "sm": -1,
  "md": 0, "lg": 1, "xl": 2, "2xl": 3 } }` (`px` 16 = rem conversion default, `precision` 0 = whole px, Q274);
  `"layout.spacing": { "curve": "multiples", "base": "layout.spacing.base", "unit": "px", "steps": { "2xs": 1,
  "xs": 2, "sm": 3, "md": 4, "lg": 6, "xl": 8, "2xl": 12 } }`. Each step token carries `"scale": "<scale key>"`. `retheme` takes numbers only
  (`scale: { ratio: 1.2 }`); a name is an error naming the number (Q515), so no named-ratio table is in the data.
- **P10** `data` top level, in this order: `prefix` (`"df"`), `layer` (`"refract.scopes.runtime"`), `rootSize` (`16`), `modes` (per mode:
  `attribute`, `values`, `default`, and `bind` for theme: `{ "dark": "(prefers-color-scheme: dark)" }`), `scopes`
  (`{ "blue": { "attribute": "data-df-brand", "value": "blue", "depth": 1 } }`), `seeds`, `tokens`, `resolved`,
  `ladders`, `scales`.
- **P11** `functions` = `["color.normalize", "color.parse", "ladder.table", "ladder", "alpha", "contrast", "scale.modular", "scale.multiples"]`
  (the colour kind's normalize is the gamut map; `color.parse` reads a colour seed's text for `retheme` (M1.T4.S10) and exports `parseColour`; `ladder.table` is the table curve's lightness (Q839), exporting `ladderLightness`, and a table step's entry carries `label`, `c`, `h` and no `l`; no `mix`, `adjust`, `shift`: the theme uses none).
- **P12** The components build is a third config, `golden/refract.config.css-components.ts` (the CSS-only config
  with `adapters: [{ use: "css", forcedColors: true, files: "components" }]`), expected in
  `golden/expected/css-components/` holding only the files that differ from `css-only/`: `theme.css`,
  `components/button.css`, `package.json`, `manifest.json`. `scopes/blue.css` and the rest are `css-only/`'s.

`dep` for this theme (ADR 0003 d4: own table modes plus `vary` of by-value sources): `["theme"]` for
`colors.accent.subtle`, `-subtle-hover`, `-subtle-pressed`, `-text`, the same four of `danger`, the five `surface`
tokens, `colors.text`, `colors.text.secondary`, `colors.border`, `colors.focus`; `["tone"]` for the nine
`colors.tone*`; `["size"]` for `typography.fontSize.control`, `layout.spacing.control-x`, `-control-y`,
`layout.sizes.control`, `borders.radius.control`; `[]` for every other token (`colors.accent.on` reads
`colors.accent`, which has no table; `effects.shadow.focus` reads `colors.focus` by reference).

## Findings

- **F1** The test rule "dep(t) is the modes whose blocks give the alias a different text" is read as "the blocks of
  that mode do not all print the same text". The nine `colors.tone*` tokens print a toggle expression in the dark and
  light theme blocks that differs from their `:root` text but is the same in both, so literally "different from the
  root" would add `theme` to their `dep`, against P-list (`["tone"]`). Under the rule as read, `dep` is exactly the
  P-list for every token (the script asserts it).
- **F2** (closed by Q514) `effects.shadow`, `-sm`, `-focus` are structured literals but are expressions, not seeds: a
  seed is a token whose whole value is a literal. A shadow offset is changed with `extends`, not `retheme`.
- **F3** A ladder step's `l` is stored rounded to six decimals (the `table` curve's lightness is computed, e.g.
  `colors.blue.100` `0.943209`); `c` is the chroma factor, `h` the hue offset. Printed with the gamut map these give
  the printed step exactly (the script checks all 48 steps).
- **F4** `colors.neutral.{400,500,600}` and `colors.violet.{400,500,600}` are unpinned linear steps: `l` is 0.6, 0.5,
  0.4 from the label, `c` 1, `h` 0, no `pin`.
- **F5** `modes.<m>.default` is not authored for `theme` and `tone`; the golden writes the first value (`light`,
  `accent`), which is what `:root` prints (`--df-theme-light: initial`, `--df-tone-accent: initial`).
- **F6** Decls are listed in sheet order, so the dark `@media` block (`bind`) comes before the `light` and `dark`
  attribute blocks, then the size and tone blocks, then the island's rules.
- **F7** `scales.<key>.base` and `.ratio` name seeds by their raw path (`typography.fontSize.base`), not tokens; the
  ratio has `token: null` because `live` is not set, so no `--df-text-scale-ratio` is printed.
- **F8** `colors.accent.on` has two cells (root, blue) with equal values: the chain differs
  (`violet.400` against `blue.400`), the result does not, which is why `blue.css` prints no `accent-on`.
- **F9** (62c) ADR 0005 decision 2 lists an output's `subpath`, `options` and, for an adapter with its own markup
  contract, a contract; it asks for no per-component file entry for the CSS adapter. The manifest is therefore
  `css-only`'s with `options.files` `"components"` and the subpath still `"./theme.css"`; nothing was invented. Whether
  `outputs.css` should name `./components/*.css` as a second subpath is left open.
  Closed (step 67a): Q532, Q536: `outputs.css.subpaths` names `./components/*.css`.
- **F10** (62c) The split `components/button.css` keeps `css-only/theme.css`'s blocks as they are (each in its own
  `@layer <name> { … }`, nothing merged), and `theme.css` ends after `refract.globals.rules`. A layer that would be
  empty (`refract.env.parts`) is dropped, per item 7.
- **F11** (62d) No colour in this theme derives over a moded source, so the per-mode-cell shape of `resolved.cells`
  (one cell per mode value where the chain differs) is not exercised: every cell is the root or the blue scope. T4.S9
  or a later golden adds one.
- **F12** (62d, Q513) The mirror of every declaration is kept (about 80 KB for 133 tokens; toggle expressions repeat per
  block). The size is measured at the Q163 `retheme` gate, not here.
- **F9 note** (62d, review 13) F9 stays open and is a record-edit candidate: ADR 0005 decision 2 should say whether
  `outputs.css` names the `./components/*.css` subpath.
  Closed (step 67a): Q532, Q536: `outputs.css.subpaths` names `./components/*.css`.
