# @refractkit/migrate

Migrates a 0.1 raw theme to a 0.2 one, once (0.2, experimental until M2.1). It plugs into core's `refract` bin: install the package in the project and `refract migrate` works. Without it, core says which package to install.

```sh
npm install -D @refractkit/migrate
npx refract migrate theme.raw.json
```

## `refract migrate <file>`

```
refract migrate <file> [--axes <axes.json>] [--draft-axes] [--out <path>] [--format json|ts] [--force] [--delta-e <n>] [--keep-tones] [--shades-follow-modes] [--json]
```

- The file is a 0.1 raw theme: `.json`, or `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs` (imported by Node). The theme is the default export or a named one (`raw`, `theme`, `rawTheme`, then any) that has a 0.1 key; a default export that is a 0.1 build config gives its `raw`, and the config is written as `refract.config.ts` (see [The config](#the-config)). While it loads, `defineTheme`, `defineConfig`, `ref`, `local` and `join` imported from `@theme-registry/refract` (or `/build`) are 0.1's helpers as plain data, so a 0.1 theme file loads with 0.2 core installed; a helper that does more (`extendTheme`) is not available. The factories of 0.1's four adapter packages (`createCssAdapter`, `createScssAdapter`, `createStyledComponentsAdapter`, `createJsonAdapter`) are read as data too, so a config's `targets` load; another adapter package loads as itself.
- It writes a fresh 0.2 raw theme (`format: 2` first; not syntax-preserving) and `migrate-report.md` beside it, then checks the written theme the way `refract check` does. Both files are written even when the check has errors: each error is a `check` item in the report, and the exit code is 1.
- `--out` defaults to `theme.json` (`theme.ts` with `--format ts`); the format is `--out`'s extension and must agree with `--format`. An existing output or report needs `--force`; the output is never the input.
- `--keep-tones` writes every 0.1 named tone (`light`, `lighter`, `dark`, `darker`), not only the ones the theme reads. `--shades-follow-modes` says 0.1's generated shades followed a mode's seed (its `shadesFollowModes` option); a `shadesFollowModes: true` in a build config with an inline `raw` is read the same way. The report's header line says which was assumed: `shades follow modes: no (0.1's default)`, `yes (config)` or `yes (flag)`.
- `--json` prints the one envelope every command prints, its `result` holding `{ out, report, items }`.
- Exit 0 when the written theme checks clean, 1 when it has errors, 2 for a usage error.

## Token values

The token domains (`colors`, `typography`, `layout`, `borders`, `effects`, `animation`) are rewritten token by token (ADR 0009 decision 5); each rewrite is counted in the report's "Mechanical rewrites" table, under the ADR's names: `alpha`, `algorithm`, `colour-function`, `harmony`, `ladder` (a palette's steps, tones and variants), `lightness-range`, `modes`, `ramp` (a `ratio` or `step` scale), `responsive`, `tuple`. A drop is not a rewrite and is not counted. A token the rewrite can only partly read is written once, with the 0.1 key it could not read left in it and listed under "Not built yet". Whatever no rewrite takes is copied as it is and listed there (`recipes`, a structured token's `variants`, ...); a check error under such a key is listed there too, not as a decision. Components, globals and the other top-level keys come in later releases.

- **Tones and ladders.** 0.2 generates nothing unless asked. A palette with numeric `steps` gets `ladder: { curve: "linear", labels }`, the curve that reproduces 0.1's absolute lightness (`L = (1000 - label) / 10`, or the theme's `colors.lightness`, which becomes each ladder's `lightness`); a label 0.1 held to 5-98, and a step the palette wrote itself, are pins (`ladder.at`). The named tones (`light`, `lighter`, `dark`, `darker`; `lightenBy` and `darkenBy` set the shift) are written only where a reference in the theme reaches them, as `{ ref: "colors.brand", modifiers: [{ shift: -10 }] }`; the others are not written and are listed under "Dropped", per palette, with the CSS variable 0.1 printed for each (`--<prefix>-colors-brand-light`); `--keep-tones` writes them all. 0.1 compounds `lighter` from `light` only when the palette wrote `light` as a colour; after a derived `light` it is the base shifted by the sum, as written here. `steps: []` is no steps (the named tones, as in 0.1), and `tones: false` writes nothing. A harmony member takes the ladder of its source in 0.2 (0.1 generated no steps for a member, and 0.2 has no form that turns the member's ladder off), so a palette with both gets a `harmony-ladder` item.
- **Harmony** stays; its members are palettes of their own (`colors.brand.complement` is `colors.brand-complement`), listed as `rename` items. `renamesOf(theme01)` gives the table for the references.
- **Colour values.** `[r, g, b]` tuples are hex strings; `darken n` is `shift: -n`, `lighten n` is `shift: n`, `setL` and `rotateHue` are `adjust`, and `alpha` takes 0-1 where 0.1's took 0-100. A variant that derives from a token is a child `{ ref, modifiers }`; a variant that has extras (`text`) names them `<variant>-<extra>`.
- **Modes and breakpoints.** A `modes` list is the token's table (`dark` is `modes.theme.dark`, `tone.danger` is `modes.tone.danger`), an entry with a `target` belongs to that child, and `responsive` is `when` entries (`query: "max"` is `{ max }`; one with an orientation, a mode or a ramp of its own is left as written). 0.1 kept a generated shade at the default mode's value unless `shadesFollowModes` was set; 0.2 derives it from the mode's seed. So every colour made from a seed a mode changes, whose value in that mode moved by more than `--delta-e`, is a row of the colour table: ladder steps, named tones, derived and alpha variants, harmony members, and the tokens of other palettes that derive from the palette. The last column names the cell to write the 0.1 colour at (`colors.brand.modes.theme.dark.ladder.at.500` for a step, the token's own `modes` for the rest). A cell a mode entry of that mode sets itself (`target`) is never a row: a target on a ladder step is written as that step's pin in the mode's cell. A seed this cannot measure (a keyword, `hsl()`) is one `colour-unmeasured` item per palette and mode. A bare reference (`{ ref: "hover" }`) in a variant or a mode entry gets its path, and the extra a variant inherits (`colors.brand.hover.text` reads `colors.brand.text`) is in the rename table. `alpha` is held to 0-100 before it becomes 0-1.
- **Other tokens.** A token's `variants` are children, `ratio` is `scale: { curve: "modular", ... }`, `step` with `steps` is `scale: { curve: "multiples", factors }`, and a font size's `algorithm` function (TS input) is evaluated: a modular `scale` that reproduces every step exactly at 0.1's precision (default 4) when one exists, else one within half a pixel at precision 0, otherwise the steps written out and a `no-curve` item. `precision` is written only on the length ramps whose kind takes it. A spacing or gutters token gets the `none: 0` 0.1 forced onto it. A structured token (a shadow, a container, a keyframe) is left to the copy.

## References and externals

A finishing pass, `references`, runs after `carry` and rewrites every reference in the migrated theme to a full 0.2 path (`ctx.edit`, counted as `reference`), following 0.1's own rules (checked against its dist):

- a `{ ref }` with a dot is absolute; `"base"` is the token it is written in (`{ ref: "base" }` is `typography.fontSize`); a bare name is that token's own variant (`colors.link` + `"hover"` is `colors.link.hover`), and stays as written when the theme has no such token.
- a domain's recipe field names a token by its bare value, for every field 0.1 reads that way: a colour field names a palette (`background: "brand"` is `colors.brand`), the others a variant of their token (`fontSize: "3xl"` is `typography.fontSize.3xl`, `"base"` the token itself; typography, layout, effects, animation, borders). A value that names no token is CSS (`"white"`, `"900"`, `colorScheme: "dark"`) and is never a reference.
- a `color` held as a bare token path (a shadow layer's, a gradient stop's, a borders recipe's) is a path too.
- what 216a renamed (named tones, harmony palettes, inherited extras) is renamed in all of them, in tokens, recipes and component `css`/`vars`.

A `{ ref }` that resolves to no token is kept as written, so `refract check` flags it. When two or more tokens of the theme end in its name it is also one `ambiguous-ref` item with the candidates (at most 8, then "and N more"). Nothing is guessed.

`externals` (before `carry`): `extends: { prefix }` is `external: { prefix }` (an `extends` with no prefix is dropped), `modes.nesting` is dropped (other `modes` keys stay), and a token `{ external: "--x" }` is `{ var: "--x" }` with its other keys. A path-form `{ external: "colors.brand" }` stays as written: the parent's renames are not known. A 0.1 build config's `parent` is the config migration's (S10); 0.1's RawTheme has no such key. The table counts `external`, `var`, `nesting`, `extends` and `reference` apart.

## The config

When the input is a 0.1 build config (`theme.config.ts` with `raw` and `targets`), the command also writes `refract.config.ts` beside the theme (TS even when the theme is JSON, since the file holds comments; an existing one needs `--force`; `--json` lists it as `result.config`). Its `themes` is the written theme, and it builds with `refract build`. A plain raw theme writes no config: 0.2 needs none.

Every 0.1 key is rewritten or listed. Which 0.1 option is kept, moved or dropped, and what replaces it, is core's table (`LEGACY_OPTIONS` of `/config`): migrate rewrites the rows whose 0.2 form is mechanical and prints every other row's own text as the fix of an `adapter` item.

- **Targets.** Each 0.1 target is one adapter instance (one with only `use` is written as the name, `"css"`). A target with no `name` after another of its adapter gets one made from its `outDir`'s last folder (else `<adapter>-<n>`). `outDir`: an instance's `out` is a folder under the theme's own output folder, so the config gets a top-level `out`, the folder the targets share (`./dist`, or `../app/public` outside the project), and each instance's `out` is under it (left out when it is that folder); `outDir: "."` is the config's own folder, which 0.2 cannot share: the files go under `./refract` and the report says so. `emit: "components"` (or `{ type: "components" }`) is `files: "components"` (another `emit` is listed), a `banner` string is `/*! text */` and `banner: true` is the line 0.1 printed from the `package.json` nearest the target's `outDir` (frozen at that version; the report says to write `banner` by hand to keep it current), `minify` and `forcedColors` are kept, `inline: true` is `values: "baked"`, a styled-components target gets `js: false` unless 0.1 said `language: "js"`, and `keep` is `utilities.keep` in the theme. The adapter's `prefix` is the config's top-level `prefix` when every target agrees (a target that set none printed 0.1's `dt`), else each css instance carries its own and the report lists the difference. `reducedMotion` is `globals.reducedMotion` in the theme; `colorScheme` and `scheme` are listed.
- **Changed defaults.** Output that changes with no key to show it is listed once per target: a css or scss target that never set `layer` (0.1 printed no `@layer`; 0.2 always prints `@layer refract`, so the app's unlayered CSS now wins), and a css target whose `colorFormat` was not `oklch` (0.2 prints one form, `oklch()`).
- **Not built yet.** An instance core's table lists as not printed yet (`NOT_YET_ADAPTERS`, `NOT_YET_BAKED`: SCSS, styled-components, baked values) is written commented out under a line built from the table, with one `adapter` item. An adapter migrate does not know is written commented out as `{ use: "<its name>" }` with an `adapter` item.
- **Config keys.** `parent` as `extends` in the theme (a package name kept, a path made relative to the theme; an object is `unmigrated`: export it from a file; a path to a 0.1 theme is kept and listed: migrate it first), `media.unit` as `queryUnit`, `baseFontSize` as `rootSize` (when not 16), `units` listed, `types` dropped, `shadesFollowModes` read as before. `scope` places the child in the config's `themes` (below).
- **Scopes (a child config).** A 0.1 child config (`parent` + `scope` + `raw`) writes `themes` as the entry list, the parent first and named as `extends` names it (a package name or a path; a `themes` entry takes both). A `scope` that is one class or one attribute selector (core's `SELECTOR`) is `{ name, theme, route: "mode", selector }`, a brand-mode child under the 0.1 selector, so the markup does not change; a token-only one ends with a `done` line naming the short form `brands: { <name>: … }` in the parent. The other selectors 0.1 took (one compound selector with no space or combinator: `.a.b`, `div.brand`, `#app`, `.x:not(.y)`) are `route: "island"` with one `rename` item: the 0.1 selector becomes `data-<prefix>-brand="<name>"`, and the markup changes; a selector 0.1 itself would not build is `unmigrated`. The name is the selector's (an attribute's value, else its name without `data-`, else the first class, id or element, never from inside `:not()`), and a name a brand of the parent has gets `-scope`. `{ selector, isolate: true }` is a white-label child: an unscoped entry that extends the parent and builds alone (no parent entry, so no folder for the parent), with a decision about the prefix: 0.1 printed it under the selector with the host's prefix, 0.2 builds it at `:root`. A scoped child's rule changes (components, globals, utilities, recipes) are one `scoped-rules` item in "Not built yet" naming them: 0.2.0 prints them on neither route (core's build says so for a brand-mode child with a `build.brand-rules` note, and the css adapter for an island). With a parent that loads as a 0.2 theme, each token the child adds that the parent lacks is a decision (the build would fail); otherwise "Next steps" says to check it adds none. The parent is loaded the way 0.1 read it (a package, `exports` under import, node, default, require, else `module`, `main`; or a file): one that is not a 0.2 theme (a 0.1 raw theme or a 0.1 build config file) keeps its specifier and gets one `unmigrated` item at the first `themes` entry and one at `extends`: migrate it first. A parent that is a 0.1 build config (0.1 never read one as a parent) or a raw object is a commented-out entry with a decision, and core's `resolveConfig` of the written config makes a config that cannot build (a scoped child no theme builds) a `check` item and exit 1. A selector that is the brand's default attribute (`[data-<prefix>-brand="<name>"]`) is not written as `selector`; a scope on `:root`, `html` or `body` (0.1 applied it to the whole page) is an unscoped entry that extends the parent; a scope with no parent, or with `:where(`, is listed as 0.1 would not have built it. A scoped child's json and styled-components targets get a "Next steps" line each, from what the adapters print. "Next steps" says the child's folder now holds the whole build (not a delta), or, for an island, where its file is.
- **The report.** Decisions are the items that need an action. What is dropped or already written (one `done` item per target, and one for the config's keys) is plain lines under "Done, nothing to do", counted as `n done`. A migrated config ends the report with "Next steps": delete the 0.1 config file, uninstall the 0.1 adapter packages it imported, and where each instance's files now land.
- **The CLI's flags.** The `scripts` of the nearest `package.json` whose `refract build` command (in `npx`, `pnpm exec` or by package name too, one `&&`/`;`/`|` segment at a time) uses 0.1's `--target`, `--out` or `--content`, or `--config theme.config.*`, are `call-site` items with the replacement. `package.json` is never edited.
- **Loading.** A config's `import { raw } from "./theme.raw"` (no extension, as 0.1's docs write it) resolves to `.ts`, `.mts`, `.js`, `.mjs` or an `index` file next to it.

## The axis map

A 0.1 component is a group of recipes; the 0.2 component has parts and axes. `axes.json` says how, per 0.1 component (the group under `components.recipes`), with only these keys:

- `axes`: axis → the 0.1 variant names, or `"<recipe>.<variant>"` when recipes of more than one part declare the bare name. All values of one axis belong to one part. The list never holds the base class.
- `defaults`: axis → the name of what the 0.1 base class stood for (a new name, not in the list). An axis of two or more values needs it; one value without it is an on/off axis. For the `rootAxis` axis it names the default member.
- `root`, or `rootAxis` (exactly one axis of look alternatives, never both).
- `modifiers`: recipe → `{ "part": "<recipe>" }`, an on/off axis on the part of that recipe.
- `rename`: a value's new name (`"default": "plain"`), keyed like `axes` values or by a `rootAxis` recipe.
- `fromModes`: a mode only this component reads → `{ "part": "<recipe>" }`.
- `instances`: never drafted (the theme alone cannot tell a layer from a part).

A component the map lists is taken as written (a key it leaves out means none); one it leaves out is drafted and its guesses listed.

- Without `--axes`, a map is drafted from the theme alone (no markup) by nine rules, and each guess is an `axis-guess` item under "Guesses to review". A component no rule matched keeps one `variant` axis per part, and is listed too.
- `refract migrate <file> --draft-axes` writes the drafted map (`axes.json`, or `--out`) and the guesses beside it (`axes-guesses.md`) and migrates nothing: edit the map, then `refract migrate <file> --axes axes.json`. A map with a fault (an unknown key, a recipe or variant the component does not have, an ambiguous bare variant, two values of one name, a modifier that joins itself, a default that is a value, an unknown mode or child) exits 2 with the line, and writes nothing.
- This release computes and checks the map and passes it to the passes; components are still copied and listed as not built yet (they come with the components step).

```ts
import { checkAxes, draftAxes } from "@refractkit/migrate";

const { map, items } = draftAxes(theme01); // the drafted map, one axis-guess item for each guess
const faults = checkAxes(map, theme01); // [] for a map migrate takes
```

## The report

`migrate-report.md` starts with a summary line, then the sections that are not empty: decisions to make, guesses to review, colour changes, renames, call sites, not built yet, dropped, mechanical rewrites. A line under the summary states whether the shades were taken to follow the modes. A decision is a task item to tick: `- [ ] <kind>: <path> (<file>:<line>) — <what>. Fix: <fix>.` The line is the 0.1 file's (a JSON input only). The same input writes the same bytes.

## From code

```ts
import { migrate } from "@refractkit/migrate";

const { raw, report, items } = migrate(theme01, { file: "theme.raw.json" }); // pure: no file is read or written
```
