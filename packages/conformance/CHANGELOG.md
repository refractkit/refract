# @refractkit/conformance

## 0.2.4

### Patch Changes

- 97a499b: Sizes that grow with the window: the DTCG files hold the small end, with a note that says so, and the profile carries the range and the large end; the conformance kit compares a `clamp()` at any width; `refract explain` shows both ends.

## 0.2.3

### Patch Changes

- The layers suite requires an island's own values in a part that fixes a mode (`sets`) inside the island. It took the parent's as a known gap.

## 0.2.2

### Patch Changes

- 1d49c32: `readCssVariables` reads each selector of a list on its own, and takes a `var()` with no fallback over nothing as invalid, as a browser does: a mode toggle written `var(--_)` (the comma of `var(--_,)` lost, as Less loses it) now fails the token form. It now also names a token selector it can't read (an on/off mode is read as `:not(:where(…))`) instead of leaving its block out in silence.
- 4260f7f: First release on npm. The suite tests an output adapter of your own against what the theme holds: the token form reads your files back and compares every value, the layers form compares computed styles in a browser, and the resolve form (experimental) compares part styles for a target with no cascade.
- 07aaf7c: `core.values()` lists every mode a token's value changes in, also when it changes only through a token it reads: an alias of a colour with a dark value now has its dark value in `modes`. An adapter that prints values left those out and showed the light value in dark mode. An adapter that prints references (`var()`) can read `dep` of the model's token: the modes in which the printed text changes. The conformance suite asks for the new entries, and for every combination of modes at every width: a reader answers with the value the files give there (before, the entry for exactly that range was enough). The output of the CSS, JSON and DTCG adapters is the same.

  Also in the values an adapter gets:

  - `modes` and `when` read together give the token's value at any mode and width; a mode's value that beats a width entry was missing from `when`.
  - `alias`, `derivation` and `print` are those that hold at the default modes, as `value`.
  - `EntryValue` is a closed union: checking `kind` gives the exact type.
  - `core.valueAt` and `core.entryAt` throw on a mode, or a value of a mode, that the theme doesn't have.

## 0.2.1

### Patch Changes

- 57e01d1: - An adapter declares the message codes it reports: `defineAdapter({ …, codes: { "plain.empty": { level: "note" } } })`, with an optional `doc`. A code is `<adapter name>.<code>`, in the adapter's own area and never a core area; `defineAdapter` throws on one that is not. An importer declares its `import.*` codes beside its kind and patterns: `"refract": { "importers": [{ "kind", "patterns", "codes" }] }`; a declaration that can't be read is a warning naming the package and the key.
  - `ctx.report` takes the level from the declaration: `level` is optional for a declared code (and for a core code). A code nobody declares needs one. A message reported as an error is never lowered or switched off by the config's `messages`.
  - The config's `messages` can set a declared code as it sets core's: an `"error"` can't be lowered, a misspelling gets the nearest declared code. The map is checked after the adapters load, with the codes the loaded adapters and the installed importers declare; a code in a package's area that no installed package declares (`css.*`, `dtcg.*` today) stays `config.message-package`, now naming the package. The area of a code may hold digits and hyphens (`styled-components.x`). `loadProject` loads no adapter: a code an adapter of the config may declare is a note that it was not checked.
  - `@refractkit/conformance` (token and layers forms) fails an adapter that reports a code it does not declare, or a declared code with another level than the declared one.
  - `import.resolver-beside` is a core code (`refract import` reports it), so the config's `messages` can set it.
- d55de89: - `utilities.mixins` builds: `mixins: ["colors.mixins.control"]` prints the mixin as the class `acme-colors-control`, with its states, widths, conditions, pseudo-elements, variables and the mixins it uses. A path of a group (`typography.mixins.text`) lists every mixin below it. The key no longer warns `build.not-yet`.
  - A mixin's class comes before the property classes of the same state, so `acme-colors-control acme-bg-ink` shows the `ink` background. Of two mixin classes the later one wins, in a fixed order: `colors`, `typography`, `layout`, `borders`, `effects`, `animation`, then `components`, and inside each the order the theme writes. The order of the theme's keys changes nothing.
  - A child theme's list adds to its parent's, so `utilities: { mixins: [...] }` is enough over a parent with `utilities: true`; `mixins: null` removes them all.
  - `manifest.json` names them: `utilities.mixins` has the paths, in the order they win, and is absent when there are none. Skip it when you loop over the families.
  - Mixin classes count and trim as the other utility classes do: an app prints those it uses, `keep` takes their names, and the build summary, `diagnostics.json`, `refract check --list=utilities` have them under `mixins`; `theme.json` has them under `rules["utilities.mixins"]`.
  - A mixin whose class has the name of another class is the error `name.clash`. A mixin that reads an axis or a part of the component that uses it is an error in `utilities.mixins`: a class belongs to no component.
  - The unknown-class warning finds a typo of a mixin's class, and a prefix on one (`acme-md:colors-control`), which it does not take.
  - For an adapter of your own: a mixin's class has several rules in the model, one for each condition, with the same `owner.name` and `owner.path` `"utilities.mixins"`.
- 9002c31: The layers form now probes breakpoints, containers, `has` and forced colors, and `Emulate` gains two fields a runner of your own must handle: `viewportWidth` (the page's width in px; absent, pages render at 1280, the exported `DEFAULT_WIDTH`, which the oracle assumes) and `forcedColors: "active"` (a runner that cannot emulate it returns readings with `skip` naming the engine). A probe may also carry `sized`, the elements whose content inline size the runner must verify (`contentWidthInPage`, exported) before reading, reporting the probe `unreached` on a mismatch. A runner that ignores the new fields fails the fixtures with `at` rules loudly.
- 1809688: The token form checks responsive values: each `when` entry of a token (`at`, `when`; breakpoints only) is read at its range under the modes it names and compared with the model's value (`core.values()`). A reader gets the range as a new optional field, `ReadEnv.when` (`{ kind: "at", min?, max?, unit: "px" }`, `max` exclusive, as core's `ConditionDescriptor`); the suite asks exactly the conditions `core.values()` gave, so matching `min` and `max` is enough, and a reader that ignores the field fails on every token with a width, the line naming the token, the range and the modes. Every token is also asked at the other ranges between the fixture's breakpoints and must answer its base or the value of an entry that covers the range, so an override the model does not have fails. A reader can list the query forms it could not read in the new optional `TokenReader.problems()`; each is reported as `query form not read: …`. `readCssVariables` answers from the printed `@media` width queries (`min-width`, `max-width`, the range and reversed forms, comma lists), `readJson` from the `responsive` entries.

  The default fixture set grows by one, `responsive` (11 responsive entries), so an adapter that passes the token form today fails it until it prints its tokens' responsive values (`t.when`) and its reader answers `env.when`; the `plain` adapter of "Write an adapter" shows the line. `expected(fixture)` (typed `Expected` / `ExpectedToken`) gives what each fixture is checked against: every token's value at the defaults, per mode combination and per range; `ConditionDescriptor` and `EntryValue` are re-exported for those types.

- fd1ddbe: The layers form now reads utility classes against parts: in a theme with `utilities`, a part is also probed with one class per condition made of states or a visitor's setting (two where the part has rules under a setting), which must win over the part in its own band and lower and lose to it in a later band. A failure names the class, its band and layer, and the part's rule it must beat or lose to. The report's `skipped` says what was not read: a part no class shares a property with, a class whose value the part already sets, a class only an island's theme has, and utilities that are off. The order among classes is not read. A printer that puts utilities in another layer fails. The default fixtures gain `utilities`; an adapter with `capabilities.utilities: false` is not probed with classes. A probe's context gains `utility`, and its `env` can name two settings (`forced-colors+reduced-motion`).
- 35f82a8: A token's value at a viewport width. `valueAt(model, path, modes?, { width })` (`./query`, and `core.valueAt` for an adapter) applies the token's `at` entries (min inclusive, max exclusive) in the winner order core already has, and reads what the token reads at the same width; without the option it is the value it was. `resolve` reads the tokens a part's winners read at the context's `width`.

  `core.values()` computes each `when` entry's value at its width: `follow: { base: 4, at: { md: { ref: "layout.spacing.gap" } } }` with `gap: { base: 16, at: { md: 24 } }` is 24 at md, not gap's base 16 (CSS printed `var()` and was right; the JSON output printed 16). A token that reads a responsive token without an `at` of its own (`echo: { ref: "layout.spacing.gap" }`) now gets a `when` entry per width of what it reads, marked with the new optional `WhenValue.via` (the path of the token whose width it is); the JSON output prints them in its `responsive` list, naming the breakpoints.

  Conformance: the token form's other-range check reads the model with `core.valueAt(..., { width })` (no winner logic of its own). The layers oracle reads tokens at the probe's width and probes a part below and at each edge of a responsive token it reads, so a part reading `gutters: { base: 16, at: { md: 24 } }` is no longer a known false failure (and its skip note is gone). The `responsive` fixture gains `follow` and `echo` (from 11 responsive entries).

  `when` has a stated order: the `at` entries wide to narrow (lower min first, then higher max), the last that holds wins, and among those that hold the one with more modes in its `combo`; a `via` entry is clipped to where the token's own entries do not hold, and an entry whose value depends on modes carries each full combination (`mf: { base: 1, at: { md: { ref: "mg" } } }` with a mode value on `mg` has compact at md as 8). JSON lists `responsive` in that order. A long reference chain or a diamond is walked once per token. The CSS output no longer prints the redundant rule for a `via` entry it prints as an expression (`var()`, `calc()`); a resolved one stays. `responsive` fixture: 17 entries.

## 0.2.0

The conformance suite for Refract output adapters, under its public name. First release.

- Token form: `runTokenConformance` and `describeConformance` (vitest) build the fixtures with your adapter and compare the files it prints, read back through a `read` function you write (or `readJson` / `readCssVariables`), with what the model holds.
- Layers form: `layersConformance` with the Playwright runner `layersRunner` (Chromium, Firefox, WebKit) compares computed styles in a browser with the model.
- Built to `dist` (ESM, CJS, declarations); the fixtures are bundled. `@refractkit/core` is a peer dependency; `vitest` and `playwright-core` are optional peers.
