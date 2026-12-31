# `refract migrate`
<!-- template: reference -->

Converts a 0.1 raw theme into a 0.2 one in one run and lists what it could not decide for you; this page has its flags, the files it writes, its exit codes, the report and what it rewrites. For the walkthrough of a real move see [Migrate from 0.1](../guides/migrate-from-0.1.md); for the other commands see the [CLI](cli.md).

```txt
refract migrate <file> [--axes <file>] [--draft-axes] [--parent <file>]
                       [--out <path>] [--format json|ts] [--force]
                       [--delta-e <n>] [--keep-tones] [--shades-follow-modes]
                       [--scan <glob>]... [--json]
```

A small 0.1 theme, `old.json`, and the run:

```json
{
  "colors": { "ink": "#111111", "brand": { "base": "#3b5bdb", "text": "#fff", "modes": [{ "mode": "dark", "base": "#91a7ff" }] } },
  "layout": { "spacing": { "base": 16, "variants": { "sm": 8, "md": 16 } } },
  "components": { "recipes": { "dropdownMenu": { "item": { "css": { "display": "block" } } } } }
}
```

```sh
npx refract migrate old.json
```

```txt
wrote theme.json (523 bytes) and migrate-report.md from old.json
0 decisions to make · 1 guesses to review · 0 colour changes · 1 renames · 0 call sites · 2 done · mechanical: 6 rewrites
0 errors
```

`theme.json` is the 0.2 theme (a mode block is the token's `modes` table, `variants` are plain keys beside the base, a component with one recipe is one part); `migrate-report.md` has the guess, the rename and the two "done" lines the count line adds up.

## Find it by task

| You want to | Use | Entry |
| --- | --- | --- |
| convert a 0.1 theme | `refract migrate <file>` | [Run it](#rule-migrate-once) |
| write TypeScript instead of JSON | `--format ts` or `--out theme.ts` | [Flags](#rule-migrate-flags) |
| overwrite an earlier run | `--force` | [Files it writes](#rule-migrate-files) |
| decide which 0.1 variants form an axis | `--draft-axes`, then `--axes` | [The axis map](#rule-migrate-axis-map) |
| see every colour that moved | the report's colour table, `--delta-e` | [Colour changes](#rule-migrate-colour) |
| find the markup to update | `--scan <glob>` | [Call sites](#rule-migrate-no-calls) |
| tell whether a run is clean | the exit code | [Exit codes](#rule-migrate-exit) |
| read what the report lists | `migrate-report.md` | [The report](#rule-migrate-report) |
| move a theme written for 0.1's DTCG profile | `refract migrate <dtcg file>` | [A version 1 DTCG file](#rule-migrate-v1) |

## Run it

<a id="rule-migrate-once"></a>
`refract migrate <file>` converts a 0.1 raw theme (TS or JSON) once into a 0.2 raw theme. It is a data transform, not a
codemod: it writes a fresh file in the 0.2 shape and does not keep your syntax. It comes from `@refractkit/migrate`;
without it, core says which package to install. [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md) in the repository walks through a real move, and [Migrate from 0.1](../guides/migrate-from-0.1.md) lists what changed in the packages.

<a id="rule-migrate-flags"></a>
### Flags

| Flag | What it does |
| --- | --- |
| `<file>` | the 0.1 raw theme: `.json`, or `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs`; a 0.1 build config; or a 0.1 DTCG file written with profile version 1 |
| `--axes <file>` | the [axis map](#rule-migrate-axis-map); without it a map is drafted and each guess is listed in the report |
| `--draft-axes` | write the drafted axis map to `axes.json` (or `--out`) instead of migrating |
| `--delta-e <n>` | the colour-change threshold of the report, a plain decimal (default 2.0) |
| `--out <path>` | the file to write; its extension (`.json` or `.ts`) is the format. Default `theme.json` |
| `--format json\|ts` | the format; it must agree with `--out`'s extension |
| `--force` | replace an existing output or report |
| `--json` | one envelope on stdout, `result` holding `{ out, report, config?, items }` |

The other flags need no more than their line:

| Flag | What it does |
| --- | --- |
| `--parent <file>` | for a theme written as `extendTheme(parent, …)`: the migrated parent theme, which `extends` names and whose axes the child's variants are read against |
| `--keep-tones` | write every 0.1 named tone (`light`, `lighter`, `dark`, `darker`), not only the ones the theme reads |
| `--shades-follow-modes` | 0.1's generated shades followed a mode's seed (its `shadesFollowModes` option) |
| `--scan <glob>` | read the app's files for the call sites of 0.1's output and its utility classes in markup; repeatable. No file is edited |

### Files it writes

<a id="rule-migrate-files"></a>
It writes the theme (`theme.json`, or `theme.ts` with `--format ts`) and `migrate-report.md` beside it, then checks the
written theme the way [`refract check`](cli.md#rule-check) does. An existing output or report needs `--force`, and the
output is never the input. Both files are written even when the check has errors. `--draft-axes` writes `axes.json` and
migrates nothing; a version 1 DTCG file with a modifier marked `as: "themes"` writes one child theme per non-default
context, `theme.<context>.json`. Other files appear only with a flag or an input:

| File | When |
| --- | --- |
| `axes-guesses.md` | `--draft-axes`: each guess of the drafted map |
| `migrate-classes.json` | `--scan`: every class found, with its 0.2 name or `null` |
| `refract.config.ts` | the input is a 0.1 build config (`theme.config.ts` with `raw` and `targets`) |

### Exit codes

<a id="rule-migrate-exit"></a>
Exit 0: the written theme checks clean. Exit 1: it has check errors; both files are still written, and each error is a
`check` item of the report. Exit 2: usage.

Exit 70 is an internal error, which is a bug to report.

## What it converts

### What it rewrites without asking

<a id="rule-migrate-mechanical"></a>
These rewrites need no decision; the report's "Mechanical rewrites" table counts them.

| In 0.1 | In 0.2 |
| --- | --- |
| subsystem `recipes` | `<foundation>.mixins` |
| slot keys | `css`, with `ref()` for references |
| a component's variants | axes, by the axis map |
| a token's `variants` | plain keys beside `base` |
| `variantOf` | `use` |
| `responsive` | `when` entries with `at` |
| mode blocks | a token's `modes` table |
| relative references | full paths |
| alpha 0 to 100 | 0 to 1 |
| `[r, g, b]` tuples | hex |
| a palette's numeric `steps` | `ladder: { curve: "linear", labels }` ([`curve`](values.md#values-colors-ladder-curve)) |
| a named tone the theme reads (`light`, `lighter`, `dark`, `darker`) | a `ref` with a `shift`; the unread ones are listed under "Dropped" (`--keep-tones` writes them all) |

Before anything is compared, what every value of an axis sets alike moves into the base (hoisting).

### The axis map

<a id="rule-migrate-axis-map"></a>
The axis map decides what is not mechanical. `axes.json` is keyed by the 0.1 component name, and each component holds
only fixed keys, so no axis name can clash with one: `axes` (which 0.1 variants form which axis and its values), `root`
(the 0.1 recipe that becomes the root), `rootAxis` (for a component with no root recipe, the axis its look alternatives
form), `modifiers` (recipes that join another part's element, each `{ part, axis?, value? }`: modifiers that name the same `axis` are the values of one axis, one value is an on/off axis, and `value` defaults to the recipe name after `<part>-<axis>-`), `defaults` (the name of
the value the 0.1 base class stood for), `rename` (a 0.1 variant's new value name), `fromModes` (registry modes used only
by this component, which become its axes) and `instances` (the 0.1 parts that are a parent's layer on a nested
component's root, each with the child it sits on). In `axes`, one value name may come from several recipes of the same `rootAxis`: they are one axis value, each pair keeps
its own entry conditioned on its alternative, and entries equal across every alternative merge into one (a property an
alternative's own base also sets stays conditioned, so the value still wins). A bare name already covers every alternative
that declares it (`"size": ["md", "lg"]`); write the pairs (`"full.md", "empty.md"`) only when another part declares the
same name. The same name twice from one recipe, or from parts that are not root alternatives, stays an error.

```json
{
  "button": { "axes": { "size": ["sm", "lg"] }, "root": "root", "defaults": { "size": "md" } },
  "chip": { "rename": { "base": "plain" }, "defaults": { "variant": "standard" } },
  "star": {
    "rootAxis": { "fill": ["full", "empty"] },
    "axes": { "size": ["md", "lg"] },
    "defaults": { "fill": "full", "size": "sm" }
  }
}
```

### Draft the axis map

<a id="rule-migrate-draft"></a>
Without `--axes`, `migrate` applies the drafted map and lists each guess in the report. `--draft-axes` writes that map
instead of migrating, as a preview to edit: writing the map becomes reviewing it. The draft reads sibling recipes named
`<part>-<axis>-<value>` (`label-type-nav`, `root-position-first`) as the values of one axis per `<axis>`, with a default when
there are two or more (root alternatives that declare the same variants are drafted as one axis; a name another part declares too is written for every alternative's pair); an axis named like a reserved word (`style`, `unlayered`, `css`) is drafted with `-variant` added (`style-variant`, `unlayered-variant`).

A component or part named like a name the SCSS or styled-components output spells itself (`mode`, `state`, `typography`, `global-style`, a part `up` of `media`) is renamed in the written theme, a component `<name>-ui` and a part `<name>-part` (`-ui2`, `-part2` when taken, compared in kebab form). The report has one line for each rename, the `part:` and `instance:` references and an axis's `part` follow, and a string elsewhere in the theme that still names the old component is listed under the line. Markup and call sites that spell the old class are not rewritten. A name alone is not
enough: the recipe must be a delta of the root (one that sets no typography or display), or set a proper subset of its
part's properties, or share its axis and value with a recipe that does; a recipe that has children of its own stays a
part, and each guess says which evidence it used. Rule 4 does not draft a modifier when both the part and the recipe
set a typography (two text parts). Neither drafts `instances`; the theme
alone cannot tell such a layer from a part.

### Adapter instances not built yet

<a id="rule-migrate-adapters"></a>
An adapter instance that is not built yet (a baked-values instance from 0.1's `inline` targets) is written commented out
in `refract.config.ts` and listed in the report, so a ported theme builds with exit 0 and warnings. 0.1 `scss` and
`styled-components` targets are written live; "Next steps" names `@refractkit/scss` and `sass`, or
`@refractkit/styled-components`, when the project has not installed them.

### A project on 0.1's SCSS

<a id="rule-migrate-scss"></a>
0.1's SCSS gave an app `$` variables, classes and files. It had no maps, mixins, functions or media helpers, so an
app's own maps and mixins change only in the variables they read. With `--scan` (name the stylesheets:
`--scan "src/**/*.scss"`), each place gets the line that replaces it; a run that scanned nothing prints that command.
The folder below is the config's `out` with the instance's own, and `dt` is the prefix, the namespace `refract init`
prints; the project root is on Sass's load paths. A target whose folder is `scss` directly under the config's `out`
takes no `out` of its own: the adapter makes that folder itself. Lines for a `.sass` file have no `;`.

| In 0.1 | In 0.2 |
| --- | --- |
| `@use` of the variables file | `@use "refract/scss/api" as dt;` (prints nothing) |
| `@use` of the rules file, or of the single `theme.scss` | `@use "refract/scss/theme";` once, in the root stylesheet, and the `api` line where variables are read |
| `$dt-colors-brand`, directly in a CSS declaration's value | `dt.$color-brand`: no prefix, and the namespace 0.2 gives the token |
| `$dt-colors-brand` anywhere else | `dt.value("color-brand")`: the value at the defaults, a literal as 0.1's variable was |
| `@extend` of a component's class | `@include dt.button;`, with the axis as an argument where 0.1's recipe became an axis value |
| `@extend` of a typography class the theme lists as a mixin class | `@include dt.typography("text.label");` |
| `@media (min-width: 768px)` written by hand at a breakpoint | `@include dt.media-up(md)` |

`dt.$x` is `var(…)`, so it is proposed only where the browser reads it: a plain declaration's value, also inside
`calc()` with no division, `clamp()`, `var()` and other CSS functions, and as `#{$x}` there with no operator next to it. A
value given to another `$variable` or a map, `!default`, an argument of `@include`, `+name(` or a Sass or app
function (`min()` and `max()` too), a declaration in `:export`, `@font-face`, `@property` or `@page`, a comparison, an operator, a `@media` query, a selector, a value that goes on over the next line, and anything
`migrate` cannot classify take `dt.value("…")`. `value()` does not follow modes; use `dt.$x` where the value should.
A `value()` in rem does not add to px in Sass, which stops the build, and never equals a px value (`==`), which does not. Comments and quoted strings hold no usage. A
variable the app sets (`$dt-colors-brand: red`, `with (…)`) gets no line: 0.2's module is not set from Sass. With an
empty 0.1 prefix, a variable the app declares is left alone.

A media query is matched only when it is one `min-width` or `max-width` in px at a theme breakpoint, or such a pair
(`media-between`). With `screen and`, a second condition or an `em` width, nothing is proposed.

The mixin of an `@extend` writes the whole part on your selector, inside the theme's layers, so your unlayered CSS
wins over it; `$unlayered: true` keeps it out of the layers. A file that reads the variables through a partial of your
own is told which `@use` to add.

The report also lists the lines of a partial, `_old-names.scss`, that defines each old name found as its literal value,
for a move in two steps: save it in the project root. A prefixed `@forward "refract/scss/api" as dt-*;` does not do
that: it makes `$dt-color-brand`, not `$dt-colors-brand`, on Sass 1.50 and 2.

No line is proposed for an `@extend` of a colour, layout, border, effect or animation recipe class (0.2 has no Sass
mixin for them), and a variable the written theme does not print (a tone nothing reads) has no 0.2 name. A theme written
with check errors has no names yet: fix them and run again. Where the 0.2 module lands in the folder 0.1 wrote to,
delete 0.1's files there first.

### A project on 0.1's styled-components

<a id="rule-migrate-styled"></a>
The `styled-components` instance is written live, with `js: false` where 0.1 wrote TypeScript. "Next steps" raises
`styled-components` to 6.4.0 when the project's range allows less, gives the alias, and says what to mount:

- only styled-components: render `<GlobalStyle />` once at the root. It holds the tokens, so it is needed also where
  0.1 needed none;
- `css` listed too: import `theme.css` once and render no `<GlobalStyle />`.

The report lists this table with your theme's names, and with `--scan` (`--scan "src/**/*.{js,jsx,ts,tsx}"`) each place
gets the line that replaces it; the table then keeps only what no place covers. The helpers are described in [the reference](../adapters/styled-components/reference.md), the
setup in [the start page](../adapters/styled-components/start.md).

| In 0.1 | In 0.2 |
| --- | --- |
| the imports of the theme, recipes, global, media, scheme and color-math files | one import from `@refract-theme/styled` |
| `theme.colors.brandText` in a template | `${vars.colors.brand.text}`: it follows modes |
| `theme.colors.brandText` elsewhere | `theme.colors.brand.text`: the value at the defaults, a string |
| `props.theme` | `<ThemeProvider theme={providerTheme}>` and `import type {} from "@refract-theme/styled/default-theme"` |
| a component recipe (`componentsButtonsPrimary`, `recipes.components.buttons.primary`) | `${buttonsStyles.root({ kind: "primary" })}`, or `${buttonsStyles.primary()}` where each recipe is a part of its own; `<Buttons kind="primary">` where the `styled()` holds nothing else |
| a typography recipe | `${mixins.typography("text.label")}` |
| `media.md.min`, `media.min("md")`, `theme.media.md.min` | `media.up("md")` |
| `max("md")` | `media.down(<the next breakpoint>)`; at the last breakpoint `css`, as 0.1 printed no query |
| `exact("md")`, `between("md", "lg")` | `media.only("md")`, `media.between("md", "lg")` |
| `scheme.dark`, `scheme.light` | `mode.theme.dark`, `mode.theme.light` |
| `alpha(colour, 50)` | `alpha(colour, 0.5)` |
| `lighten(colour, 10)`, `darken(colour, 10)` | `mix(colour, "white", "90%")`, with `"black"` to darken; the share is worked out from the colour's default |
| `classNames.components.<group>.<variant>` | the part's class, as a string |
| `styled.d.ts`, a `DefaultTheme` augmentation | the `default-theme` import |

`lighten` and `darken` do not give the same colour: 0.1 moved the lightness and kept the chroma, and `mix()` blends
towards white or black in oklch, so compare the result.

No line exists for `theme.modes.…`, a media query with an orientation, `setL`, `rotateHue`, `complement`, `adjust` and
the colour converters, a recipe of colours, layout, borders, effects or animation, a token name made at run time, names
taken apart from `theme`, and a token the written theme does not print. Those places are listed and say so, and so is
each later read of a name taken apart.

A file of yours that re-exports 0.1's names (a barrel) is followed: the files that import from it are told to import
those names from the styled module, and the barrel is told to delete the re-exports. A value the barrel makes from the
theme is listed, not converted. With more than one styled-components instance, a file is told the module of the one
whose 0.1 folder it imported from. Delete the files 0.1 wrote (the report names them): `tsc` fails while they are there.

0.2's styles are in cascade layers, so your app's own unlayered rules win over them, where 0.1's recipe sat in your
component's class.

The files are read as text: a usage reached through a name of your own (the theme handed to a function, then read there)
is not found, so type-check after the move, and in a JavaScript project open each file listed.

## The report

<a id="rule-migrate-report"></a>
`migrate-report.md` lists, with source paths, what needs a decision. It opens with a count line (`6 decisions to make ·
12 guesses to review · 0 colour changes …`), then these sections, each present only when it has items: "Decisions to
make", "Guesses to review (drafted axis map)", "Colour changes (ΔE > n)", "Done, nothing to do", "Renames", "Call sites
to update by hand", "Not built yet", "Dropped", "Mechanical rewrites", "Next steps" and "What was converted".

```txt
- [ ] changed-winner: components (old.json:17) — hover no longer paints a disabled part: 0.2 prints it as :hover:not(:disabled, …)
- [ ] axis-guess: components.chip.parts.root (old.json:45) — rule 7 (rename): the variant "base" -> plain. Fix: run refract migrate <file> --draft-axes, edit axes.json (chip.rename), …
```

### Items

<a id="rule-migrate-items"></a>
Each item is a checkbox with a kind, the 0.2 path, the 0.1 file and line, what happened and its fix. The kinds are
`overlap`, `changed-winner`, `two-parts`, `two-ancestors`, `ambiguous-ref`, `moded-no-base`, `no-curve`, `axis-guess`,
`rename`, `utility`, `call-site`, `adapter`, `scoped-rules`, `check`, `unmigrated`, `dropped`, `colour-unmeasured`,
`harmony-ladder`, `config` and `done`.

### Colour changes

<a id="rule-migrate-colour"></a>
The colour table lists each token whose colour changed by more than `--delta-e` (ΔE in OKLab times 100, 8-bit against
8-bit, so the floor near black does not flag), with a column that says where to pin the 0.1 colour. 0.2 maps a seed and
then each derived result once, where 0.1 mapped between steps, so a chain over a mapped value is listed. Authored text
colours stay literals: `migrate` never rewrites one to `contrast`.

### Call sites

<a id="rule-migrate-no-calls"></a>
Markup call sites (`getClass`, `theme.classes`) are not rewritten and there is no compatibility helper: 0.2 has no
variant classes for them to return. The report lists each with the [manifest helper](../adapters/css/helpers.md) it becomes.

### A version 1 DTCG file

<a id="rule-migrate-v1"></a>
`migrate` also upgrades a profile version 1 DTCG file: it reads it back to the 0.1 theme it was written from and migrates
that. A modifier marked `as: "themes"` becomes one child theme per non-default context that `extends` the base; an
author who wants a runtime switch makes it a `brand` mode by hand.

## Next steps

- [Migrate from 0.1](../guides/migrate-from-0.1.md): What changed in the packages and the one-line run; MIGRATING.md in the repository walks through a real move.
- [CLI](cli.md): The other commands and the `--json` envelope `migrate --json` prints.
- [Anatomy of a theme](../theme/anatomy.md): The 0.2 shape the converted theme is in.
