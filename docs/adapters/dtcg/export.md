# DTCG export
<!-- template: guide -->

The DTCG adapter writes your tokens as a DTCG 2025.10 file set for a design tool.

Your design tool reads the same names and values as your code. It is stable: the file names, the values and the profile's shape (version 2) stay as this page describes them through 0.2.x. Reading a design tool's file back is [Import](import.md).

<a id="rule-dtcg-roundtrip"></a>
The goal is a round trip: a theme exported by the adapter imports back to the raw theme it was written from, so a design
tool sees its names, descriptions and source ids and the theme loses none of them.

## Quick start

The examples are for an app named `acme-web` (prefix `acme`) with a theme of a brand ladder, a text colour, a `surface` of `["#ffffff", "#0e1117"]`, a 16 px font, a spacing of 4 and one `button` component with a `kind` axis.

<a id="rule-dtcg-adapter"></a>
Install the adapter (`npm install -D @refractkit/dtcg`), add `"dtcg"` to the config's `adapters` and `refract build` writes the DTCG output into `./refract/dtcg/`, beside the
other outputs. `refract export dtcg` builds the DTCG instances alone, as `refract build --only <them>`: it is the same
adapter, not a second path. It also removes the files those instances wrote before and no longer write, and leaves every other file.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "dtcg"],
} satisfies RefractConfig;
```

<a id="rule-dtcg-prints"></a>
The `dtcg` export ([adapter names](../../reference/values.md#values-adapters-use)) is a folder, `refract/dtcg/`: a base token file, one file for each mode value that changes a token, and a resolver that ties them together ([the files](#rule-dtcg-files)). It writes no CSS and no helpers; a build with only this adapter still writes `manifest.json` and `diagnostics.json` ([What every build writes](../every-build.md)). The import goes the other way, from a design tool's file to a raw theme, and is its own command ([Import](import.md)).

<a id="rule-dtcg-files"></a>
The files of that theme are the resolver and the token files it points at, in the instance's folder:

<!-- diagram: dtcg-files -->

The same list, as the build prints it:

```txt
refract/dtcg/base.tokens.json
refract/dtcg/theme.dark.tokens.json
refract/dtcg/theme.resolver.json
```

<a id="rule-dtcg-out"></a>
`out` and `name` move the folder ([the trees](../configure-adapters.md#rule-adapters-where)).

## Choose the packages

<a id="rule-dtcg-packages"></a>
DTCG lives in two packages and none of it in core: the adapter `@refractkit/dtcg` writes it and the importer
`@refractkit/dtcg-import` reads it. `@refractkit/migrate` is a third package, for 0.1 themes ([`refract migrate`](../../reference/migrate.md)). Install the ones you need;
no theme needs any of them to build.

## Export a theme

<a id="rule-dtcg-export-flags"></a>
`refract export dtcg` takes `--json`, `--strict` and `--check`, with the meaning they have on
[`build`](../../reference/cli.md#rule-build-json). It takes no `--only` and no `--watch`, because the command names the instances
itself. A config with no DTCG instance is a usage error (exit 2) that shows the line to add.

### Read the resolver

<a id="rule-dtcg-resolver"></a>
`theme.resolver.json` is a DTCG 2025.10 resolver document. `base.tokens.json` is its base set: every token at its default values.
There is one more file for each registry mode value that changes a token, named `<mode>.<value>.tokens.json`
(`theme.dark.tokens.json`, `tone.danger.tokens.json`), holding only the tokens that value changes. The endings are the ones DTCG recommends.
Up to 0.2.9 the files were `resolver.json`, `tokens.json` and `<mode>.<value>.json`; [import](import.md#rule-import-file-names) still reads them, and `build` or `export dtcg` over an old output folder removes them.

<a id="rule-dtcg-root-alias"></a>
A validator built on the published JSON Schema refuses aliases that end in `.$root`; the standard allows them, the schema's pattern does not.

<a id="rule-dtcg-modifiers"></a>
Each registry mode (a theme-wide switch such as `theme`, declared in the theme's registry) is a resolver modifier, in registry order after the base set. Its values are the contexts, its
`default` is the modifier's `default`, and `$extensions` names the mode, its `contexts` (so import notices a context another tool added or renamed) and its OS binding (`theme` is bound to
`prefers-color-scheme`) when the profile is on. The profile (below) is Refract's own `$extensions` key, where everything DTCG cannot say is kept; it is off by default. The resolver of that theme, with `profile: true` and the root's profile left out:

```json
{
  "version": "2025.10",
  "sets": { "base": { "sources": [{ "$ref": "base.tokens.json" }] } },
  "modifiers": {
    "theme": {
      "default": "light",
      "contexts": { "light": [], "dark": [{ "$ref": "theme.dark.tokens.json" }] },
      "$extensions": { "com.refractkit.profile": { "mode": "theme", "contexts": ["light", "dark"], "binding": "prefers-color-scheme" } }
    }
  },
  "resolutionOrder": [{ "$ref": "#/sets/base" }, { "$ref": "#/modifiers/theme" }]
}
```

### Keep the files plain

<a id="rule-dtcg-plain"></a>
By default the files are plain DTCG 2025.10: no `com.refractkit.profile` key on any token, group or the resolver. What the
theme wrote in `$extensions` on a token or a group stays, and so does a Figma id (`com.refractkit.figma`). A group holds the
`$type` its tokens all share and they leave theirs out (DTCG's group type inheritance), and a colour with an `alpha` of 1
leaves it out (DTCG's default). The size is near 0.1's standard export. `{ use: "dtcg", profile: true }` adds the profile
(below); the profile is set in the config (`adapters: [{ use: "dtcg", profile: true }]`), also for `refract export dtcg`,
which builds the project's dtcg instance.

### Check what a token exports as

<a id="rule-dtcg-real-values"></a>
Every token has a real `$value`. A generated step, a derived colour and a precomputed value export as plain values:
lengths as dimensions, colours as DTCG 2025.10 colour objects (`colorSpace`, `components`, `alpha`, `hex`), mapped into
sRGB the way every value output prints them (without `alpha` when it is 1). A tool that reads no Refract sees a complete theme. A token that is a plain
reference stays an alias (`{colors.brand.600}`). `theme.dark.tokens.json` holds, for that theme:

```json
{
  "colors": {
    "$type": "color",
    "surface": {
      "$value": { "colorSpace": "srgb", "components": [0.0549, 0.0667, 0.0902], "hex": "#0e1117" }
    }
  }
}
```

With `profile: true` a plain token like this one carries no profile at all: its `source` is its own path and import reads its `$value`.

<a id="rule-dtcg-kinds"></a>
Each kind maps to a DTCG `$type`. A kind with none (`string`, `animation`, `keyframes`, `ratio`, `textTransform`, `integer`) and a value DTCG cannot state (a
`%` or `em` dimension, a keyword colour) is left out the same way, with a note that says which.

| Refract kind | DTCG `$type` |
| --- | --- |
| `color` | `color` |
| `length` | `dimension` (`px` and `rem`) |
| `number`, `opacity`, `lineHeight` | `number` |
| `fontFamily`, `fontWeight` | `fontFamily`, `fontWeight` |
| `time` | `duration` (`ms`) |
| `easing` | `cubicBezier` |
| `shadow`, `strokeStyle`, `transition`, `gradient` | the type of the same name |

<a id="rule-dtcg-composites"></a>
A foundation mixin (a named bundle of declarations in a foundation, such as `typography.mixins.body`) that is exactly a `typography` or `border` composite also exports as that composite token at the
mixin's path, so a DTCG tool sees the text style. The profile marks it, so import does not create it twice.

<a id="rule-dtcg-left-out"></a>
A token the build cannot compute is left out of the token files whole, together with every token that reads it: a value
over `{ external }` or `{ var }` in any cell (base, a mode, a combination). Exporting the rest would show a reader the
base in the wrong mode. It is written in the root profile only, and each one is listed in a `dtcg.left-out` note. A live
seed's tree has values and exports them. A `live` scale's steps are written as dimensions, in the slot's unit (px, or rem in a rem slot),
the value the CSS resolves to (a step written over one, with `round()` or `multiply()`, too); with `profile: true` the group's `raw` entry keeps `live: true`.

### Read the adapter's messages

<a id="rule-dtcg-messages"></a>
The adapter's messages are notes with the code `dtcg.<code>`, which the config's [`messages`](../../reference/config.md#change-a-messages-level) can switch off or raise. They are explained on [Messages](../../reference/messages.md): [`dtcg.left-out`](../../reference/messages.md#dtcg.left-out) and [`dtcg.left-out-count`](../../reference/messages.md#dtcg.left-out-count) (a token left out of the token files, with the reason), [`dtcg.combination`](../../reference/messages.md#dtcg.combination) (a token two modes change together), [`dtcg.field-dropped`](../../reference/messages.md#dtcg.field-dropped) (a plain file leaves out a field DTCG's type cannot carry: a gradient's type, angle, shape or position, or a transition's `property`, which `profile: true` writes), [`dtcg.partial-alias`](../../reference/messages.md#dtcg.partial-alias) (a partial export keeps an alias to a token the files do not hold), [`dtcg.near-composite`](../../reference/messages.md#dtcg.near-composite) (a mixin that sets part of a typography or border composite) and the three `dtcg.partial-…` codes of [`partial`](#rule-dtcg-partial): [`dtcg.partial-no-parent`](../../reference/messages.md#dtcg.partial-no-parent) (a theme that extends nothing, so every token is written), [`dtcg.partial-registry`](../../reference/messages.md#dtcg.partial-registry) (the child changes the registry, so every token is written) and [`dtcg.partial-removed`](../../reference/messages.md#dtcg.partial-removed) (the child removes tokens, which a token file cannot say; read them from the profile's `own`). The converters `@refractkit/dtcg` writes with are internal until the freeze ([the contract](../custom/contract.md#rule-package-exports)).

## Export modes and brands

<a id="rule-dtcg-single-mode"></a>
A token's single-mode values go in that modifier's contexts: `colors.surface` with `["#ffffff", "#0e1117"]` writes
`#ffffff` in `base.tokens.json` and `#0e1117` in `theme.dark.tokens.json`.

### Export a brand

<a id="rule-dtcg-brand"></a>
Brands that switch like a mode (a `route: "mode"` child) are the contexts of one more modifier, `brand`, after the
registry's, so a DTCG reader switches brands as it switches modes. An island (a part of the page that has its own token
values and its own stylesheet, a `route: "island"` child) exports as a set of its own, not as a context. A scoped child is a `themes` entry with
either route. The files carry the names: a mode-routed brand `ocean` writes `brand.ocean.tokens.json` and is the context `ocean` of the `brand` modifier in `theme.resolver.json` (with the default context `default`), and an island `ocean` writes `island.ocean.tokens.json`, which `theme.resolver.json` lists as the set `island.ocean`, next to `base`. The island set is not in `resolutionOrder`: a reader loads it when it wants that island, on top of the base. The island file holds the island's whole token set, not only the tokens it changes. The profile records each child's route and `selector`, so import restores the `themes` entries. ([Values](../../reference/values.md#values-themes-route)) ([Values](../../reference/values.md#values-brands-route))

## Export a child theme

<a id="rule-dtcg-child"></a>
A child theme (`extends`) exports merged, so any tool reads it whole. The profile records `extends` (the parent's path,
or a package such as `"@diffract/theme/raw"`) and the child's own layer verbatim in `own`: what the child wrote before
the merge, with its `null`s, `remove: true` entries and `$replace` and `$new` markers. Each token also says
`from: "parent"` or `from: "child"`, for a reader that does not read `own`. A scoped `themes` child rides in its
parent's export the same way, with its stub (`route`, `selector`, `extends`) and its `own` layer.

### Write only what the child sets

<a id="rule-dtcg-partial"></a>
`partial: true` on the instance writes only the child's own tokens and the tokens derived from them, for a tool that
reads the child on top of the parent's export. On a theme that extends nothing it writes everything and says so.
An alias to a token the child did not write stays an alias (`{colors.brand}`): it resolves on the parent's export, not in the
partial files alone, and one `dtcg.partial-alias` note lists them.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "dtcg", partial: true }],
} satisfies RefractConfig;
```

## For Figma

<a id="rule-dtcg-figma"></a>
Figma's variables import takes part of DTCG: one file per mode, and a variable only for a token every file of the import has, with the same type. `{ use: "dtcg", for: "figma" }` ([`adapters.for`](../../reference/values.md#values-adapters-for)) writes files in that form; keep `"dtcg"` in `adapters` too if you also want the plain export. `refract export dtcg` builds both. Tried in Figma on 2 January 2027, with the files of a theme in light and dark and three sizes: every variable, mode and alias arrived with its value, and [came back](import.md#from-figma).

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "dtcg", for: "figma" }],
} satisfies RefractConfig;
```

<a id="rule-dtcg-figma-files"></a>
The files go into `refract/figma/` (the instance's `name` or `out` moves them). A collection is a folder and a mode is a file, `<collection>/<value>.tokens.json`. For a theme with the modes `theme` and `size`:

```txt
refract/figma/theme/light.tokens.json
refract/figma/theme/dark.tokens.json
refract/figma/size/sm.tokens.json
refract/figma/size/md.tokens.json
refract/figma/size/lg.tokens.json
```

- The first mode of the registry that changes a token (usually `theme`) makes the main collection. Each of its files holds every token that no other collection holds, at that mode value, with the other modes at their defaults.
- Every other mode that changes tokens makes a collection of the tokens it alone changes. A Figma variable has the modes of one collection, so a token that two modes change is in the main collection if one of them is its mode, else in the first of them; the other mode is not shown, and a [`dtcg.figma-two-modes`](../../reference/messages.md#dtcg.figma-two-modes) note names the token. Brands are a mode like the others.
- A theme with no mode that changes a token writes `tokens/default.tokens.json`.
- There is no resolver and no profile (`profile: true` or `partial: true` beside `for: "figma"` is a config error): keep a second dtcg instance for the round trip.

<a id="rule-dtcg-figma-values"></a>
A colour is an sRGB colour object. A length is in `px` (a `rem` by the theme's [`rootSize`](../../reference/values.md)), a time in `s`, a font list becomes its first name that is no generic family (the first if all are), and a font weight, an opacity and a line height are numbers. A string token is a string and a whole number a number. An alias stays when the token it reads is in the same file with the same type; else the value is written. Figma reads a number bound to a line height as pixels, so a line height ratio such as `1.5` is not one to bind.

### Import them in Figma

<a id="rule-dtcg-figma-import"></a>
For each folder:

1. Open the Variables view.
2. Create a collection, and drop all the files of the folder on the view together. Each file becomes a mode, named after the file (`light`, `dark`).

To update a mode you already have, Figma's help page says to right-click it and choose **Import mode** (not tried here). A variable is named after the token's path, with `/` between the groups: `colors/accent/hover`. A token that also has tokens under it is the `$root` of its group in the file, and the variable `colors/accent` in Figma.

### What is not in the files

<a id="rule-dtcg-figma-left-out"></a>
Each of these is said once in a note; none is skipped without one.

- Tokens Figma has no variable for: shadows, easings, transitions, gradients, stroke styles, text and border styles, a length in `em` or `%`, a value read from outside the build, and animation and keyframes tokens ([`dtcg.figma-left-out`](../../reference/messages.md#dtcg.figma-left-out)).
- The values per width of a responsive or fluid token ([`dtcg.figma-width`](../../reference/messages.md#dtcg.figma-width)).
- The fallback fonts of a font list ([`dtcg.figma-font`](../../reference/messages.md#dtcg.figma-font)).
- An alias to a token in another file ([`dtcg.figma-alias`](../../reference/messages.md#dtcg.figma-alias)).
- Islands ([`dtcg.figma-islands`](../../reference/messages.md#dtcg.figma-islands)).

## Options

<a id="rule-dtcg-options"></a>
The DTCG adapter takes the keys every adapter takes ([config reference](../../reference/config.md#keys-of-every-adapter)) and three of its own. `minify` and `banner` change nothing here: the files are always written indented, and JSON has no comments. They are explained under [For Figma](#rule-dtcg-figma), [The profile](#the-profile) and [partial](#rule-dtcg-partial).

<!-- config-docs: adapter:dtcg -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `for` | `"figma"` | plain DTCG 2025.10 | `figma` prints the files Figma's variables import takes, into ./figma/: one complete file per mode, lengths in px, times in s, one font name. |
| `partial` | `boolean` | `false` (the merged theme) | For a child theme (extends), write only the tokens the child set, for a tool that reads them on top of the parent's export. |
| `profile` | `boolean` | `false` (plain DTCG 2025.10) | Add Refract's profile (`com.refractkit.profile`) to the files, so an import gives back the same raw theme (generators, derivations, combinations, the registry, the owners). |
<!-- /config-docs -->

## The profile

<a id="rule-profile-key"></a>
Off by default (see [plain by default](#rule-dtcg-plain)); `profile: true` on the dtcg instance turns it on. Everything DTCG cannot say rides in Refract's profile: the `$extensions` key `com.refractkit.profile`, `version: 2`, on
tokens and, for the root of the theme, on the base set of `theme.resolver.json` (`sets.base.$extensions`: DTCG allows `$extensions` on a set, not at a resolver's root; up to 0.2.9 it was at the root, and import still reads it there). The profile is the raw theme's own shape, written verbatim, so there is no
second grammar to learn. 0.1's key (`com.theme-registry.refract.profile`, version 1) is read by `migrate` only; the
importer refuses a file that carries it and points to `migrate`, and nothing writes it.

<a id="rule-profile-token"></a>
On a token the profile holds `source` (the raw path, left out when it is the token's own path), `name` (the producer's original name, when it differs) and `ids`
(the producer's ids, `{ figma: "VariableID:12:34" }`). Names, `$description` and ids travel on every token, mixin and
owner (a component, a mixin group, a `globals` entry: anything that is not a token) under this one key. A token also carries the authoring form that made its `$value` where re-reading the `$value`
would not give it back: a generator key (`ladder`, `scale`), a derivation, a combination value, a `when` entry with `at`
or `container`, and a fluid size's `fluid`. A dimension in DTCG is one length, so the `$value` of a fluid size is its small end; without the profile a note says so (`dtcg.field-dropped`).

<a id="rule-profile-written"></a>
For a value import does not read from the `$value`, the profile keeps `written`: the value exported in each cell a file
prints. That is a value a generator or a derivation made, a token that carries `raw` or sits in a group that does, and a
token of a child theme (imported from its own layer). Import compares a cell's `$value` with it to find an
[edit](import.md#rule-import-edit). A plain token has no `written`: its `$value` is what import reads, so an edit to it is applied,
and it is not listed as an edit.

<a id="rule-profile-plain"></a>
The root also lists every token each file holds, under `tokens`: one tree of names per cell, by the cell names `written` uses (`default`, `theme=dark`), with each group's own tokens under `$` and its dimensions under `$px` or `$rem`. An import can then tell a token or a mode's value deleted in a tool, or a plain one moved to another unit ([Import](import.md#rule-import-plain)). An island's own file is not listed.

<a id="rule-profile-root"></a>
The root profile, the one on `sets.base`, holds the registry (modes, breakpoints, containers, states, aliases), the tokens left out of the
token files, and every owner in the raw theme's own shape: `<foundation>.mixins`, `components`, `globals`, `utilities`, the
structure settings and `presets`. A preset from a package is named by its package and version, a local one is inline.

<a id="rule-profile-invisible"></a>
A reader that ignores the profile sees each token's value at the default of every modifier and each single-mode
context's value. A combination of two modes and a breakpoint value are invisible to it, never wrong: DTCG has no value
for a pair of modes.

## Common mistakes

### Exporting with no `dtcg` instance in the config

The config is `adapters: ["css"]` and the command is `refract export dtcg`.

```txt
error[cli.usage] (root): the config has no dtcg adapter instance, so there is nothing to export with; add "dtcg" to adapters in refract.config.ts: adapters: ["css", "dtcg"] (and install @refractkit/dtcg)
```

The command exits 2.

## Next steps

- [Import](import.md): A design tool's file back into a raw theme.
- [JSON](../json.md): The theme as Refract's own data, with the registry and the rules.
- [What every build writes](../every-build.md): The files of a build, whatever the adapters.

### Reference

- [CLI](../../reference/cli.md): `refract export` and `refract import`.
- [Migrate](../../reference/migrate.md): `refract migrate`, for a 0.1 theme.
