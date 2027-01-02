# @refractkit/json

## 0.2.8

### Patch Changes

- 00c832f: DTCG import: what two public token files showed.

  - Two names that print the same (`color.brand.charcoal` and `color.brand-charcoal`) no longer stop the import with `name.clash`: the later one gets a trailing `_`, its aliases follow, with an `import.renamed` note.
  - A `var()` in a font list is read as its fallback or left out (`import.font-var`), and a quoted family name loses its outer quotes. Any other literal `var()` keeps its token under `unplaced` with a warning.
  - A field a composite does not have (`marginTop` on a typography) is kept with the token and listed (`import.field-unknown`).
  - A group's `$description` becomes the raw theme's group's, and its `$deprecated` holds for the tokens under it; what has no place is kept and said (`import.group-unplaced`).
  - Each entry of `unplaced` has `why`, its reason. A value that is an object of modes (`{ default, dark }`) is said to be that.
  - A family name with an apostrophe (`Bob's Font`) is written in double quotes; it was broken CSS.
  - Every colour space of the colour module is read: `hsl` and `oklch` are written as they are, the others are converted to `oklch()` without clipping (`import.colour-converted`). A colour that cannot be read is kept under `unplaced` instead of stopping the import. `fromDTCGValue` returns these spaces as `oklch()` too (it returned `color(…)`, `lab(…)` and others, which the raw theme does not take), and lists them in `converted`.
  - `$ref` on a token or inside a value, and a group's `$extends`, are followed; a circle or a missing target is said.
  - Names that end up alike are each placed, the later one with a trailing `_`; `-1` is `neg-1`; a name with letters outside ASCII is written by its code points; a token named `constructor` gets a `_`.
  - Messages say what is wrong with a value, list the nearest slot hints, say where `groupMapping` goes, and have no `path` of their own (the problem lists the tokens). `*.tokens` files are read too.
  - Tokens under a token (older files have them) are read beside it, the parent as its group's `$root` (`import.token-children`); they were left out with no message.
  - A token whose path is a slot (`layout.gutters`) is the slot's own token, so a plain export comes back with the same CSS variable; a path that starts with a slot's own goes to that slot.
  - A `$ref` to a token that is a `$ref` is followed over any number of hops. `$extends` to a group inside itself is said as that.
  - A number such as `1e400` leaves its token under `unplaced` and no longer stops the import; a token of two types in two files is said (`import.type-conflict`).

- 6be2746: DTCG: three silent losses closed.

  - A mode or a mode's value with a reserved name (`default`, Figma's name for a collection's only mode) no longer stops the import: it gets a trailing `_`, with an `import.renamed` note.
  - With `profile: true`, the resolver's profile lists every token of every mode under `tokens`, so a token or a mode's value deleted in a tool is reported (`import.deleted`: a generated one is rebuilt, a plain one leaves the theme), and so is a plain one whose unit changed (`import.unit-changed`). A brand's or island's value for a token that left is removed too. The profile stays version 2.
  - A profile import says when it converted a colour or clamped a gradient position, as the import without a profile does (`import.colour-converted`, `import.value-adjusted`).
  - A mode's file that is missing is a warning, and the rest imports.
  - A step written over a live one (`round()`, `multiply()`) in a `rem` slot is exported as a dimension; it was left out as an invalid dimension. In `theme.json` it has its unit; it was a bare number.

- 20db0fe: Ordering the printed rules takes less work on a theme with many parts. The output is the same, byte for byte.

## 0.2.7

### Patch Changes

- Carries the printing code that the CSS and SCSS adapters share as of this release. What these two adapters print does not change.

## 0.2.6

### Patch Changes

- 97a499b: Sizes that grow with the window: `fluid` beside `base` and `scale`.

  `fontSize: { base: 16, scale: "major-third", fluid: { from: "sm", to: "xl", base: 20 } }` makes every step a `clamp()` between its size in a small window and its size in a large one. It works on every scale of lengths (type, spacing, gutters, sizes, border widths, radii and offsets), with its own ratio at the large end, over the nearest container (`follow: "container"`), in modes and brands (`fluid: null` stops it) and in a `live` scale. One size may run between two steps: `{ ref: "layout.spacing.md", fluid: { to: "xl", value: ref("layout.spacing.2xl") } }`. `retheme` works the steps out again from a new seed. An adapter of your own gets the small ends until it states `api: 2`; one that prints CSS rules is refused for such a theme until then. The build warns when a font size grows so much that zooming in can't reach 200%.

  In `theme.json` the small end stays the token's `value`, and `fluid` beside it holds both ends, the range and the `clamp()`.

## 0.2.5

### Patch Changes

- 9fa4051: An island that changes a component's rules has them in `scopes/<name>.json`, under `rules`, in the shape of `theme.json`. An island that changes only tokens prints the same file as before.

## 0.2.4

### Patch Changes

- 884cb21: `@refractkit/json` is stable. `theme.json` and an island's file say `version: 1`, and within 0.2.x no field changes its meaning, goes away or changes type ([what stays the same](https://github.com/refractkit/refract/blob/main/docs/adapters/json.md#rule-json-stable)). The package depends on no other adapter.

  If your script reads version 0, four things differ:

  - `version` is `1`, in both files; the schema's `$id` is `theme.v1.schema.json`, and the package exports it by that name in place of `theme.v0.schema.json`.
  - A colour keyword prints as `{ "unknown": "keyword", "keyword": "currentColor" }`. It was `{ "unknown": "keyword", "derivation": "currentColor" }`. The same in a token, in `values` and in `responsive`. `derivation` (with `meta: true`) is now a derivation only.
  - A value that is CSS text the build does not read (`calc(100% - 2px)`), or holds some, prints `"unknown": "css"`, with `"css": "<the text>"` when the token is that text or a plain alias of it. It printed as `"unknown": "keyword"`.
  - A transition's or an animation's `timingFunction` prints as an easing token does: four numbers, or text for `steps()` and `linear()`. A keyword printed as text (`"ease"`), and a `cubic-bezier()` left the whole token `unknown`.

## 0.2.3

### Patch Changes

- 376d6fa: Works with the fuller list of width values that core gives an adapter from this release on, so `theme.json` stays the same. Update it together with core: the version before would repeat a mode's value under `responsive`.

## 0.2.2

### Patch Changes

- 871b410: - `theme.json` lists the utility rules: each family is an owner of kind `"utility"` under `rules` (`utilities.spacing`), and each of its rules also has `name`, the class as markup writes it, and `selector`, the class escaped. The schema gains the kind and the two optional keys.
- d13d0b2: - Mode prefixes (`utilities: { colors: { modes: ["dark", "size=md"] } }`) and `group-` prefixes (`states: ["group-hover", "group-data-state=open"]`) build: each class is a rule of the model, and the families that list one no longer warn `build.not-yet`.
  - A mode prefix's rule has the plain `mode` condition; a printer reads the mode's `bind` from the context. A `group-` prefix's rule has a `within` whose `part` is `"group"`, the element marked `data-<prefix>-group` and never a component's part; only there a `within` has `data`. A group's condition text is its prefix (`group-hover`); a mode's stays `mode.theme=dark`, as on a part. `GROUP_PART` on `@refractkit/core/adapter` is the reserved part name.
  - `selector(rule, model, core, options)` of `@refractkit/css` prints a utility rule: its class under any condition. `dark:` holds on and below the attribute and the parts whose `sets` fixes the value, and for a bound mode under its media query while the root has no attribute; `group-hover:` holds below the marked element. Every item has the specificity of the plain class.
  - A mode may not be named `group` (`name.reserved`): its attribute, `data-<prefix>-group`, marks a group. This holds with no `utilities` key too, so rename such a mode.
  - A brand written as a mode value (`acme`, `brand=acme`) is an error that says it is a brand and to change a token in it; it told you to declare the mode before.
  - `theme.json`'s schema takes `data` in a `within`.
- e85d067: Inside a brand, a token now has the value of a theme that extends yours with the brand's changes, at every width and in every mode. One gap is left: an island (`brands: "island"`) does not follow a part with `sets`.

  - A brand's value no longer loses to your theme's value for a breakpoint or for more modes.
  - CSS: a brand's `at` over a token with a mode value printed two values at once (`10px 31px`).
  - CSS: an island left out values for a mode only the brand writes and kept some breakpoint values of the theme.
  - JSON: a token that a brand changes lists only the `responsive` entries a reader needs.

  Without a brand:

  - **The steps of a `ladder` can change** where a child theme or a brand gives it a reference: it keeps the palette's step for its seed, as with a plain colour. Set `ladder.anchor` to choose it.
  - A scale's step or `-px` token can return to the base's value at a wider breakpoint or in two modes together.
  - A breakpoint value inside a mode takes that mode's `ladder` settings.
  - A colour made from another only at a breakpoint now gets a `derivations.js`.

- 35f82a8: A token's value at a viewport width. `valueAt(model, path, modes?, { width })` (`./query`, and `core.valueAt` for an adapter) applies the token's `at` entries (min inclusive, max exclusive) in the winner order core already has, and reads what the token reads at the same width; without the option it is the value it was. `resolve` reads the tokens a part's winners read at the context's `width`.

  `core.values()` computes each `when` entry's value at its width: `follow: { base: 4, at: { md: { ref: "layout.spacing.gap" } } }` with `gap: { base: 16, at: { md: 24 } }` is 24 at md, not gap's base 16 (CSS printed `var()` and was right; the JSON output printed 16). A token that reads a responsive token without an `at` of its own (`echo: { ref: "layout.spacing.gap" }`) now gets a `when` entry per width of what it reads, marked with the new optional `WhenValue.via` (the path of the token whose width it is); the JSON output prints them in its `responsive` list, naming the breakpoints.

  Conformance: the token form's other-range check reads the model with `core.valueAt(..., { width })` (no winner logic of its own). The layers oracle reads tokens at the probe's width and probes a part below and at each edge of a responsive token it reads, so a part reading `gutters: { base: 16, at: { md: 24 } }` is no longer a known false failure (and its skip note is gone). The `responsive` fixture gains `follow` and `echo` (from 11 responsive entries).

  `when` has a stated order: the `at` entries wide to narrow (lower min first, then higher max), the last that holds wins, and among those that hold the one with more modes in its `combo`; a `via` entry is clipped to where the token's own entries do not hold, and an entry whose value depends on modes carries each full combination (`mf: { base: 1, at: { md: { ref: "mg" } } }` with a mode value on `mg` has compact at md as 8). JSON lists `responsive` in that order. A long reference chain or a diamond is walked once per token. The CSS output no longer prints the redundant rule for a `via` entry it prints as an expression (`var()`, `calc()`); a resolved one stays. `responsive` fixture: 17 entries.

- ee04bad: A token with values per breakpoint and per mode, and a token made from one, now has the value the theme says at every width and in every mode:

  - CSS: a scale step, a ladder step, `alpha()` and the other colour functions, and a colour inside a shadow kept their base value from the breakpoint up on a page with no mode attribute, when the token they are made from has both an `at` and a value for a mode. With `fontSize: { base: 16, scale: "major-third", at: { md: 20 }, modes: { density: { compact: 12 } } }`, `--df-text-lg` stayed 1.25rem from 768px; it is 1.5625rem now, as it already was under `data-df-density="roomy"`. An `at` value that refers to a token with values for a mode was missing in the same way.
  - CSS: a value written for the mode's default value wins over the token's own `at`, also on a page with no attribute, as it did under the attribute. With `a: { base: 10, at: { md: 12 }, modes: { density: { roomy: 11 } } }` and `roomy` the default, `--df-sizes-a` was 12px from 768px on a page with no attribute; it is 11px now. The same where the base is a reference to another token: a page with no attribute showed that token's value at every width.
  - CSS: a mode value that equals the token's base was left out, so the `at` won over it. With `a: { base: 16, at: { md: 24 }, modes: { density: { compact: 16 } } }`, `--df-sizes-a` was 24px from 768px under `compact`; it stays 16px now, and so do the tokens made from it.
  - CSS: a mode value that writes only an `at`, and ranges that cross (`max: "md"` beside `at: { sm }`), now give the value the theme says. A brand built as an island says its breakpoint values under every mode value too.
  - CSS, JSON and `core.values()`: in a theme with brands or several modes, a breakpoint value inside a mode (`modes.density.compact.at.lg`) did not reach the tokens made from it, because the wider breakpoint's entry won over it.
  - CSS: a part that fixes a mode with `sets` kept the mode's value without a breakpoint. With `box: { base: 16, at: { md: 20 }, modes: { density: { compact: { base: 12, at: { md: 14 } } } } }` in `layout.sizes` and `sets: { density: "compact" }` on a part, `--df-sizes-box` stayed 12px in the part from 768px; it is 14px now, as under `data-df-density="compact"`. The same for a `sets` in an axis value or under `within`, and for a brand reached by its own `selector` in the config (`.acme`).
  - CSS, JSON, `core.values()` and every other output: the steps of a `ladder` whose `at` or mode value refers to a token with breakpoint or mode values of its own were made with the lightness of one value and the hue of another. With `line: { base: ref("colors.plain"), ladder: true, at: { md: ref("colors.grade") } }` and a `grade` that changes at `lg`, the steps of `line` from `lg` up are now those of the `lg` colour. The same for a ladder made from a function of such a token, and for a ladder's mode value that equals its base beside an `at`. Where the ladder and the token it is made from both have a value for the same mode, the ladder's own is used.
  - CSS: a brand built as an island left out a token that reads a changed one only from a breakpoint up, so the token kept the theme's value there.
  - JSON: where a short `responsive` list can't tell a mode's value from the base (a value written for the mode's default value, or one that equals the base), the list now has an entry for each combination of the token's modes, each with its `condition.mode`. An `at` value that refers to a token with a wider breakpoint of its own is listed with that token's change too, and a step of a `live` scale has its unit in `responsive`. The JSON page says how to read a value for a width and a combination, as a function to copy.
  - CSS: a token that reads another one with breakpoint values, and has a range of its own (`max: "lg"`) in a mode, could keep the value of that range past its end.

  A theme with these forms prints more CSS than before, because the values that were missing are now said. A theme with none of these prints the same files as before. If yours has one, build it again.

- Updated dependencies [25c09ca]
  - @refractkit/dtcg@0.2.2

## 0.2.1

### Patch Changes

- 3caa827: - A `live` scale step prints as `{ value, unit }` in the slot's unit, like the base, instead of a bare number.
  - A token that reads a `{ var }` prints `{ "unknown": "var", "var": "--name" }`, naming the variable.
  - `theme.json` has an `options` field (`meta`, `modes`) when an option that changes its shape is on.
  - The JSON Schema gains the optional `var` and `options` fields: a schema vendored from 0.2.0 or 0.2.1 rejects a 0.2.2 file that has them, so validate against the 0.2.2 schema. `var` is printed only for a token that is the variable or a plain alias of it.
- cc1caa9: A colour written `currentColor` prints `{ "unknown": "keyword", "derivation": "currentColor" }` without an `adapter.unknowable` warning, since CSS reads it as written.
- Updated dependencies [3caa827]
- Updated dependencies [cc1caa9]
  - @refractkit/dtcg@0.2.1

## 0.2.0

The JSON adapter: prints a theme's tokens as JSON (experimental through 0.2.x). It replaces `@theme-registry/refract-json`.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).

## 0.1.66

### Patch Changes

- Updated dependencies [cf17187]
  - @theme-registry/refract@0.1.66

## 0.1.65

### Patch Changes

- Updated dependencies [4bc0af7]
  - @theme-registry/refract@0.1.65

## 0.1.64

### Patch Changes

- Updated dependencies [21c076e]
  - @theme-registry/refract@0.1.64

## 0.1.63

### Patch Changes

- b2973d9: Typed token paths, opt-in. Output is unchanged.

  - **`defineTheme`.** Wrap a theme literal in `defineTheme({ … })` instead of `satisfies RawTheme`: every `ref("…")` / `{ ref: "…" }` path and every component composition field (`colors: "solid.primary"`) is checked against the theme by `tsc`, generated paths included (tones, steps, harmonies, scale steps, extras such as `text`, keyframes). A wrong one fails on its own line with `Unknown token path "…"`. The type never rejects a path the build has; a plain `string` path isn't checked.
  - **`types` in `theme.config`.** `refract build` writes the theme's token paths to a `.d.ts`; with it in the `tsconfig`, `ref()` accepts only those paths, with editor completion.
  - `ref()` keeps the literal path in its type (`{ ref: "colors.brand" }`). New exports: `defineTheme`, `TokenPaths`, `RecipePaths`, `RefractPaths`; `tokenPathsOf` / `tokenPathTypes` from `/build`.

- Updated dependencies [b2973d9]
  - @theme-registry/refract@0.1.63

## 0.1.62

### Patch Changes

- 5bc313d: Right-to-left support, rem font sizes, and prefixed globals variants. **This patch changes emitted output, and it's the last one that does:** every later patch leaves an unchanged theme's output byte-identical (this moves the line drawn in 0.1.61 by one release).

  - **Layout writes logical pairs (output change).** The container writes `margin-inline: auto` and `padding-inline` instead of the left and right longhands; the `paddingX` / `marginX` verbs write `padding-inline` / `margin-inline`, and `paddingY` / `marginY` write `padding-block` / `margin-block`. Both sides always had the same value, so pages look the same in either direction; now they're also right in vertical writing modes.
  - **`text-align` utilities gain `start` and `end` (new classes).** A theme with layout utilities gets `…-text-align-start` / `…-text-align-end` next to `left` / `center` / `right` / `justify`.
  - **An `rtl` / `ltr` state.** In recipe `states` and utility `states`: `{ state: "rtl", css: { transform: "scaleX(-1)" } }` → `.x:dir(rtl)`, written before every other state. CSS, SCSS and styled-components.
  - **Logical border sides.** A borders recipe's `side` takes `start` / `end` (`border-inline-start-*`, flipping in RTL) and `inline` / `block` (both edges of an axis).
  - **Font sizes are rem by default (output change).** `typography.fontSize` writes `1rem` where it wrote `16px` (÷ the `baseFontSize` option, 16), so text follows the reader's browser font size. Keep px with `fontSize: { unit: "px" }`. Other lengths stay px.
  - **`typography.fontSize.unit` is honoured.** It was read as a scale setting and ignored for output; `"px"` / `"rem"` now choose the unit. A `units: { "typography.fontSize": … }` build option still wins over it.
  - **Globals element variants are prefixed classes (output change).** `globals.elements.a.variants.subtle` writes `a.dt-subtle` (your prefix) instead of `a.subtle`, like every other class since 0.1.61; change `class="subtle"` to `class="dt-subtle"` in markup. CSS, SCSS and styled-components.
  - **DTCG profile: a rem type-scale base reads back.** A generated font-size scale written with a rem base no longer comes back as `NaN` steps.
  - Docs: a Right-to-left page on refract.style; the compound-variant matcher is off the roadmap (name each combination as a variant).

- Updated dependencies [5bc313d]
  - @theme-registry/refract@0.1.62

## 0.1.61

### Patch Changes

- a5e9043: Fixes from the second outside review. **This is the last patch that changes emitted output:** from 0.1.62 a patch leaves an unchanged theme's output byte-identical, and anything that changes it waits for 1.0.0.

  - **Layout class names (output change).** Layout's structural classes no longer repeat the group: `dt-layout-stacks-stack-row` → `dt-layout-stack-row`, `dt-layout-grids-grid-cards` → `dt-layout-grid-cards`, `dt-layout-container-container` → `dt-layout-container` (variants `dt-layout-container-<name>`). With `shortNames()`: `dt-stack-row`, `dt-grid-cards`, `dt-container`. Update your markup.
  - **Column classes carry the prefix (output change).** The column grid's children were bare (`span-6`, `md-6`, `offset-2`) and could clash with other CSS. They are now `dt-span-6`, `dt-md-6`, `dt-offset-2`, `dt-md-offset-2` (your prefix). A naming override can rename them with `kind: "columns"`. `theme.classes.layout.columns` maps the old keys to the new names.
  - **Colour typos warn.** A colour recipe value that names no palette and no CSS colour (`background: "brnad"`) was written as literal CSS without a word. It now warns `REFRACT_W_UNKNOWN_KEY` with the palette it probably meant; from 1.0 it fails. Output is unchanged.
  - **No `typescript` peer in `refract-mcp`.** The MCP server declared an optional `typescript` peer that 0.1.60 had already made unnecessary.

- Updated dependencies [a5e9043]
  - @theme-registry/refract@0.1.61

## 0.1.60

### Patch Changes

- 1dd482f: Refract no longer declares a `typescript` peer, so it installs next to TypeScript 6 or 7. A `.ts` config is loaded
  by Node's own type stripping when no usable `typescript` (5 or 6) is installed, and the vendored colour helper ships
  as JS. Packages no longer include source maps (core: 4.7 MB → 2.5 MB unpacked). New warning
  `REFRACT_W_MODE_SHADE`: a generated shade used by the theme keeps its default-mode value in a mode that changes its
  colour's base (from 1.0 it follows the mode). Output is unchanged.
- Updated dependencies [1dd482f]
  - @theme-registry/refract@0.1.60

## 0.1.59

### Patch Changes

- 45759a1: The documentation moved to https://refract.style: package `homepage` fields and README links point there.
- Updated dependencies [45759a1]
- Updated dependencies [c3398a6]
  - @theme-registry/refract@0.1.59

## 0.1.58

### Patch Changes

- Updated dependencies [625f6a2]
  - @theme-registry/refract@0.1.58

## 0.1.57

### Patch Changes

- 71cd09f: - CSS: a scoped child theme under `reducedMotion` no longer rewrites every `motion-reduce` rule; its rules are marked `!important` like the parent's, so the unchanged ones drop out of the scoped file (a 0.1.55 regression).
  - CSS: `reducedMotion: "scoped"` writes the reduce block only for elements carrying one of the theme's classes (`:where([class^="df-"], [class*=" df-"])`, zero specificity), so a theme added to an existing app leaves the app's own animations alone. `true` keeps the blanket `*` rule.
  - Build: `refract build` removes the files the previous build wrote into `outDir` and this one didn't (an emptied split part, a trimmed component), listed in `outDir/.refract-build.json` per adapter, and reports them. `emitTheme` does the same with `removeStale: true` (off by default) and returns them as `removed`. A file the build didn't write is never touched.
  - npm keywords on the core and adapter packages.
- Updated dependencies [71cd09f]
  - @theme-registry/refract@0.1.57

## 0.1.56

### Patch Changes

- 7d03c28: - Each package's build removes `dist/` first, so stale chunks no longer ship (the core tarball carried a dozen old ones).
  - CSS writes every extra on a colour's base (`subtle`, a `{ ref }` one as `var(--…)`), not only `text`.
  - A derivation variant keeps its own `text` (`{ modifiers: [{ darken: 10 }], text: "#eee" }`) instead of the property's.
  - `{ ref, base }` on a variant or a mode fails with `REFRACT_E_VALIDATION` instead of dropping `base`.
  - `refract init` suggests `createCssAdapter(/* { prefix: "app" } */)`.
  - styled-components' `<GlobalStyle />` follows `modes.nesting`: outer modes' blocks first, and a mode listed before `theme` keeps its values under a `data-theme` set inside it (`:where([data-tone="danger"]) [data-theme="dark"]`), as in CSS.
  - Source maps no longer embed the sources (`sourcesContent`); stack traces still name the TypeScript files and lines. The core package drops from 12 to 4.5 MB unpacked.
  - `pnpm lint` works (ESLint 9 + typescript-eslint) and runs in CI; unused code it found is removed.
- Updated dependencies [7d03c28]
  - @theme-registry/refract@0.1.56

## 0.1.55

### Patch Changes

- a50a8de: - CSS adapter `minify: true`: the CSS without the whitespace and comments a browser doesn't need, in every output; values are never rewritten and `/*!` comments stay.
  - `createTheme` is typed by its adapter: `.json` is a `JsonDoc` with the JSON adapter, `.css` / `.scss` strings with CSS / SCSS, with no casts.
  - A build target's `trimComponents: true`: with `content` / `keep`, a component is written only when one of its classes is used, and then whole.
  - CSS and SCSS `colorScheme: "light-dark"`: each colour the theme mode changes is written once as `light-dark(<light>, <dark>)`, with `color-scheme` on `:root` and under `[data-theme]`. The theme mode must be exactly light and dark.
  - A recipe's `state: "motion-reduce"` (or `"motion-safe"`): a calmer form inside `@media (prefers-reduced-motion: …)`, after every state, and `!important` next to the CSS adapter's blanket `reducedMotion` rule.
- Updated dependencies [a50a8de]
  - @theme-registry/refract@0.1.55

## 0.1.54

### Patch Changes

- 8416ab4: Utility `states` take mode values (`dark`, `tone.danger`), `print`, `motion-reduce`, `motion-safe`, and `group-<state>` / `peer-<state>`; `stack: true` adds breakpoint × state classes and `containers` a class per container size. A `families` map entry narrows `states` and switches `breakpoints` / `containers` per family. JSON carries each class's mode, media, marker and container.
- Updated dependencies [8416ab4]
- Updated dependencies [8416ab4]
- Updated dependencies [8416ab4]
  - @theme-registry/refract@0.1.54

## 0.1.53

### Patch Changes

- 3ec57ba: Everything left from the coverage page and the engine backlog:

  - **SCSS token modes.** A token a mode changes is now a CSS custom property, `$df-colors-fill: var(--df-colors-fill);`,
    with its `:root` and mode blocks next to the `$variables`, written with the CSS adapter's selectors (OS
    preference, restore blocks, `modePrefix`). Other tokens stay plain Sass values; `inline` bakes base values as
    before. The SCSS adapter now depends on `@theme-registry/refract-css`.
  - **`components` emit `base`.** CSS and SCSS `components` emits take `base: "base.css"` for the globals, in
    `<layer>.base` with a layer: baked when inline, `var()`s plus their variables otherwise. Without it, unchanged.
  - **OS dark × a non-theme mode.** With the OS in dark and no `data-theme`, a moded subtree
    (`[data-palette="pastel"]`) now keeps the dark value of every variable it re-declares; scoped children too.
  - **styled-components: a third and a fourth nesting level** (dark → light → dark → light) resolve like theme.css.
  - **A breakpoint's dotted `ref`** links to that token (`var(--df-colors-other)`), not to a variant of the same name.
  - **A top-level `{ ref }` next to `variants` or `modes`** now fails, naming the `base: { ref }` form, instead of
    dropping them silently.
  - **A variant inherits the property's extras.** A written variant without its own `text` gets
    `<prop>.<variant>.text` as an alias of `<prop>.text` (it follows modes); generated steps and alias variants
    don't. A palette `text` may be a `{ ref }` (types too).
  - **Mode nesting order.** `modes: { nesting: ["theme", "palette", "hue", "tone"] }` lists the modes outer → inner.
    The CSS then combines modes only in that order, two deep (`:where(O) M, M:where(O)`), placed so an inner mode
    on the same element wins, and follows dependencies through each outer mode's own values. Markup in that
    order gets exact values (checked in Chrome against an oracle). A palette mode next to theme, hue and tone:
    911 → 592 kB, a scoped brand file 442 → 50 kB. Without `nesting`, output is unchanged (ADR 0006).
  - **`resolveToken` follows the adapter's `colorFormat`** (hex / oklch with the CSS adapter), with a
    `{ format: "rgb" | "hex" | "oklch" }` override. Adapters may set `colorFormat` on their bound surface.
  - **A config can import from a parent folder** (`import { raw } from "../theme.raw.ts"`): each compiled copy is
    imported from where it really sits.
  - **A colour mode's `modifiers` on an aliased base** derive from the alias's target instead of crashing.

- Updated dependencies [3ec57ba]
  - @theme-registry/refract@0.1.53

## 0.1.52

### Patch Changes

- Updated dependencies [3ed9f98]
  - @theme-registry/refract@0.1.52

## 0.1.51

### Patch Changes

- Updated dependencies [229768b]
  - @theme-registry/refract@0.1.51

## 0.1.50

### Patch Changes

- Updated dependencies [579b7f5]
  - @theme-registry/refract@0.1.50

## 0.1.49

### Patch Changes

- Updated dependencies [2879e47]
  - @theme-registry/refract@0.1.49

## 0.1.48

### Patch Changes

- @theme-registry/refract@0.1.48

## 0.1.47

### Patch Changes

- @theme-registry/refract@0.1.47

## 0.1.46

### Patch Changes

- Updated dependencies [b22e0ff]
  - @theme-registry/refract@0.1.46

## 0.1.45

### Patch Changes

- Updated dependencies [71d6b45]
  - @theme-registry/refract@0.1.45

## 0.1.44

### Patch Changes

- Updated dependencies [0ff2d22]
  - @theme-registry/refract@0.1.44

## 0.1.43

### Patch Changes

- Updated dependencies [758ed1e]
  - @theme-registry/refract@0.1.43

## 0.1.42

### Patch Changes

- 39a49a4: Utility classes in SCSS and JSON. The SCSS adapter takes `naming` (the CSS adapter's `className`, so
  `shortNames()` works), splits its `layer` into `<layer>.components` and `<layer>.utilities` when the
  theme has utilities (the `$variables` stay outside both), takes a `utilities` file in `split` and
  `components` emit, and honours a build's `content` scan. The JSON adapter's utility rule-sets carry
  their `utility` address (family, token, state, breakpoint). Docs, website and skills describe utility
  classes as generated from the theme's tokens.
- Updated dependencies [39a49a4]
  - @theme-registry/refract@0.1.42

## 0.1.41

### Patch Changes

- Updated dependencies [25adab5]
  - @theme-registry/refract@0.1.41

## 0.1.40

### Patch Changes

- Updated dependencies [e3bb637]
  - @theme-registry/refract@0.1.40

## 0.1.39

### Patch Changes

- @theme-registry/refract@0.1.39

## 0.1.38

### Patch Changes

- 2e7284a: Two authoring slips now fail the build with a clear message, instead of writing broken output or crashing.

  - **A subsystem recipe naming a token that doesn't exist.** A borders, colours, typography, effects or animation recipe field that names a missing variant (`width: "nope"`) or a colour by its short name (`color: "ink"`) used to write `var(borders.width.nope)` / `var(ink)`. It now fails the build, collect-all, naming the recipe, the field and what exists: `borders.box.default: 'border-width' reads 'borders.width.nope', which doesn't exist (known: "thick")`, or `… a colour is written in full: "colors.ink"`. A missing keyframe reads `names keyframe 'missing', which doesn't exist (known: "fadeIn")`. Components and globals already had this check.
  - **`modes` or `responsive` written as an object.** `modes: { dark: "#…" }` crashed with a bare `TypeError`. It now fails with `colors.accent: "modes" is a list of entries, not an object — write modes: [{ mode: "dark", base: … }]` (and the same for `responsive`).

  A child theme that removes a token a recipe still names reports it through the first check, with the removed path noted.

- Updated dependencies [2e7284a]
  - @theme-registry/refract@0.1.38

## 0.1.37

### Patch Changes

- 992a797: styled-components writes shadows, transitions and keyframes. Before, it silently dropped a declaration that referenced one: a focus ring's `box-shadow`, a card shadow, a spinner's `animation-name`.

  - **Shadow and transition tokens** are composed strings on the theme object (`theme.effects.shadowFocus`), with the same text as the CSS adapter's and colours resolved. When one of a shadow's colours has a dark value, the shadow gets a `theme.modes.dark` value too, and recipes switch to it like any other moded token.
  - **Keyframes** are written in the `GlobalStyle` as `@keyframes <prefix>-<name>`, named as the CSS adapter names them, and `animationName: ref("animation.keyframes.spin")` writes that name. A keyframe colour with a dark value reads a CSS variable that the `GlobalStyle` sets per mode, so the animation follows the theme. Render `<GlobalStyle />` once inside the provider.

  Adapter authors get `composeEffect` and `effectColors` from `@theme-registry/refract/adapter-kit`: the shadow, transition and gradient text the CSS adapter writes, with each colour written by a callback. The SCSS adapter now uses them too (same output).

- Updated dependencies [992a797]
  - @theme-registry/refract@0.1.37

## 0.1.36

### Patch Changes

- bd121ee: Fixes for output that was wrong or didn't compile, found on a full theme.

  - **Inline values are the base values.** Inline CSS (the `inline` option and the inline `components` files) baked whichever value was written last: a token with a dark value came out dark everywhere, a token with a toned or breakpoint value took that one. It now bakes the base `:root` value, and follows an alias of an alias (`link` → `accent` → `violet`) to the end.
  - **Column classes that start with a digit.** A `2xl` breakpoint wrote `.df-columns > .2xl-6`, which isn't a valid selector, so browsers dropped the rule and Sass refused the file. The selector now escapes the digit (`.\32 xl-6`) in CSS, SCSS and styled-components; the markup still writes `class="2xl-6"`.
  - **SCSS shadows, transitions and keyframes.** The SCSS output used `$…-effects-shadow-*` and `$…-animation-keyframes-*` without defining them, so it didn't compile. Shadow and transition tokens are now defined (the CSS adapter's text, colours as `$variables`, or baked when inline), `@keyframes` are written, and `animationName: ref("animation.keyframes.spin")` writes the keyframe's name. The per-component partial defines the colours a shadow or gradient reads first.
  - **Keyframes in `components` files.** The CSS `components` emit mode wrote `animation-name: var(animation.keyframes.spin)` and no `@keyframes`. A file now names the keyframe and carries its `@keyframes` (its colours join the variables file, or are baked when inline). SCSS does the same.

- 31a0b4f: `within` works in every output, with the same selectors as the CSS adapter. Before, SCSS, styled-components and the CSS `components` emit mode stopped the build.

  - **SCSS** nests the rule under the part with the parent selector: `.df-components-list-item:hover & { … }`, one parent per variant. Its `components` emit mode does the same.
  - **styled-components** nests it inside the recipe's `css` and finds the parent by Refract's class name. When a recipe uses `within`, the module exports a typed `classNames` (also on the runtime theme), and the app puts the class on the parent: `styled.li.attrs({ className: classNames.components.list.item })`. A dark value gets its own block, with the theme attribute above the parent.
  - **The CSS `components` emit mode** writes the rule in the part's own file (`list-title.css`).

  `has`, `target`, pseudo-elements, breakpoints and another component's recipe (`components:rating.root`) work in all of them. Adapter authors get `withinRecipes`, `withinOverridesOf` and `orderWithin` from `@theme-registry/refract/adapter-kit`, so a new output writes the same rules.

  Fix: the styled-components adapter's `language: "js"` output wrote `as const`, which isn't JavaScript; the `.js` files now parse.

- Updated dependencies [bd121ee]
- Updated dependencies [31a0b4f]
  - @theme-registry/refract@0.1.36

## 0.1.35

### Patch Changes

- 704fbe2: Child themes: a parent plus only what changes, written three ways that merge the same way. `theme.override(partial)` on a built theme, `extendTheme(parent, ...patches)` on raw themes, and `parent` in `theme.config.ts` (a package name, a config-relative module or DTCG profile file, or a raw theme object), with `raw` holding only the changes.

  The merge: plain objects merge key by key to any depth, values and arrays replace (strings, numbers, `states` lists, `responsive`, `steps`, `ref()` / `local()` / `join()` / `{ external }`), and `null` removes. On a recipe variant's field `null` also keeps its meaning of "inherit nothing" (`variants: { flat: { borders: null } }`). A removal that breaks a reference fails the build and names what the child removed, including a recipe that still names a removed token, which would otherwise pass through as a CSS literal.

  **Breaking:** `override()` now merges to any depth. It used to replace a whole token or a whole recipe item, so `override({ colors: { primary: { base: "#e8590c" } } })` dropped the parent's `text` and authored `variants`, and a recipe item in the partial dropped the fields it didn't repeat. Those are now kept. To replace a token whole, write it as a bare value (`primary: "#e8590c"`), or remove what you don't want with `null`. A child is now built in full from the merged raw theme (about the cost of `createTheme`), and may set a root setting such as `colors.lightness` instead of failing. DTCG `"as": "themes"` child themes use the same merge.

- Updated dependencies [704fbe2]
  - @theme-registry/refract@0.1.35

## 0.1.34

### Patch Changes

- Updated dependencies [45b173c]
  - @theme-registry/refract@0.1.34

## 0.1.33

### Patch Changes

- e83e60d: Component-local variables and composite values. `vars: { on: ref("colors.accent") }` on a component item (or its states, responsive entries and variants) sets a variable that any item of the same component reads with `local("on")`; an unknown name is a build error, and the adapter writes the prefixed CSS name. `join("calc(-1 * ", ref("borders.width.thin"), ")")` puts tokens and variables inside a longer value, checked like any `ref()`. Both have JSON forms (`{ "local": "on" }`, `{ "join": [...] }`), work in the DTCG profile, and stay data in the JSON adapter.

  Fixes: SCSS interpolates a token inside a custom property (`--x: #{$dt-colors-accent}`; Sass doesn't evaluate a bare `$var` there). The DTCG profile reads a component's fixed `modes` and `mode` conditions. The CSS `components` files keep the text around a token when they inline its value (`blur(4px)`, not `4px`). A `css` or globals value that is an unknown object is a build error.

- Updated dependencies [e83e60d]
  - @theme-registry/refract@0.1.33

## 0.1.32

### Patch Changes

- 12698e8: A component item can fix modes for its own subtree: `header: { modes: { tone: "neutral", size: "sm" }, css: {…} }` gives the part what `data-tone="neutral" data-size="sm"` would, without that markup. CSS adds the part's class to each mode's variable blocks (dependents and breakpoint values included). styled-components writes the mode's variables first in the part's styles. JSON keeps `fixedModes` on the rule-set. SCSS has no token modes and ignores it. Non-theme modes only; the value must be known to the `modes` registry and used by some token.
- Updated dependencies [12698e8]
  - @theme-registry/refract@0.1.32

## 0.1.31

### Patch Changes

- 01a36ea: CSS: a token declared on `:root` from another token now follows a mode on a subtree. A custom property's `var()` resolves where it's declared, so `--…-colors-fill: var(--…-colors-accent)` or a column gap from a gutter step kept the page's value inside a `data-*` subtree or a theme island. Such tokens are now written again under every mode block that re-values what they point at, with their breakpoint values. A token with its own value in another mode keeps it inside a theme island through a combined selector (`[data-tone="danger"] [data-theme="dark"]`). Themes without such chains emit the same CSS.
- Updated dependencies [01a36ea]
  - @theme-registry/refract@0.1.31

## 0.1.30

### Patch Changes

- f4b13d7: `layout.columns.gap` sets the space between columns and rows (a `gutters` step): `gap: "compact"` writes `column-gap` and `row-gap`, `gap: { x, y }` each, and a side left out isn't written (`gap: { y: "compact" }` is a row gap only). `gutter` is deprecated: it still builds with the same output (the column gap only) and adds a `REFRACT_W_DEPRECATED` warning to `theme.warnings`; it's removed at 1.0. `gap` and `gutter` together fail.
- Updated dependencies [f4b13d7]
  - @theme-registry/refract@0.1.30

## 0.1.29

### Patch Changes

- 3d9d81c: `layout.columns` now writes the grid itself. The parent class `<prefix>-columns` sets up the grid (`size` tracks, the gutter as `column-gap`, the inset as `padding-inline`), every direct child takes the full row by default (`:where(.df-columns > *)`, zero specificity), and short child classes scoped under it set spans and offsets: `span-N` / `offset-N` at every width, `<bp>-N` / `<bp>-offset-N` from each breakpoint up (`.df-columns > .md-8`). **Replaces** the `<prefix>-layout-columns-col-<bp>-<n>` / `offset-<bp>-<n>` classes, which never laid anything out without a hand-written parent: use `<div class="df-columns"><main class="md-8">`. Offsets run `0…size − 1`; a breakpoint at width 0 adds no classes; a breakpoint named `span` or `offset` fails. The model gains `RuleSet.child` (also in the JSON output); the naming override sees the grid as `kind: "columns"`; styled-components nests the children in `recipes.layout.columns.grid`.
- Updated dependencies [3d9d81c]
  - @theme-registry/refract@0.1.29

## 0.1.28

### Patch Changes

- b1280c1: Add `colors.lightness: [hi, lo]`, a theme-wide range numeric colour `steps` map into (label 0 → hi, 1000 → lo, linear between). Unset keeps the existing mapping. `override()` children inherit it and may not set it; the DTCG profile carries it.
- 611e589: A recipe state's `within` can name another component's recipe in the full form: `within: "components:rating.root"` (or `"components:rating.root.lg"` for one variant). The CSS adapter writes the rule for that recipe and each of its variants; an unknown component or recipe fails the build. Component variant rule-sets now carry `variantOf` in the Model and the JSON output.
- Updated dependencies [b1280c1]
- Updated dependencies [611e589]
  - @theme-registry/refract@0.1.28

## 0.1.27

### Patch Changes

- b121520: General modes: besides light/dark, a theme can switch tokens and recipes by any attribute in the
  markup, such as `data-tone="danger"` or `data-size="sm"`. A mode value is written `"<mode>.<value>"`;
  light/dark is the built-in mode `theme`, and its values stay bare (`"dark"`).

  ```ts
  colors: {
    danger: { base: "#c92a2a", modes: [{ mode: "dark", base: "#ffa8a8" }] },
    fill:   { base: "#4c6ef5", modes: [{ mode: "tone.danger", ref: "colors.danger" }] },
  },
  components: { recipes: { step: { root: {
    css: { padding: "8px" },
    states: [{ mode: "size.sm", css: { padding: "4px" } }, { mode: "size.sm", state: "hover", css: { padding: "3px" } }],
  } } } },
  // [data-tone="danger"] { --dt-colors-fill: var(--dt-colors-danger); }
  // .dt-components-step-root[data-size="sm"] { padding: 4px; }
  ```

  - **Tokens:** a property's `modes` list takes any mode. A token reacts to one mode (`theme` or one
    other); a toned value that must follow dark points at a token with a dark value. The nearest
    attribute wins, and `data-<mode>="default"` returns an area to the base values (`default` is reserved).
  - **Recipes:** `states` entries take a `mode` (or a list, all applying), alone or with a `state`, a `has`
    or a pseudo-element; the rule applies on the element itself. Rules on one class follow a fixed order:
    base, breakpoints, modes, states, mode + state, pseudo-elements, `within` — so hover wins over a mode.
  - **Registry:** the top-level `modes` takes a list (theme values, as before) or a map declaring every
    mode. New warnings in `theme.warnings` (printed by `refract build`): two modes setting one property,
    near-duplicate names, a mode named like an ARIA state.
  - **Adapters:** `modePrefix` on every adapter (`"df"` → `data-df-tone`, `data-df-theme`). CSS writes
    token and recipe modes; SCSS recipe modes; styled-components nests recipe mode blocks and backs toned
    tokens with CSS variables set by `<GlobalStyle />`; JSON gets a `modes` section and `mode` on
    overrides; the DTCG profile writes one resolver modifier per mode (`"mode": "tone"` in its marker; v1
    files read unchanged).
  - **Guide, preview, audit:** `llms.txt` / `manifest.json` list each mode with its attribute, values and
    recipes; the preview has a toggle per mode; `audit` scores each mode's colours on their own and
    against each theme value.
  - **Fixes:** a recipe variant's `states` and `responsive` entries now merge into the item's entry with
    the same full condition (`css` per property) instead of being appended; a dark token value at a
    breakpoint now applies (its block used to be written before the plain dark block).

- Updated dependencies [b121520]
  - @theme-registry/refract@0.1.27

## 0.1.26

### Patch Changes

- Updated dependencies [b87a55b]
  - @theme-registry/refract@0.1.26

## 0.1.25

### Patch Changes

- 9e2bfd5: The JSON adapter keeps `has` and `within` on each override. Before, a `{ has: "checked", within: "root" }`
  state landed in the document as a plain, unconditional override.
- Updated dependencies [9e2bfd5]
  - @theme-registry/refract@0.1.25

## 0.1.24

### Patch Changes

- 47ad063: The SCSS and JSON adapters are now **stable**: breaking changes to their output are deliberate,
  announced events, like the CSS and styled-components adapters. The npm `experimental` dist-tag is
  retired; install from `latest`.
- Updated dependencies [445c75b]
- Updated dependencies [445c75b]
  - @theme-registry/refract@0.1.24

## 0.1.23

### Patch Changes

- 2acb640: Pseudo-elements: a `pseudo` block on component recipe items and globals elements.

  - `pseudo: { <name>: { css, states?, responsive? } }` next to `states` styles a part of the element
    (`::placeholder`, `::before`, …). Inside a block, `state` / `has` / `within` / `target` describe the
    element and the pseudo-element is written last: `.x[disabled]::placeholder`,
    `.root:has(:checked) .box::before`. Globals elements take the same block with flat declarations.
  - Names: `before`, `after`, `placeholder`, `selection`, `marker`, `first-line`, `first-letter`,
    `backdrop`, `file-selector-button`, and `range-thumb` / `range-track`, whose vendor selectors are
    written as separate rules.
  - A recipe variant carries its own `pseudo` delta, merged by name; `null` drops an inherited block.
  - New error `REFRACT_E_PSEUDO`: an unknown name, a `before` / `after` block without `content`, or
    `variants` / `pseudo` inside a block.
  - Adapter contract: optional `allowedPseudos` (next to `allowedStates`); `adapter-kit` adds
    `KNOWN_PSEUDOS`, `PSEUDO_SELECTORS`, `conditionSuffixes`, `elementConditionSuffix`, `pseudoSuffixes`.
    Subsystems opt in with `pseudo: true`.
  - CSS, SCSS and styled-components render every name; JSON keeps `pseudo` on each override; the DTCG
    profile schema and reader/writer carry the block. `RawTheme` types it (`PseudoName`) on components
    and globals only.

  Themes without `pseudo` emit byte-identical output.

- Updated dependencies [2acb640]
  - @theme-registry/refract@0.1.23

## 0.1.22

### Patch Changes

- Updated dependencies [0c98557]
- Updated dependencies [658f7cd]
  - @theme-registry/refract@0.1.22

## 0.1.21

### Patch Changes

- Updated dependencies [555562f]
- Updated dependencies [2778e6b]
- Updated dependencies [3fe83c9]
  - @theme-registry/refract@0.1.21

## 0.1.20

### Patch Changes

- Updated dependencies [53b2543]
- Updated dependencies [1ddc055]
- Updated dependencies [f2839f3]
- Updated dependencies [55857e6]
- Updated dependencies [ca9e736]
- Updated dependencies [4577d7d]
- Updated dependencies [5040ea4]
  - @theme-registry/refract@0.1.20

## 0.1.19

### Patch Changes

- Updated dependencies [39752bd]
- Updated dependencies [1bcf6a5]
- Updated dependencies [8a76d77]
  - @theme-registry/refract@0.1.19

## 0.1.18

### Patch Changes

- Updated dependencies [1168dec]
  - @theme-registry/refract@0.1.18

## 0.1.17

### Patch Changes

- Updated dependencies [42b0ee8]
  - @theme-registry/refract@0.1.17

## 0.1.16

### Patch Changes

- Updated dependencies [bbb64ad]
  - @theme-registry/refract@0.1.16

## 0.1.15

### Patch Changes

- Updated dependencies [2520506]
  - @theme-registry/refract@0.1.15

## 0.1.14

### Patch Changes

- Updated dependencies [dd07f1c]
  - @theme-registry/refract@0.1.14

## 0.1.13

### Patch Changes

- Updated dependencies [d963a5e]
  - @theme-registry/refract@0.1.13

## 0.1.12

### Patch Changes

- Updated dependencies [d1b737b]
  - @theme-registry/refract@0.1.12

## 0.1.11

### Patch Changes

- Updated dependencies [821d673]
  - @theme-registry/refract@0.1.11

## 0.1.10

### Patch Changes

- Updated dependencies [bac693a]
  - @theme-registry/refract@0.1.10

## 0.1.9

### Patch Changes

- Updated dependencies [87374bd]
  - @theme-registry/refract@0.1.9

## 0.1.8

### Patch Changes

- 9316e60: Add `preview` — an opt-in, human-facing `preview.html` specimen of a built theme, the audience-flipped sibling of `guide`.

  Set `preview: true` on any emit target and `refract build` writes a rendered page into that target's `outDir`: colour swatches, the type ramp, spacing, radii, shadows, borders and breakpoints, plus every recipe rendered on its real class list. Stylesheets are inlined by default, so the page is a single self-contained file that survives being moved or forwarded (`inline: false` emits relative `<link>`s instead). A theme with appearance modes gets a light/dark toggle; one with breakpoints gets frame-width buttons.

  Token plates come from the format-neutral token export, so **every** adapter — including third-party ones — gets them with no code change. Live recipe plates need output a browser can load as-is, described by a new optional `describePreview(plan, files)` on the adapter contract. The CSS adapter implements it for all four emit modes (honoring `split`'s load-order contract and `components`' own-class markup); the SCSS, styled-components and JSON adapters explain why a live render isn't possible and the page degrades to tokens-only rather than showing unstyled boxes.

  `describePreview` is optional with no default, so the adapter contract stays additive — an existing third-party adapter keeps compiling and still produces a useful preview.

  Also constrain the optional `typescript` peer to `>=5.0.0 <6` (on both `refract` and `refract-mcp`) and fail loud when a resolved `typescript` doesn't expose the compiler API. `npm i -D typescript` now resolves to 7.x, whose main entry exports only `{ version, versionMajorMinor }` — the compiler API moved behind `./unstable/*`. Previously every `.ts` `theme.config` (and the `helpers` vendoring opt-in) died on the opaque `Cannot read properties of undefined (reading 'ESNext')`; it now throws an error naming the installed version, the missing entry points, and the two ways out (`typescript@5`, or a `.mjs`/`.js` config, which never loads typescript at all).

- Updated dependencies [9316e60]
  - @theme-registry/refract@0.1.8

## 0.1.7

### Patch Changes

- @theme-registry/refract@0.1.7

## 0.1.6

### Patch Changes

- Updated dependencies [5a8f126]
  - @theme-registry/refract@0.1.6

## 0.1.5

### Patch Changes

- Updated dependencies [6a87cb1]
  - @theme-registry/refract@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [e6861d2]
  - @theme-registry/refract@0.1.4

## 0.1.3

### Patch Changes

- Updated dependencies [1c439a1]
  - @theme-registry/refract@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies
  - @theme-registry/refract@0.1.2

## 0.1.1

### Patch Changes

- Add a package README so the npm page renders documentation.
- Updated dependencies
  - @theme-registry/refract@0.1.1

## 0.1.0

Initial public release (experimental). The JSON adapter for refract — emits refract's own richer
document (tokens plus rule-sets, keyframes, and composition) as JSON data. Peer-depends on
`@theme-registry/refract`. Reachable via the npm `experimental` dist-tag.
