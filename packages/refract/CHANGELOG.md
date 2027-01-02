# @refractkit/core

## 0.2.10

### Patch Changes

- a0bed5c: `refract check` warns about component classes, `data-<prefix>-…` attributes and axis values in markup that no theme has, and names the nearest real one (`check.unknown-name`).
- c346640: New: `{ use: "dtcg", for: "figma" }` writes the token files Figma's variables import takes, into `refract/figma/`: a folder for each collection and a complete file for each mode, with lengths in px, times in s and one font name. What Figma has no variable for is named in a note. Also: a mode named `island` with a value of an island's name no longer stops the DTCG export (its file is `island_mode.<value>.tokens.json`).

  `refract import` of what Figma's **Export modes** writes: a number Figma keeps in 32 bits (`0.05999999865889549`) is written short (`0.06`), and the mode's name it notes at the root of a file is no warning. Figma is tested in both directions.

- 8c69905: DTCG: the file names the standard recommends. The export writes `base.tokens.json`, `<mode>.<value>.tokens.json` and `theme.resolver.json` (they were `tokens.json`, `<mode>.<value>.json` and `resolver.json`); island files keep their names. If a script of yours reads `refract/dtcg/resolver.json`, change the path. Import still reads the old names, and a build or `refract export dtcg` over an old output folder removes the old files.

  `refract import` into another folder keeps a relative `extends` leading to a file: a brand or island extends the theme written by the same import, and another parent's path is rewritten from the output folder. A token file imported alone says which mode's values it holds.

  With `profile: true`, the profile of the theme's root moves from the resolver's root `$extensions`, which the standard's schema refuses, to `sets.base.$extensions`. It is still version 2, and import reads it at the root too, so a file exported before imports as it did.

  `refract import` again: a JSON theme's `"{path}"` aliases round-trip (a `.ts` output writes `ref()`); a token file imported alone may name a token `constructor`, `prototype` or `__proto__`; a brand or island that extended an imported object extends the written file (the profile records which islands a nested one sits inside); deleting a brand's last value removes `brands`; an unreadable `$value` says what the file holds; `format` stays first in a child theme; the `next:` line names the config's theme; a pin of a colour outside sRGB says why it is not kept.
  An import also names the parent it takes for a brand or island that extended an imported object, and says which values of a brand or island the written theme does not build, when it extended an object between it and the theme.

- 50214d8: The DTCG adapter and importer are stable: the file names, the values and the profile's shape (version 2) stay as documented through 0.2.x, and a file exported by any 0.2 release imports in every later one.
- 1a6d359: Two names that print one `data-<prefix>-…` attribute are now compared as printed, over every attribute a theme prints: modes, component and global element axes, responsive axes per breakpoint, column spans and offsets, the container's variants and `retheme`'s mark. A pair the build refused before stays the error `name.clash`. A pair it newly finds (`buttonSize` beside `button`'s `size`, for one) is the new warning `name.attribute-twice`, which becomes an error in 0.3.
- 20db0fe: An adapter named in the config is looked up as Node looks a package up: in `node_modules` in the project folder and in every folder above it, up to the root. Before, a parent folder that declared no workspace was not looked in. `adapter.not-installed` now says where it looked: `node_modules` of the project folder and of every folder above it.

## 0.2.9

### Patch Changes

- f3351ea: `fluid: null` in a child theme stops the growth in the parent's brands too.

  - A child theme that wrote `fluid: null` on a scale left a brand of its parent growing, or failed with `build.generator-invalid` when that brand took its range from the theme. Now the brand stops too, as the parent's mode entries already did. To keep one brand growing, write its `fluid` in the child's brand, with its `from` and `to`; a child of that child does the same.
  - `fluid: null` in a child's brand no longer warns (`merge.null-missing`) when the parent's brand of that name has a `fluid`.

- 1ed2b2b: `strategy: "atomic"` in the config prints shared classes (experimental).

  - Under `atomic` a part keeps its own class and carries shared classes beside it, one per token or keyword value (`t-card t_p-md t_hover:text-b`). Every element looks the same as with `composed`, which stays the default. Read the class strings from the helpers or the manifest: they are too long to write by hand.
  - The CSS and SCSS adapters print it. In Sass, `_components.scss` holds every component's rules and the shared classes, and a part's mixin still writes the part's whole CSS. There is no `scss/components/<name>` under it: load the theme, which has them all. The styled-components adapter prints each part's whole CSS, as with `composed`, and the note `adapter.composed` says so.
  - `budget.classAtoms` warns about a part with more shared classes than you allow. The build prints one line about them (`shared classes: 195 (80 on two or more parts), 4 per part (median), 19 at most (button.root)`), and `diagnostics.json` has the details in `classStrings`.
  - `refract check` warns (`check.shared-classes`) about a class attribute in your files that holds a part's own class without the shared classes the part has now.
  - `refract check --list=strategies` shows the CSS and the class string sizes as `composed` and as `atomic`, to help you choose. It builds once more to do it; no other command does.
  - For adapter authors: `core.atomName` gives the shared class of a declaration, and `ctx.strategy` is `"atomic"` for an adapter that lists it in `capabilities.strategies`. Both are experimental.

## 0.2.8

### Patch Changes

- 6ba849a: Faster builds of large themes: the Brotli size in the summary is counted only when you ask for it.

  Compressing the CSS with Brotli took more than a third of the build of a large theme, for one number in the summary. `refract build` now shows the raw and the gzip size. `refract build --brotli` (and `refract check --brotli`) adds the Brotli size, in the text and as `brotli` in `--json`. If a script of yours reads `summary.themes[].css[].brotli`, pass `--brotli`. The files a build writes are the same.

- 97a499b: Sizes that grow with the window: `fluid` beside `base` and `scale`.

  `fontSize: { base: 16, scale: "major-third", fluid: { from: "sm", to: "xl", base: 20 } }` makes every step a `clamp()` between its size in a small window and its size in a large one. It works on every scale of lengths (type, spacing, gutters, sizes, border widths, radii and offsets), with its own ratio at the large end, over the nearest container (`follow: "container"`), in modes and brands (`fluid: null` stops it) and in a `live` scale. One size may run between two steps: `{ ref: "layout.spacing.md", fluid: { to: "xl", value: ref("layout.spacing.2xl") } }`. `retheme` works the steps out again from a new seed. An adapter of your own gets the small ends until it states `api: 2`; one that prints CSS rules is refused for such a theme until then. The build warns when a font size grows so much that zooming in can't reach 200%.

  In `theme.json` the small end stays the token's `value`, and `fluid` beside it holds both ends, the range and the `clamp()`.

- 900e7b1: A misspelled CSS property fails the build.

  **A theme with a typo in a CSS property name that built before now stops with an error.** `css: { colr: "red" }` used to pass every check and print `colr: red`, which a browser drops without a word. Now: `"colr" is not a CSS property; did you mean "color"?` (`name.misspelled-property`). The check covers every key of a `css` block, in components, parts, states, conditions, pseudo-elements, mixins and global elements, keyframe steps, and the `property` of a transition. A name inside a value (`transitionProperty: "colr"`) is not checked, and neither is an at-rule in `globals.elements` (`@page`, `@font-face`), which has names of its own.

  A name that is close to no known property prints as before, with a warning (`name.unknown-property`). Vendor-prefixed names always pass, written as `WebkitLineClamp`. For a new property Refract does not know yet, list it in the config: `cssProperties: ["itemFlow"]`. A listed name gets no error and no warning; `messages` cannot lower the error. A theme that extends another lists the new names of both.

  A transition whose `property` is `unset`, `inherit`, `initial`, `revert` or `revertLayer` now gets a warning: browsers drop such a transition.

## 0.2.7

### Patch Changes

- de973c1: A child theme with a `route` (an island or a `"mode"` child) can now change a component's declarations, a mixin's and a global element's, not only token values. An island's file also repeats the other rules of a property it changes, so an axis value, a breakpoint or a state still wins inside it. An entry for a condition the part doesn't have and a declaration an island removes are errors (`merge.scoped-structure`); a `"mode"` child may remove one, unless the parent's other rules give the property different values there. `utilities`, `presets`, accessibility entries and a mixin's utility class stay the parent's, with the new warning `merge.scoped-shared`.

  New warning `cascade.mode-hides`: a part that sets a property under some values of a mode only, where another rule of the part (a breakpoint, another axis, a shorthand) sets it for the others. Under the other values of the mode, the breakpoint's, the axis's or the shorthand's value does not show; set the property there without a mode too.

  `refract migrate` no longer says that a scope's rule changes print nowhere.

  Fixes:

  - `chip: { instance: "button", … }`, the short form of a component whose only part is another component, is an instance as the long form is: its rules win over the button's axis values.
  - In Safari, a property set under some values of a mode only, with nothing below it, lost its value under the others. It now falls back as it does in Chrome.
  - A value a part's mixin sets for a state or a width is no longer replaced, under the other values of the mode, by the part's base value.

- 4c14987: The theme in shadow roots: `shadow`, `prefix` and `root: ":host"` build.

  - `{ use: "css", shadow: "inherit" }` prints the theme's sheet for shadow roots of its own page: the variables, modes and brands reach in from the page.
  - `{ use: "css", shadow: "isolated", prefix: "widget" }` prints a theme that is its own root on the shadow host. `prefix` renames the instance's variables and mode attributes; the classes stay, so the class helpers fit every sheet.
  - `root: ":host"` prints the whole build for shadow roots, in the css and scss adapters. The styled-components adapter doesn't take it yet (`adapter.not-yet`).
  - New messages: the warnings `config.shadow-prefix` and `css.shadow-outside`, and the notes `css.no-derivations` and `scss.no-derivations`.

  A fix: a part that is the scope element of an island (`<button class="df-button" data-df-brand="blue">`) keeps its own colours. It was painted with the page's, `globals.themeSurface`, which now print in `refract.globals.scopes`.

- cdb64b6: A part now beats a layout structure (a row, column or stack) on the same element, and an instance part beats its component under forced colours, reduced motion and more contrast, whatever order the files or style blocks load in.

  A `revert-layer` in a part now falls back to a structure's value on the same element.

  If your app lists Refract's layers by hand, add `refract.base.parts.structures` before `refract.base.parts`, and `refract.env.instances` between `refract.env.parts` and `refract.env.utilities`. Until every Refract sheet on a page is rebuilt with this version, or your list has the new names, an instance part's accessibility rule also beats a `forced-colors:` or `reduced-motion:` utility on the same element.

## 0.2.6

### Patch Changes

- e512868: An adapter that prints no CSS gets the value of a transition or an animation whose timing function is a `cubic-bezier()`, written or read from an easing token. It was handed no value. A timing function in a layer is an `easing` now, a keyword too (it was a `string`), as an easing token's value is.
- dafa613: `refract init --adapter styled-components`: installs the adapter and `styled-components`, renders `<GlobalStyle />` at a Vite app's root, and in a Next app writes the style registry or `_document`, or adds to the ones you have, and sets `compiler.styledComponents`. `init --json` gives `result.warnings` on every run.
- 2800ebd: The output's `package.json` lists the style sheets as its only side effects (`"sideEffects": ["**/*.css", "**/*.scss"]`), so a bundler leaves out every printed module a page doesn't use. When the out folder holds a `package.json` of your own, the `build.package-json-kept` note now also says when it has no `sideEffects`.
- d11a4a3: A config that lists `styled-components` without `@refractkit/styled-components` installed says which package to install; it said the adapter was not built yet.
- 3ffc4bf: A `styled-components` instance takes `readable`, on in `refract dev` and `--watch` like the CSS and SCSS ones. The manifest's JSON Schema accepts a library `element` without `component`, which a theme may leave out.
- 247841e: styled-components output: the states `first`, `last`, `only`, `odd` and `even` don't count a `<style>` element: in a server component styled-components puts one before a component of your own, and the states were off by one there.
- 972cbd7: In an app, the styled-components output prints only the utility classes the project's files use, as the CSS output does. `GlobalStyle` is in every server response, so a theme with many utilities made each page large. A theme you publish still prints them all.
- 2800ebd: For adapter authors: the experimental `themePeers(raw)` hook gives the packages that this theme's printed files import, beside the adapter's fixed `peers`. The manifest lists both.

## 0.2.5

### Patch Changes

- 547d5ea: `refract check` finds `$unlayered: true` includes by the name the SCSS mixins have (`df.button`, without the prefix).
- c0e6711: For adapter authors: a `ValueEntry` now carries `dep`, the modes the token's own printed text changes in, and `core.combos(model, modes)` lists every combination of those modes' values.
- 6d19d2b: `refract init --adapter scss` (alone or with `css`) wires an app: the Sass load path, `@use "refract/scss/theme";` in the root stylesheet (the theme is loaded once, so no `theme.css` import then), and `sass` when the project has no compiler.
- 2af2ec4: An `scss` instance takes the `derivations` option, as a `css` one does.
- 48af722: A config that lists `scss` without `@refractkit/scss` installed says which package to install; it said the adapter was not built yet.

## 0.2.4

### Patch Changes

- 6586b1f: `refract audit` no longer stops with an internal error on a component that styles a part and not its root. The part is measured on its own background, or left out when nothing opaque is known under it.
- de93db8: An adapter can say that it belongs to the CSS family: `capabilities: { family: "css" }`. When several members build one theme, the first in the config writes the files they share: the helpers, `_runtime.js`, the manifest's class names and, with `ctx.first`, `derivations.js`. The CSS adapter says so, which needs the core of this release: update them together. Its output is the same.
- 7ba9921: Output interface frozen. What an adapter is written against (`@refractkit/core/adapter` and `@refractkit/core/options`) is now contract level 1: its stable exports and members change only in a minor release (0.3.0, say) with a migration note. A few parts stay marked `@experimental` until the adapter that needs them ships: the part queries, the `contract` hook, the scoped-theme data, what follows from how CSS works, the build's message types, the option builder's own workings, the derivation data, the browser floor, `ctx.raw`, `ctx.layers` and the queries for tools. The adapter contract lists them.

  New for adapter authors:

  - `api`: the contract level the adapter is written for (absent is 1). A level this core does not know fails the instance.
  - `peers`: the packages the printed files import, with their version ranges. The manifest lists the versions every instance accepts; an instance that leaves none fails (`adapter.peer-clash`), and a wrong package name or range fails the instance that gives it.
  - `core.unknown(node)`: for the default branch of a `switch` over a model union. It throws, the message names the member, and the instance fails even when the adapter catches the error.
  - A capability with a value of the wrong kind (`utilities: "yes"`) fails the instance and names the key.
  - A capability key this core does not know is a note (`adapter.unknown-capability`) instead of being ignored silently.
  - `contract` gets the print context as its third argument, as `exports` and `markup` do.
  - `defaults` is typed by the adapter's options schema.
  - The `FontFormat`, `Level`, `CodeDeclarations` and `OptionsOf` types are exported from `./adapter`.
  - `LengthValue`, `NumberValue` and `StringValue` are the model's own typed values.

- 07aaf7c: `core.values()` lists every mode a token's value changes in, also when it changes only through a token it reads: an alias of a colour with a dark value now has its dark value in `modes`. An adapter that prints values left those out and showed the light value in dark mode. An adapter that prints references (`var()`) can read `dep` of the model's token: the modes in which the printed text changes. The conformance suite asks for the new entries, and for every combination of modes at every width: a reader answers with the value the files give there (before, the entry for exactly that range was enough). The output of the CSS, JSON and DTCG adapters is the same.

  Also in the values an adapter gets:

  - `modes` and `when` read together give the token's value at any mode and width; a mode's value that beats a width entry was missing from `when`.
  - `alias`, `derivation` and `print` are those that hold at the default modes, as `value`.
  - `EntryValue` is a closed union: checking `kind` gives the exact type.
  - `core.valueAt` and `core.entryAt` throw on a mode, or a value of a mode, that the theme doesn't have.

## 0.2.3

In short:

- **Utility classes.** `utilities` in the theme prints classes such as `acme-p-md` and `acme-hover:bg-ink`; an app's CSS holds only those its files use.
- **Overrides.** A component's helper takes CSS properties as a second argument, typed from the theme: `button({}, { padding: "lg" })`.
- **`retheme`** gives the values a child theme would, in every mode and at every breakpoint, also for one brand. Build again to get the new `derivations.js`.
- **Plugins** for Vite (`@refractkit/vite`) and Next (`@refractkit/next`).
- Update `@refractkit/core` together with the adapters you use.

### Patch Changes

- bc65360: - The `utilities` key builds: each class a family asks for, plain and under each prefix it lists (states, `data-`/`aria-` forms, `at`, `containers`, `env`, `print`, `rtl`/`ltr`), is a rule of the model with `owner.kind: "utility"`, the class in `owner.name` (as the manifest writes it) and `owner.selector` (escaped). `utilities` no longer warns `build.not-yet`. The JSON and CSS adapters print them.
  - A utility rule sits in its state's band (`hover:` with the hover rules), after the parts there, or in the env layer for `reduced-motion:`, `forced-colors:` and `more-contrast:`. Utility rules are ranked among themselves: the parts' key order, where the classes of one condition stay together: a narrower range later, `print:` after the breakpoints and `rtl:`/`ltr:` after `print:` (`rtl:p-md` beats `lg:p-lg`), and in the env layer `reduced-motion:`, `forced-colors:`, `more-contrast:` in that order; inside one condition shorthand before longhand (`p-md` before `px-lg`), then by name.
  - A spacing class names its step (`p-md`): the base spacing value has no class (no bare `p` or `gap`).
  - `utilities: true` is the `spacing` family and, of the colours, the `bg-`, `text-` and `border-` classes with `hover` and `focusVisible`; list the `colors` family for the other colour shorts. `at: true` with no `breakpoints` reads the standard set, noted once.
  - A keyword's value is the literal a part's `css` value gives (`w-full` is a `length` of 100 `%`).
  - `isA11yEnv(condition)` on `@refractkit/core/adapter` says whether a rule sits in the env layer, for a printer of your own.
  - An adapter whose capabilities say `utilities: false` gets no utility rules and one `build.not-yet` warning, "utilities are built but <adapter> doesn't print them yet"; `skip: ["utilities"]` leaves them out as well. `diagnostics.json` does not list utility rules.
- 871b410: - The CSS adapter prints `utilities`: each class in its state's `utilities` layer (`refract.env.utilities` for `reduced-motion:`, `forced-colors:` and `more-contrast:`), shorthand before longhand, always in `theme.css`, `files: "components"` too. List `"utilities"` in the instance's `skip` to leave them out.
  - Under `tokens: "used"`, a token only a utility reads is kept when the instance prints that class, and left out when it skips the utilities.
- 57e01d1: - An adapter declares the message codes it reports: `defineAdapter({ …, codes: { "plain.empty": { level: "note" } } })`, with an optional `doc`. A code is `<adapter name>.<code>`, in the adapter's own area and never a core area; `defineAdapter` throws on one that is not. An importer declares its `import.*` codes beside its kind and patterns: `"refract": { "importers": [{ "kind", "patterns", "codes" }] }`; a declaration that can't be read is a warning naming the package and the key.
  - `ctx.report` takes the level from the declaration: `level` is optional for a declared code (and for a core code). A code nobody declares needs one. A message reported as an error is never lowered or switched off by the config's `messages`.
  - The config's `messages` can set a declared code as it sets core's: an `"error"` can't be lowered, a misspelling gets the nearest declared code. The map is checked after the adapters load, with the codes the loaded adapters and the installed importers declare; a code in a package's area that no installed package declares (`css.*`, `dtcg.*` today) stays `config.message-package`, now naming the package. The area of a code may hold digits and hyphens (`styled-components.x`). `loadProject` loads no adapter: a code an adapter of the config may declare is a note that it was not checked.
  - `@refractkit/conformance` (token and layers forms) fails an adapter that reports a code it does not declare, or a declared code with another level than the declared one.
  - `import.resolver-beside` is a core code (`refract import` reports it), so the config's `messages` can set it.
- d13d0b2: - Mode prefixes (`utilities: { colors: { modes: ["dark", "size=md"] } }`) and `group-` prefixes (`states: ["group-hover", "group-data-state=open"]`) build: each class is a rule of the model, and the families that list one no longer warn `build.not-yet`.
  - A mode prefix's rule has the plain `mode` condition; a printer reads the mode's `bind` from the context. A `group-` prefix's rule has a `within` whose `part` is `"group"`, the element marked `data-<prefix>-group` and never a component's part; only there a `within` has `data`. A group's condition text is its prefix (`group-hover`); a mode's stays `mode.theme=dark`, as on a part. `GROUP_PART` on `@refractkit/core/adapter` is the reserved part name.
  - `selector(rule, model, core, options)` of `@refractkit/css` prints a utility rule: its class under any condition. `dark:` holds on and below the attribute and the parts whose `sets` fixes the value, and for a bound mode under its media query while the root has no attribute; `group-hover:` holds below the marked element. Every item has the specificity of the plain class.
  - A mode may not be named `group` (`name.reserved`): its attribute, `data-<prefix>-group`, marks a group. This holds with no `utilities` key too, so rename such a mode.
  - A brand written as a mode value (`acme`, `brand=acme`) is an error that says it is a brand and to change a token in it; it told you to declare the mode before.
  - `theme.json`'s schema takes `data` in a `within`.
- 25c09ca: - The CSS and DTCG adapters and the DTCG importer declare the message codes they report, so the config's `messages` can switch their warnings and notes off or raise them; a misspelled code gets the nearest one. Until now a line for one was `config.message-package`.
  - The CSS and DTCG adapters leave the level of a message to the declaration, which needs the core of this release: update them together.
  - Each code has one level. An edit the importer could not apply is `import.edit-unapplied` (it was `import.edited` at the level warning), and a kept edit that replaced what the raw theme had is `import.pin-replaced` (it was `import.pinned` at the level warning).
  - `refract import` shows a pin that the config raises to an error; it used to exit 1 with no error line. `import.missing-file` is one of core's codes, so the config can name it with any importer.
- 53a9317: - `refract import` of a token file, or a file its `$ref` names, nested deeper than 64 levels is `shape.json-syntax` naming the file, as for a theme file. It stopped with an internal error.
  - A theme path that is a folder named like a JSON file is `config.load-failed`. It stopped with an internal error. An include entry that names a folder says so instead of "does not exist".
- d55de89: - `utilities.mixins` builds: `mixins: ["colors.mixins.control"]` prints the mixin as the class `acme-colors-control`, with its states, widths, conditions, pseudo-elements, variables and the mixins it uses. A path of a group (`typography.mixins.text`) lists every mixin below it. The key no longer warns `build.not-yet`.
  - A mixin's class comes before the property classes of the same state, so `acme-colors-control acme-bg-ink` shows the `ink` background. Of two mixin classes the later one wins, in a fixed order: `colors`, `typography`, `layout`, `borders`, `effects`, `animation`, then `components`, and inside each the order the theme writes. The order of the theme's keys changes nothing.
  - A child theme's list adds to its parent's, so `utilities: { mixins: [...] }` is enough over a parent with `utilities: true`; `mixins: null` removes them all.
  - `manifest.json` names them: `utilities.mixins` has the paths, in the order they win, and is absent when there are none. Skip it when you loop over the families.
  - Mixin classes count and trim as the other utility classes do: an app prints those it uses, `keep` takes their names, and the build summary, `diagnostics.json`, `refract check --list=utilities` have them under `mixins`; `theme.json` has them under `rules["utilities.mixins"]`.
  - A mixin whose class has the name of another class is the error `name.clash`. A mixin that reads an axis or a part of the component that uses it is an error in `utilities.mixins`: a class belongs to no component.
  - The unknown-class warning finds a typo of a mixin's class, and a prefix on one (`acme-md:colors-control`), which it does not take.
  - For an adapter of your own: a mixin's class has several rules in the model, one for each condition, with the same `owner.name` and `owner.path` `"utilities.mixins"`.
- 9a41ba8: - A bare number after a short reads as the catalogue says, in `apply`: `border-2` (and `border-t-2` to `border-y-2`) is a `2px` width, `opacity-50` is `opacity: 0.5` (0 to 100), `font-600` is `font-weight: 600` (1 to 1000), `z-10` is `z-index: 10`, and `0` is a zero length after every short that reads a length (`p-0`, `inset-0`). A token of the number's own property wins; a token of that name that another property reads (a colour `2` beside `border-2` or `outline-2`, which was the colour before) is an error naming both. A number outside the range is an error naming it, a negative is written with the minus first (`-z-10`), and a short that takes no bare number (`p-4`) lists its tokens. A token's full path on a short several properties share (`border-colors-2`) reads the property that takes its domain. The catalogue file's `bare` takes `"percent"` and `"number"` beside `"px"`, and an optional `bareRange`. No class is named with a bare number.
  - A border width word (`border-2`, `border-thin`, `border-t-2`) also sets `border-style: solid` on the same sides, as `outline-2` does, unless the part sets a border style anywhere: with `reset: true`, or no reset, it drew nothing. A theme with a width word and no style now draws that border. The catalogue file says it with `implies`.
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

- f4a4dce: `@refractkit/core/node` exports `build({ cwd, only? })` and `watch({ cwd, only?, onResult })`: `refract build` and `refract build --watch` as functions in your own process (the report is the envelope `--json` prints, plus `folders`; `watch` returns `{ close() }`). `refract init` installs `@refractkit/vite` at its own release line, writes `viteFinal` only for a Storybook whose project has no wired `vite.config`, and reads "already wired" from the code (the import and a `refract()` call in `plugins`), not from a substring.
- 18c8d33: - An app build (`refract build`, `dev`, the Vite and Next plugins) prints only the utility classes the project's files use: a class written out (`acme-p-lg`), or one a part's override names by its property, value and condition (`{ padding: { md: "lg" } }`). A property that only stands before a value it doesn't take (`padding: 8`) is no override, nor is a `.json` file. A token that only a dropped class reads counts as unused. An app uses the theme when a file writes a class (a component's too) or a variable of it, or imports its output (`@refract-theme/…`, or a path into the output folder); until then every class prints, and the summary says why. Unused variables are left out only once a file reads one by name, as before. The summary says `utility classes: 16 of 843 printed`, and nothing when no file uses one. The manifest, the types and the JSON still list every class.
  - To print every class, set `tokens: "all"` on the CSS adapter, or `content: []`. A theme with `package` or `link`, and `build()` with no scan, print every class as before. A class name built from parts (`"acme-p-" + size`) is not found: write it out, or name it in `utilities.keep`.
  - `utilities.keep` works: its classes print whatever the scan finds, and it only ever adds. A child theme's `keep` joins its parent's; `keep: null` removes the parent's. A name that is no class of the theme is the warning `value.utility-keep-unknown`.
  - Classes with several prefixes (`acme-md:hover:bg-ink`) print where a file or `keep` has them, in one order.
  - `build()` takes `scan.text`, what the scanned files hold beside the variable names, and `summary.classes` says how many classes each CSS instance printed.
- d9afcb1: In development a part helper says what an override with no condition replaces beside the part's plain value, once for each part, property and set of values: `button.root: color "ink" now shows for every kind; to use it again, add a value to kind in the theme`. It names a value under an attribute, at a breakpoint or in a container, in a mode, one read from a variable that a state sets, and one that an axis changes when the call does not pass that axis. A later state, such as the part's own hover, is kept and not named. What the call states itself is quiet, and so is an override under a condition. Helpers from `createHelpers` do not give the message, and a production bundle has no code for it. With `utilities` in the theme, a part's `varies` is now `{ on, to, loses }` for each property (type `Varies`), or a plain list in a build whose helpers carry no override code; without them the files are the same as before.
- e7a34f7: - New warning `name.class-twice`: a part prints the class of another component's part, of a component (`card` with the part `title`, and `card-title`) or of a structure (`stack` with the part `sm`, and `layout.stacks.sm`). Both styles land on one element. Rename one of the two.
- afdf8c0: - `at: ["max-md"]` in a utility family is still an error, and the fix now names the breakpoint to write in place of a new one.
- a3ef1c1: `retheme` now gives every token the value a child theme with the same seeds gives:

  - With modes, breakpoints or brands together, some colours, ladders, scales and shadows kept their old value or took a wrong one: a dark value a brand writes as a reference, a ladder over another colour or moved to a grey, a brand's `at` value for a length that is a reference.
  - Parts that fix a mode with `sets` show the new values, and a mode attribute on the same element still wins, also inside a brand.

  Build the theme again to get the new `derivations.js`. You call `retheme` as before; for some themes the `data` in that file is larger.

- 3b18d67: - `retheme(seeds, { brand: "ocean" })` and `retheme.apply(target, seeds, { brand: "ocean" })` move the seeds of one brand of the theme at run time: on an element with that brand, and below it, every token reads what a build gives with the same seeds written in the brand, in every mode. The brand's own seeds count, other brands and the page keep their values, and `brand` works with `selector`. One value over a light/dark pair replaces both, as without `brand`. On one target a sheet for a brand and one without stand side by side, and an element inside another re-themed one wins, whichever call comes last. The results of calls for the page and for brands can be added in any order; for two selectors, one inside the other, give the inner one last. Each result is worked out from the built theme, so when the page has a call too, a brand's call repeats the page's seeds. A name the theme does not have, a theme with no brands and a brand with its own file (an island) are errors that say what to do, as is a seed only another brand has. `derivations.d.ts` types the names as `Brand`. The derivation data of a theme with brands holds what each brand changes (`data.brands`); a theme with no brands does not carry it.
  - `retheme(seeds)` in a theme with brands moves each brand as a build does: a brand on `<html>`, and a dark section inside a brand, keep the values the brand writes itself (they took the page's), and a token a brand does not write takes the new value there too. Its `css` is in layers inside `refract.scopes.runtime`. A `css` string you stored from an older build does not fit the new ones: make it again after this upgrade, and when a theme gets its first brand. For a theme with no brands the output is the same as before.
  - `retheme` recomputes a colour that follows from a seed with values in two modes (a table inside a table): the shades and steps kept their old value, or the call failed with "cannot read the colour".
- a25cd51: - `retheme` printed wrong values in dark mode, or in any other mode, for common themes. With the starter theme, a change of `colors.brand` gave the dark shadows the light mode's opacity (0.1 for 0.45). If you use `retheme` with 0.2.2 or older, build the theme again; no call changes.
  - Every token now has the value a child theme with the same seeds gives, in every mode. The child theme is the one that writes the new value for each mode the seed has a value for: one value in the call replaces both sides. These were wrong before:
    - a colour made another way in a mode (another function, another opacity or source, a function in one mode and a plain colour or a reference in the other) got the default mode's way in that mode, or kept the old colour there;
    - a colour worked out inside a shadow or a gradient (`alpha("colors.ink", 0.1)`) got the default mode's opacity and source in the other modes;
    - a colour that follows from a seed that is a reference in one mode (`dark: ref("colors.ink")`), and a scale whose base is one, kept the old value there when the other token moved;
    - a ladder's steps ignored the pins and the `anchor` a mode writes, and a ladder over a reference kept its old anchor step;
    - a scale that isn't `live` printed the default mode's steps in a mode with another ratio, other factors, another base or another precision; a `live` one did where the mode's base differs;
    - the steps of a time or opacity scale were not rounded as the build rounds them, and a scale that grows from a reference (`base: ref("layout.sizes")`) threw a `TypeError`;
    - a length written with a unit of its own (`"20rem"`, `"100%"`) took a plain number in that unit; it is a number of px, as in the theme, and `"40px"` over it is printed in rem where the build prints rem.
  - `retheme` refuses a number the build refuses for a token: an opacity of 3, a duration below 0, `Infinity`.
  - In a theme with brands, a call for the whole page also moves the mode values a brand leaves to the theme.
  - `ThemeModel.derivations` says how a value is made in each mode: a resolved colour's cell has `own` when it is made another way there, a colour inside a structured value has an entry of its own (`effects.shadow.md#0`), and a scale's cell holds the base, ratio, curve and precision the mode changes, the steps it makes another way, and `at`. A seed has the `min` and `max` of its slot. A kind's `range` is where they come from (`subKind` fills it).
  - A scale whose pins are all taken away (`at: { lg: null }` over `at: { lg: 20 }`) has no `at` in `ThemeModel.derivations`, as a scale written without pins; it had an empty one.
- 9a9ad1e: - `retheme` dropped the value a token has per breakpoint. With `fontSize: { base: 16, at: { md: 18 } }`, `retheme({ typography: { fontSize: { base: 20 } } })` printed 20 for every width, and the steps of the scale with it, because its layer wins over the theme's own `@media` rules. Now the `css` has an `@media` block per breakpoint, and every token has the value a child theme with the same seeds gives, at every width, in every mode and brand, with `selector` and with `retheme.apply`. Build the theme again: a call that returned CSS still does, and its arguments stay the same.
  - A new value for one breakpoint (`at` in the seeds) is refused with a message that says what to do: the `at` values stay as built, and a child theme moves them.
  - A scale whose base is a length with a unit in a mode (`compact: "1.25rem"`) took the number as px when the ratio moved: 1.25 px for 20. It has the build's steps now, also for `em` and `%`.
  - `vars` leaves out a `live` seed that has a value per breakpoint: set inline, it would hold at every width.
  - `derivations.js` holds what each breakpoint changes in `data.widths`, and `ThemeModel.derivations` the theme at each breakpoint in `widths` (a token whose own value there holds is marked `kept`). A theme with no value per breakpoint, and no such length in a mode, prints the file it printed before.
- 5d9f51b: - The starter now has utility classes: spacing (`p-md`, `mt-sm`, `gap-lg`) and background, text and border colours, with `hover:` and `focus-visible:`. A component's helper takes them as typed overrides: `button({}, { paddingInline: "lg" })`.
  - The CSS of an app has only the classes its files use. Until a file uses the theme, and in a published theme, all 893 print (6 kB gzipped). A helper module loads the code for overrides (0.5 kB gzipped) only when the build finds the words of one in the app's files, or in a published theme.
  - A name that only looks like a utility class (`acme-p-4`) is a warning, and so is a class of a family that is not on (`acme-w-full`), with the line to add.
  - `utilities: null` leaves them out; `utilities: { radii: true }` adds to them.
  - A component or a part whose class is also a utility class (`text-muted`) is the error `name.clash`: rename it, or write `utilities: { colors: { exclude: ["muted"] } }`.
- 779b76c: A part helper takes utility classes as its second argument, written as CSS properties: `button({ kind: "soft" }, { padding: "lg", color: { base: "ink", hover: "brand-600" } })` adds `df-p-lg`, `df-text-ink` and `df-hover:text-brand-600` after the part's class. The properties, values and conditions are typed from the families the theme lists in `utilities`, so an unlisted one is a type error, and the helper warns in development. The build writes one `utilities/<family>` module per family, shared by all components, and `utilities` in `manifest.json` holds the same data for `createHelpers`. In an app a helper carries that code and a family's table only when the build finds the words of an override of the family, an override beside a class of its property, or a class of it in `utilities.keep`; without one, a production bundle is the same as with no `utilities`, and in development the helper says when it has no code or no class for an override, once for each value. A theme you publish carries every family. A theme without `utilities` gets no code for them; `createHelpers` then warns in development about a manifest that lists some.

  A value and a condition are written as they stand in the class (`"brand-600"`, `"focus-visible"`). `apply` removes the override classes an earlier `apply` of the same part added to the element. A token named like a keyword of its property, with another value (`borders.style.dashed: "solid"`), is now the error `name.clash` when its family is listed: one override would mean two classes.

- 8c710d2: - An app build warns about a name in your files that starts as a utility class of the theme does and is none (`value.utility-class-unknown`): a typo, prefixes in the wrong order, a prefix the family does not list, a token `include` or `exclude` leaves out, a step or number no token has, or a name built from parts. Only what stands where a class does is read: a `class` or `className`, a call such as `cn()` or `classList.add()`, and `@apply`. Each file gets one warning; `--json` has every name with its line and fix. Without a theme prefix only a typo of a token's name is reported.
  - A class of a family the theme does not list (`acme-w-full` without `sizing`) is one warning for the family, with the line to add to the theme's file: `utilities: { sizing: true }`. A single word (`acme-flex`) may be the app's own class and is not reported.
  - `refract check --list=utilities` sums up the utility classes by family and property; `refract check --list=utilities p-` lists those that start so, each with its declaration and whether your files use it. It also says which families the component helpers carry override code for, and one place that caused each.
- 266fc1d: The `utilities` key makes no class whose property can't print its token: a shadow of several layers has no `drop-shadow-` class, and a shadow with a spread or `inset: true` has neither a `drop-shadow-` nor a `text-shadow-` class, also when only one mode or brand has that value. The `shadow-` class stays. The build says it once per family, as the note `value.utility-unprintable`.

  The numbers a live scale makes beside its steps (`ratio`, `px`) get no utility class: `w-ratio` or `text-px` read a bare number.

- f7b674c: More utility words with Tailwind's names: logical borders and corners, block starts and ends, `order-`, `basis-`, `indent-`, logical sizes and more. Listed families, and `spacing`, print more. Two new families, `scroll` and `borderColors`, are opt-in. Where a new name meets one your theme already uses, the old meaning stays and the build warns. An unknown name in `include.properties` is now a warning.
- 48f4c8f: The size report counts utility classes. For each CSS instance that prints them, `diagnostics.json` has `size.instances.<name>.utilities`: classes and raw bytes in all and per family, plain and prefixed apart, and the bytes of those layers outside the class rules. The command line prints one line with the count, raw and gzip bytes and the largest family, with how many of its classes carry a prefix; `summary.css[].utilities` holds the same figures as the report, with the gzip size. A theme without `utilities` has the same `diagnostics.json` as before.
- 73f617e: - `refract build --watch` and `refract dev` no longer miss a file saved in the first moment after they start to watch its folder: the files are compared once more a second later.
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

## 0.2.2

### Patch Changes

- 44c70b4: - An adapter option that the named adapter does not take now gets only that adapter's "takes no option" message, not another adapter's form text.
  - A part that reads an axis with `if: { axis }` that another part carries now gets a warning (`build.axis-not-carried`) instead of a rule that never matches.
  - The error for a bare `md:` prefix that is a breakpoint and a mode value now names both the width and the mode route.
  - `check --list=seeds` now prints the palette step a ladder seed lands on, in text and in `--json`.
  - Running a command a later release of an installed package brings now says the package is installed.
  - Messages and the closing line of `refract import` now name the config file the project has, in its syntax.
  - The far-seed note of a brand pair now names the pair the author wrote.
  - The glossary's `apply` entry and the `merge.hidden-base` row of the messages page now say what to write.
  - `build.axis-not-carried` also covers `within` and `has` reads, and its fix names the key of the axis's own form (`$part`, or `part` in the long form).
  - `check --list=seeds` prints the step a re-seed's own `ladder.anchor` lands on, not the base anchor.
  - `{ use: "@refractkit/dtcg" }` is read as the built-in `dtcg` when its options are checked.
  - The `md:` clash error prints the real width, and the not-yet command error names the running version.
  - `refract import` prints child-theme lines in JSON syntax under a JSON config.
- 3caa827: - `refract import` of a token file that a `resolver.json` beside it names now says (`import.resolver-beside`) that the modes and brands are in the resolver, and points at it.
- cc1caa9: The types you see on hover no longer carry the project's internal plan ids (ADR, question and step numbers), `refract build --watch` and `refract dev` no longer print a "changed" line for a file the project's `.gitignore` covers, and a colour written `currentColor` no longer raises `adapter.unknowable` in the JSON and DTCG outputs.
- 4d540f8: - A package adapter can now check its own options: `@refractkit/core/options` builds the schema (experimental, like the rest of the output interface), and the node types are exported from it and from `@refractkit/core/adapter`.
  - An adapter that gives an options schema no longer gets `config.adapter-unchecked`, in the command line too, a key its schema does not have is `config.adapter-option` with the nearest option named and the config line, and `skip` is no longer reported as an unknown key.
  - Core no longer applies the built-in adapters' option shapes (`files`, `shadow`, `modes`, `values`, `prefix`, `sourceMap`, …) to a package adapter's own keys, nor their not-yet notes: only `use`, `name`, `theme`, `out`, `skip`, `minify`, `banner` and `tokens` are core's.
  - An adapter whose `options` is not an object schema made with `@refractkit/core/options` now fails its instance with a message that names the adapter as the fault.

## 0.2.1

### Patch Changes

- `refract init` runs in a single pnpm project again. pnpm writes a `pnpm-workspace.yaml` into a plain project to hold settings alone (`minimumReleaseAgeExclude`, `onlyBuiltDependencies`, …); `init` took that file for a monorepo root and refused a folder with no framework ("this folder is a workspace root, not an app"). A `pnpm-workspace.yaml` now makes a workspace root only when it lists `packages`, in `init`, in the package lookup and in `refract check`.
- `refract init` installs the packages at the release line of core (`@refractkit/css@^0.2.0`), not at core's own patch version: the packages release apart, so a core patch no longer asks for an adapter version that was never published.

## 0.2.0

The core and the `refract` command: compiles a theme into a model, runs the adapters, writes the `./refract/` folder and its manifest, and sets a project up with `refract init`. Its output interface (`@refractkit/core/adapter`) is experimental through 0.2.x. It replaces `@theme-registry/refract`.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).

## 0.1.66

### Patch Changes

- cf17187: Generated shades can follow modes now (opt-in), and the docs no longer cite internal notes.

  - **`shadesFollowModes: true`** (a `createTheme` option, and in `theme.config`): in every mode that changes a colour's base, the colour's generated shades (tones, steps, harmonies, and shades built from other shades) are recomputed from the mode's base, the same way they were generated. A shade the mode sets itself (`target`) wins. `override()` children keep the option. Off by default until 1.0, then on; with it off, output is byte-identical. `REFRACT_W_MODE_SHADE` now names the option.
  - **Messages:** two error messages cited internal design records ("ADR 0003", "ADR 0005"); they no longer do. Codes and paths are unchanged.
  - **Docs:** internal section references removed from the guides and site; the contract page says what holds until 1.0 and heads its tiers "at 1.0"; the Colors page points to the contrast audit; the Components example lists rules in the order they're emitted; the diff page's comparison is stated precisely.

## 0.1.65

### Patch Changes

- 4bc0af7: Generated scales for borders, effects and animation, and a Quick setup guide.

  - **`ratio` / `step` scales beyond layout.** Any numeric property in `borders` (`radius`, `width`, `offset`), `effects` (`opacity`, `zIndex`, `blur`) and `animation` (`duration`, `delay`) now generates its steps from a base, the way layout spacing does: `radius: { base: 2, ratio: 2, steps: ["sm", "md", "lg", "xl"] }` gives 2, 4, 8 and 16 px. Without `steps` the names are `xs`…`4xl`. Authored variants win over a generated step, `override()` of the base regenerates the steps, and the DTCG profile round-trips them. Before, these settings were silently ignored, and `defineTheme` accepted paths (`borders.radius.md`) that then failed the build. A theme that doesn't use them builds byte-identical output.
  - **A `ratio` needs a number base:** `radius: { base: "4px", ratio: 2 }` fails with `REFRACT_E_PROPERTY`, naming the fix.
  - **Docs:** a new Quick setup section on refract.style (five steps from a brand colour to a component, each compiled live) and the "since / before 0.1.x" notes removed from the guides; the Markdown pages keep the live editors' source.

## 0.1.64

### Patch Changes

- 21c076e: Catch token paths written where they're read as CSS, check recipe values in `defineTheme`, and make `defineTheme` the default.

  - **`REFRACT_W_LITERAL_PATH`.** A token path left as a bare string where CSS is expected (`css: { color: "colors.ink" }` in a component, a globals element declaration, their states and variants) is emitted as literal CSS, which the browser drops. The build now warns and names the fix, `ref("colors.ink")`. Output is unchanged.
  - **`defineTheme` checks more.** The same bare path fails in `tsc` with `Write ref("colors.ink")`. Subsystem recipe values are checked against the tokens they read: `fontSize: "xxl"`, `paddingX: "huge"` and `background: "brand.nope"` fail naming the missing token. A colour value that names no palette (`"white"`) is still CSS.
  - **`defineTheme` is the default.** `refract create` (and `create-refract-theme`) write `export const raw = defineTheme({ … })`; the quickstarts and READMEs use it. `satisfies RawTheme` still works and checks the shape only.
  - **`refract create` takes any colour as its seed:** `oklch()`, `hsl()` and CSS keywords, not only hex and `rgb()`.
  - **Docs: modes or variants.** For independent axes such as size × tone, use modes (one class, `data-size` + `data-tone`), not a variant per pair. A new "Modes or variants?" section compares them.

## 0.1.63

### Patch Changes

- b2973d9: Typed token paths, opt-in. Output is unchanged.

  - **`defineTheme`.** Wrap a theme literal in `defineTheme({ … })` instead of `satisfies RawTheme`: every `ref("…")` / `{ ref: "…" }` path and every component composition field (`colors: "solid.primary"`) is checked against the theme by `tsc`, generated paths included (tones, steps, harmonies, scale steps, extras such as `text`, keyframes). A wrong one fails on its own line with `Unknown token path "…"`. The type never rejects a path the build has; a plain `string` path isn't checked.
  - **`types` in `theme.config`.** `refract build` writes the theme's token paths to a `.d.ts`; with it in the `tsconfig`, `ref()` accepts only those paths, with editor completion.
  - `ref()` keeps the literal path in its type (`{ ref: "colors.brand" }`). New exports: `defineTheme`, `TokenPaths`, `RecipePaths`, `RefractPaths`; `tokenPathsOf` / `tokenPathTypes` from `/build`.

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

## 0.1.61

### Patch Changes

- a5e9043: Fixes from the second outside review. **This is the last patch that changes emitted output:** from 0.1.62 a patch leaves an unchanged theme's output byte-identical, and anything that changes it waits for 1.0.0.

  - **Layout class names (output change).** Layout's structural classes no longer repeat the group: `dt-layout-stacks-stack-row` → `dt-layout-stack-row`, `dt-layout-grids-grid-cards` → `dt-layout-grid-cards`, `dt-layout-container-container` → `dt-layout-container` (variants `dt-layout-container-<name>`). With `shortNames()`: `dt-stack-row`, `dt-grid-cards`, `dt-container`. Update your markup.
  - **Column classes carry the prefix (output change).** The column grid's children were bare (`span-6`, `md-6`, `offset-2`) and could clash with other CSS. They are now `dt-span-6`, `dt-md-6`, `dt-offset-2`, `dt-md-offset-2` (your prefix). A naming override can rename them with `kind: "columns"`. `theme.classes.layout.columns` maps the old keys to the new names.
  - **Colour typos warn.** A colour recipe value that names no palette and no CSS colour (`background: "brnad"`) was written as literal CSS without a word. It now warns `REFRACT_W_UNKNOWN_KEY` with the palette it probably meant; from 1.0 it fails. Output is unchanged.
  - **No `typescript` peer in `refract-mcp`.** The MCP server declared an optional `typescript` peer that 0.1.60 had already made unnecessary.

## 0.1.60

### Patch Changes

- 1dd482f: Refract no longer declares a `typescript` peer, so it installs next to TypeScript 6 or 7. A `.ts` config is loaded
  by Node's own type stripping when no usable `typescript` (5 or 6) is installed, and the vendored colour helper ships
  as JS. Packages no longer include source maps (core: 4.7 MB → 2.5 MB unpacked). New warning
  `REFRACT_W_MODE_SHADE`: a generated shade used by the theme keeps its default-mode value in a mode that changes its
  colour's base (from 1.0 it follows the mode). Output is unchanged.

## 0.1.59

### Patch Changes

- 45759a1: The documentation moved to https://refract.style: package `homepage` fields and README links point there.
- c3398a6: Warn `REFRACT_W_UNKNOWN_KEY` on a key nothing reads, with its path and the closest known key: at the top level,
  in `extends`, `components`, `globals` and `containers` entries, in layout's columns, container, grids and stacks,
  and in the recipe items and override entries of components, effects, animation and borders (globals elements: a
  key that isn't a CSS property). A breakpoint that isn't a number warns too. Output is unchanged; from 1.0 these fail.

## 0.1.58

### Patch Changes

- 625f6a2: Deprecations before 1.0 (each still builds exactly as before; removed at 1.0):

  - A recipe or globals element `states` **map** (`{ hover: { css } }`) warns `REFRACT_W_DEPRECATED`, naming the list to write instead.
  - The `pressed` state warns `REFRACT_W_DEPRECATED`: write `aria-pressed` (recipe states, `has`, utilities `states`).
  - `toDTCG(theme, { includeModel: true })` is the new name for `includeRecipes` (it stores the whole Model); `includeRecipes` still works and is marked `@deprecated`.
  - `PropertyOverride` is exported; the `PropertyResponsiveOverride` alias is marked for removal. The CSS adapter uses the new name.

## 0.1.57

### Patch Changes

- 71cd09f: - CSS: a scoped child theme under `reducedMotion` no longer rewrites every `motion-reduce` rule; its rules are marked `!important` like the parent's, so the unchanged ones drop out of the scoped file (a 0.1.55 regression).
  - CSS: `reducedMotion: "scoped"` writes the reduce block only for elements carrying one of the theme's classes (`:where([class^="df-"], [class*=" df-"])`, zero specificity), so a theme added to an existing app leaves the app's own animations alone. `true` keeps the blanket `*` rule.
  - Build: `refract build` removes the files the previous build wrote into `outDir` and this one didn't (an emptied split part, a trimmed component), listed in `outDir/.refract-build.json` per adapter, and reports them. `emitTheme` does the same with `removeStale: true` (off by default) and returns them as `removed`. A file the build didn't write is never touched.
  - npm keywords on the core and adapter packages.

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

## 0.1.55

### Patch Changes

- a50a8de: - CSS adapter `minify: true`: the CSS without the whitespace and comments a browser doesn't need, in every output; values are never rewritten and `/*!` comments stay.
  - `createTheme` is typed by its adapter: `.json` is a `JsonDoc` with the JSON adapter, `.css` / `.scss` strings with CSS / SCSS, with no casts.
  - A build target's `trimComponents: true`: with `content` / `keep`, a component is written only when one of its classes is used, and then whole.
  - CSS and SCSS `colorScheme: "light-dark"`: each colour the theme mode changes is written once as `light-dark(<light>, <dark>)`, with `color-scheme` on `:root` and under `[data-theme]`. The theme mode must be exactly light and dark.
  - A recipe's `state: "motion-reduce"` (or `"motion-safe"`): a calmer form inside `@media (prefers-reduced-motion: …)`, after every state, and `!important` next to the CSS adapter's blanket `reducedMotion` rule.

## 0.1.54

### Patch Changes

- 8416ab4: Docs: `keep` without `content` is an allow-list (exactly those utility classes); a test pins the behaviour.
- 8416ab4: New state names for recipes and utilities: `open` (`[open]`), `placeholder` (`::placeholder`), and `data-<name>` / `data-<name>=<value>` for a component library's own state attribute.
- 8416ab4: Utility `states` take mode values (`dark`, `tone.danger`), `print`, `motion-reduce`, `motion-safe`, and `group-<state>` / `peer-<state>`; `stack: true` adds breakpoint × state classes and `containers` a class per container size. A `families` map entry narrows `states` and switches `breakpoints` / `containers` per family. JSON carries each class's mode, media, marker and container.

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

## 0.1.52

### Patch Changes

- 3ed9f98: Scoped child themes: `theme.override(partial, { scope: ".brand-x" })`, or `scope` next to `parent` in
  `theme.config.ts`, writes the child under a selector. The delta holds the variables that differ from the
  parent, every variable that reads them, and the changed rules (`.brand-x .df-…`). Mode blocks are written in
  every nesting order, and the OS dark block keeps its root anchor in `:where()` (ADR 0005).
  `{ selector, isolate: true }` writes the whole child under the selector. CSS supports `single` / `split`; SCSS
  writes one file with baked values. styled-components and JSON write the full child.

  Globals in their own sub-layer: with a `layer`, globals (element rules, resets) go in `<layer>.base`, declared
  first (`@layer x.base, x.components, x.utilities;`), and a `split` emit takes `base: "base.css"` for their own
  file. Themes without globals or without a layer are unchanged.

## 0.1.51

### Patch Changes

- 229768b: `forcedColors`: edge fixes are now written before focus fixes, so a focused part that also matches an edge
  rule at the same specificity (`.button:focus-visible` and `.button[aria-pressed="true"]`) shows its ring instead
  of the 1px edge. Applies to CSS, SCSS and styled-components (and to `within` rules); the adapter kit exports
  `isForcedColorsFocus` for the ordering.

## 0.1.50

### Patch Changes

- 579b7f5: `forcedColors`: a focus fix now also sets `outline-offset` (the focus rule's own, else `0`), so a ring on a part
  that also has an edge no longer inherits the edge's `-1px` and starts inside it. Clearer mode errors: an unknown
  mode says a registry map lists every mode the theme uses; the one-mode-per-token error shows the split (a brand
  on the palette steps, dark on the role tokens that point at them).

## 0.1.49

### Patch Changes

- 2879e47: New opt-in `forcedColors` option on the CSS, SCSS and styled-components adapters, for Windows High Contrast,
  which drops backgrounds and box-shadows. Refract reads the recipes and writes a `@media (forced-colors: active)`
  block: a rule that paints a background with no border or outline gets `outline: 1px solid transparent;
outline-offset: -1px` (an edge, nothing moves); a focus rule whose ring is a box-shadow with no outline gets a
  transparent outline as wide as the ring's widest layer. CSS and SCSS write one block outside the layer, in every
  file with recipe rules (each `components` file its own); styled-components ends each recipe with its own block.
  Globals and utility classes are left alone. The rule is shared from the adapter kit as `forcedColorsFix`.

## 0.1.48

## 0.1.47

## 0.1.46

### Patch Changes

- b22e0ff: The content scan's unknown-utility warning no longer flags Sass / Less variables (`$df-…`, `@df-…`) or
  mixin names (`@include df-…`), and `refract build` reports each file once per build instead of once per
  target.

## 0.1.45

### Patch Changes

- 71d6b45: Utility classes for blur and motion. `effects` gets `blur` and `backdrop-blur` from the `effects.blur`
  scale (`filter: blur(var(…))`; one filter per element). A new `motion` category: `transition` (the
  `effects.transitions` tokens), `duration`, `ease` and `delay` (transition-duration, -timing-function
  and -delay from the `animation` scales), and `transition-none` with `keywords: true`. The CSS
  adapter's `reducedMotion` block neutralises them. `shortNames()`: `df-blur-sm`, `df-backdrop-blur-sm`,
  `df-transition-slow`, `df-duration-fast`, `df-ease-in`, `df-delay-short`.

## 0.1.44

### Patch Changes

- 0ff2d22: Utility classes: `families` can be a map giving each family its own `include` / `exclude` (token paths
  or keyword names), narrowing after the category's. Spacing gets inset families (`inset`, `inset-x`,
  `inset-y`, `top`, `right`, `bottom`, `left`, `inset-start`, `inset-end`), and `keywords: true` adds
  `auto` to margins and insets. New opt-in keyword families: typography's `text-transform`,
  `text-decoration`, `font-style` and `white-space`; layout's `visibility` and `object-fit`; and a
  keyword-only `interaction` category (`cursor`, `pointer-events`, `user-select`). `shortNames()` names
  them all (`df-mx-auto`, `df-start-sm`, `df-uppercase`, `df-invisible`, `df-object-cover`, `df-select-none`).

## 0.1.43

### Patch Changes

- 758ed1e: A build's `content` scan now warns about names that look like utility classes but aren't any
  (`REFRACT_W_UTILITY_UNKNOWN`, one warning per file): a typo such as `df-p-smm`, or a token the theme
  doesn't have. Variables, mode attributes and keyframe names don't count; nothing is reported when the
  utility classes share no prefix.

## 0.1.42

### Patch Changes

- 39a49a4: Utility classes in SCSS and JSON. The SCSS adapter takes `naming` (the CSS adapter's `className`, so
  `shortNames()` works), splits its `layer` into `<layer>.components` and `<layer>.utilities` when the
  theme has utilities (the `$variables` stay outside both), takes a `utilities` file in `split` and
  `components` emit, and honours a build's `content` scan. The JSON adapter's utility rule-sets carry
  their `utility` address (family, token, state, breakpoint). Docs, website and skills describe utility
  classes as generated from the theme's tokens.

## 0.1.41

### Patch Changes

- 25adab5: Utility classes: short names and a content scan. `naming.className` sees utilities as `kind: "utility"`
  with their family, token, state and breakpoint; `shortNames()` from `@theme-registry/refract/naming`
  gives `df-p-md`, `df-md-p-lg`, `df-hover-bg-accent`, `df-flex` and short recipe classes
  (`df-button-solid`), with `rename` and `recipes: false`. A build target's `content` globs (and
  `refract build --content`) keep only the utility classes an app's files use; `keep` adds more.

## 0.1.40

### Patch Changes

- e3bb637: Utility classes generated from the tokens. A `utilities` block in the raw theme picks categories
  (spacing, colors, typography, borders, effects, sizing, aspect, layout keywords), with `families`,
  `include` / `exclude`, `states` and `breakpoints` (`min-width`). Classes are named
  `<prefix>-utilities-[<state|breakpoint>-]<family>-<token>` and read the token's variable, written in a
  fixed cascade order after the components. CSS: with `layer`, the theme goes in `<layer>.components` and
  the utilities in `<layer>.utilities`; `split` and `components` emit take `utilities: "<file>"`. SCSS and
  JSON carry them; styled-components skips them. Mistakes fail with `REFRACT_E_UTILITIES`. A theme without
  the block builds exactly as before.

## 0.1.39

## 0.1.38

### Patch Changes

- 2e7284a: Two authoring slips now fail the build with a clear message, instead of writing broken output or crashing.

  - **A subsystem recipe naming a token that doesn't exist.** A borders, colours, typography, effects or animation recipe field that names a missing variant (`width: "nope"`) or a colour by its short name (`color: "ink"`) used to write `var(borders.width.nope)` / `var(ink)`. It now fails the build, collect-all, naming the recipe, the field and what exists: `borders.box.default: 'border-width' reads 'borders.width.nope', which doesn't exist (known: "thick")`, or `… a colour is written in full: "colors.ink"`. A missing keyframe reads `names keyframe 'missing', which doesn't exist (known: "fadeIn")`. Components and globals already had this check.
  - **`modes` or `responsive` written as an object.** `modes: { dark: "#…" }` crashed with a bare `TypeError`. It now fails with `colors.accent: "modes" is a list of entries, not an object — write modes: [{ mode: "dark", base: … }]` (and the same for `responsive`).

  A child theme that removes a token a recipe still names reports it through the first check, with the removed path noted.

## 0.1.37

### Patch Changes

- 992a797: styled-components writes shadows, transitions and keyframes. Before, it silently dropped a declaration that referenced one: a focus ring's `box-shadow`, a card shadow, a spinner's `animation-name`.

  - **Shadow and transition tokens** are composed strings on the theme object (`theme.effects.shadowFocus`), with the same text as the CSS adapter's and colours resolved. When one of a shadow's colours has a dark value, the shadow gets a `theme.modes.dark` value too, and recipes switch to it like any other moded token.
  - **Keyframes** are written in the `GlobalStyle` as `@keyframes <prefix>-<name>`, named as the CSS adapter names them, and `animationName: ref("animation.keyframes.spin")` writes that name. A keyframe colour with a dark value reads a CSS variable that the `GlobalStyle` sets per mode, so the animation follows the theme. Render `<GlobalStyle />` once inside the provider.

  Adapter authors get `composeEffect` and `effectColors` from `@theme-registry/refract/adapter-kit`: the shadow, transition and gradient text the CSS adapter writes, with each colour written by a callback. The SCSS adapter now uses them too (same output).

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

## 0.1.35

### Patch Changes

- 704fbe2: Child themes: a parent plus only what changes, written three ways that merge the same way. `theme.override(partial)` on a built theme, `extendTheme(parent, ...patches)` on raw themes, and `parent` in `theme.config.ts` (a package name, a config-relative module or DTCG profile file, or a raw theme object), with `raw` holding only the changes.

  The merge: plain objects merge key by key to any depth, values and arrays replace (strings, numbers, `states` lists, `responsive`, `steps`, `ref()` / `local()` / `join()` / `{ external }`), and `null` removes. On a recipe variant's field `null` also keeps its meaning of "inherit nothing" (`variants: { flat: { borders: null } }`). A removal that breaks a reference fails the build and names what the child removed, including a recipe that still names a removed token, which would otherwise pass through as a CSS literal.

  **Breaking:** `override()` now merges to any depth. It used to replace a whole token or a whole recipe item, so `override({ colors: { primary: { base: "#e8590c" } } })` dropped the parent's `text` and authored `variants`, and a recipe item in the partial dropped the fields it didn't repeat. Those are now kept. To replace a token whole, write it as a bare value (`primary: "#e8590c"`), or remove what you don't want with `null`. A child is now built in full from the merged raw theme (about the cost of `createTheme`), and may set a root setting such as `colors.lightness` instead of failing. DTCG `"as": "themes"` child themes use the same merge.

## 0.1.34

### Patch Changes

- 45b173c: `layer` works with every emit mode. The CSS adapter wraps each emitted file (split, subsystem and per-component files) in the same cascade layer, so several files behave like one; the SCSS adapter wraps its rules files but not a `$variables` partial. A dotted name nests (`layer: "vendor.diffract"`), and `layer: { name, order }` also writes `@layer <order>;` first in every file, for a theme whose app owns every layer (a published package should leave the order to the app). `reducedMotion` now goes in the file with the animations (the split styles file, or the subsystem `animation` file); it fails clearly with the `components` mode. A bad layer name is a build error.

  `banner` on a build target starts every emitted stylesheet and module with `/*! <name> <version> | <license> | built with Refract <version> */`. `banner: true` reads the `package.json` closest to `outDir`, an object sets the fields, and a string is the exact text. JSON files, Sass partials, the guide and the preview get none, and no date or hash is added, so the output stays reproducible.

## 0.1.33

### Patch Changes

- e83e60d: Component-local variables and composite values. `vars: { on: ref("colors.accent") }` on a component item (or its states, responsive entries and variants) sets a variable that any item of the same component reads with `local("on")`; an unknown name is a build error, and the adapter writes the prefixed CSS name. `join("calc(-1 * ", ref("borders.width.thin"), ")")` puts tokens and variables inside a longer value, checked like any `ref()`. Both have JSON forms (`{ "local": "on" }`, `{ "join": [...] }`), work in the DTCG profile, and stay data in the JSON adapter.

  Fixes: SCSS interpolates a token inside a custom property (`--x: #{$dt-colors-accent}`; Sass doesn't evaluate a bare `$var` there). The DTCG profile reads a component's fixed `modes` and `mode` conditions. The CSS `components` files keep the text around a token when they inline its value (`blur(4px)`, not `4px`). A `css` or globals value that is an unknown object is a build error.

## 0.1.32

### Patch Changes

- 12698e8: A component item can fix modes for its own subtree: `header: { modes: { tone: "neutral", size: "sm" }, css: {…} }` gives the part what `data-tone="neutral" data-size="sm"` would, without that markup. CSS adds the part's class to each mode's variable blocks (dependents and breakpoint values included). styled-components writes the mode's variables first in the part's styles. JSON keeps `fixedModes` on the rule-set. SCSS has no token modes and ignores it. Non-theme modes only; the value must be known to the `modes` registry and used by some token.

## 0.1.31

### Patch Changes

- 01a36ea: CSS: a token declared on `:root` from another token now follows a mode on a subtree. A custom property's `var()` resolves where it's declared, so `--…-colors-fill: var(--…-colors-accent)` or a column gap from a gutter step kept the page's value inside a `data-*` subtree or a theme island. Such tokens are now written again under every mode block that re-values what they point at, with their breakpoint values. A token with its own value in another mode keeps it inside a theme island through a combined selector (`[data-tone="danger"] [data-theme="dark"]`). Themes without such chains emit the same CSS.

## 0.1.30

### Patch Changes

- f4b13d7: `layout.columns.gap` sets the space between columns and rows (a `gutters` step): `gap: "compact"` writes `column-gap` and `row-gap`, `gap: { x, y }` each, and a side left out isn't written (`gap: { y: "compact" }` is a row gap only). `gutter` is deprecated: it still builds with the same output (the column gap only) and adds a `REFRACT_W_DEPRECATED` warning to `theme.warnings`; it's removed at 1.0. `gap` and `gutter` together fail.

## 0.1.29

### Patch Changes

- 3d9d81c: `layout.columns` now writes the grid itself. The parent class `<prefix>-columns` sets up the grid (`size` tracks, the gutter as `column-gap`, the inset as `padding-inline`), every direct child takes the full row by default (`:where(.df-columns > *)`, zero specificity), and short child classes scoped under it set spans and offsets: `span-N` / `offset-N` at every width, `<bp>-N` / `<bp>-offset-N` from each breakpoint up (`.df-columns > .md-8`). **Replaces** the `<prefix>-layout-columns-col-<bp>-<n>` / `offset-<bp>-<n>` classes, which never laid anything out without a hand-written parent: use `<div class="df-columns"><main class="md-8">`. Offsets run `0…size − 1`; a breakpoint at width 0 adds no classes; a breakpoint named `span` or `offset` fails. The model gains `RuleSet.child` (also in the JSON output); the naming override sees the grid as `kind: "columns"`; styled-components nests the children in `recipes.layout.columns.grid`.

## 0.1.28

### Patch Changes

- b1280c1: Add `colors.lightness: [hi, lo]`, a theme-wide range numeric colour `steps` map into (label 0 → hi, 1000 → lo, linear between). Unset keeps the existing mapping. `override()` children inherit it and may not set it; the DTCG profile carries it.
- 611e589: A recipe state's `within` can name another component's recipe in the full form: `within: "components:rating.root"` (or `"components:rating.root.lg"` for one variant). The CSS adapter writes the rule for that recipe and each of its variants; an unknown component or recipe fails the build. Component variant rule-sets now carry `variantOf` in the Model and the JSON output.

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

## 0.1.26

### Patch Changes

- b87a55b: New `effects.gradient` token: linear, radial or conic gradients whose stops name colour tokens, so a
  gradient follows the palette, `override()` and dark mode.

  ```ts
  effects: {
    gradient: {
      angle: 90,
      stops: [{ color: "colors.amber.100", at: 0 }, { color: "colors.blue.700", at: 100 }],
      variants: { vertical: { angle: 180 }, glow: { type: "radial", shape: "circle", position: [30, 20] } },
    },
    recipes: { bg: { hero: { backgroundImage: "glow" } } },
  }
  // --t-effects-gradient: linear-gradient(90deg, var(--t-colors-amber-100) 0%, var(--t-colors-blue-700) 100%);
  ```

  - A variant, responsive entry or mode is a delta on its source: fields merge, `stops` replaces the
    list, switching `type` keeps only the stops. An array is a layered value, first on top.
  - A stop names a colour token or `"transparent"`. A literal colour, a stop naming no token, a field
    the type doesn't take, or positions that go down fail the build.
  - Effects recipes take `backgroundImage` (→ `gradient`); a component `css` uses
    `ref("effects.gradient.<name>")`.
  - CSS writes a `:root` variable over the colour variables; SCSS a `$variable` over the colour
    `$variables`; styled-components a string in the theme object, composed again in a mode where a stop
    colour changes; JSON the structure.
  - DTCG: exported as a `gradient` token (stops only); the profile keeps the type and geometry in its
    extension; `refract import` reads DTCG gradients whose stops alias colour tokens (a literal stop is
    reported in `unmapped`).

## 0.1.25

### Patch Changes

- 9e2bfd5: Every reference to a recipe names a variant with a dot, like a token path:
  `colors: "solid.primary.sm"`, `variant: "primary.sm"`, `within: "root.sm"`. The emitted class keeps the
  dash (`.t-colors-solid-primary-sm`), and the dash form is still accepted.

  A part can follow its root's variant: a state entry with `within` needs no `state` or `has` of its own,
  so `{ within: "root.sm", css: { width: "12px" } }` on a badge's `icon` emits
  `.t-components-badge-root-sm .t-components-badge-icon { width: 12px; }`.

## 0.1.24

### Patch Changes

- 445c75b: `disabled` now compiles to `:is(:disabled, [disabled])` instead of `[disabled]`, so a control disabled by
  a `<fieldset disabled>` ancestor gets its disabled look too. An element carrying the attribute still
  matches, and the specificity is unchanged. **Output change:** every `[disabled]` rule's selector changes.
- 445c75b: A variant's state entry now merges its `css` into the base recipe's matching state per property, like
  the root `css`. A variant that changes one declaration of `hover` keeps the base hover's other
  declarations instead of dropping them.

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

## 0.1.22

### Patch Changes

- 0c98557: Fail loud on input that built silently wrong, from building Diffract on 0.1.21.

  - Layout: a `columns` / `container` knob, a grid / stack `gap` or a layout recipe verb that names a
    missing spacing / gutters / sizes step now throws (`REFRACT_E_VALIDATION`) instead of emitting
    `var(layout.gutters.lg)`. A knob left unset defaults to `0` when its scale isn't declared (it was a
    dangling `var()`, and an undefined variable in SCSS).
  - `effects.radius` / `borderWidth` / `outline` (and their spellings) throw `REFRACT_E_PROPERTY` with a
    pointer to `borders` instead of building a unitless token.
  - A colour modifier written as a bare key on a variant or mode (`hover: { adjust: {…} }`) throws
    `REFRACT_E_VARIANT` instead of coming out equal to the base. The docs example is fixed to
    `modifiers: [{ adjust }]`.
  - A derivation on an aliased palette from another palette's step (`ink: { base: { ref }, variants:
{ "6": { ref: "colors.neutral.900", modifiers: [{ alpha: 6 }] } } }`) now builds, and a full path to
    the property's own step (`ref: "colors.neutral.900"` on `neutral`) means the same as `"900"`. The
    remaining error names the real cause instead of `base "undefined"`.
  - CSS modes: `[data-theme="dark"]` now matches any element, the OS dark block steps aside for
    `data-theme="light"`, and a `[data-theme="light"]` block restores the base values, so light islands
    and a manual light toggle work on a dark OS.
  - Types: `RawTheme` accepts `{ ref }` aliases (property, `base`, variant, mode, responsive `base`) in
    every subsystem, and a recipe variant delta's `states`, `responsive` and `null` sentinel.

- 658f7cd: Small features asked for by Diffract.

  - `typography.fontSize.steps` — an ordered step list anchored on `md`
    (`["xs", …, "4xl", "5xl", "6xl"]`), so display sizes past `4xl` stay derived from `base` + `ratio`.
    An unknown `ratio`, or `steps` without one, now throws instead of silently producing no scale.
  - A `fixed` container with a numeric `maxWidth` caps its stepped widths (`maxWidth: 1280` never
    steps wider than 1280px). A size name or CSS length on `fixed` throws and points at `fluid`.
  - State names `aria-<name>=<value>` for the ARIA token values (`aria-current=page`,
    `aria-sort=ascending`, `aria-checked=mixed`, `aria-expanded=false`, …) → `[aria-current="page"]`,
    and `read-only` → `:read-only`. Unknown values still fail the build.
  - `@keyframes` names are theme-prefixed (`@keyframes dt-spin`), so two themes on one page don't
    collide. **Output change:** CSS written by hand against the bare name (`animation-name: spin`) must
    use the prefixed one, or name it from a component `css` with `ref("animation.keyframes.spin")`,
    which now lowers to the emitted name.

## 0.1.21

### Patch Changes

- 555562f: `preview.html`: an aliased colour now shows its target's colour instead of a blank swatch (the alias
  path was written into the swatch's `background`), and is tagged **alias** rather than **gen**. Recipe
  specimens are clipped to their stage, so a layer that positions itself absolutely no longer escapes
  over the page.
- 2778e6b: Recipe states for design-system components. A list-form state entry now answers up to four
  questions: `state` (what the element is), `has` (what it contains), `within` (whose element it is)
  and `target` (which variant).

  - **State names**: a CSS state (`hover`, `focus`, `focus-visible`, `focus-within`, `active`,
    `checked`, `indeterminate`, `placeholder-shown`, `disabled`, `link`, `visited`) or `aria-<name>`
    for a WAI-ARIA state (`aria-selected` → `[aria-selected="true"]`). Anything else still fails the
    build. `pressed` is now an alias of `aria-pressed` and writes `[aria-pressed="true"]` (it wrote
    `[aria-pressed]`, which also matched `aria-pressed="false"`).
  - **`has`** (components): `has: "checked"` or `has: { state: "checked" }` → `:has(:checked)`, so a
    wrapper (a label, a field box) is styled from the control inside it. An entry needs `state`, `has`
    or both (`:hover:has(:checked)`).
  - **`within`** (components, CSS adapter): `within: "root"` applies the entry while a sibling recipe of
    the same component meets the condition — `.<group>-root:has(:checked) .<group>-tick` — including
    each variant of that recipe, and with `target` for one variant of the part.
  - The SCSS and styled-components adapters render the new states and `has`; they fail on `within`
    for now. The Refract DTCG profile reads and writes `has` and `within`.

  Themes that use none of these emit the same CSS as before, except `pressed`.

- 3fe83c9: `refract validate` now catches names that collide once written as CSS variables or classes — two token or recipe names that differ only in case, or `a-b` + `c` against `a` + `b-c` — with the same `REFRACT_E_NAMING` error `refract build` throws. Before, validate passed such a file and the build was the first to fail.

## 0.1.20

### Patch Changes

- 53b2543: `refract build` builds the child themes of a Refract DTCG profile's `"as": "themes"` modifiers instead of refusing the profile. The default context builds into each target's `outDir` as before; every other context builds into `<outDir>/<context>/` (`<modifier>-<context>` when there are several such modifiers) as a complete theme with the same class names and its own values. `loadConfig` returns the child themes as `themes`.
- 1ddc055: Read and write themes as Refract DTCG profile files: DTCG 2025.10 tokens plus one extension key, `com.theme-registry.refract.profile`, for what the spec can't express. Modes use the DTCG Resolver. The format is described by a JSON Schema, `schema/dtcg-profile/v1.json` in the package, also served at `https://theme-registry.github.io/refract/schema/dtcg-profile/v1.json`.

  - `raw` in a build config can be a profile file path: `raw: "./tokens/resolver.json"` (or a `.tokens.json`).
  - `./dtcg`: `importDTCGProfile(input)` and `fromDTCGProfile(input)` read a token file or `{ resolver, files }`; `toDTCG(raw, { profile: true })` writes a raw theme as profile files that read back into the same theme.
  - `./build`: `loadDTCG(path)` and `loadDTCGProfile(path)` read a resolver and its files from disk.
  - CLI: `refract tokens --profile` writes `resolver.json` plus token files; `refract validate <file>` reads and builds a profile and reports what it found.
  - New error code `REFRACT_E_PROFILE`.

  The `./dtcg` size budget moves from 10 KB to 19 KB gzip for the profile reader and writer. Plain `toDTCG(theme)` output is unchanged.

- f2839f3: Fail loud on input that used to be dropped or misread without an error. Each now throws a coded `RefractError`:

  - A typography recipe key that isn't a typography property, including a `css` block (`REFRACT_E_RECIPE_PROPERTY`). It used to be dropped.
  - A typography recipe value that names no variant of its property, e.g. `fontFamily: "Inter"`, or a property the theme doesn't define (`REFRACT_E_VARIANT_REF`). It used to emit an invalid `var(typography.fontFamily.Inter)`.
  - An unknown `layout` key such as `padding` (`REFRACT_E_LAYOUT`). It used to be dropped.

  A theme that hit any of these was already producing wrong or missing CSS, so it now fails at build time instead.

- 55857e6: Generator settings no longer show up as tokens. A colour's `lightenBy`, `darkenBy` and `harmony`, and the type scale's `ratio`, `precision`, `baseFontSize` and `unit`, were listed in `theme.tokens` (`colors.brand.lightenBy = 10`, `typography.fontSize.ratio = "major-third"`), so `toDTCG`, the MCP tools and the emitted manifest reported them as design tokens. They were never written to CSS, and the tokens they generate are unchanged.
- ca9e736: refract-mcp works with Refract DTCG profile files: a config whose `raw` is a profile path loads and reloads like any other, and the server also watches the profile's folder when it's outside the config's. `validateTheme` and `diffTheme` accept a candidate written as a profile (a token file, or `{ resolver, files }`). `loadConfig` returns the profile's absolute path as `profilePath`.
- 4577d7d: Raw themes can alias tokens. A `{ ref: "colors.accent" }` with no `modifiers` makes a property, a variant, a mode value or a responsive `base` the same token as its target:

  ```ts
  colors: {
    accent: { base: "#e64980", modes: [{ mode: "dark", base: "#f783ac" }] },
    highlight: { ref: "colors.accent" },
    link: { base: { ref: "colors.accent" }, variants: { hover: { ref: "colors.accent.dark" } } },
  }
  ```

  - The CSS adapter writes a live link, `--dt-colors-highlight: var(--dt-colors-accent);`, so the alias follows its target through dark mode, breakpoints and `override()`.
  - SCSS writes the target's value; styled-components writes it per mode; `toDTCG` writes a DTCG alias (`"{color.accent.base}"`).
  - `theme.tokens` keeps the link and the resolved value.
  - An alias can point across subsystems at a token of the same kind (`borders.radius.card → layout.spacing.md`). A missing target or a different kind of value is a validation error, a loop is `REFRACT_E_CYCLE`, and an aliased property can't generate its own tones or scale.

  A plain `{ ref }` used to be misread (as a variant it inherited the base and emitted a stray `…-ref` variable; as a base it emitted nothing). The core size budget moves from 30 KB to 31 KB gzip.

- 5040ea4: `toDTCG(theme)` and `refract tokens` now write DTCG 2025.10 value shapes:

  - a colour is a colour object, `{ colorSpace: "srgb", components: [...], hex: "#4dabf7" }` (with `alpha` when translucent), instead of a hex string;
  - a px or rem length, and each breakpoint, is `{ value, unit }` instead of `"16px"`;
  - a shadow is a layer object (an array for several layers) instead of a CSS string;
  - a single transition on `all` is `{ duration, delay, timingFunction }`; several parts, another property, or a non-bezier timing function keep the CSS text;
  - a group's base token is `$root` instead of `base`.

  Group names are unchanged. A length in a unit DTCG doesn't define (`em`, `%`) stays CSS text. `fromDTCG` / `importDTCG` read both the old and the new output. A script that reads `refract tokens` output and expects strings needs updating.

## 0.1.19

### Patch Changes

- 39752bd: Read DTCG 2025.10 documents on import.

  **2025.10 values are now understood.** Colour objects (`{ colorSpace, components, alpha?, hex? }`), `{ value, unit }` dimensions and durations, and font-weight names used to reach `fromDTCG` as objects and land in the raw theme as `"[object Object]"`. On a real Figma export most such values came out this way. They now parse into canonical shapes; 2024-draft strings parse into the same shapes, so both versions import the same way. `srgb`, `srgb-linear`, `hsl`, `hwb`, `oklab` and `oklch` convert natively; other colour spaces are read through their `hex` fallback.

  **`$root`, `$ref`, `$extends`, `$deprecated`.** A group's `$root` token was skipped, leaving every `{group.$root}` alias unresolved; it is now read as the group's `base`. JSON Pointer `$ref`s resolve (including into part of another value), `$extends` groups are deep-merged, and `$deprecated` and every tool's `$extensions` are kept.

  **New: `parseDTCGGraph(doc)`** on `@theme-registry/refract/dtcg` returns the parsed document as a token graph: typed tokens with canonical values, alias edges kept rather than flattened, and a diagnostic for anything the spec doesn't allow, where the old walker fell back silently (an untyped token used to be read as a colour). `parseDTCGDocument` is now a view over the graph. A `#/…` pointer to nothing is an error rather than an external alias.

  Mapping groups onto subsystems is unchanged, including its known limits (colour-name collisions, shadows that don't build). The `./dtcg` size budget rises from 4.5 KB to 7.5 KB gzip for the parser.

- 1bcf6a5: Import places each DTCG token on its own, reports what it did, and no longer invents colours.

  **Colours keep their groups.** A colour's group path is now its property and its name the variant (`panel.alert.danger.hover` → `colors.panel-alert-danger.hover`), so tokens no longer overwrite each other because they share a second path segment: `border.primary`, `brand.primary` and `panel.main` used to collapse into one property. A group with no `$root` or `base` member takes its `default` member as base, else its first member in name order.

  **New colour option `tones: false`.** It turns off the generated tones (the named `light`/`lighter`/`dark`/`darker` set and `steps`), leaving only the base and the variants you write. Every imported colour sets it, so an imported palette comes out exactly as designed, with no colours nobody chose.

  **Tokens are placed one by one.** `$type` decides first, then the words in the token's path: radius → `borders.radius`, padding and gap → `layout.spacing`, font size → `typography.fontSize`, blur → `effects.blur`, and so on. A group mixing colours and dimensions is split rather than sent whole to one subsystem. Lengths keep their unit (`1.5rem` stays `"1.5rem"` instead of becoming `24`).

  **Shadows build.** They are imported as structured layers whose colour is the imported colour they alias. Before, they were written as CSS strings, which `effects.shadow` rejects.

  **Text styles become typography recipes**, one class per DTCG `typography` token, instead of anonymous per-property variants.

  **New: `importDTCG(doc) → { raw, report }`.** The report lists where every token landed, every token left out and why, every base that had to be chosen, renames and parse diagnostics; `refract import` prints it. `fromDTCG` returns the same raw theme. The `./dtcg` size budget rises to 9 KB gzip.

- 8a76d77: Importers are pluggable: change one placement rule without forking the rest.

  **New: `defineImporter({ name, version, extends?, parse?, place?, value?, finalize? })`.** Each hook you leave out comes from the importer you extend (default `dtcgImporter`, the rules `refract import` has always used); each hook you write receives that importer's hook as `next`, so it handles its own case and hands the rest back. Pass the result as `importDTCG(doc, { importer })` or `fromDTCG(doc, { importer })`.

  **New: `refract import tokens.json --importer <dtcg | ./path/to/importer.ts>`.** A path loads a `.ts`/`.mjs`/`.js` module whose default export is an importer. The generated `theme.raw.ts` now says which importer produced it.

  **The report stays complete whatever the hooks do.** The engine, not the hooks, collects members, picks bases, renames collisions and writes the report: a token no hook places, or whose value comes back empty, is listed in `unmapped`. Composite tokens (shadow, typography, border, transition) are read after every other token, so `ctx.placed(id)` returns final paths.

  **Experimental.** The importer contract may change in a patch release while it settles; a breaking change bumps `IMPORTER_CONTRACT_VERSION`. DTCG import with the default importer stays Stable. The full reference is in `docs/extending.md` ("Writing an importer") and on the site's DTCG page.

  **Versioned like adapters.** An importer pins `version` (`IMPORTER_CONTRACT_VERSION`, now `1`); one written against another version throws the new `REFRACT_E_IMPORTER`.

  The default importer's output is unchanged; `report.bases` is now listed in property order. The `./dtcg` size budget rises to 10 KB gzip.

## 0.1.18

### Patch Changes

- 1168dec: Round filled specimens, and make it obvious which string is a class name and what it is for.

  **Filled specimens are rounded.** A square-cornered swatch reads as a flush block, and a `colors.border` rule-set in particular needs the curve for its stroke to be legible as a border rather than as a frame around the stage. The radius is written with `:where()`, giving it **zero specificity** — a theme that declares its own `border-radius` overrides it without a fight, which matters because the radius is the theme's business, not the preview's.

  **The class name is now labelled.** Each specimen printed two monospace strings — a token address and a class name — with nothing saying which one you type into markup. The class now carries a `CLASS` chip beside it, so the two can't be confused.

  **Each section says what its classes are applied to**, once per section rather than per card, since the answer is a property of the subsystem: colours go on the element you want coloured (and a `border` rule-set carries only the colour, so pair it with a width); layout goes on the container rather than its children; components go on the component root, and a composed recipe emits a class **list** whose order matters.

## 0.1.17

### Patch Changes

- 42b0ee8: Draw lengths at true size, and separate `base` from its variants everywhere.

  **Scaling every set so its largest member fills the row was a lie about magnitude.** An 80px spacing drawn ~900px wide reads as ten times its value, and `4px` vs `8px` became indistinguishable from `40px` vs `80px` — the bars were identical in both cases. Lengths are now drawn at **true size**, so a specimen can be held against a ruler, which is the entire point of a measure. The plate says `true scale`.

  Proportional scaling remains only where true size is impossible — breakpoints run to 1280px in a column a fraction of that — and those plates say `scaled to fit` instead, so a reader is never left to assume.

  **`base` is now separated from its variants**, as colour families already did it. The base is the unit its variants are derived from; presenting it as the first row of an undifferentiated list hides that relationship entirely. Spacing, sizes, gutters, typography, radius, border widths, shadows and any unmapped group now band their base under a `Base` label with `Variants` beneath.

## 0.1.16

### Patch Changes

- bbb64ad: Render layout recipes in the idiom their own section already uses for tokens.

  `layout.spacing` tokens get purpose-built demos — a hatched inset with a solid core, a row of blocks with a gap between them. The **recipes made of those same tokens** were rendering as bare boxes: a padding rule-set with no contrast between inset and content, and a `gap` rule-set showing nothing whatsoever, because `gap` does literally nothing on an element with a single child.

  A layout recipe now borrows that idiom. Its real class still carries the measure; the preview supplies only what makes the measure legible — a content box for an inset, `display:flex` plus sample items for a gap — and discloses that it did, as with the colour-companion affordances.

  A rule-set that also sets a width, height or margin is a **structure** rather than a measure — a centring container, a grid — so it keeps its natural size and gets no demo. That distinction is what stops a `layout.container` from being drawn as a hatched swatch.

  **Gutters render as the space between content tracks.** A gutter is defined by what it separates — "spacing between content tracks, created in grid, flex and multi-column layout via `column-gap` / `row-gap` / `gap`" — and a bar gives the magnitude without the meaning. The specimen now draws three real content tracks with the gutter hatched between them, so `32px` and `16px` are read as different separations rather than different bar lengths, and a `0` gutter correctly shows tracks touching. The plate carries the definition. `sizes` is a magnitude rather than a separation, so it keeps its bar.

## 0.1.15

### Patch Changes

- 2520506: Make `preview.html` aware of CSS properties that paint nothing on their own, and stop presenting comparable colour recipes two different ways.

  **`border-color` was rendering as a blank box.** A `colors.border` recipe emits exactly one declaration — `border-color` — and `border-style` initially resolves to `none`, so nothing was drawn at all. The specimen now supplies the missing companion (`border-style` + `border-width`) so the declared colour can be seen, and **says on the page that it did**, because a reader must never conclude their theme sets a 3px border when the preview added it. The emitted stylesheet is untouched; this is a specimen affordance only. The same applies to `outline-color`, `text-decoration-color` and `column-rule-color`, and to the symmetric case where a rule-set sets a width but no style.

  **`colors.surface` and `colors.container` looked unrelated.** Both are background + foreground pairings, but `container` declares states, which routed it to the state matrix where cells rendered at text size — so one appeared as full swatches and the other as tiny blobs, for no reason a reader could see. Matrix cells now get the same swatch treatment as the grid.

  **Filling is for rule-sets that express a value, not for components.** A `components` recipe is shown at whatever size it really is, even when that is text-sized, because that is the truth about the recipe; stretching a button to fill its stage would misrepresent it.

  A rule-set that emits no declarations and composes nothing now says so rather than rendering an unexplained empty box.

## 0.1.14

### Patch Changes

- dd07f1c: Render each subsystem's recipes inside its own section, in that section's context.

  Every rule-set previously landed in one "Components" section at the foot of the page, so a `colors.solid` recipe — which is part of the colour story and made of the very palette above it — was read twenty plates away under a heading that didn't describe it. Recipes now file to their subsystem's section: `colors.*` beside the palette, `layout.*` with spacing, `borders.*`/`effects.*` with shape, `animation.*` with motion, `typography.*` with the type scale. Only genuinely composed rule-sets stay in Components, which is the honest home for "a thing built out of the others".

  A section now earns its place on tokens **or** recipes, so a subsystem that declares rule-sets but contributes no tokens of its own still appears. Section pills and rail counts report both. The "no recipes yet" notice stays in one place rather than repeating per section.

  Also fixes long token paths overflowing their swatch chips instead of wrapping.

## 0.1.13

### Patch Changes

- d963a5e: Fix unstyled plates in `preview.html`, and let a dimensionless recipe fill its stage.

  **Regression fix (shipped in 0.1.12).** The paper-and-cards rewrite renamed `.rfp-plate*` to `.rfp-card*` in the stylesheet but only updated the palette renderer, so the shared `plate()` helper kept emitting the old names. Eighteen elements — every plate below the palette — rendered with no CSS at all: no card, no spacing between a plate's name and its subtitle. Valid HTML, silently unstyled, which is why nothing caught it. A test now asserts that every `rfp-` class the page emits is also defined in the stylesheet it ships.

  **Dimensionless recipes fill their stage.** A pure colour recipe (`background` + `color`, nothing else) has nothing to size it, so it collapsed to a text-sized blob adrift on a large stage — which tells you almost nothing about the colour. Those now stretch edge to edge and read as a swatch. Recipes that size themselves are untouched, because that size is the thing being shown; composition is followed, so a variant that declares nothing but references a recipe with padding still keeps its natural size.

  The modes, base-elements and components section heads also now use the same heading + count pill as every other section, rather than a leftover eyebrow style that no longer had CSS behind it.

  **Every colour family gets its own card.** Previously only families with a numeric ladder did; everything else was merged into one "Semantic" grid, so three unrelated families ran together as fifteen undifferentiated chips — losing exactly the separation that makes a swatch sheet readable. Each family now shows its base swatch (carrying the WCAG readout for its declared `text` pairing), its ladder if it has one, and its own members. Only a family with no variants at all joins a shared "Single tokens" grid, since a whole card for one chip is waste.

  Contrast is now computed at **build time** rather than by a script in the page, so the readout can't drift from the swatch it sits on and the page is complete without JavaScript. Unmapped dimension tokens (breakpoints among them) render as scaled bars instead of bare labels — a dimension has magnitude, so the specimen should show magnitude.

## 0.1.12

### Patch Changes

- d1b737b: Rebuild `preview.html` as paper and cards, and commit it to a light sheet.

  The page is now a light paper with each plate as a white card, rather than a white ground with grey panels that left every plate flush and weightless — palettes in particular ran together. Colour becomes **one card per family**: a large base swatch, the family's lightness ladder, then its declared members, so separation comes from the card edge instead of a hairline rule.

  New on the page:

  - **A masthead in the theme's own first palette**, carrying headline counts — tokens, subsystems, recipes + elements, emitted size, and a **WCAG pass ratio** across declared `text` pairings. It is the one place the chrome takes a hue, and it takes the theme's rather than asserting one.
  - **An index cover** built from the sections that actually rendered, so it is the shape of the theme rather than a fixed contents list.
  - **`src` / `gen` provenance tags** — whether you authored a value or refract synthesised it. This is read from the model, not the token export: a literal `Ref` carries `value` while a derived one carries `ref`/`fn`/`modifiers`, and the DTCG export resolves both down to literals.
  - **Count pills** on every section head.

  **The sheet is deliberately light-only.** Colour cannot be judged against a moving backdrop — the same swatch reads lighter and more saturated on dark, which is why swatch books are printed on white. A flipping sheet would also add a second variable: you could no longer tell whether a swatch changed because the _theme's_ mode changed or because the page did. The appearance control moves the specimen; the sheet stays paper. The theme's own `prefers-color-scheme` rules still apply to what is being previewed.

## 0.1.11

### Patch Changes

- 821d673: Make `preview.html` fill the viewport.

  The page capped itself at 1260px while painting its background only on its own shell, so on a wide screen it floated as a panel over an unpainted body — with mismatched bands down both edges. Three causes, all fixed: the width cap is gone (the shell is now `width:100%` + `min-height:100vh`, so the ground covers the viewport), the UA's default 8px body margin is reset, and the page declares `color-scheme: light dark` so the browser's own canvas and scrollbars match in dark mode.

  The two document-level rules are written with `:where()`, giving them zero specificity — a theme's own `globals` rules still win, so the chrome never outranks the theme it is displaying. Per-element measure caps (prose at 64ch, leading samples at 52ch) are unchanged, so text stays readable at any window width while ladders, the state matrix and the swatch grid get the room they were being denied.

## 0.1.10

### Patch Changes

- bac693a: Fix two ways `preview.html` misrepresented a theme's palette, both found by rendering a real theme in a browser rather than by reading the code.

  **The base-rung marker never fired, and the page claimed otherwise.** The palette note read "the marked rung is the family's `base`", but the marker was chosen by comparing the base's hex against each rung's hex. A numeric `steps` ladder is an absolute lightness scale (`L = (1000 − label) / 10`) and refract deliberately does **not** snap the seed onto it — `refract create` reports where a seed lands rather than moving it — so that equality essentially never held and nothing was ever marked. The preview now finds the nearest rung by OKLCH lightness and says where the base _lands_ (`#14b8a6` → `lands ≈ 300`), which is both true and the question a reader actually has.

  **Contrast was scored on tokens that never declared a pairing.** Every member of a colour family was rendered against the family's `text`, including synthesized tints like `brand.dark` and `surface.lighter`. Those were never meant to carry that text, so the page filled with `fail` badges that read as a defect in the user's theme when nothing was wrong. Contrast is now scored only where the pairing is genuinely declared — the family base against its own `text` — and derived tints render as plain swatches.

## 0.1.9

### Patch Changes

- 87374bd: Redesign `preview.html` as a proper style guide.

  The first version was a token dump: a flat row per token, one at-rest specimen per recipe, and chrome that competed with the theme's own colours. It now reads as a specimen sheet — sticky section rail with counts, colour families as contiguous ladders with live WCAG contrast readouts on each `text` pairing, the type ramp set in its own sizes, leading shown on wrapped text, spacing rendered as a measure _and_ as an applied inset and gap, and a copy-on-click identifier beside every specimen. Sections appear only when the theme actually has tokens of that kind, and full DTCG coverage means `lineHeight`, `letterSpacing`, `borderWidth`, `borderStyle`, `outlineOffset`, `blur`, `opacity`, `zIndex`, `gutters`, `sizes`, `aspectRatio` and `transition` now all appear; an unrecognized group still renders rather than being dropped.

  Three additions show what only a compiler's specimen sheet can:

  - **State matrix.** Recipe states render side by side instead of on hover. A CSS pseudo-class can't be triggered from markup, so the CSS adapter emits parallel pinnable rules (`.cls.rfp-s-hover`) that are inlined into the page — and deliberately never added to the emitted stylesheet a consumer ships.
  - **Appearance-mode diff.** A table of the tokens that actually carry an override, base value → override value. The toggle shows the result; this shows the cause.
  - **Composition breakdown.** A component's class list split into its parts, each attributed to the recipe it came from.

  Bare elements themed by the `globals` subsystem get their own prose specimen, since they carry no class at all. `PreviewDescriptor` gains five optional fields for this (`tokenName`, `states`, `statePinClass`, `statePinCss`, `composition`); all are optional, so the adapter contract stays additive.

  Two legibility bugs fixed along the way: specimen geometry used the page ground on a barely-different stage, which made radius, border and padding specimens near-invisible in dark mode, and the chrome assumed a light theme. Geometry now uses a dedicated mid-tone that reads at the same weight on both grounds.

## 0.1.8

### Patch Changes

- 9316e60: Add `preview` — an opt-in, human-facing `preview.html` specimen of a built theme, the audience-flipped sibling of `guide`.

  Set `preview: true` on any emit target and `refract build` writes a rendered page into that target's `outDir`: colour swatches, the type ramp, spacing, radii, shadows, borders and breakpoints, plus every recipe rendered on its real class list. Stylesheets are inlined by default, so the page is a single self-contained file that survives being moved or forwarded (`inline: false` emits relative `<link>`s instead). A theme with appearance modes gets a light/dark toggle; one with breakpoints gets frame-width buttons.

  Token plates come from the format-neutral token export, so **every** adapter — including third-party ones — gets them with no code change. Live recipe plates need output a browser can load as-is, described by a new optional `describePreview(plan, files)` on the adapter contract. The CSS adapter implements it for all four emit modes (honoring `split`'s load-order contract and `components`' own-class markup); the SCSS, styled-components and JSON adapters explain why a live render isn't possible and the page degrades to tokens-only rather than showing unstyled boxes.

  `describePreview` is optional with no default, so the adapter contract stays additive — an existing third-party adapter keeps compiling and still produces a useful preview.

  Also constrain the optional `typescript` peer to `>=5.0.0 <6` (on both `refract` and `refract-mcp`) and fail loud when a resolved `typescript` doesn't expose the compiler API. `npm i -D typescript` now resolves to 7.x, whose main entry exports only `{ version, versionMajorMinor }` — the compiler API moved behind `./unstable/*`. Previously every `.ts` `theme.config` (and the `helpers` vendoring opt-in) died on the opaque `Cannot read properties of undefined (reading 'ESNext')`; it now throws an error naming the installed version, the missing entry points, and the two ways out (`typescript@5`, or a `.mjs`/`.js` config, which never loads typescript at all).

## 0.1.7

## 0.1.6

### Patch Changes

- 5a8f126: Fix `__dirname is not defined` when the `./build` subpath is used from an ESM consumer. Package-root
  discovery defaulted to `__dirname`, which only exists in the CJS bundle — so `runInit`, `runCreate`
  and `runSkillsInstall` all threw for ESM callers. It went unnoticed because the only consumer was
  refract's own CLI, which ships as CJS.

## 0.1.5

### Patch Changes

- 6a87cb1: Clearer prompts in `refract create` (and `npm create refract-theme`, which shares them). Multi-selects
  now draw a `❯` cursor alongside `[✓]`/`[ ]` checkboxes, so focus and selection are separate signals —
  previously only the label was bolded and it was hard to tell which row the keys would act on. The
  harmony prompt shows the actual derived hues as colour swatches, and option hints align into a column.

## 0.1.4

### Patch Changes

- e6861d2: Interactive prompts now respond to arrow keys. `refract create` (and `npm create refract-theme`,
  which shares the interview) navigates with ↑/↓, toggles multi-selects with space, `a` for all/none,
  and Enter to confirm — instead of typing option numbers. Falls back to the numbered prompts when a
  terminal refuses raw mode, and still takes defaults with no TTY at all.

## 0.1.3

### Patch Changes

- 1c439a1: Add `refract create` — generate a complete `RawTheme` from one seed colour, with a WCAG contrast pass
  that runs before the file is written. `refract init` now detects an existing `theme.raw.*` and writes
  a config that imports it instead of carrying its own starter palette (unchanged when no theme is
  found). Ships the `theme-scaffold` skill.

## 0.1.2

### Patch Changes

- Fail loud on bad input: `refract diff` rejects a mis-shaped candidate (e.g. a `defineConfig` passed where the raw theme was wanted) with a coded `REFRACT_E_RAW_SHAPE` — via a new exported `assertRawTheme` guard — instead of emitting a nonsense "everything removed" diff at exit 0. The CLI now surfaces a `RefractError`'s stable `code` and its collect-all failures. The `refract init` starter palette is retuned so it passes its own WCAG `audit` (all pairings clear AA). Skill docs links repointed to canonical URLs so they resolve once installed.

## 0.1.1

### Patch Changes

- Add a package README so the npm page renders documentation.

## 0.1.0

Initial public release.

- **Monorepo split.** Core ships zero adapter implementations — every adapter is its own installable
  package (`@theme-registry/refract-css`, `-styled-components`, `-scss`, `-json`). Core keeps
  everything adapter-_enabling_: the `createTheme` / `defineAdapter` / `ThemeAdapter` contract, the
  Model / RawTheme types, DTCG interop (`./dtcg`), OKLCH color-math (`./color-math`), the shared naming
  helpers (`./adapter-kit`), and the `refract` CLI.
- **Unified override grammar.** `modes`, `states`, and `responsive` are three arrays of overrides over
  one shared spine (WHEN · WHERE · WHAT), with cross-property derivations, a `target` write-channel, a
  top-level `modes` registry (undeclared modes throw), and colour derivation via a `modifiers` chain.
  `toDTCG(theme, { includeRecipes: true })` round-trips the whole Model losslessly via the
  `com.theme-registry.refract` extension.
- Eight subsystems (colors · typography · layout · effects · borders · animation · globals ·
  components), numeric scale synthesis, container queries, a WCAG contrast `audit`, structured
  `RefractError` codes with collect-all validation, and immutable `override()` child themes.
