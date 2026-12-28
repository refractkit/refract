# Glossary

The words the docs use, one spelling each.

<a id="rule-glossary-adapter"></a>
**Adapter.** A package that prints the built theme in one format: `@refractkit/css` (the default), `@refractkit/json`,
`@refractkit/dtcg`. An **adapter instance** is one entry of the config's `adapters`, with its options.

<a id="rule-glossary-alias"></a>
**Alias.** The import name of the output folder, `@refract-theme` (`@refract-theme/theme.css`,
`@refract-theme/components/button`), set in the app's tsconfig by `init` for Next.js and Vite ([Your framework](your-framework.md) has the rest).

<a id="rule-glossary-apply"></a>
**`apply`.** A string of utility words (`py-sm px-md bg-brand hover:bg-brand-800`) on a component, read against the
theme's tokens; it builds the same rules as `css`. See [Getting started](getting-started.md#rule-apply-words).

<a id="rule-glossary-axis"></a>
**Axis.** A choice a component offers (`kind` on a button), set in markup by an attribute
(`data-acme-button-kind="soft"`); each choice has values, and the first value is the default ([Components](../theme/components.md)). The docs say "axis" and "value of an axis"; a heading may say "choice" for the same thing.

<a id="rule-glossary-axis-map"></a>
**Axis map.** The file (`axes.json`) that tells `refract migrate` which 0.1 variants form which axis of a component; without one a map is drafted and each guess is listed in the report ([`refract migrate`](../reference/migrate.md#rule-migrate-axis-map)).

<a id="rule-glossary-breakpoint"></a>
**Breakpoint.** A name for a minimum width (`md` is 768 px), declared under `breakpoints`. A part, a column or a stack changes
from that width up, written by the name ([Breakpoints](../theme/breakpoints.md)).

<a id="rule-glossary-brand"></a>
**Brand.** A few values a part of the page takes over from the theme, written under `brands` and set by one attribute on
any element (`data-acme-brand="mist"`). It holds values and never a rule ([Brands](../theme/brands.md)).

<a id="rule-glossary-budget"></a>
**Budget.** A size limit on the printed CSS, `budget: { css: "40kB" }` in the config: a warning when it is over, an error with `strict: true` ([Config](../reference/config.md#rule-config-budget)).

<a id="rule-glossary-component"></a>
**Component.** An entry of `components`: one or more **parts**, each one element with one class
(`acme-button`). A component with one part writes its `css` on the component itself ([Components](../theme/components.md)).

<a id="rule-glossary-config"></a>
**Config.** `refract.config.ts`, optional: build settings (prefix, adapters, themes). The theme file holds only the
theme ([Config](../reference/config.md)).

<a id="rule-glossary-child-theme"></a>
**Child theme.** A theme file with `extends`: it states only what changes, and everything that follows from it is
recomputed ([Child themes](../theme/child-themes.md)).

<a id="rule-glossary-content-scan"></a>
**Content scan.** The build reading your project's files for `var(--acme-…)`, so the CSS prints only the tokens something reads; the config's `content` sets which files, and `[]` turns it off ([Print fewer tokens](../adapters/css/loading-less.md#print-fewer-tokens)).

<a id="rule-glossary-derivations"></a>
**Derivations.** `derivations.js`, the data and functions behind the generated parts of a theme (a ladder, a scale), which `retheme` calls at run time ([Helpers](../adapters/css/helpers.md)).

<a id="rule-glossary-dtcg"></a>
**DTCG.** The Design Tokens Community Group file format (2025.10) that design tools read and write; `@refractkit/dtcg` prints it and `@refractkit/dtcg-import` reads it ([Export](../adapters/dtcg/export.md)).

<a id="rule-glossary-envelope"></a>
**Envelope.** The one JSON object `--json` prints on stdout in place of the text, with the version, the command, the counts, the messages and the result ([CLI](../reference/cli.md#rule-json-envelope)).

<a id="rule-glossary-finding"></a>
**Finding.** A fault of the project around the theme, not of the theme: an output folder that is missing or stale, a `.dockerignore` that hides it. `check` and `build --check` report them as the envelope's `findings` ([CLI](../reference/cli.md#rule-check)).

<a id="rule-glossary-floor"></a>
**Floor.** The lowest browser version the printed CSS needs, as the `Browsers` line of a build says; a feature your theme uses can raise it ([Browser support](../adapters/css/start.md#browser-support)).

<a id="rule-glossary-foundation"></a>
**Foundation.** The part of the theme you write for one subsystem: `colors`, `typography`, `layout`, `borders`, `effects` or `animation`. The Theme pages' name for a [subsystem](#rule-glossary-subsystem) ([Anatomy of a theme](../theme/anatomy.md#foundations)).

<a id="rule-glossary-helper"></a>
**Helper.** A typed function the build writes for a component (`@refract-theme/components/button`): it returns the class and attributes for the values you pass ([Helpers](../adapters/css/helpers.md)).

<a id="rule-glossary-importer"></a>
**Importer.** An installed package that declares `"refract": { "importers" }` and reads a file (a DTCG export, a token file) into a raw theme for `refract import` ([CLI](../reference/cli.md#rule-import-with)).

<a id="rule-glossary-include-file"></a>
**Include file.** A file the `include` of a theme entry names (by default `src/**/*.theme.ts` on the first theme): a component or mixins merged into the theme before the build ([Config](../reference/config.md#rule-config-entry)).

<a id="rule-glossary-input-forms"></a>
**Input forms.** The shapes one value may be written in: a colour as a hex string, a `[light, dark]` pair, a `{ ladder }` seed or a table; every Theme page lists them in its "At a glance" table ([Colors](../theme/colors.md#at-a-glance)).

<a id="rule-glossary-island"></a>
**Island.** A brand or a scoped child with `route: "island"`: it prints into a file of its own, `scopes/<name>.css`,
that you load only on the pages that use it ([Brands](../theme/brands.md#print-a-brand-in-its-own-file)). ([Values](../reference/values.md#values-brands-route))

<a id="rule-glossary-ladder"></a>
**Ladder.** The eleven shades of a colour, `50` to `950`, generated from its seed by `ladder` ([Colors](../theme/colors.md)).

<a id="rule-glossary-live"></a>
**Live.** A seed marked `live: true`: what follows from it prints as an expression over its variable, so setting the
variable in CSS moves it with no build ([Colors](../theme/colors.md)).

<a id="rule-glossary-line-form"></a>
**Line form and terminal form.** The two ways `build` and `check` print: in a terminal, a header, one row per output and the messages as blocks; anywhere else (a pipe, a file, CI) one line per message and per fact ([CLI](../reference/cli.md#rule-output-forms)).

<a id="rule-glossary-manifest"></a>
**Manifest.** `manifest.json`, the build's list of class names, variables and helpers; `@refractkit/manifest` is the package name a linked theme output is imported by ([What every build writes](../adapters/every-build.md#the-manifest)).

<a id="rule-glossary-mixin"></a>
**Mixin.** A named bundle of settings a component pulls in with `use`. Every foundation has them, under `<foundation>.mixins` (`borders.mixins.hairline`), and 0.1 called them recipes. In typography a mixin is a text style (`typography.mixins.body`; [Typography](../theme/typography.md), [How a mixin reaches a component](../theme/anatomy.md#mixins-how-a-foundation-reaches-a-component)).

<a id="rule-glossary-mode"></a>
**Mode.** A theme-wide switch (`theme` light or dark, `density`) that swaps variables, set by an attribute
(`data-acme-theme="dark"`) or bound to the OS. A token's `modes` table gives its values per mode ([Modes](../theme/modes.md)).

<a id="rule-glossary-mode-switch"></a>
**Mode switch.** The line `--acme-theme-dark: initial` (the active value) or `var(--_,)` (every other value) that the CSS prints for each
value of a mode, so one declaration can hold a value per mode; you never write them ([The mode switches](../adapters/css/your-css.md#the-mode-switches)).

<a id="rule-glossary-not-built-yet"></a>
**Not built yet.** A key, adapter or command that 0.2.0 does not have: a build skips a key with a warning that names it, and `--strict` makes that warning an error ([What is not in 0.2.0](../reference/cli.md#rule-cli-not-yet)).

<a id="rule-glossary-output"></a>
**Output.** The folder the build writes, `./refract/` by default: a build artifact, regenerated and, unless your team chooses otherwise, not committed (a team that commits it checks it with `refract build --check`; [CLI](../reference/cli.md#rule-build)).

<a id="rule-glossary-layer"></a>
**Layer.** The theme's CSS cascade layers (`@layer refract.…`). An app rule outside any layer beats them; put such
rules in a layer ordered before the theme's (`@layer app, refract;`; [Your CSS](../adapters/css/your-css.md)).

<a id="rule-glossary-layer-list"></a>
**Layer list.** The one `@layer` statement at the top of every CSS file, naming every layer of the theme in order, in every
build, so a second Refract build on the page cannot reorder the cascade ([The layer list at the top](../adapters/css/your-css.md#the-layer-list-at-the-top)).

<a id="rule-glossary-pair"></a>
**Pair.** A token's two values for a two-value mode, in its order: `[light, dark]` for the `theme` mode ([Modes](../theme/modes.md)).

<a id="rule-glossary-pair-seed"></a>
**Pair seed.** A palette's seed written as a pair, `ladder: [light, dark]`: the palette is made again for dark from the second value ([Colors](../theme/colors.md#use-a-different-seed-in-dark)).

<a id="rule-glossary-palette"></a>
**Palette.** A colour with a ladder (`violet`), read by roles through `palette` ([Colors](../theme/colors.md)).

<a id="rule-glossary-part"></a>
**Part.** One element of a component, with one class; a component has one part or several ([Components](../theme/components.md)).

<a id="rule-glossary-prefix"></a>
**Prefix.** The start of every class, attribute and variable (`acme`), from the app's package name unless the config
sets `prefix` ([Config](../reference/config.md#rule-config-top)).

<a id="rule-glossary-profile"></a>
**Profile.** Refract's own extension of DTCG, written with `profile: true` on the `dtcg` instance, so an import gives back the same raw theme ([Export](../adapters/dtcg/export.md)).

<a id="rule-glossary-raw-theme"></a>
**Raw theme.** The theme as plain data, in TypeScript, JavaScript or JSON: what you write, before the build resolves it ([Anatomy of a theme](../theme/anatomy.md)).

<a id="rule-glossary-ref"></a>
**`ref()`.** A reference to a token by its path (`ref("colors.brand.700")`), typed from `theme.tokens.d.ts`. Any other
string in a theme is a literal ([Anatomy of a theme](../theme/anatomy.md)).

<a id="rule-glossary-retheme"></a>
**`retheme`.** The runtime helper in `@refract-theme/derivations`: new seeds in, the changed variables and everything
that follows from them out, with no compiler ([Helpers](../adapters/css/helpers.md#change-a-seed-at-run-time-retheme)).

<a id="rule-glossary-role"></a>
**Role.** A colour named for its use (`accent`, `surface`), usually shades of a palette ([Colors](../theme/colors.md)).

<a id="rule-glossary-scale"></a>
**Scale.** Named steps generated from a base: by a ratio (type sizes) or by multiples (spacing). Steps you write by hand
(`sm: 8`) need no scale ([Layout](../theme/layout.md), [Typography](../theme/typography.md)).

<a id="rule-glossary-scoped"></a>
**Scoped theme.** A child theme in the config with a `route` (`"island"` or `"mode"`): it prints its token values inside
the theme that builds it and changes nothing structural. A child with no `route` is a theme of its own
([Child themes](../theme/child-themes.md#what-a-scoped-child-may-change)).

<a id="rule-glossary-seed"></a>
**Seed.** A token whose value is a literal (a colour, a length, a number), or a scale's base or ratio. Everything else
follows from seeds ([Anatomy of a theme](../theme/anatomy.md)).

<a id="rule-glossary-shade"></a>
**Shade.** One entry of a ladder (`colors.brand.700`). A scale's entries are **steps** ([Colors](../theme/colors.md)).

<a id="rule-glossary-starter"></a>
**Starter.** `@refractkit/starter`, a theme you extend and move by its seeds; `init --starter` writes the theme that
extends it and five components to edit ([With the starter](first-hour.md#5-with-the-starter)).

<a id="rule-glossary-state"></a>
**State.** What a part looks like on `hover`, `active`, `focusVisible`, `disabled` and the others, in a fixed order ([States](../theme/states.md)).

<a id="rule-glossary-subsystem"></a>
**Subsystem.** How Refract handles one part of the design: colors, typography, layout, borders, effects and animation are the six. Each is a hook into the core that holds its tokens, the values it generates (a ladder, a scale), its mixins and its CSS variables, and all six work the same way. The Theme pages call the part you write for one a foundation ([What is Refract?](what-is-refract.md#rule-what-subsystems), [Anatomy of a theme](../theme/anatomy.md#foundations)).

<a id="rule-glossary-theme-model"></a>
**Theme model.** The theme after the build has checked it and resolved every value: what every adapter reads. The raw theme is what you write; the model is what the build makes of it ([What is Refract?](what-is-refract.md)).

<a id="rule-glossary-theme-package"></a>
**Theme package.** A theme built into a package other apps import by one name, with `package` or `link` in the config ([Ship the output as a package](../adapters/ship-a-package.md)).

<a id="rule-glossary-token"></a>
**Token.** A named value of the theme (`colors.brand`, `layout.spacing.md`), printed as a variable
(`--acme-color-brand`; [Anatomy of a theme](../theme/anatomy.md)).

<a id="rule-glossary-utility-word"></a>
**Utility word.** A word of `apply` that names a property and a token (`py-sm`, `bg-brand`), read against the theme ([the words](../reference/values.md#the-apply-words)).
