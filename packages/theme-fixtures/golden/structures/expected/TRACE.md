# M1.T0.S9 trace: expected output of the structures golden (CSS adapter)

The theme is `../theme/structures.ts`, built with `../refract.config.ts` (prefix `st`, one theme, the CSS adapter
with its defaults, strategy `composed`). Records are `notes/adr-0.2/` and the conventions spec
`docs/steps/40-m1-t0-s3-conventions.md` (C-numbers) in the notes repo, as read on 2026-12-16; 0.1's behaviour is
`library/packages/refract/src/subsystems/layout/structural.ts` on `main` (0.1.x), which R-CORE-2 and Q365 keep.
Line numbers are `theme.css` lines. Run 1 (step 61a, in session) covers `theme.css`; run 2 (step 61b) adds
`manifest.json` and the JSON form of the theme.

## Trace: `theme.css`

| Block (lines) | Record |
|---|---|
| layer statement (1-7) | C38 (Q498): every name in every build, A0004.7's order; no `dN` (no scope); the same 25 names as the extras golden |
| `:root` tokens (10-19) | A0003.4 "Root"; A0010.6 `--<prefix>-<path>` |
| spacing `4px … 24px` | A0002.9 multiples curve, computed values by default (Q302); the seed prints its own value |
| gutters, `sizes.wide` | plain literals, printed as written (A0002.6) |
| no variable for any structure setting | pick P1 (finding F1) |
| `@layer refract.base.parts` (22) | A0005.8 "They print in `refract.base.parts` (and the band of any state they name), like a part"; A0007.6 "Structures … print in `refract.base.parts`"; A0008.3 "Its rules print in the base band's parts layer". No state anywhere, so no other band |
| anchors `.st-row`, `.st-col`, `.st-grid-cards`, `.st-stack-<name>`, `.st-container` | A0005.8 "Structure anchors (`<prefix>-row`, `<prefix>-col`, `<prefix>-container`, `<prefix>-stack-<name>`, `<prefix>-grid-<name>`)" |
| `.st-row` (23-28): `display: grid`, `grid-template-columns: repeat(4, minmax(0, 1fr))` | A0002.13 "a column grid of `size` columns"; 0.1 `buildColumns` (`repeat(${size}, minmax(0, 1fr))`) |
| `column-gap`, `row-gap` from one ref | A0002.13 `gap?: <ref> \| { x?, y? }`; pick P2 |
| no `padding-inline` on the row | A0002.13 "The inset belongs to the container only (Q369) … so a row is never inset twice" |
| `.st-col { grid-column-end: span 4 }` (30-32) | pick P3 (0.1's `all` child rule moved onto the column's anchor) |
| span values `1…4` (34-48), offsets `0…3` (50-64) | A0002.13 "spans (`1…size`) and offsets (`0…size − 1`; `0` resets a smaller breakpoint's offset), at every width and from each `breakpoints` entry up"; A0005.8 "A column's span and offset are values of `.col`, not child rules"; offset `0` → `auto`, `n` → `n + 1` is 0.1's (pick P5) |
| `.st-col:where([data-st-col-span="1"])` | attribute names A0002.13 / A0005.8 (`data-<prefix>-col-span`, `-offset`); C26 row `data-<prefix>-<setting>-<prop>-<bp>`; `:where()` pick P4 (finding F2) |
| `@media (width >= 640px)` … `(width >= 1024px)` (66-166): `data-st-col-span-sm` …, `-offset-lg` | A0005.8 "a breakpoint value has its own attribute (`data-df-col-span-md`) selected inside that breakpoint's `@media` rule"; C18 `"sm"` → `(width >= 640px)`; queryUnit default px (A0002.13) |
| breakpoint values after the plain values, `sm` → `md` → `lg` | A0004.7 key 2 (values) and key 3 (an `at` + value entry has more keys, so it comes later); key 2 "`min` ranges ascending" (pick P6) |
| `.st-grid-cards` (168-172) and its `md` entry (174-178) | A0002.13 `grids` (0.1's settings kept, Q365): `templateColumns` → `grid-template-columns`, `gap` → `gap`; `when` entry with `at` (A0002.13 "a structure's [`when`] its settings, flat … takes `at` only") |
| `.st-stack-column` (180-183) | A0002.13 `stacks`: `direction` default `column`; `display: flex` (0.1) |
| `.st-stack-bar` (185-192) | A0002.13: `direction`, `align` → `align-items`, `justify` → `justify-content`, `wrap` → `flex-wrap`, `gap`; 0.1's declaration order |
| `@media (width < 640px)` bar (194-199) | A0002.13 `when` (0.1's `responsive` list); C18 `{ max: "sm" }` → `(width < 640px)` (Q422) |
| `.st-stack-chip` (201-205) | A0002.13 "`inline: true` prints `inline-flex`" |
| `.st-container` (207-212) | A0002.13 container: logical properties (Q371: `padding-inline`, `margin-inline`, `max-inline-size`, `inline-size`); `inset` → `padding-inline`; pick P9 for the declaration set and order |
| fixed steps (214-224): `640px` from sm, `768px` from md, nothing at lg | A0002.13 "`fixed` steps through the `breakpoints` widths, each width from its breakpoint up, capped by `maxWidth`, a breakpoint name or px"; picks P7, P8 |
| `@media (width >= 1024px)` inset (226-230) | the container's `when` entry, an `at` entry of the base owner (A0002.13 "Per-breakpoint values are `when` entries with `at`"; A0008.3 "become `when` entries on the generated owner") |
| `.st-container:where([data-st-container-variant="wide"])` (232-234) | A0002.13 "each child (beside `base`, Q279) is a value of the structure's own axis (`data-<prefix>-container-variant`) and overrides only what it writes"; `fluid` "up to `maxWidth`, any length or ref"; after the `at` entries by A0004.7 key 2 (pick P10) |
| owner order: row, col, grid, stacks, container | pick P6 |

## Picks (for skim or veto)

- **P1.** A structure setting prints no variable: declarations read the referenced token's own variable
  (`column-gap: var(--st-layout-gutters-md)`) and literals print as written (`repeat(4, …)`). 0.1 printed config
  tokens (`--…-columns--size`, `--…-columns--gutter`, `--…-container--inset`) and read them; 0.2 has no naming
  row for them (A0010.6), the manifest's `tokens` would have to list them, and the span and offset rules are generated
  from `size` at build, so a variable `size` could not move them.
- **P2.** `columns.gap` as one ref prints both longhands, `column-gap` and `row-gap` (0.1's string form set both);
  `{ x, y }` prints each longhand it names. A grid's or stack's `gap` prints the `gap` shorthand (0.1).
- **P3.** The column anchor carries `grid-column-end: span <size>`: 0.1 printed it on every direct child of the grid
  (`.grid > *`), so a column with no span took the full row; 0.2 structures have no child rules (A0008.3), so the
  rule moves onto `.st-col`. A non-`col` child of a row is auto-placed in one track: a behaviour change from 0.1
  that `refract migrate` reports (review m1; records edit: A0002.13 "0.1 parity" names it).
- **P4.** Every structure value is selected inside `:where()`, as a component axis is (A0004.7 "every condition
  inside `:where()`"; A0005.8 "A structure's values are attributes, as a component axis's are"), so all structure
  rules are 0,1,0 and order decides (finding F2).
- **P5.** Offset `0` prints `grid-column-start: auto`; offset `n` prints `n + 1` (0.1).
- **P6.** Owners print in 0.1's order: columns (row, then col), grids, stacks, container; stacks and grids in key
  order. Inside an owner, A0004.7's keys: base, `at` entries (`max` before `min`, `min` ascending), values, then
  `at` + value entries (sm, md, lg). At one width, spans print before offsets (different properties, no overlap:
  identity order). One `@media` block holds an owner's rules for one width.
- **P7.** A `fixed` container has no cap below its first breakpoint: each width applies "from its breakpoint up"
  (A0002.13), so `640px` sits inside `(width >= 640px)`. 0.1 put the first width in the base rule (`max-width:
  640px` at every width); below 640px of viewport the two print the same layout.
- **P8.** The cap stops the steps: `maxWidth: "md"` makes lg's step 768px, equal to md's, so lg prints no rule (0.1
  stopped at the cap too).
- **P9.** The container's base rule is `box-sizing: border-box`, `inline-size: 100%`, `margin-inline: auto`,
  `padding-inline: <inset>` in 0.1's order (0.1's `width` → `inline-size`, `max-width` → `max-inline-size`, Q371),
  for both kinds; `direction`, `align` and `justify` (none here) add `display: flex` and the flex properties after it.
- **P10.** A container value's entry (`wide`) is an axis value: it prints after the base owner's `at` entries, so
  `wide`'s cap beats the fixed steps at every width. It inherits `inset` and the `at: "lg"` inset entry.

## Findings (for the records pass)

- **F1.** A0008.3 says the settings "are schema slots, built in step 4 like any token" and does not say whether
  they print as variables; P1 reads it as "validated and resolved like a token", not "printed". Say so in A0008.3.
- **F2.** A0005.8 and A0008.3 write the column rules as `.df-col[data-df-col-span="6"]`, without `:where()`; A0004.7
  wraps every condition. Align the examples with P4 (or record the exception).
- **F3.** A0005.2 lists `structures.<domain>.<setting>.<name>`, but the container has no name and columns have two
  anchors named by role. Run 2's manifest uses `structures.layout.columns.row`, `.columns.col`,
  `.stacks.<name>`, `.grids.<name>` and `structures.layout.container` (the owner itself); A0005.2 should say so.
- **F4.** C26's row `data-<prefix>-<setting>-<prop>-<bp>` reads "setting" as the anchor (`col`), not the theme key
  (`columns`); the container's axis is `data-<prefix>-container-variant`, which no C26 row lists. Add both to C26.
- **F5.** Not covered here: A0002.13 "[columns] generates a container (with `container`'s defaults when the theme
  sets none: `fluid`, no inset, no cap)" (this theme sets one), `columns: 12` (the number form), `gap: { x, y }`
  and a container with `direction`. A later golden or T3.S10's own tests take them. Also left to T3.S10's tests
  (review M5): a container child that inherits `fixed` and writes a ref `maxWidth` (error naming `fluid`), a
  `maxWidth` naming both a breakpoint and a size.
- **Decided after the review** (`docs/reviews/2026-12-16-m1-t0-s9-structures-harmony.md`): Q508 keeps `base` on the
  container (Q279 stands); Q509 prints every span and offset rule, as 0.1 (counted under the size bar; a
  content-scan trim stays a later option); Q510 `columns` with no `gap` prints no gap (`migrate` writes 0.1's
  implied `gap: ref("layout.gutters")`). Records edit: A0002.13 for Q509 and Q510. The review's m4 (A0005.8's owner
  path `layout.structures.columns.row` against the manifest's `structures.layout.columns.row`) joins F3: the owner
  path is the model's, the manifest key path is A0005.2's; say both in A0005.2.

## Trace: `manifest.json` (run 2)

Same top-level keys, order and `manifest`/`theme`/`outputs` shape as the extras manifest (ADR 0005 decision 2). `fonts`
`[]`; `modes`, `components`, `elements`, `scopes`, `presets`, `utilities` `{}`.

| Key group | Record |
|---|---|
| `theme`: `name` `structures`, `prefix` `st`, `strategy` `composed`, `root` `:root`, `layers` (25) | A0005.2 `theme`; `refract.config.ts`; C38 (the same list as `theme.css` line 1) |
| `tokens`: the 8 variables of `:root` (11-18 of the `refract.tokens` block), in `:root` order, kind `length` | A0005.2 `tokens`; A0008.3 kinds. `layout.spacing` is the seed token, `layout.spacing.<step>` the steps. No token for any structure setting (P1) |
| `structures.layout`: `columns` (`row`, `col`), `grids` (`cards`), `stacks` (`column`, `bar`, `chip`), `container` | A0005.2 `structures.<domain>.<setting>.<name>`; A0005.8 "one owner per anchor"; F3 (the container has no name level; picks P12) |
| each owner: `anchor` = `className` (`st-row`, `st-col`, `st-grid-cards`, `st-stack-<name>`, `st-container`) | A0005.8 anchors; "className stays fixed" (a value is an attribute); composed = the anchor alone (A0007.1) |
| `styles.states/aria/data`: `[]` | no owner names a state, `aria` or `data` condition |
| `styles.properties`: one entry per CSS property the owner's rules set, in print order, with its `conditions`, `axes`, `reads` | A0005.2 `styles.properties`; written as the extras manifest writes a part's |
| `row`: `display`, `grid-template-columns`, `column-gap`, `row-gap` (`base`); the two gaps read `--st-layout-gutters-md` | `theme.css` 23-28; P1 (a declaration reads the referenced token) |
| `col`: `grid-column-end`: `base`, `span=1…4`, then `sm:span=1…4`, `md:…`, `lg:…`; `grid-column-start`: `offset=0…3` and the same per breakpoint, no `base` | C13 axis term `<axis>=<value>`; ADR 0007 decision 4's `at` term `<bp>` joined with `:`, `at` before axis (P13); order = print order (`theme.css` 30-166) |
| `grid-column-end` `axes: ["span"]`, `grid-column-start` `axes: ["offset"]` | A0005.2 "the axes it varies it by" |
| `cards`: `grid-template-columns`: `base`, `md`; `gap` reads `--st-layout-spacing-md` | `theme.css` 168-178; C13 `md` |
| `column`: `display`, `flex-direction`. `bar`: `display`, `flex-direction` and `align-items` (`base`, `max-sm`), `justify-content`, `flex-wrap`, `gap` | `theme.css` 180-199; C13 `max-sm` (`{ max: "sm" }`, Q422) |
| `chip`: `display`, `flex-direction`, `gap` reads `--st-layout-spacing-xs` | `theme.css` 201-205 |
| `container`: `box-sizing`, `inline-size`, `margin-inline` (`base`); `padding-inline`: `base`, `lg`, reads `md` then `lg` spacing; `max-inline-size`: `sm`, `md`, `variant=wide`, `axes: ["variant"]`, reads `--st-layout-sizes-wide` | `theme.css` 207-234. The two fixed steps are `at` entries (no `base`: P7), the `wide` value an axis value (P10); `reads` once, in first-read order (the extras golden's P24) |
| `attributes`: `row` `[]`; `col` the 8 names, plain then `sm`, `md`, `lg`, span before offset; `container` `["data-st-container-variant"]` | A0005.2 `attributes`: every attribute the part can carry; P11 |
| `requires: {}`, `element: null`, `stateAttributes: {}` | no structure rule reads another part; structures have no `element` hint |
| `axes` (`col`, `container`) | shaped like a component's axis entry (A0005.2 `axes.<axis>`): `attribute`, `values`, `default`, plus `breakpoints` (P11); `default: null`: no value applies without the attribute (the base rule is the full-row span, P3) |
| `$extensions` `com.refractkit.profile.source`: `layout.columns` (both anchors), `layout.grids.cards`, `layout.stacks.<name>`, `layout.container` | A0005.2 "Every entry carries … its source ids"; ADR 0002 decision 4 |
| `outputs.css` | as the extras manifest: `files: "single"`, `values: "live"`, `forcedColors: false` |

### Picks (run 2, for skim or veto)

- **P11.** A responsive axis (`span`, `offset`) lists `breakpoints`: breakpoint name to attribute name
  (`{ sm: "data-st-col-span-sm", … }`), so a helper reads the names from the manifest. The owner's `attributes` list
  the plain attributes first (span, offset), then each breakpoint's (sm, md, lg; span before offset). Neither key is
  recorded for a structure; A0005.8 names only the attributes.
- **P12.** An owner without axes writes `"axes": {}` (not absent), so every owner has the same keys. `axes` sits after
  `stateAttributes` and before `$extensions` (as the extras golden's P25 places `instance`). The container is the owner itself under
  `structures.layout.container` (F3).
- **P13.** A breakpoint value's condition is `<bp>:<axis>=<value>` (`sm:span=1`): ADR 0007 decision 4 joins an `at`
  term and an axis term with `:`, `at` first. The extras manifest has no property that combines the two (its
  `at` groups have no axis, its axis groups no `at`), so this is read from ADR 0007's order, not copied.
- **P14.** `col`'s `grid-column-end` lists `base` (the full-row span rule, P3) and `grid-column-start` does not (no
  offset applies until one is set).

### Finding

- **F6.** The spec's wording for conditions ("combined as the extras manifest combines an `at` and an axis value, see
  `card.header`'s `padding-inline`") doesn't match the extras manifest: `card.header.padding-inline` lists `base`,
  `max-sm`, `lg` with no axis. P13 is read from ADR 0007 decision 4 instead. Decided Q506 (review M2): keep
  `sm:span=1`; C13 and A0005.2 say a structure axis's breakpoint value is written `<bp>:<axis>=<value>`, its
  attribute named by the axis's `breakpoints` map (P11).

- **Step 67a** (Q531, Q536, Q532): the manifest gains `breakpoints` (sm/md/lg as `{ px, query }`), `containers: {}` (the layout `container` structure is not a named container) and `outputs.css.subpaths: ["./theme.css"]`; each responsive axis's breakpoint-to-attribute map is renamed from `breakpoints` to `attributes` (ADR 0005 decision 2, `axes.<axis>`), so F6/P11 above now read `attributes`.

- **Step 67c** (Q541): each responsive axis's breakpoint-to-attribute map is renamed from `attributes` to `responsive` (ADR 0005 decision 2, `axes.<axis>.responsive`); every manifest prints all 15 top-level keys (Q542).
