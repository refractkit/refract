# DTCG and migrate

What the DTCG adapter writes, what `refract import` reads back, and what `refract migrate` does with a 0.1 theme. For
the other commands see the [CLI](cli.md); for the walkthrough of a 0.1 move see
[Migrate from 0.1](../guides/migrate-from-0.1.md). The examples are for an app named `acme-web` (prefix `acme`) with this
theme:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#4c6ef5" }, text: "#1f2937", surface: ["#ffffff", "#0e1117"] },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
  components: {
    button: {
      css: { paddingBlock: ref("layout.spacing"), paddingInline: ref("layout.spacing"), border: "none" },
      axes: {
        kind: {
          solid: { css: { background: ref("colors.brand"), color: ref("colors.surface") } },
          soft: { css: { background: ref("colors.surface"), color: ref("colors.brand") } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

## The packages

<a id="rule-dtcg-packages"></a>
DTCG lives in two packages and none of it in core: the adapter `@refractkit/dtcg` writes it and the importer
`@refractkit/dtcg-import` reads it. `@refractkit/migrate` is a third package, for 0.1 themes. Install the ones you need;
no theme needs any of them to build.

<a id="rule-dtcg-roundtrip"></a>
The goal is a round trip: a theme exported by the adapter imports back to the raw theme it was written from, so a design
tool sees its names, descriptions and source ids and the theme loses none of them.

## The DTCG export

<a id="rule-dtcg-adapter"></a>
Add `"dtcg"` to the config's `adapters` and `refract build` writes the DTCG output into `./refract/dtcg/`, beside the
other outputs. `refract export dtcg` builds the DTCG instances alone, as `refract build --only <them>`: it is the same
adapter, not a second path.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "dtcg"],
} satisfies RefractConfig;
```

<a id="rule-dtcg-export-flags"></a>
`refract export dtcg` takes `--json`, `--strict` and `--check`, with the meaning they have on
[`build`](cli.md#rule-build-json). It takes no `--only` and no `--watch`, because the command names the instances
itself. A config with no DTCG instance is a usage error (exit 2) that shows the line to add.

<a id="rule-dtcg-files"></a>
The files of the theme above, in the instance's folder:

```txt
refract/dtcg/resolver.json
refract/dtcg/theme.dark.json
refract/dtcg/tokens.json
```

<a id="rule-dtcg-resolver"></a>
`resolver.json` is a DTCG 2025.10 resolver document. `tokens.json` is its base set: every token at its default values.
There is one more file for each registry mode value that changes a token, named `<mode>.<value>.json`
(`theme.dark.json`, `tone.danger.json`), holding only the tokens that value changes.

<a id="rule-dtcg-modifiers"></a>
Each registry mode (a theme-wide switch such as `theme`, declared in the theme's registry) is a resolver modifier, in registry order after the base set. Its values are the contexts, its
`default` is the modifier's `default`, and `$extensions` names the mode, its `contexts` (so import notices a context another tool added or renamed) and its OS binding (`theme` is bound to
`prefers-color-scheme`) when the profile is on. The profile (below) is Refract's own `$extensions` key, where everything DTCG cannot say is kept; it is off by default. The resolver of the theme above, with `profile: true` and the root's profile left out:

```json
{
  "version": "2025.10",
  "sets": { "base": { "sources": [{ "$ref": "tokens.json" }] } },
  "modifiers": {
    "theme": {
      "default": "light",
      "contexts": { "light": [], "dark": [{ "$ref": "theme.dark.json" }] },
      "$extensions": { "com.refractkit.profile": { "mode": "theme", "contexts": ["light", "dark"], "binding": "prefers-color-scheme" } }
    }
  },
  "resolutionOrder": [{ "$ref": "#/sets/base" }, { "$ref": "#/modifiers/theme" }]
}
```

<a id="rule-dtcg-plain"></a>
By default the files are plain DTCG 2025.10: no `com.refractkit.profile` key on any token, group or the resolver. What the
theme wrote in `$extensions` on a token or a group stays, and so does a Figma id (`com.refractkit.figma`). A group holds the
`$type` its tokens all share and they leave theirs out (DTCG's group type inheritance), and a colour with an `alpha` of 1
leaves it out (DTCG's default). The size is near 0.1's standard export. `{ use: "dtcg", profile: true }` adds the profile
(below); the profile is set in the config (`adapters: [{ use: "dtcg", profile: true }]`), also for `refract export dtcg`,
which builds the project's dtcg instance.

<a id="rule-dtcg-single-mode"></a>
A token's single-mode values go in that modifier's contexts: `colors.surface` with `["#ffffff", "#0e1117"]` writes
`#ffffff` in `tokens.json` and `#0e1117` in `theme.dark.json`.

<a id="rule-dtcg-brand"></a>
Brands that switch like a mode (a `route: "mode"` child) are the contexts of one more modifier, `brand`, after the
registry's, so a DTCG reader switches brands as it switches modes. An island (a part of the page that has its own token
values and its own stylesheet, a `route: "island"` child) exports as a set of its own, not as a context. A scoped child is a `themes` entry with
either route. The profile records each child's route and `selector`, so import restores the `themes` entries.

<a id="rule-dtcg-real-values"></a>
Every token has a real `$value`. A generated step, a derived colour and a precomputed value export as plain values:
lengths as dimensions, colours as DTCG 2025.10 colour objects (`colorSpace`, `components`, `alpha`, `hex`), mapped into
sRGB the way every value output prints them (without `alpha` when it is 1). A tool that reads no Refract sees a complete theme. A token that is a plain
reference stays an alias (`{colors.brand.600}`). `theme.dark.json` holds, for the theme above:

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

<a id="rule-dtcg-left-out"></a>
A token the build cannot compute is left out of the token files whole, together with every token that reads it: a value
over `{ external }` or `{ var }` in any cell (base, a mode, a combination). Exporting the rest would show a reader the
base in the wrong mode. It is written in the root profile only, and each one is listed in a `dtcg.left-out` note. A live
seed's tree has values and exports them.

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
A foundation mixin (a named bundle of declarations in a token domain, such as `typography.mixins.body`) that is exactly a `typography` or `border` composite also exports as that composite token at the
mixin's path, so a DTCG tool sees the text style. The profile marks it, so import does not create it twice.

<a id="rule-dtcg-child"></a>
A child theme (`extends`) exports merged, so any tool reads it whole. The profile records `extends` (the parent's path,
or a package such as `"@diffract/theme/raw"`) and the child's own layer verbatim in `own`: what the child wrote before
the merge, with its `null`s, `remove: true` entries and `$replace` and `$new` markers. Each token also says
`from: "parent"` or `from: "child"`, for a reader that does not read `own`. A scoped `themes` child rides in its
parent's export the same way, with its stub (`route`, `selector`, `extends`) and its `own` layer.

<a id="rule-dtcg-partial"></a>
`partial: true` on the instance writes only the child's own tokens and the tokens derived from them, for a tool that
reads the child on top of the parent's export. On a theme that extends nothing it writes everything and says so.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "dtcg", partial: true }],
} satisfies RefractConfig;
```

<a id="rule-dtcg-messages"></a>
The adapter's messages are notes with the code `dtcg.<code>`: `dtcg.left-out` and `dtcg.left-out-count` (what was left
out, and why), `dtcg.combination` (a token two modes change together), `dtcg.near-composite`, and the `dtcg.partial-…`
codes.

## The profile

<a id="rule-profile-key"></a>
Off by default (see [plain by default](#rule-dtcg-plain)); `profile: true` on the dtcg instance turns it on. Everything DTCG cannot say rides in Refract's profile: the `$extensions` key `com.refractkit.profile`, `version: 2`, on
tokens and at the root of `resolver.json`. The profile is the raw theme's own shape, written verbatim, so there is no
second grammar to learn. 0.1's key (`com.theme-registry.refract.profile`, version 1) is read by `migrate` only; the
importer refuses a file that carries it and points to `migrate`, and nothing writes it.

<a id="rule-profile-token"></a>
On a token the profile holds `source` (the raw path, left out when it is the token's own path), `name` (the producer's original name, when it differs) and `ids`
(the producer's ids, `{ figma: "VariableID:12:34" }`). Names, `$description` and ids travel on every token, mixin and
owner (a component, a mixin group, a `globals` entry: anything that is not a token) under this one key. A token also carries the authoring form that made its `$value` where re-reading the `$value`
would not give it back: a generator key (`ladder`, `scale`), a derivation, a combination value, a `when` entry with `at`
or `container`, and a fluid scale's `fluid`.

<a id="rule-profile-written"></a>
For a value import does not read from the `$value`, the profile keeps `written`: the value exported in each cell a file
prints. That is a value a generator or a derivation made, a token that carries `raw` or sits in a group that does, and a
token of a child theme (imported from its own layer). Import compares a cell's `$value` with it to find an
[edit](#rule-import-edit). A plain token has no `written`: its `$value` is what import reads, so an edit to it is applied,
and it is not listed as an edit.

<a id="rule-profile-root"></a>
At the root the profile holds the registry (modes, breakpoints, containers, states, aliases), the tokens left out of the
token files, and every owner in the raw theme's own shape: `<domain>.mixins`, `components`, `globals`, `utilities`, the
structure settings and `presets`. A preset from a package is named by its package and version, a local one is inline.

<a id="rule-profile-invisible"></a>
A reader that ignores the profile sees each token's value at the default of every modifier and each single-mode
context's value. A combination of two modes and a breakpoint value are invisible to it, never wrong: DTCG has no value
for a pair of modes.

## Import

<a id="rule-importer-command"></a>
`refract import <file>` reads a file with an installed importer and writes the raw theme it returns. Flags:

| Flag | What it does |
| --- | --- |
| `<file>` | the resolver or token file to read; the files its `$ref`s name are read with it |
| `--with <kind>` | run the importer of that kind on any file |
| `--out <path>` | the file to write; its extension (`.json` or `.ts`) is the format. Default `theme.json`, the name `build` reads |
| `--format json\|ts` | the format; it must agree with `--out`'s extension. `--format ts` writes `theme.ts` |
| `--force` | replace an existing output |
| `--json` | one envelope on stdout, as [every command](cli.md#rule-json-envelope) prints it |

<a id="rule-importer-exit"></a>
Exit 0: the raw theme was written. Exit 1: the importer or core's check of its result reported an error, or the file
could not be written; nothing is written. Exit 2: usage, such as a missing file, no importer for the name, or an output
that exists without `--force`.

<a id="rule-import-roundtrip"></a>
A round trip, exported and imported back into the project. `theme.ts` and `theme.json` side by side are `config.two-files`
(exit 2 on the next build), so give `--out` a file of its own and name it in `themes`, or delete the old theme:

```sh
refract export dtcg
refract import refract/dtcg/resolver.json --out imported/theme.json
```

```txt
wrote imported/theme.json (1042 bytes) from refract/dtcg/resolver.json with @refractkit/dtcg-import; the raw theme is yours from here on
next: add it to refract.config.ts: themes: [{ name: "main", theme: "./imported/theme.json" }]
```

<a id="rule-importer-owns"></a>
The raw theme is yours from the moment it is written. `import` is a one-time conversion, not a link to the tool that made
the file.

<a id="rule-importer-check"></a>
Core checks the raw theme an importer returns like a hand-written one, before anything is written. An importer needs no
Refract internals to pass.

<a id="rule-importer-contract"></a>
An importer is a function from its input to `{ raw, messages }`, with `messages` in the usual shape (`code`, `level`,
`path`, `problem`, `fix`). A package declares its importers in its `package.json`, and core's bin runs the one whose
pattern matches the file's name. Two matches, or none, are an error that names the packages. An importer is never
required to build.

```json
{
  "refract": {
    "importers": [{ "kind": "dtcg", "patterns": ["*.tokens.json", "*.resolver.json", "resolver.json"] }]
  }
}
```

The files a resolver names must be regular files inside the project folder, so export into the project or copy the files in; a
file outside it, an absolute path or a URL is refused with `import.ref-refused`. Each file is at most 50 MB (`import.too-big`).

<a id="rule-importer-children"></a>
A scoped child the file carries (a brand, an island) is written beside the output as `theme.<name>.json`, and the line to
add to `themes` in `refract.config.ts` is printed. Nothing is written into the config.

<a id="rule-import-lossless"></a>
A file with Refract's profile (`profile: true`) imports to the raw theme it was exported from: the same entries, values and key order, and
so the same model. A child theme imports to the child, with its `extends` and its own layer.

<a id="rule-import-no-profile"></a>
A file without the profile, from any DTCG producer, imports as tokens only. Each resolver modifier becomes a registry
mode and its contexts become the tokens' `modes` values. Composites become foundation mixins. Values are literals: no
generator or derivation is guessed. A token with no `$type` takes the nearest group's, and a colour with no `alpha` is opaque.
The plain default export imports this way.

<a id="rule-import-hints"></a>
Tokens are placed by path hints. A token's `$type` picks the slots that take it, then each slot's hints (the table
`@refractkit/core/slots.json`) choose, by matching whole path segments anywhere in the path; the segments before the hint
are dropped. A token no slot takes is kept under the profile as unplaced, with the reason, so it round-trips and nothing is
lost. A foreign file, `figma.tokens.json`:

```json
{
  "color": { "primary": { "$type": "color", "$value": { "colorSpace": "srgb", "components": [0.298, 0.431, 0.961], "hex": "#4c6ef5" } } },
  "spacing": { "sm": { "$type": "dimension", "$value": { "value": 8, "unit": "px" } } },
  "misc": { "radius": { "$type": "dimension", "$value": { "value": 4, "unit": "px" } } }
}
```

`refract import figma.tokens.json` places these at `colors.primary`, `layout.spacing.sm` and `borders.radius.misc-radius`,
each with its original name in the profile, and prints the note `import.summary` (`placed 3, unplaced 0`).

<a id="rule-import-names"></a>
A token's name is written as the raw theme's name rule needs it: kebab-cased, and a name the grammar reserves gets a
trailing `_`. Each change is an `import.renamed` note.

<a id="rule-import-edit"></a>
An edit made to a generated value is pinned, and reported. A cell counts as edited when its `$value` differs from the
profile's `written` by more than one 8-bit step per channel; the comparison is never against a re-derivation. A seed
edited in a tool that does not know the profile leaves every derived cell equal to its `written`, so they all follow the
new seed.

<a id="rule-import-pin"></a>
When a designer moves a derived value, the import keeps the edit: a ladder step edited in one mode becomes `ladder.at`
inside that mode's entry, an edit in every cell becomes the base's `ladder.at`, and any other derived value becomes a
literal in that cell of the token's `modes` table. Each pin prints a line with its path, mode, old and new value and how
to unpin it (delete the `ladder.at` entry or the literal). A pinned shade stops following the seed.

<a id="rule-import-messages"></a>
The importer's messages have the code `import.<code>`. These are errors; each stops the run with exit 1 and writes nothing:

| Code | When |
| --- | --- |
| `import.no-resolver` | no resolver, and not exactly one token file to import alone |
| `import.bad-json`, `import.bad-file` | a file is not valid JSON, or not a JSON object |
| `import.missing-file` | the resolver names a file the input does not have |
| `import.profile-version` | the profile is not version 2 (a version 1 file: `refract migrate` upgrades it) |
| `import.no-base` | a file with the profile has no `sets.base` |
| `import.bad-path` | a key or profile path goes through `__proto__`, `constructor` or `prototype` |
| `import.ref-refused`, `import.too-big` | a `$ref` is outside the project, absolute or a URL, or a file is over 50 MB |
| `import.bad-result` | the importer returned something that is not `{ raw, messages }` |
| `import.failed` | the importer threw, or the raw theme it returned fails core's check |

Any other `import.<code>` is a warning or a note about what the importer could not read or had to place by a guess. The CLI
adds `cli.write-failed` (exit 1) when the output cannot be written.

<a id="rule-import-programmatic"></a>
`@refractkit/dtcg-import` exports `fromDTCG(input, options?)`, which returns `{ raw, messages }` (and `themes`, `edits`
and `pins` when there are any). `options.groupMapping` places a group of a file without the profile by hand.

## Figma

<a id="rule-figma-not-yet"></a>
Figma: not in 0.2.0. A theme from a design tool in 0.2.0 comes through DTCG, as above.

## `refract migrate`

<a id="rule-migrate-once"></a>
`refract migrate <file>` converts a 0.1 raw theme (TS or JSON) once into a 0.2 raw theme. It is a data transform, not a
codemod: it writes a fresh file in the 0.2 shape and does not keep your syntax. It comes from `@refractkit/migrate`;
without it, core says which package to install. The [guide](../guides/migrate-from-0.1.md) walks through a real move.

```sh
npx refract migrate theme.0.1.json
```

<a id="rule-migrate-flags"></a>
Flags:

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

More flags, in `--help`, that no record states:

| Flag | What it does |
| --- | --- |
| `--parent <file>` | for a theme written as `extendTheme(parent, …)`: the migrated parent theme, which `extends` names and whose axes the child's variants are read against |
| `--keep-tones` | write every 0.1 named tone (`light`, `lighter`, `dark`, `darker`), not only the ones the theme reads |
| `--shades-follow-modes` | 0.1's generated shades followed a mode's seed (its `shadesFollowModes` option) |
| `--scan <glob>` | read the app's files for the call sites of 0.1's output and its utility classes in markup; repeatable. No file is edited |

<a id="rule-migrate-files"></a>
It writes the theme (`theme.json`, or `theme.ts` with `--format ts`) and `migrate-report.md` beside it, then checks the
written theme the way [`refract check`](cli.md#rule-check) does. An existing output or report needs `--force`, and the
output is never the input. Both files are written even when the check has errors. `--draft-axes` writes `axes.json` and
migrates nothing; a version 1 DTCG file with a modifier marked `as: "themes"` writes one child theme per non-default
context, `theme.<context>.json`. Other files, that no record states, appear on a flag or an input:

| File | When |
| --- | --- |
| `axes-guesses.md` | `--draft-axes`: each guess of the drafted map |
| `migrate-classes.json` | `--scan`: every class found, with its 0.2 name or `null` |
| `refract.config.ts` | the input is a 0.1 build config (`theme.config.ts` with `raw` and `targets`) |

<a id="rule-migrate-exit"></a>
Exit 0: the written theme checks clean. Exit 1: it has check errors; both files are still written, and each error is a
`check` item of the report. Exit 2: usage.

Exit 70 (not in the records) is an internal error, which is a bug to report.

<a id="rule-migrate-mechanical"></a>
What `migrate` rewrites without asking: subsystem `recipes` into `<domain>.mixins`, slot keys into `css` with `ref()`,
variants into axes by the axis map, `variantOf` into `use`, `responsive` into `when` entries with `at`, mode blocks into
a token's `modes` table, relative references into full paths, alpha 0 to 100 into 0 to 1, `[r, g, b]` tuples into hex,
and a palette's numeric `steps` into `ladder: { curve: "linear", labels }` (a named tone the theme reads becomes a `ref` with a `shift`; the others are listed under "Dropped"). Before anything is compared, what every value of an axis sets alike moves
into the base (hoisting). The report's "Mechanical rewrites" table counts them.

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

<a id="rule-migrate-draft"></a>
Without `--axes`, `migrate` applies the drafted map and lists each guess in the report. `--draft-axes` writes that map
instead of migrating, as a preview to edit: writing the map becomes reviewing it. Rule 4a drafts sibling recipes named
`<part>-<axis>-<value>` (`label-type-nav`, `root-position-first`) as the values of one axis per `<axis>`, with a default when
there are two or more (root alternatives that declare the same variants are drafted as one axis; a name another part declares too is written for every alternative's pair); an axis named like a reserved prop (`style`) is drafted as `style-variant`. A name alone is not
enough: the recipe must be a delta of the root (one that sets no typography or display), or set a proper subset of its
part's properties, or share its axis and value with a recipe that does; a recipe that has children of its own stays a
part, and each guess says which evidence it used. Rule 4 does not draft a modifier when both the part and the recipe
set a typography (two text parts). Neither drafts `instances`; the theme
alone cannot tell such a layer from a part.

<a id="rule-migrate-adapters"></a>
An adapter instance that is not built yet (SCSS, styled-components, a baked-values instance from 0.1's `inline` targets)
is written commented out in `refract.config.ts` and listed in the report, so a ported theme builds with exit 0 and
warnings.

<a id="rule-migrate-report"></a>
`migrate-report.md` lists, with source paths, what needs a decision. It opens with a count line (`6 decisions to make ·
12 guesses to review · 0 colour changes …`), then these sections, each present only when it has items: "Decisions to
make", "Guesses to review (drafted axis map)", "Colour changes (ΔE > n)", "Done, nothing to do", "Renames", "Call sites
to update by hand", "Not built yet", "Dropped", "Mechanical rewrites", "Next steps" and "What was converted".

```txt
- [ ] changed-winner: components (old.json:17) — hover no longer paints a disabled part: 0.2 prints it as :hover:not(:disabled, …)
- [ ] axis-guess: components.chip.parts.root (old.json:45) — rule 7 (rename): the variant "base" -> plain. Fix: run refract migrate <file> --draft-axes, edit axes.json (chip.rename), …
```

<a id="rule-migrate-items"></a>
Each item is a checkbox with a kind, the 0.2 path, the 0.1 file and line, what happened and its fix. The kinds are
`overlap`, `changed-winner`, `two-parts`, `two-ancestors`, `ambiguous-ref`, `moded-no-base`, `no-curve`, `axis-guess`,
`rename`, `utility`, `call-site`, `adapter`, `scoped-rules`, `check`, `unmigrated`, `dropped`, `colour-unmeasured`,
`harmony-ladder`, `config` and `done`.

<a id="rule-migrate-colour"></a>
The colour table lists each token whose colour changed by more than `--delta-e` (ΔE in OKLab times 100, 8-bit against
8-bit, so the floor near black does not flag), with a column that says where to pin the 0.1 colour. 0.2 maps a seed and
then each derived result once, where 0.1 mapped between steps, so a chain over a mapped value is listed. Authored text
colours stay literals: `migrate` never rewrites one to `contrast`.

<a id="rule-migrate-no-calls"></a>
Markup call sites (`getClass`, `theme.classes`) are not rewritten and there is no compatibility helper: 0.2 has no
variant classes for them to return. The report lists each with the [manifest helper](manifest.md) it becomes.

<a id="rule-migrate-v1"></a>
`migrate` also upgrades a profile version 1 DTCG file: it reads it back to the 0.1 theme it was written from and migrates
that. A modifier marked `as: "themes"` becomes one child theme per non-default context that `extends` the base; an
author who wants a runtime switch makes it a `brand` mode by hand.
