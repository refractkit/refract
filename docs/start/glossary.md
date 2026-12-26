# Glossary

The words the docs use, one spelling each.

<a id="rule-glossary-adapter"></a>
**Adapter.** A package that prints the built theme in one format: `@refractkit/css` (the default), `@refractkit/json`,
`@refractkit/dtcg`. An **adapter instance** is one entry of the config's `adapters`, with its options.

<a id="rule-glossary-alias"></a>
**Alias.** The import name of the output folder, `@refract-theme` (`@refract-theme/theme.css`,
`@refract-theme/components/button`), set in the app's tsconfig by `init` for Next.js and Vite ([Your framework](your-framework.md) has the rest).

<a id="rule-glossary-apply"></a>
**`apply`.** A string of utility words (`px-md bg-accent hover:bg-accent-hover`) on a component, read against the
theme's tokens; it builds the same rules as `css`. See [With the starter](first-hour.md#5-with-the-starter).

<a id="rule-glossary-axis"></a>
**Axis.** A component's own variation (`kind` on a button), set in markup by an attribute
(`data-acme-button-kind="soft"`). Its first value is the default.

<a id="rule-glossary-breakpoint"></a>
**Breakpoint.** A name for a minimum width (`md` is 768 px), declared under `breakpoints`. A part, a column or a stack changes
from that width up, written by the name.

<a id="rule-glossary-brand"></a>
**Brand.** A few values a part of the page takes over from the theme, written under `brands` and set by one attribute on
any element (`data-acme-brand="mist"`). It holds values and never a rule ([Brands](../theme/brands.md)).

<a id="rule-glossary-component"></a>
**Component.** An entry of `components`: one or more **parts**, each one element with one class
(`acme-button`). A component with one part writes its `css` on the component itself.

<a id="rule-glossary-config"></a>
**Config.** `refract.config.ts`, optional: build settings (prefix, adapters, themes). The theme file holds only the
theme.

<a id="rule-glossary-child-theme"></a>
**Child theme.** A theme file with `extends`: it states only what changes, and everything that follows from it is
recomputed.

<a id="rule-glossary-island"></a>
**Island.** A brand or a scoped child with `route: "island"`: it prints into a file of its own, `scopes/<name>.css`,
that you load only on the pages that use it ([Brands](../theme/brands.md#brands-that-take-their-own-file)).

<a id="rule-glossary-ladder"></a>
**Ladder.** The eleven shades of a colour, `50` to `950`, generated from its seed by `ladder`.

<a id="rule-glossary-live"></a>
**Live.** A seed marked `live: true`: what follows from it prints as an expression over its variable, so setting the
variable in CSS moves it with no build.

<a id="rule-glossary-mixin"></a>
**Mixin.** A named bundle of settings a component pulls in with `use`. In typography it is a text style (`typography.mixins.body`).

<a id="rule-glossary-mode"></a>
**Mode.** A theme-wide switch (`theme` light or dark, `density`) that swaps variables, set by an attribute
(`data-acme-theme="dark"`) or bound to the OS. A token's `modes` table gives its values per mode.

<a id="rule-glossary-mode-switch"></a>
**Mode switch.** The line `--acme-theme-dark: initial` (the active value) or `var(--_,)` (every other value) that the CSS prints for each
value of a mode, so one declaration can hold a value per mode; you never write them ([The mode switches](../adapters/css/your-css.md#the-mode-switches)).

<a id="rule-glossary-output"></a>
**Output.** The folder the build writes, `./refract/` by default: a build artifact, regenerated and, unless your team chooses otherwise, not committed (a team that commits it checks it with `refract build --check`).

<a id="rule-glossary-layer"></a>
**Layer.** The theme's CSS cascade layers (`@layer refract.…`). An app rule outside any layer beats them; put such
rules in a layer ordered before the theme's (`@layer app, refract;`).

<a id="rule-glossary-layer-list"></a>
**Layer list.** The one `@layer` statement at the top of every CSS file, naming every layer of the theme in order, in every
build, so a second Refract build on the page cannot reorder the cascade ([The layer list at the top](../adapters/css/your-css.md#the-layer-list-at-the-top)).

<a id="rule-glossary-pair"></a>
**Pair.** A token's two values for a two-value mode, in its order: `[light, dark]` for the `theme` mode.

<a id="rule-glossary-palette"></a>
**Palette.** A colour with a ladder (`violet`), read by roles through `palette`.

<a id="rule-glossary-prefix"></a>
**Prefix.** The start of every class, attribute and variable (`acme`), from the app's package name unless the config
sets `prefix`.

<a id="rule-glossary-ref"></a>
**`ref()`.** A reference to a token by its path (`ref("colors.brand.700")`), typed from `theme.tokens.d.ts`. Any other
string in a theme is a literal.

<a id="rule-glossary-retheme"></a>
**`retheme`.** The runtime helper in `@refract-theme/derivations`: new seeds in, the changed variables and everything
that follows from them out, with no compiler.

<a id="rule-glossary-role"></a>
**Role.** A colour named for its use (`accent`, `surface`), usually shades of a palette.

<a id="rule-glossary-scale"></a>
**Scale.** Named steps generated from a base: by a ratio (type sizes) or by multiples (spacing). Steps you write by hand
(`sm: 8`) need no scale.

<a id="rule-glossary-scoped"></a>
**Scoped theme.** A child theme in the config with a `route` (`"island"` or `"mode"`): it prints its token values inside
the theme that builds it and changes nothing structural. A child with no `route` is a theme of its own
([Child themes](../theme/child-themes.md#what-a-scoped-child-may-change)).

<a id="rule-glossary-seed"></a>
**Seed.** A token whose value is a literal (a colour, a length, a number), or a scale's base or ratio. Everything else
follows from seeds.

<a id="rule-glossary-shade"></a>
**Shade.** One entry of a ladder (`colors.brand.700`). A scale's entries are **steps**.

<a id="rule-glossary-starter"></a>
**Starter.** `@refractkit/starter`, a theme you extend and move by its seeds; `init --starter` writes the theme that
extends it and five components to edit.

<a id="rule-glossary-state"></a>
**State.** What a part looks like on `hover`, `active`, `focusVisible`, `disabled` and the others, in a fixed order.

<a id="rule-glossary-token"></a>
**Token.** A named value of the theme (`colors.brand`, `layout.spacing.md`), printed as a variable
(`--acme-color-brand`).
