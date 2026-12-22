# M1.T0.S6 and S8 trace: expected output of the extras golden (CSS adapter)

The theme is `../theme/extras.ts`, built with `../refract.config.ts` (prefix `ex`, one theme, the CSS adapter with
its defaults, strategy `composed`). Records are `notes/adr-0.2/` and the conventions spec
`docs/steps/40-m1-t0-s3-conventions.md` (C-numbers) in the notes repo, as read on 2026-12-16. Line numbers are
`theme.css` lines. Run 1 covers `theme.css`; run 2 adds `manifest.json` and the JSON form of the theme. Step 165 re-cut the layer statement with the `.d1` names (8 lines, not 7: the line numbers below that name `theme.css` lines after line 7 are one less than the file's). Run 3 (M1.T0.S8) adds the
later records' constructs: its rows are in "## Trace: run 3 (M1.T0.S8)" below; the run-1 line numbers were
renumbered to the run-3 file, and run 1's rows still hold for the blocks they name.

## Token graph (ADR 0003 decision 4)

| Token | Own table | Sources | vary | dep | Prints |
|---|---|---|---|---|---|
| `colors.brand` | none | none (live seed) | {} | {} | its resolved value, `oklch(0.55 0.12 160)` (in sRGB, so unmapped) |
| `colors.brand.soft` | none | `colors.brand` (live) | {} | {} | relative colour over `var(--ex-color-brand)` (live tree) |
| `colors.white` | none | none | {} | {} | `oklch(1 0 0)` |
| `colors.page` | none | `{ external: "colors.surface" }` | {} | {} | `var(--host-color-surface)` |
| `colors.veil` | none | `colors.page` (external tree) | {} | {} | relative colour over `var(--ex-color-page)` |
| `layout.spacing` and steps | none | the seed | {} | {} | computed px (Q302) |
| `layout.spacing.gap` | density | `md`, `sm` | {density} | {density} | alias; re-declared in each density block and the `sets` rule |

No derivation over a moded input, so nothing folds per mode and no name is generated (Q333, C39). The only moded
token is `gap`, on `density`; no token's `dep` holds a second mode, so no token prints as a toggle expression.

## Trace: `theme.css`

| Block (lines) | Record |
|---|---|
| layer statement (1-7) | C38 (Q498, superseding Q303.1): every name in every build, in A0004.7's order, with the `.d1` children (ADR 0007 d6, Q864: one level even when the theme has no scope); wrapped greedily before 120 columns, 7-space continuation. ADR 0007 d6's "Only the layers in use" still reads Q303.1 (finding F1) |
| `@layer refract.tokens` (9) | A0007.6, A0003.4 "Selectors are bare … inside `@layer refract.tokens`" |
| `:root` (10-34): every token at its default | A0003.4 "Root" |
| `--ex-<path>` names | A0010.6 "A token: `--<prefix>-<path>`" |
| `--ex-color-brand` resolved `oklch()` at 4 decimals | A0002.5 `live: true` (the seed itself prints its value; its dependents print over its variable); A0008.3 "One rule per output class" |
| `--ex-color-brand-soft: oklch(from var(--ex-color-brand) l c h / 0.15)` | A0003.4 "Exceptions": derivations over a live seed print relative colour; A0008.3 "Live trees are the exception … over the source's variable". The `l c h / a` spelling of `alpha` is pick P6 |
| `--ex-color-page: var(--host-color-surface)` | A0002.6 `external` "printed with `external.prefix`"; A0002.3 top-level `external: { prefix }` |
| `--ex-color-veil: oklch(from var(--ex-color-page) l c h / 0.5)` | A0003.4 "A live tree … the same holds for external and `var` sources": `page` is an alias of an external, so `veil` stays live over `page`'s variable |
| spacing `4px … 24px` | A0002.9 / A0008.3 "multiples steps print their computed value by default" (Q302) |
| `gap` alias at its base | A0003.4 "Root": defaults |
| density toggle lines at the root (32-33) | A0003.4 "Toggle lines": printed because a declaration reads them (the card header's generated variable, lines 94-95); default `initial`, other `var(--_,)` |
| no padding at the root | A0003.4 "Padding": the default has index 0 |
| `.ex-toolbar` `sets` rule (36-42) | A0003.6: one rule per value on the selector list of the parts that set it, "with the value's declarations, toggle lines and padding"; printed in `refract.tokens` at 0,1,0, before its own mode's value blocks; order inside the layer A0003.4 (1) root (2) bindings (none) (3) per mode `sets` then blocks |
| `--ex-_pad-density-1: 0` after the comment, in the `sets` rule and the compact block | A0003.4 "Padding": density is user-flipped (no `flip: false`), not the theme mode (no `scheme`), and has a non-colour token in its own table (`gap`), so padded by default; `compact` has index 1; "Every place that sets a value carries its padding: … a `sets` rule" |
| `[data-ex-density="comfortable"]`, `"compact"` blocks (44-56) | A0003.4 "One block per mode value, complete", default included; values in registry order |
| declaration order in a block: tokens, toggles, padding | pick P5 |
| `@layer refract.base.parts` (76) | A0004.7 band 1 (no state anywhere in the theme) |
| `.ex-cq-panel { container: ex-panel / inline-size; }` (77-79) | A0002.13 "On any element": each container prints an anchor class `<prefix>-cq-<name>`; C19 places it in `refract.base.parts` of the main sheet. Its place first in the layer is pick P1 |
| `.ex-card` (85-90): `container: ex-panel / inline-size` | A0004.2 `container: "panel"` prints `container: <prefix>-panel / inline-size`; type default `inline-size` (A0002.13) |
| `--ex-card-pad: var(--ex-spacing-md)` on the root rule | A0004.2 `vars`; A0010.6 "A component-local variable: `--<prefix>-<component>-<name>`" |
| declaration order inside a part rule: `container`, `vars`, `css` as written | pick P2 |
| `.ex-card-header` `padding-inline: var(--ex-card-pad)` (93) | A0002.6 `{ local }` reads a variable of the component; set on the ancestor root, so no warning (A0004.4 "Rules recorded from the examples", ADR 0001 §8) |
| `--_ex-card-header-padding-block: var(--ex-density-comfortable, var(--ex-spacing-sm)) var(--ex-density-compact, var(--ex-spacing-xs))` (94) and `padding-block: var(--_ex-card-header-padding-block)` (95) | A0003.5: a mode-dependent part declaration gets `--_<prefix>-<component>-<part>-<property>` (no other condition, so no suffix; C16), declared on the part's own rule as a toggle expression; one term per value of the mode, `comfortable` unlisted so it takes the base (the part's own `paddingBlock`); A0010.6 generated part variable. The variable printed just before the declaration that reads it is pick P3 |
| `.ex-card-body` (98-101) | A0004.2 `css`; `padding` reads the local |
| `@media (width < 640px)` header (103-107) | A0004.4 `at: { max: "sm" }`; C18 "`{ max }` … `(width < 640px)`" (upper-exclusive, Q422); A0002.13 `queryUnit` default px |
| `@media (width >= 768px)` body (109-113) | C18 `"md"` → `(width >= 768px)` |
| `@container ex-panel (width >= 480px)` body (121-125) | C19 "Queries print `@container <prefix>-<name> (width >= …px)`"; nearest ancestor establishing `panel` is the card root (A0002.13 "Nesting", Q432) |
| order: base rules, then `at`, then `container`, then axis | A0004.7 key 2: "none → `at` … → `container` → axis and mode values → relational" |
| the two `at` entries: header's before body's | they style different parts and can't overlap; ties across parts follow part order (pick P4, as the worked example prints root before icon) |
| `.ex-card:where([data-ex-card-size="sm"]) { --ex-card-pad: … }` (127-129) | A0004.1 axis value content; A0004.4 "a component axis carried by this part: an attribute selector on the part"; attribute `data-<prefix>-<component>-<axis>` (A0004.1, C26); `vars` in an entry (A0004.4 `when: [{ if, css?, vars? }]`). The default `md` has no content and prints nothing |
| `.ex-menu`, `.ex-menu-item` (135-143) | A0004.1 anchors `<prefix>-<component>[-<part>]` |
| the `within` read (145-149): three selectors | A0004.4 "In a component marked `nests: true` … the child chain": `:where(.P[C]) > .X, :where(.P[C]) > :where(:not(.P)) > .X` at the default depth 2, plus "Past the depth the read falls back to the plain form": `:where(.P[C]) .X:where(:not(.P > .X, .P > :where(:not(.P)) > .X))`; `C` is the axis attribute selector; relational last in key 2 |
| `.ex-toolbar` (151-154) | its part rule; the `sets` itself printed in the tokens layer |
| `.ex-button` (156-163) | `element` is ignored by class outputs (A0004.2) |
| `.ex-rail` (169-172) | as above |
| components in theme key order, each contiguous | pick P4 |
| `@layer refract.base.instances { .ex-rail-item {…} }` (190-194) | A0005.4 "It prints as one composed class in its band's `instances` sub-layer"; class `<prefix>-rail-item` (A0004.1); no warning: `margin-block-start` is not varied by `button` by state or axis |
| no other layer has rules | no reset, globals, states, env entries; `forcedColors` off (R-OUT-7, Q247) |

## Trace: `manifest.json` (run 2)

Shape and key order are `../../expected/css-only/manifest.json`'s. Records: ADR 0005 decisions 1, 2, 4 and 8, C13
(short condition strings), C38 (layer list).

| Key group | Record |
|---|---|
| `manifest: 1` | A0005.1 "versioned (`"manifest": 1`)" |
| `theme`: `extras`, `ex`, `composed`, `:root` | A0005.2 `theme` (prefix, strategy, root, layer names); name and prefix from `../refract.config.ts`; `:root` is the default root |
| `theme.layers` (32 names) | C38 (Q498): every name in every build, in A0004.7's order, with the `.d1` children (Q864); equal to `theme.css`'s statement (checked by a test). The worked-example golden had the 9-name Q303.1 list; it was re-cut in T0.S8 (step 60c) to this list plus the `.d1` children (finding F1) |
| `modes.density`: `data-ex-density`, `["comfortable","compact"]`, default `comfortable`, no `bind`, no `scheme` | A0005.2 `modes`; A0003.1 the short form: first value is the default, nothing bound, no scheme; attribute `data-<prefix>-<mode>` (A0004.1) |
| no `fonts` key | A0005.2: `fonts` only for a face with `preload: true`; the theme has none (the css-only golden has none either) |
| `components` in theme key order; parts in written order | pick P4 (same order rule as `theme.css`) |
| `parts.<p>.anchor` / `className` | A0005.2 and A0005.3 `composed`: the anchor alone; A0004.1 `<prefix>-<component>[-<part>]`. `rail.item`: the instance part's one composed class `ex-rail-item` (A0005.4 "One composed class") |
| `styles.states` / `aria` / `data` all `[]` | no state, `aria` or `data` condition anywhere in the theme |
| `styles.properties.<css-prop>` | A0005.2 `styles`: each CSS property the part sets, in written order; kebab property names as the golden; the `container` declaration counts (pick P8) |
| `conditions` | C13: `base`; `max-sm` (`at: { max: "sm" }`); `md` (`at: "md"`); `@panel/md` (`container: { panel: "md" }`); `mode.density=compact`; `within(root/kind=inset)` (`within` with an axis term `kind=inset`, C13's `<terms>` joined by `:`). A condition list starts with `base` when the property has a base value; `card.body.gap` has none, so `["@panel/md"]` alone |
| `axes` per property | A0005.2 "the axes it varies it by": only `menu.item.padding-inline` (through the `within` read of `kind`, pick P9); a mode condition is not an axis |
| `reads` | A0005.2 "the variables its values read": token variables and the component-local `--ex-card-pad`; generated `--_` variables and the toggle lines `--ex-density-*` are not listed (pick P7) |
| `attributes` | A0005.2: the component's axes carried by the part, plus the registry modes the component reacts to, as the golden lists them (every part of the component lists the mode attributes). `rail.item` (an instance part): none, it is class only and never an axis carrier (A0005.4) |
| `requires: { within: "root" }` on `menu.item` | A0005.2 `requires`: the structure its rules depend on; the `within(root/…)` read |
| `element` | A0005.2 `element`: the hint as a string, `null` without one (`button.root` `"button"`, `rail.root` `"nav"`) |
| `stateAttributes: {}` | no part reads a state or preset |
| `instance: "button"` on `rail.item` | A0005.2 `instance`; A0005.4 |
| `$extensions["com.refractkit.profile"].source` | A0005.2 "Every entry carries … its source ids"; A0002.4: the raw path, as the golden (`components.card.parts.root`) |
| `axes.card.size`, `axes.menu.kind` | A0005.2 `axes.<axis>`: attribute (A0004.1 `data-<prefix>-<component>-<axis>`), values in written order, default = first, carrying parts. Both are carried by `root`: `card.root` sets `--ex-card-pad` for the `sm` value; `menu.root` carries the attribute the `within` read matches (A0004.4 "the component's axis attribute on the part") |
| `modes`: `card` and `toolbar` hold `density` | A0004.1 / A0005.2 `modes`: derived, the modes a component reacts to and the values it has rules for. `card` through the header's moded rule; `toolbar` through `layout.spacing.gap` (moded on `density`) and its own `sets`; pick P7 |
| `sets.toolbar.root: { density: "compact" }` | A0003.6, A0005.2 `sets`: per part, the modes it fixes |
| `containers.card.root: ["panel"]` | A0005.2 `containers`: per part, the container names it establishes |
| `elements`, `scopes`, `presets`, `structures`, `utilities`: `{}` | no global elements, no scopes (no brand or island), no presets, structures or utilities in the theme |
| `tokens`: 11 paths in root order | A0005.2 `tokens`: path to variable and kind; the variable is `theme.css`'s root name (A0010.6); kind `color` for the five colour tokens (`colors.page` and `colors.veil` too: an external alias and its derivation are still colours), `length` for the spacing seed, steps and `gap`. The toggle lines are not tokens (no `generated` map, A0005.2 and Q333) |
| `outputs.css` | A0005.2: adapter, subpath `./theme.css`, options `files: "single"`, `values: "live"`, `forcedColors: false` (the config's default, R-OUT-7, Q247; the css-only golden has `true`) |
| no `peers`, no other output | A0005.2: absent when no output imports a package; one adapter configured |

Left out, and why: component variables (`card`'s `pad`) have no key in the golden's shape, so they are not listed
(a `vars` key per part or axis value would be a record decision). The theme's `breakpoints` and `containers`
(names, px widths, a `matchMedia` query, the `ex-cq-panel` anchor) had no top-level key when this was written
(finding F5); step 67a prints both.

## Picks (for skim or veto)

- **P1.** A container's anchor class prints first in `refract.base.parts`, before every component.
- **P2.** Inside a part's rule: the used mixins' declarations (none here), then `container`, then `vars` in written
  order, then `css` in written order.
- **P3.** A generated part variable prints immediately before the declaration that reads it, in that property's
  place.
- **P4.** In a band, components print in theme key order, each contiguous; entries tied by A0004.7's keys that
  style different parts print in part order (root first, then as written).
- **P5.** Inside a mode block and a `sets` rule: tokens (in root order), then toggle lines, then the padding comment
  and lines (the worked example puts `color-scheme` after the toggles and has no block with both toggles and
  padding).
- **P6.** `alpha` in a live tree prints `oklch(from var(--x) l c h / <a>)` (the P2 probe's form); a live seed
  itself prints its resolved value.
- **P7.** `reads` lists the variables of tokens and component-local variables a property's values read, not the
  generated `--_` variable or the mode toggle lines. `toolbar` lists `density` under `modes` (and on its part's
  `attributes`) although it fixes it: its `gap` token varies by it. The attribute is listed, as the golden lists
  `theme`, `tone` and `size` on every part of `button`, though the attribute is of no use on `toolbar.root`.
- **P8.** `container` counts as a CSS property the part sets (`card.root`, condition `base`), since the rule
  declares it; `vars` entries do not (they set variables).
- **P9.** `axes` of `menu.item.padding-inline` is `["kind"]`: the `within` read matches the root's `kind` axis
  attribute. A `within` term that is only a state (the golden's `within(root/hover)`) leaves `axes` empty.
- **P10.** The manifest has no `breakpoints`, `containers` or component-variable key; see "Left out" above.

## Findings (record points, not fixed here)

- **F1.** ADR 0007 decision 6 "Only the layers in use" still states Q303.1; C38 (Q498) supersedes it. Listed in
  the conventions spec's "Record edits this revision asks for". This golden follows C38. The worked-example
  golden had the Q303.1 statement; it was re-cut in T0.S8 (step 60c): C38's names plus a `.d1` after each `scopes`
  parent (31 names: six parents, see the step 60c report).
- **F2.** A token's breakpoint entry (`when: [{ if: { at: "md" }, value }]`, A0004.4) has no recorded place in
  `refract.tokens` (A0003.4's order names the root, bindings and mode blocks only), so this golden leaves it out.
  Owner: T0.S8 or a records pass.
- **F3.** The relative order of a live tree's root declarations and the external alias is the written order; the
  records state no other order for the root (A0003.4 allows splitting the root), so none is assumed.
- **F4.** The records give no build message for a live seed beyond the summary's live-tree list and `check`'s ΔE
  report (A0003.4, A0011.10); `veil` and `page` are over an external and are not reported. Messages are not part of
  this golden.
- **F5.** A0002.13 says the manifest lists each breakpoint (px and a `matchMedia` query, Q424) and each container's
  anchor class (Q429), but ADR 0005 decision 2's key list has no place for either, and the css-only golden has none.
  This golden writes neither (pick P10). Owner: a records pass (name the keys), then this golden.
  Closed (step 67a): Q531 and Q536 named the keys `breakpoints` (`{ px, query }`) and `containers` (`{ anchor, type,
  sizes }`, `panel` and the `sheet` that `container: true` makes, on the `$sizes` fallback), both always printed;
  they are written after `modes` in this golden.
- **F6.** The `theme.css` `.ex-toolbar` `sets` rule and its `--ex-density-*` toggle lines are not checked against
  the manifest's `tokens` (they are not tokens); the test excludes `--<prefix>-<mode>-<value>` from the variables
  it compares.

## Trace: run 3 (M1.T0.S8)

Run 3 adds to the same theme the constructs of the later records: `states` and `at` groups, `{ any }`, axis value
maps (per-part content, a state key in a value), `fontFaces`, container `$sizes` and `container: true`,
`themeSurface`, the `reducedMotion` floor, a transition and an animation token, and `fluid` as the "not built yet"
case. New files: `fonts.css` and `messages.json`. Line numbers are `theme.css` lines unless named.

### Token graph additions

| Token | Own table | Sources | vary | dep | Prints |
|---|---|---|---|---|---|
| `colors.ink` | none | none | {} | {} | `oklch(0.2178 0 0)` (`#1a1a1a`, 4 decimals, as `white`) |
| `typography.fontFamily`, `.display` | none | none | {} | {} | the stack as written |
| `typography.fontWeight`, `.bold` | none | none | {} | {} | `400`, `700` |
| `animation.duration`, `.fast` | none | none | {} | {} | `200ms`, `120ms` |
| `animation.easing` | none | none | {} | {} | as written |
| `animation.animations.fade-in` | none | `duration`, `easing` (defaults), `keyframes.fade-in` (name) | {} | {} | the shorthand over the time and easing variables and the keyframes name |
| `animation.transitions.fade` | none | `duration.fast`, `easing` | {} | {} | the shorthand over their variables |
| `animation.keyframes.fade-in` | none | none | {} | {} | no variable: an `@keyframes` block (58-66) |

Nothing new is moded and nothing folds per mode; `fluid` is skipped, so the spacing steps print as in run 1.

### `theme.css`

| Block (lines) | Record |
|---|---|
| layer statement (1-7) unchanged | C38 (Q498): every name in every build, so `refract.globals.rules` and `refract.env.floor`, now printed into, change nothing |
| `--ex-color-ink` (14) | A0008.3 "One rule per output class": a plain colour prints its resolved `oklch()` |
| `--ex-font…`, `-fontWeight…` (17-20) | A0002.9 "`fontFamily` tokens name the families as before": the stack as written (the worked-example golden prints `'JetBrains Mono', …` as written); A0010.6 names |
| no `@font-face` in `theme.css` | A0010.2 "the theme's `@font-face` rules print to the document-level `fonts.css` subpath"; A0002.9 "Outputs" (Q482, Q488) |
| spacing steps unchanged (21-26) | C33 / C60: `fluid` on a length slot is a theme-level key not built yet, skipped with a warning (`messages.json`); "the rest builds" |
| `--ex-duration: 200ms`, `-fast: 120ms` (27-28) | A0008.3 the time kind: "a number in ms"; catalogue rows "a number prints `ms`" |
| `--ex-ease` (29) | A0008.3 the easing kind: "as written" (Q395) |
| `--ex-animate-fade-in` (30) | A0008.3 the animation kind (Q391): "it prints the `animation` shorthand (the keyframes name per the `name` reference form)", `duration` and `timingFunction` "defaulting to the `duration` and `easing` groups' `base`"; a structured value prints as a `join` (A0008.3 "Print"), so its token fields print `var()`. The defaults printed as references, not values, is pick P11; the name `ex-fade-in` is pick P12; field order pick P13 |
| `--ex-transition-fade` (31) | A0008.3 the transition kind (Q381, Q392): `{ property?, duration, timingFunction?, delay? }`; refs print `var()`; field order pick P13 |
| no variable for `animation.keyframes.fade-in` | A0008.3: "A kind that is an at-rule (`keyframes`) prints as a block: a name and nested declarations"; a keyframes token is a `name` kind, read by its name |
| `@keyframes ex-fade-in` (58-66) | A0010.2 "`@keyframes` print here" (`theme.css`); A0008.3 flat steps (Q394), declarations as written; its place (last in `refract.tokens`) is pick P14 |
| `@layer refract.globals.rules { :root {…} }` (69-74) | A0002.13 `themeSurface` (Q307): "sets `color` and `background-color` on the root and on every element that carries the theme mode's attribute … in `refract.globals.rules`"; "A theme with no theme mode prints it on the root only" (`density` declares no `scheme`, so there is none); refs print `var()`; declarations in the record's order |
| `.ex-cq-sheet` (81-83) | A0002.13 "each container prints an anchor class `<prefix>-cq-<name>`"; C19 "`container: true` names it after the component"; that a `container: true` container also gets one, after the declared ones, is pick P15 |
| `@media (width >= 1024px)` header (115-119) | A0004.4 the `at` group (Q425, Q448): `at: { lg: { css } }` → `{ if: { at: "lg" }, css }` (A0002.12 table); C18 `"lg"` → `(width >= 1024px)`. A0004.7 key 2: among `at` entries "`min` ranges ascending", so after `md` (109-113); the place of a `max` range against a `min` range is pick P16 |
| `:where(.ex-card[data-ex-card-size="sm"]) .ex-card-header` (131-133) | A0004.1 per-part content (Q398): "each part's block compiles to an entry on that part reading the root's attribute (`within: { part: "root", axis: { size: "sm" } }`)"; `card` has no `nests`, so the plain ancestor form (A0004.4); relational, last in key 2, after the axis rule (127-129); the `root` block is the root's own value content, as run 1's `vars` |
| `animation: var(--ex-animate-fade-in)` on `.ex-menu` (138) | A0008.3 catalogue row: `animation` takes the animation kind; the reference prints `var()` (`var` is the default reference form) |
| `.ex-button` `font-family`, `font-weight`, `transition` (160-162) | catalogue rows (font family, font weight, transition kinds); `var()` references |
| `.ex-button:where([data-ex-button-tone="accent"])` (165-167) | A0004.1 value map (Q286): no `$default`, so the first key `neutral` is the default; its empty content prints nothing; `accent`'s root-form `css` is an `axis` entry (A0004.4 "an attribute selector on the part"); attribute `data-ex-button-tone` (C26) |
| `.ex-sheet` (174-177) | A0004.2 `container: true` "establishes a container named after the component, using the shared `$sizes`" (Q431), printed `container: ex-sheet / inline-size` (C19, type default); then `css` (P2) |
| `.ex-sheet-title` and `@container ex-sheet (width >= 448px)` (179-188) | the `at` group's container key `"@sheet/md"` → `{ if: { container: { sheet: "md" } } }` (A0002.12 table, Q431, Q448); `md` from `$sizes` (448), since `sheet` has no `sizes` of its own (A0002.13 "A shared scale"); `panel` keeps its own `sizes` (480, run 1); C19 px thresholds |
| `@layer refract.interactive.parts` (196-222) | A0004.7 band 2; components in theme key order, each contiguous (P4); inside a component by A0004.7's keys |
| card header `{ any: ["hover", "focusWithin"] }` (197-205): two rules | A0004.4 (Q491): "the entry's band is the highest listed state's" (`focusWithin`, band 2); C20b (Q496): "an `any` … that holds `hover` and other members prints as two rules with the same declarations, layer and sort position: the hover members inside `@media (hover: hover)`, the others outside"; the subject `:where(.ex-card:hover)` as the worked-example golden's `within` form; `card.root` has no `disabled` entry, so no negation (A0004.4, question 208). The hover half printed first is pick P17 |
| button `hover` (207-211) | A0004.4 the `states` group (Q263, Q448): `states: { hover: { css } }` → `{ if: { state: "hover" }, css }`; C20b `@media (hover: hover)` (Q443); A0004.7 "`disabled` stops the part's own hover and active" (Q238): the part has a `disabled` entry, so `:hover:not(<disabled members>)` inside the one `:where()` (the golden's form) |
| accent `hover` (213-217) | A0004.4: value content with a state key expands to `{ if: { axis: { tone: "accent" }, state: "hover" }, css }`; key 2: none before axis, so after the base `hover`; it is the part's own hover entry, so negated too (Q238); attribute before the state (C20b, the golden's `[data-df-button-kind="soft"]:hover:not(…)`) |
| `.ex-button:where(:focus-visible)` (219-221) | band 2, position after `hover` (A0004.7 table); not wrapped (C20b), not negated (Q238: "Focus states … are unchanged") |
| `@layer refract.invalid-disabled.parts` (224-228) | band 4; C20b "Alone, its members are the `:where()` list"; `opacity: 0.5` as written |
| `@layer refract.env.floor` (230-239) | A0002.13 `reducedMotion: true` (Q384): "the blanket rule under `prefers-reduced-motion: reduce` (every animation and transition near zero, iteration count 1)", "printed without `!important`" (Q388) in `refract.env.floor`, "first in `refract.env`" (A0004.7, Q410). The selector and body are 0.1's (`refract-css` `reducedMotionBlock`) without `!important`: pick P18 |

### `fonts.css`

| Block | Record |
|---|---|
| the file itself | A0010.2 and A0002.9 "Outputs" (Q482, Q488): every CSS-family output prints the faces once to its own document-level subpath `fonts.css` |
| no layer statement | C38 "at the top of every CSS file with layered rules": pick P19, amended by step 207 (Q1138): `fonts.css` holds no layered rule, so it carries no statement (it would be most of the file, churn its cache, and declare the layer order when SCSS or styled-components link it) |
| one `@font-face` per face; families in key order | A0002.9: `typography.fontFaces` keyed by family; the long form is a list of faces (a single face object accepted), the one-line form one face with defaults |
| `font-family: "Inter"` | the family key, quoted (double quotes: pick P20) |
| `src: url("/fonts/inter-var.woff2") format("woff2")` | A0002.9 "`src` is a URL or a list, printed as written after `fontsBase` (`format` from the extension; the build copies nothing)"; no `fontsBase` set |
| `font-weight: 100 900` on Inter; `400` on Inter Display | A0002.9 "Field values are the `@font-face` descriptors, printed as written"; the one-line form has no `weight`, and the model fills it with 400 (step 53; step 207: the printer cannot tell it from a written 400, and 400 is the descriptor's own default), so every face prints one |
| `font-display: swap` on both | A0002.9 "`display` defaults to `"swap"`" |
| descriptor order | pick P20: `font-family`, `src`, `font-weight`, `font-style`, `font-stretch`, `unicode-range`, `font-display` |
| `preload: true` on Inter prints nothing here | A0002.9: "`preload: true` lists a face in the manifest (ADR 0005)" (run 4) |

### `messages.json`

| Entry | Record |
|---|---|
| one `build.not-yet` warning at `layout.spacing.fluid` | C33 (ADR 0006 decision 2): a theme-level key not built yet is skipped with a `build.not-yet` warning; C60's row "`fluid` on any length slot … fluid scales (M2.6, D1)"; path C9 |
| `problem` and `fix` | C33's text: "`<feature>` is not built in `<running version>` (arrives in `<when>`, C60)", `<when>` "a later 0.2 release" while the 0.2.x number is open; the fix "remove it, or keep it: it is skipped until then"; C1 fields (no final full stop, lower-case start) |
| no `file`, `line`, `theme`, `sources` | C1: `theme` only with an extends chain, `sources` only for two-sided messages; `file` and `line` left out of the golden (pick P21: positions are a TS theme's M4.4 work, and the golden must not depend on where the fixture sits) |
| no other message | breakpoints are declared (no Q490 note); C55: both families are named by a `fontFamily` token; C56: `button.root` sets weight 700 with `Inter`, whose face covers `100 900`, and nothing else sets a weight; C52: no `data` or `aria` entry; C51: `sheet.title` reads `sheet` from inside, not from the root; the live seed has no message (F4); the `neutral` default and Q287 (F8) |

### Picks (run 3, for skim or veto)

- **P11.** An animation token's defaulted `duration` and `timingFunction` print as references to the groups' `base`
  (`var(--ex-duration)`), not as their values, so a mode or brand that re-values the base moves them.
- **P12.** A keyframes name prints prefixed, `<prefix>-<name>` (`ex-fade-in`), in `@keyframes` and in every
  reference, as 0.1 does (`dt-spin`), so two themes' keyframes on one page don't collide (finding F7).
- **P13.** Shorthand field order is CSS's serialisation order: animation `duration timing-function delay
  iteration-count direction fill-mode name`, transition `property duration timing-function delay`; a field not
  written and with no default is left out.
- **P14.** `@keyframes` print last in `refract.tokens`, after the mode blocks, in token order: they are token-side
  (their declarations follow modes, Q390) and print once.
- **P15.** A `container: true` container prints an anchor class too (`.ex-cq-sheet`), after the declared
  containers' anchors, in component order.
- **P16.** Among a component's `at` entries, a `max` range sorts before `min` ranges (it starts at 0); A0004.7's
  "`min` ascending, `max` descending" is kept inside each kind. Two such entries can only both match where they
  intersect, which the overlap error already covers.
- **P17.** The two halves of a split `any` (or alias) print hover half first, then the rest, at the same position.
- **P18.** The floor's selector and body: `*, ::before, ::after { animation-duration: 0.01ms;
  animation-iteration-count: 1; transition-duration: 0.01ms; scroll-behavior: auto; }`, 0.1's block without
  `!important`.
- **P19.** Every file with layered rules starts with the layer statement; `fonts.css` holds none, so it has none (amended by step 207, Q1138).
- **P20.** `@font-face` quotes the family in double quotes and prints descriptors in the order `font-family`, `src`,
  `font-weight`, `font-style`, `font-stretch`, `unicode-range`, `font-display`.
- **P21.** The messages golden holds `code`, `level`, `path`, `problem`, `fix` only: no `file` or `line`.

### Findings (run 3, record points, not fixed here)

- **F7.** A keyframes name: ADR 0008 decision 3 says a `name` reference "prints the token's name (`animation-name:
  spin`)", unprefixed, while A0010.6 prefixes every printed name and 0.1 printed `<prefix>-<name>`. This golden
  prints the prefixed name (P12). Owner: a records pass (A0008.3 and A0010.6).
- **F8.** Q287's warning ("a value that inherits paint", A0004.1), read literally, fires for a value that sets
  nothing, such as the default `neutral` here (the base sets `background` and changes it under `hover`; `neutral`
  doesn't set it under hover). The golden assumes it fires only for a value that sets the property outside the
  state. Owner: a records pass (A0004.1), then T0.S7's code table.
- **F9.** The manifest has no recorded place for a keyframes token's printed name (it has no variable), nor an
  `outputs` entry naming the `fonts.css` subpath (A0005.2 `outputs` lists the adapter's main subpath). Run 4's
  picks below; owner: a records pass (A0005.2).
  Closed (step 67a): Q504 (`variable: null` was already printed) and Q532/Q536 (`outputs.css.subpaths` is
  `["./theme.css", "./fonts.css"]`, so `./fonts.css` is named).
- **F10.** Not covered here: a responsive axis (`$responsive`, Q399, Q426). The records don't state which rule wins
  where `data-…-size="sm"` and `data-…-size-md="md"` are both set and `md` has no content (the default prints
  nothing, so `sm` would still apply from `md` up). Owner: a records pass, then a golden.
  Decided (Q530, Q534, ADR 0004 decision 1 "Responsive axis"); its golden case is left to step 67b.
  Closed (step 67b): the `badge` component (Run 5 below).
- **F11.** A0002.13 `themeSurface` names `color` and `background-color`, while the key is `background`; the golden
  prints `background-color` as the record says. No change asked; noted so a builder doesn't print `background`.

## Trace: `manifest.json` (run 4)

Same shape and key order as run 2; run 2's rules and picks P7-P10 hold. Rows are the key groups run 3's theme changed.
Records: ADR 0005 decision 2 (key order, `fonts`, `styles`, `tokens`), C13 (condition strings, state names in kebab case,
Q495; `any(…)`; `@<container>/<size>`).

| Key group | Record |
|---|---|
| `fonts`: one entry, after `theme` and before `modes` | A0005.2 key order; "`preload: true` lists a face in the manifest": `href` is the `src` (`/fonts/inter-var.woff2`), `type` from the extension (`font/woff2`), `family` `Inter`, `crossorigin` `anonymous` (a font preload needs it). `Inter Display` has no `preload`, so it is not listed. No `brands`: the base theme names the face (pick P23) |
| `tokens` in `:root` order (`theme.css` 11-31) | A0005.2 `tokens`: path → variable and kind. New: `colors.ink` `color`; `typography.fontFamily`, `.display` `fontFamily`; `typography.fontWeight`, `.bold` `fontWeight`; `animation.duration`, `.fast` `time`; `animation.easing` `easing`; `animation.animations.fade-in` `animation`; `animation.transitions.fade` `transition`. Kind names are A0008.3's kinds |
| `animation.keyframes.fade-in`: `{ "variable": null, "kind": "keyframes" }` | A0008.3: a keyframes token prints an `@keyframes` block, no variable; the entry stays so the path is known (pick P22, finding F9). It sits after `animation.easing` because the theme writes `keyframes` before `animations` (pick P4's order) |
| `components.card.parts.header` `padding-inline`: `base`, `max-sm`, `lg` | C13: the `at` group's `lg` is the condition `lg` (A0002.12: `at: { lg }` is `{ if: { at: "lg" } }`); order is the order the rules print (`theme.css` 93, 103-107, 115-119); reads gain `--ex-spacing-lg` |
| header `color`: `within(root/any(hover,focus-within))`, no `base` | C13 `any(<state>,<state>…)` in canonical order, kebab (Q491, Q495) inside `within(<part>/<terms>)`; the property has no base value, so the list has no `base` (as `card.body.gap`) |
| header `font-size`: `within(root/size=sm)`, `axes: ["size"]` | A0004.1 per-part axis content compiles to a `within` read of the root's axis (Q398); same rule as `menu.item.padding-inline` (pick P9): the axis is named, no attribute is added to the part |
| header `requires: { within: "root" }` | A0005.2 `requires`: the header now has two `within` reads, both of `root` |
| header `styles.states: []` | the worked-example golden's `button.icon` (`../../expected/css-only/manifest.json`) reads `within(root/hover)` and lists `states: []`: a state read only through `within` is a condition of the read, not a state the part has; so `any(hover,focus-within)` adds none |
| `components.menu.parts.root` `animation` (`base`), reads `--ex-animate-fade-in` | A0008.3 catalogue: the property takes the animation kind and reads its token variable |
| `components.button`: component `axes.tone` | A0005.2 `axes`: `attribute` `data-ex-button-tone` (C26), `values` in written order, `default` `neutral` (the first key, Q286), `parts: ["root"]` (the part that carries it) |
| button `root.styles.states`: `hover`, `focus-visible`, `disabled` | A0005.2 `styles.states` in band order (A0004.7 bands 2, 2, 4), kebab case (Q495, C13) |
| button properties | one per declaration of `theme.css` 156-167 and 207-228, in the order written (`css`, then entries in A0004.7's order): `background` with `base`, `tone=accent`, `hover`, `tone=accent:hover` (C13: axis before state, `:` between terms); `outline-offset` `focus-visible`; `opacity` `disabled`; `font-family`, `font-weight`, `transition` `base`. `axes` of `background` is `["tone"]`; `reads` list each variable once, in first-read order |
| button `attributes`: `data-ex-button-tone` | A0005.2: the component's axes carried by the part; button reacts to no mode |
| button `stateAttributes: {}` | copied from the worked-example golden: `components.button.parts.root` in `../../expected/css-only/manifest.json` has a `disabled` state and writes `{}`; no `aria` or `data` condition here, so nothing maps |
| `components.sheet` after `rail` (theme key order, P4) | `root`: `container` and `display`, `base`; `title`: `font-family` `base` (reads the `display` family), `padding-inline` with `@sheet/md` alone (no base value; C13 `@<container>/<size>`) |
| `containers.sheet.root: ["sheet"]` | A0005.2 `containers`: the container a part establishes; `container: true` names it after the component (Q431), as `card.root` lists `["panel"]` |
| `outputs.css.subpaths` (step 67a) | `["./theme.css", "./fonts.css"]` (Q532, Q536): fonts, no islands; the former "`outputs` unchanged" row. F9 is closed. `$sizes`, `themeSurface` and the floor have no manifest key; `elements`, `scopes`, `presets`, `structures`, `utilities` stay empty |

### Picks (run 4, for skim or veto)

- **P22.** A token that prints no variable (a keyframes token) is listed with `"variable": null` and its kind, so
  every theme token path is in `tokens`. Run 3's finding F9 stands: the record doesn't name the entry.
- **P23.** A `fonts` entry is `{ href, type, family, crossorigin }`, `crossorigin` always `"anonymous"`; `brands` is
  left out when the base names the face.
- **P24.** In a property's `reads`, a variable appears once, at its first read in the order the conditions list.

## Review triage (2026-12-16, `docs/reviews/2026-12-16-m1-t0-s8-extras-golden.md`)

- **The floor's reach** (review M3; Q503, user: keep Q388). The floor (230-239 of `theme.css`) prints without
  `!important` in `refract.env.floor`, so it slows every layered rule (the theme's parts, globals and utilities, and
  any layered CSS of the app's that sits in a Refract layer or an earlier one), and a part's own `env:
  "reduced-motion"` entry in `refract.env.parts` beats it. It does not reach the app's unlayered CSS or inline
  `style`: an unlayered declaration beats every layered one. With `!important` it would also beat every part's
  `env` entry (an earlier layer's important declaration wins), which Q388 rejects. The docs say so beside
  `reducedMotion` (record edit, A0002.13).
- **Keyframes names are prefixed** (review m7, F7; Q504, user): `@keyframes <prefix>-<name>` and every reference to
  it, as A0010.6 prefixes every printed name and 0.1 did. P12 becomes the rule; record edit: A0008.3's example
  (`animation-name: spin` → `ex-spin` with prefix `ex`) and A0010.6's name list. F7 is closed. The manifest's place
  for the printed name stays F9.
- **C38 counts six `scopes` parents** (review M1): `globals`, the four bands and `refract.scopes`; the conventions
  spec said five, corrected in this step. The worked-example statement has 31 names.
- **Tests derive their expectation** (review M2, M4, m2): `test/extras.test.ts` now compares the layer statement
  with C38's list built from the band table, each `@font-face`'s descriptors with `extras.ts`'s faces (P20's order,
  `display` default), the message text with C33's template, and each part's `attributes` with run 2's rule (axes
  the part carries, then the component's modes; none on an instance part), and checks that `fluid` left no trace in
  `theme.css`. Deriving each property's `conditions` from the CSS is a builder's job: T6 compares its output with
  this golden.
- **P25** (review m6): an instance part's `instance` key sits after `stateAttributes`, before `$extensions`.
- **F12** (review m4): ADR 0003 says "the build report says which modes are padded and why" and reports each
  user-flipped mode's non-colour tokens. The records don't say whether that report is a message (a note with a
  code) or the build summary. This golden reads it as the summary, so `messages.json` has no entry for `density`.
  Owner: a records pass (A0003.4, C45-style note or A0011.10's summary).
  Closed (step 67a): Q529: the padded-modes report is the build `summary` (ADR 0011 decision 10), so `messages.json`
  stays without it.
- **The accept line's manifest part was met but for F5** (review m1): breakpoints and container anchors had no
  manifest key until a records pass named them. Closed (step 67a): `breakpoints` and `containers` are now written.
- Rejected: the padding row (review m3) is in run 1 ("no padding at the root", the `sets` row); the grammar points
  of section 4 (`$sizes`, `animation.animations`, `live` beside `base`) are decided records, outside a golden;
  coarser layers (section 5) are Q498/A0004.7's decision. The fixture shows every spelling on purpose (a coverage
  golden, not a teaching sample); its header says so, and the taught forms are the `states` and `at` groups.


## Trace: run 5 (step 67b): a `$responsive` component axis

Source: `components.badge` in `theme/extras.ts` (after `sheet`) and `json/extras.json`: axis `size` with
`$responsive: ["md", "lg"]`, values `sm` (empty, the default: first value), `md` (`padding-inline`) and `lg`
(`font-weight`); part `root` sets `display` and `padding-inline` (`spacing.sm`).

| Output | Why (record) |
|---|---|
| `.ex-badge` (`theme.css` 189-192) | the root's own `css`, in key order, in `refract.base.parts` after `sheet` (theme key order, P4) |
| `.ex-badge:where([data-ex-badge-size="md"])` and `="lg"` (194-200); no rule for `sm` | the plain-attribute rule form of `button`'s `tone="accent"`; `sm` is empty and prints nothing (A0004 decision 1) |
| the axis sets `padding-inline` (base has it) and `font-weight` (base has none) | the properties any value sets, under any state, in `vars`, on any part: ADR 0004 decision 1 "Responsive axis" (Q530, Q534) |
| `@media (width >= 768px)` (202-217), then `@media (width >= 1024px)` (219-234), in the same layer after the plain rules | "sort after the plain-attribute rules (as a narrower `at`)"; one block per breakpoint of the list (`$responsive: ["md", "lg"]` limits it, Q426), in breakpoint order; none for `sm` |
| in each block three rules, `size-<bp>="sm"`, `"md"`, `"lg"`, each declaring both properties | Q534: "for each property any value of the axis sets, every value's breakpoint rule declares it: the value's own, else the base's at that state, else `revert-layer`" |
| `sm`: `padding-inline: spacing.sm` (the base's), `font-weight: revert-layer` | the empty value sets neither: base for `padding-inline`, nothing in the base for `font-weight` |
| `md`: `padding-inline: spacing.md` (own), `font-weight: revert-layer` | |
| `lg`: `padding-inline: spacing.sm` (the base's), `font-weight: var(--ex-font-weight-bold)` (own) | |
| `components.badge.axes.size` | A0005.2 `axes.<axis>`: `attribute`, `values` in source order, `default` `"sm"`, `parts` `["root"]`, and `attributes` breakpoint name → attribute, only `md` and `lg` (as `structures`' `col`, but limited by the list) |
| `badge.parts.root.attributes` | the axis attribute, then its breakpoint attributes in breakpoint order (`structures` `col`: base then `sm`, `md`, `lg`) |
| `padding-inline` conditions: `base`, `size=md`, `md:size=sm`, `md:size=md`, `md:size=lg`, `lg:size=sm`, `lg:size=md`, `lg:size=lg` | C13 and A0005.2 (`<bp>:<axis>=<value>`, Q506): print order; every breakpoint rule is a condition of each property it declares; `size=lg` is not one (it sets no `padding-inline`) |
| `font-weight` conditions: `size=lg` then the six breakpoint rules; no `base` | only `lg` sets it plainly; the base has none |
| `reads`: `padding-inline` `--ex-spacing-sm`, `--ex-spacing-md`; `font-weight` `--ex-font-weight-bold`; `axes` `["size"]` | first-read order, as P24 |

### Picks (run 5, for skim or veto)

- **P26.** Within a breakpoint block the rules follow the axis's value order (`sm`, `md`, `lg`); blocks follow
  breakpoint order. The records fix neither (Q534 names the content, not the order); it matches `structures`' `col`.
- **P27.** `font-weight: revert-layer` in `size-<bp>="sm"` and `"md"` (Q534: "else `revert-layer`").
- **P28.** The `padding-inline` condition list starts with `base` and the plain `size=md`; the six breakpoint
  conditions follow in print order (the manifest lists conditions in the order the rules print, C13).

### Findings (run 5)

- **F13.** Not covered here: a responsive value with a state or `vars`; Q534's "under any state" rule. A value map
  with `$part` is not covered either. Closed for states in step 67c (hover, Run 6); open for `vars` and `$part`.


## Trace: run 6 (step 67c): the review's answers on `badge`, and `tag`

Run 5's `badge` is replaced (values renamed `compact`/`cozy`/`roomy`, F11; `roomy` gains a hover state; the root gains an
`at` entry) and `tag` is new. Rules: ADR 0004 decision 1 "Responsive axis" (Q534, Q539, Q540), ADR 0005 decision 2
(Q541, Q542). Lines are in `theme.css`.

### `badge`

| Output | Why (record) |
|---|---|
| `.ex-badge` (189), then its `at` entry `@media (width >= 1024px) { .ex-badge }` (194-198), then `[size="cozy"]`, `[size="roomy"]` | the root's plain rule, then the part's `at` entry as the card header's does (plain rules, then `at` blocks, then axis rules); `compact` is empty and prints nothing |
| `@media (width >= 768px)`: `md` x `compact` (`padding-inline: sm; font-weight: revert-layer`), `cozy` (`padding-inline: md; revert-layer`), `roomy` (`padding-inline: sm; font-weight: bold`) | Q534: the value's own, else the base's, else `revert-layer`. The base's `padding-inline` at the `md` state is its plain value, `sm` (the `lg` entry does not reach `md`) |
| `@media (width >= 1024px)` first `size-md="compact"` and `"roomy"` with `padding-inline: lg` | Q539: the base's whole entry set for the property is restated under the breakpoint; `md`'s rules took the base's value for `compact` and `roomy` (not `cozy`, which has its own), so at `lg` width they restate the base's `lg` entry |
| then `size-lg="compact"`, `"cozy"`, `"roomy"`: `padding-inline` `lg`, `md`, `lg`; `font-weight` `revert-layer`, `revert-layer`, bold | the `lg` rules: same condition as the base's `lg` entry, the later declaration, so the base's entry set collapses to its `lg` value (`compact`, `roomy`); `cozy`'s own wins |
| `refract.interactive.parts` (326-): `[size="roomy"]:hover { font-weight: fontWeight }` in `@media (hover: hover)` | the `button` hover form (Q443), minus the `:not(:disabled, ...)`: the badge has no `disabled` entry (ADR 0004 decision 4, question 208) |
| then per breakpoint (`md`, `lg`) one hover rule per value, `font-weight` only: `compact`, `cozy` `revert-layer`; `roomy` `fontWeight` | Q534 "under any state": the property the values set under hover is declared by every value's breakpoint rule; `compact`/`cozy` have no base hover value, so `revert-layer` |
| manifest: `size` values `compact`, `cozy`, `roomy`, default `compact`, `responsive: { md, lg }`; `states: ["hover"]`; `padding-inline` conditions gain `lg` (the base's `at`, the card header's form); `font-weight` conditions list the plain, breakpoint and then hover ones, hover after (layer order, the button's `tone=accent:hover`) | A0005.2 (Q541, Q506) |

### `tag`

| Output | Why (record) |
|---|---|
| `.ex-tag { display; padding: sm }`, `[fit="airy"] { padding-inline: lg }` | the root's `css`; the plain-attribute rule |
| one block per breakpoint `sm` (640), `md`, `lg`; in each `fit-<bp>="snug" { padding: sm }` and `="airy" { padding: sm; padding-inline: lg }` | `$responsive: true` = every breakpoint (Q399). Q540: the base sets the shorthand `padding`, a value sets the longhand `padding-inline`; the rule restates the base's covering `padding` first, then the value's longhand. No `revert-layer`: the base covers every longhand the values set |
| manifest: `padding` conditions `base` and the six breakpoint ones; `padding-inline` `fit=airy` and `<bp>:fit=airy`; `responsive: { sm, md, lg }` | as `badge` |

### Renames and empty keys

Every axis's breakpoint map is `responsive` (Q541: `structures` `span`/`offset`, `extras` `badge`, `tag`). Every golden
manifest prints all 15 top-level keys in order (Q542): `fonts: []` added to the worked-example three, `peers: {}` to
`css-only` and `css-components`.

### Picks (run 6, for skim or veto)

- **P29.** A breakpoint hover rule nests `@media (width >= 768px)` inside the `@media (hover: hover)` wrapper, one wrapper per rule like the button's. The records give no combined form; a single `@media (hover: hover) and (width >= 768px)` would be shorter.
- **P30.** The hover rules print `:hover` plain, with no `:not(:disabled, ...)`: ADR 0004 decision 4 negates `disabled` only where the subject has a `disabled` entry, and `badge` has none. The step spec said "the button's form"; the ADR line is the authority.
- **P31.** `padding-inline` conditions list the base's `lg` entry once (`lg`); the Q539 restatements under `md` are not separate conditions (they are the `md:size=compact`, `md:size=roomy` rules' own).

### Findings (run 6, open)

- **F14.** Unlayered outputs (styled-components, `values: "baked"` printing without layers): `revert-layer` acts as `revert` there and also drops a consumer's unlayered declarations. The printer step decides (review question 4).
- **F15.** Known limit F10 (recorded in ADR 0004): `revert-layer` rolls back the whole layer for the property, so another part class on the same element in the same layer loses its value too.
