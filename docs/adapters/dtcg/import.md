# DTCG import
<!-- template: guide -->

`refract import` reads a design tool's DTCG 2025.10 file and writes the raw theme it returns.

A file exported by the [DTCG adapter](export.md) with the profile comes back as the raw theme it was written from, so a design tool's file becomes a theme you own. It is stable: a file exported by any 0.2 release imports in every later one. The importer is its own package, `@refractkit/dtcg-import` ([the packages](export.md#rule-dtcg-packages)): no theme needs it to build. A 0.1 theme is read by [Migrate](../../reference/migrate.md), and every option of the adapter is in the [config reference](../../reference/config.md#dtcg).

## Quick start

<a id="rule-import-roundtrip"></a>
A round trip, exported and imported back into the project. Export with the `dtcg` adapter ([its name](../../reference/values.md#values-adapters-use)) and the profile, which keeps the authoring form (a ladder, a derivation), so the import returns the theme you wrote. The raw theme is built with the `dtcg` adapter and `profile: true`, the design tool works on that file, and `refract import` reads it back; because the file carries the profile, the raw theme comes back as you wrote it. A design tool's own file, written without the profile, imports as tokens only.

<!-- diagram: dtcg-round-trip -->

The config that exports with the profile:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "dtcg", profile: true }],
} satisfies RefractConfig;
```

`theme.ts` and `theme.json` side by side are `config.two-files`
(exit 2 on the next build), so give `--out` a file of its own and name it in `themes`, or delete the old theme:

```sh
npm install -D @refractkit/dtcg-import
refract export dtcg
refract import refract/dtcg/theme.resolver.json --out imported/theme.json
```

```txt
wrote imported/theme.json (1042 bytes) from refract/dtcg/theme.resolver.json with @refractkit/dtcg-import; the raw theme is yours from here on
next: add it to refract.config.ts: themes: [{ name: "main", theme: "./imported/theme.json" }]
```

Without `profile: true` the import still works but returns tokens only (literals, no ladder); see [Import a file from a design tool](#import-a-file-from-a-design-tool).

## Run `refract import`

<a id="rule-importer-command"></a>
`refract import <file>` reads a file with an installed importer and writes the raw theme it returns. Flags:

| Flag | What it does |
| --- | --- |
| `<file>` | the resolver or token file to read; the files its `$ref`s name are read with it |
| `--with <kind>` | run the importer of that kind on any file |
| `--out <path>` | the file to write; its extension (`.json` or `.ts`) is the format. Default `theme.json`, the name `build` reads; refused when a theme file is already in the folder |
| `--format json\|ts` | the format; it must agree with `--out`'s extension. `--format ts` writes `theme.ts` |
| `--force` | replace an existing output |
| `--json` | one envelope on stdout, as [every command](../../reference/cli.md#rule-json-envelope) prints it |

<a id="rule-importer-exit"></a>
Exit 0: the raw theme was written. Exit 1: the importer or core's check of its result reported an error, or the file
could not be written; nothing is written. Exit 2: usage, such as a missing file, no importer for the name, or an output
that exists without `--force`.

The files a resolver names must be regular files inside the project folder, so export into the project or copy the files in; a
file outside it, an absolute path or a URL is refused with `import.ref-refused`. Each file is at most 50 MB (`import.too-big`).

<a id="rule-importer-owns"></a>
The raw theme is yours from the moment it is written. `import` is a one-time conversion, not a link to the tool that made
the file.

<a id="rule-importer-check"></a>
Core checks the raw theme an importer returns like a hand-written one, before anything is written. An importer needs no
Refract internals to pass.

<a id="rule-importer-children"></a>
A scoped child the file carries (a brand, an island) is written beside the output as `theme.<name>.json`, and the line to
add to `themes` in `refract.config.ts` is printed. Nothing is written into the config.

<a id="rule-import-messages"></a>
The importer's messages have the code `import.<code>`. These are errors; each stops the run with exit 1 and writes nothing:

| Code | When |
| --- | --- |
| `import.no-resolver` | no resolver, and not exactly one token file to import alone |
| `import.bad-json`, `import.bad-file` | a file is not valid JSON, or not a JSON object |
| `import.missing-file` | the resolver's sets name a file the input does not have (a mode's missing file is a warning) |
| `import.no-tokens` | no token with a `$value` was found ([files from other tools](#files-from-other-tools)) |
| `import.profile-version` | the profile is not version 2 (a version 1 file: `refract migrate` upgrades it) |
| `import.no-base` | a file with the profile has no `sets.base` |
| `import.bad-path` | a key or profile path goes through `__proto__`, `constructor` or `prototype` |
| `import.ref-refused`, `import.too-big` | a `$ref` is outside the project, absolute or a URL, or a file is over 50 MB |
| `import.bad-result` | the importer returned something that is not `{ raw, messages }` |
| `import.failed` | the importer threw, or the raw theme it returned fails core's check |

Every other `import.<code>` is a warning or a note about what the importer could not read or had to place by a guess; none stops the run unless the config raises it. The importer declares its codes, so the config's [`messages`](../../reference/config.md#change-a-messages-level) can switch a warning or a note off or raise it. They are on [Messages](../../reference/messages.md): [`import.summary`](../../reference/messages.md#import.summary) (always: `placed 3, unplaced 0`), [`import.unplaced`](../../reference/messages.md#import.unplaced) (no slot takes a token; add a [`groupMapping`](#place-a-group-by-hand) entry for its prefix), [`import.renamed`](../../reference/messages.md#import.renamed), [`import.prefix-dropped`](../../reference/messages.md#import.prefix-dropped) and [`import.prefix-kept`](../../reference/messages.md#import.prefix-kept) (a name was rewritten), [`import.value-unread`](../../reference/messages.md#import.value-unread), [`import.legacy-values`](../../reference/messages.md#import.legacy-values), [`import.legacy-format`](../../reference/messages.md#import.legacy-format) and [`import.edits`](../../reference/messages.md#import.edits), [`import.edited`](../../reference/messages.md#import.edited) and [`import.pinned`](../../reference/messages.md#import.pinned) (a generated value was edited in the tool; [the pin rules](#rule-import-pin)). The CLI adds `cli.write-failed` (exit 1) when the output cannot be written.

## Import a file from a design tool

<a id="rule-import-lossless"></a>
A file with Refract's profile (`profile: true`) imports to the raw theme it was exported from: the same entries, values and key order, and
so the same model. A child theme imports to the child, with its `extends` and its own layer. A JSON theme's `"{path}"` aliases stay as they are in a `.json` output; a `.ts` output writes each as `ref("path")`.

<a id="rule-import-extends"></a>
When you write into another folder, a relative `extends` still leads to a file. A brand or island whose parent this import writes extends that written file, also when it extended an imported object (`extends: theme`, or the island it sits inside). Any other parent named by a path is found beside the theme that wrote it (the config's `themes`) and its path is rewritten from the output folder. If no file is found, nothing is written and the message names the path.

The profile does not hold an imported parent. So a theme that is itself a child of an imported object comes back without `extends`, with the warning `import.extends-imported`, and is written only if its own layer builds alone; add `extends` by hand. A scoped child that extended an object which is neither the theme nor an island it sits in is still written as a child of the theme or that island. The import builds it over that parent and compares it with the child's token file; values the file holds and the written theme does not build are listed in one `import.extends-imported` warning for the child, to write in the child's file or to get from the parent's file through `extends`. A mode's value or a component's rule of such an object is in no token file of the child, so the import always names the parent it took (`import.parent-taken`, a note).

<a id="rule-import-missing-mode"></a>
A mode's file that is missing is a warning (`import.resolver-skipped`), and the rest imports. A missing base file stops the import.

<a id="rule-import-no-profile"></a>
A file without the profile, from any DTCG producer, imports as tokens only. Each resolver modifier becomes a registry
mode and its contexts become the tokens' `modes` values. Composites become foundation mixins. Values are literals: no
generator or derivation is guessed. A context or a modifier named as the grammar reserves (`default`, which Figma calls a collection's only mode, `bind` or `scheme` for a context; `brand`, `group` or `nesting` for a modifier) gets a trailing `_` everywhere it is used, and the later of two names that end up alike gets another, each with an `import.renamed` note; the profile keeps the original name in `modeNames`. The modifier `brand` of a plain export of a theme with brands is no mode: its `default` context is the base values and each other context is a brand, written under `brands` with only the values it changes. Brands keep the resolver's order; one note names the brands read, and a brand the files give no value for (its dark value of a pair is not in a plain export) is left out and named. A token with no `$type` takes the nearest group's, and a colour with no `alpha` is opaque.
The plain default export imports this way.

<a id="rule-import-hints"></a>
Tokens are placed by path hints. A token's `$type` picks the slots that take it, then each slot's hints (the table
`@refractkit/core/slots.json`) choose, by matching whole path segments anywhere in the path; the segments before the hint
are dropped. A token no slot takes is kept under the profile as unplaced, so it round-trips and nothing is
lost. A foreign file, `figma.tokens.json`:

```json
{
  "color": { "primary": { "$type": "color", "$value": { "colorSpace": "srgb", "components": [0.231, 0.357, 0.859], "hex": "#3b5bdb" } } },
  "spacing": { "sm": { "$type": "dimension", "$value": { "value": 8, "unit": "px" } } },
  "misc": { "radius": { "$type": "dimension", "$value": { "value": 4, "unit": "px" } } }
}
```

`refract import figma.tokens.json` places these at `colors.primary`, `layout.spacing.sm` and `borders.radius.misc-radius`,
each with its original name in the profile, and prints the note `import.summary` (`placed 3, unplaced 0`).

<a id="rule-import-why"></a>
Each entry of `$extensions["com.refractkit.profile"].unplaced` in the raw theme has `why`, its reason, beside the `token` as
the file writes it (and its `modes` cells). A message names the first eight tokens; the block lists every one, and a
round trip through the profile keeps it.

<a id="rule-import-values"></a>
What the raw theme cannot hold as written is said:

- A font list with `var()`: the entry is read as its fallback (`var(--x, 'GitLab Sans')` is `GitLab Sans`) or left out, and
  with no family left the token is unplaced (`import.font-var`). Any other literal `var()` leaves its token unplaced.
- A family name written with its own quotes loses them: the name is the same.
- A field DTCG does not give a composite (`marginTop` on a typography) is kept with the token under `fields`
  (`import.field-unknown`).
- A group's `$description` becomes the raw theme's group's, where the group's tokens are alone under one. Its `$deprecated`
  holds for every token under it that has none of its own. What has no place is kept under `groups`
  (`import.group-unplaced`).
- A value that is an object of modes, `{ "default": …, "dark": … }`, is not DTCG and is not read: write one file per mode and a
  resolver.
- A colour is read in every space of DTCG's colour module. `srgb`, `hsl` and `oklch` are written as they are; `display-p3`,
  `a98-rgb`, `prophoto-rgb`, `rec2020`, `srgb-linear`, `xyz-d65`, `xyz-d50`, `lab`, `lch`, `oklab` and `hwb` are converted to
  `oklch()` with CSS Color 4's formulas and nothing clipped, and one `import.colour-converted` note lists them. A `none`
  component is 0 where the colour is converted. A colour that cannot be read is unplaced, with why.
- A stroke style written as an object (`dashArray`, `lineCap`) is `dashed`, the object kept with the token
  (`import.stroke-dashed`).

<a id="rule-import-references"></a>
References are followed as DTCG defines them. A token that is `{ "$ref": "#/color/blue/$value" }` is an alias of `color.blue`;
a `$ref` inside a value reads what it points at. A group's `$extends` (or `$ref`) gives it the other group's tokens, its own
winning and nested groups merged. A `$ref` to a token that is itself a `$ref` is followed to the end. A circle (a group
that names one inside itself is one) or a target that is not there leaves the token unplaced, with why, or, for a
group, is said by `import.group-unplaced`. A `$ref` to another file is not read.

<a id="rule-import-names"></a>
A token's name is written as the raw theme's name rule needs it: kebab-cased, and a name the grammar reserves (or
`constructor`, `prototype`) gets a trailing `_`. A `-` before a digit is the word `neg` (`-1` is `neg-1`). The grammar's
names are ASCII, so a name with other letters or digits, or with no letter or digit at all, is written as its code points,
`x-446-432-44f-442`, cut to 24 characters; the note names the original. Each change is an `import.renamed` note. Of two names
that end up alike (`Text Color` and `textColor`) or would print the same (`color.brand.charcoal` and `color.brand-charcoal`)
the later one gets a trailing `_`, and its aliases follow it. So does the later of two groups whose tokens come to one name
once the prefix is dropped (`color.blue.50` and `blue.50`).

<a id="rule-import-children"></a>
DTCG 2025.10 has no tokens under a token, but some older files do. They are read beside it, and the parent is its group's
own value, as a `$root` token is, with one `import.token-children` note. A token that is one `$type` in one file and
another in another is said (`import.type-conflict`): the later file counts, and a mode's value of the other type is left
out. A number such as `1e400`, which JSON cannot hold, leaves its token under `unplaced`.

<a id="rule-import-root"></a>
A group's `$root` token is the group's own value, and so is a token whose path is a slot itself (`layout.gutters`); a
path that starts with a slot's own (`borders.width.sm`) goes to that slot, whatever other words are in it. When the group is a slot (`layout.spacing`, `colors.brand`), the `$root` is that
slot's token (`layout.spacing: { base: 4, … }`) and the steps beside it are written as literals; a plain file does not say whether a
scale or ladder made them. Each such group is one `import.root-steps` note, naming the group and its step count. If the file is a
Refract export, `profile: true` brings the scale or ladder back. A group you place with `groupMapping` is named as before, and a
second group named like the slot keeps its own name (`beta-spacing`, with an `import.prefix-kept` note).

<a id="rule-figma-not-yet"></a>
> **Not built yet:** a Figma plugin for 0.2. A theme from a design tool comes through DTCG files, as above; [Files from other tools](#files-from-other-tools) says what each producer's file gives.

<a id="rule-import-edit"></a>
An edit made to a generated value is pinned, and reported. A cell counts as edited when its `$value` differs from the
profile's `written` by more than one 8-bit step per channel; the comparison is never against a re-derivation. A seed
edited in a tool that does not know the profile leaves every derived cell equal to its `written`, so they all follow the
new seed.

<a id="rule-import-plain"></a>
With the profile, a token or a mode's value that is gone from the files is reported (`import.deleted`), with what happens to it: a generated one is rebuilt from the raw theme, a plain one (you wrote it as a literal) leaves the theme. A brand's or island's value for a token that left is removed too, since those can only change a token the theme has. A plain length whose unit changed is reported as well (`import.unit-changed`): the profile records a token's name and unit, not its number, so the raw theme takes the value as the file has it. A `$value` that cannot be read is a warning (`import.value-unread`) with what the file holds: the value the profile recorded for the token is kept, and the profile records none for one you wrote as a literal. A colour converted to `oklch()` or a gradient position clamped to 0 to 1 is reported as on any import. Without the profile nothing can be said about a deletion: the import has nothing to compare the files with.

<a id="rule-import-pin"></a>
When a designer moves a derived value, the import keeps the edit: a ladder step edited in one mode becomes `ladder.at`
inside that mode's entry, an edit in every cell becomes the base's `ladder.at`, and any other derived value becomes a
literal in that cell of the token's `modes` table. A colour outside sRGB is not pinned, and the warning says so. Each pin prints a line with its path, mode, old and new value and how
to unpin it (delete the `ladder.at` entry or the literal). A pinned shade stops following the seed.

### Two files from a design tool

<a id="rule-import-two-files"></a>
A design tool often exports one file per mode and no resolver. Write the resolver yourself: the light file is the base, and
the theme mode reads the dark file over it. Name it `design.resolver.json` and put it beside the two files.

`light.tokens.json`:

```json
{ "color": { "$type": "color", "bg": { "$value": { "colorSpace": "srgb", "components": [1, 1, 1] } } } }
```

`dark.tokens.json`:

```json
{ "color": { "$type": "color", "bg": { "$value": { "colorSpace": "srgb", "components": [0.067, 0.067, 0.067] } } } }
```

`design.resolver.json`:

```json
{
  "version": "2025.10",
  "sets": { "base": { "sources": [{ "$ref": "light.tokens.json" }] } },
  "modifiers": { "theme": { "default": "light", "contexts": { "light": [], "dark": [{ "$ref": "dark.tokens.json" }] } } },
  "resolutionOrder": [{ "$ref": "#/sets/base" }, { "$ref": "#/modifiers/theme" }]
}
```

```sh
refract import design.resolver.json --out imported/theme.json
```

The raw theme has `colors.bg` as `#ffffff`, with `#111111` in the mode `theme=dark`.

### From Figma

<a id="rule-import-figma"></a>
Right-click a collection in Figma and choose **Export modes**: you get one file per mode, named after it. Put each collection in a folder of its own and write the resolver that joins them. For a collection `theme` (light, dark) and a collection `size` (sm, md, lg), `design.resolver.json`:

```json
{
  "version": "2025.10",
  "sets": { "base": { "sources": [{ "$ref": "theme/light.tokens.json" }, { "$ref": "size/md.tokens.json" }] } },
  "modifiers": {
    "theme": { "default": "light", "contexts": { "light": [], "dark": [{ "$ref": "theme/dark.tokens.json" }] } },
    "size": { "default": "md", "contexts": { "sm": [{ "$ref": "size/sm.tokens.json" }], "md": [], "lg": [{ "$ref": "size/lg.tokens.json" }] } }
  },
  "resolutionOrder": [{ "$ref": "#/sets/base" }, { "$ref": "#/modifiers/theme" }, { "$ref": "#/modifiers/size" }]
}
```

```sh
refract import design.resolver.json --out imported/theme.json
```

What Figma changes on the way, tried with the files of [For Figma](export.md#for-figma):

- A length has no unit: `18px` comes back as the number `18`, which the raw theme reads as px. A `rem` is the px it was exported as.
- A number is kept in 32 bits: `0.06` comes back as `0.05999999865889549`, and the import writes `0.06`.
- The files hold values, not how they were made. A ladder comes back as its steps, each a literal. What Figma has no variable for, such as shadows, is not there. So keep the theme you exported from as the source, and copy a designer's changes from the imported one into it.
- Figma's variable ids stay with each token, under `$extensions`.

### Files from other tools

<a id="rule-import-tools"></a>
Refract writes DTCG 2025.10 and reads it back; a design tool is in the loop when it can read and write a 2025.10 file set (a resolver and token files, as [Export](export.md#read-the-resolver) writes). Figma is tested in both directions, through [its own files](#from-figma); no other design tool is. The path that keeps everything is Refract to Refract, with the profile: export, edit the files or let a tool edit them, import. For a tool that exports its own variables (Tokens Studio, Style Dictionary), what comes in depends on the file it writes:

| The file | What `refract import` does | The messages |
| --- | --- | --- |
| DTCG 2025.10 with the profile (Refract's own export) | the raw theme it was exported from, edits pinned | `import.edited`, `import.edit-unapplied`, `import.pinned`, `import.pin-replaced` |
| DTCG 2025.10 from any producer | tokens only, placed by path hints; modifiers become modes | `import.summary` (`placed 3, unplaced 0`), `import.renamed` |
| An older DTCG draft: colours as `"#3b5bdb"`, dimensions as `"8px"` | read as 2025.10 values | note `import.legacy-values`, listing the tokens |
| `{ value, type }` tokens (Tokens Studio, Style Dictionary 3) | not read | warning `import.legacy-format`, then the error `import.no-tokens`; nothing is written and the exit code is 1: preprocess with `@tokens-studio/sd-transforms`, or let Style Dictionary 4 write `$value` and `$type`, then import again |

<a id="rule-import-public-files"></a>
Two public token files, imported as published (2 January 2027). Every placed value equals the source:

| File | Placed | Why the rest is not |
| --- | --- | --- |
| GitLab, `@gitlab/ui` 147.1.1 (63 files, listed in one resolver) | 378 of 1120 (34%) | 447 have a value that is GitLab's own `{ "default", "dark" }` object, 219 alias a token that is not read, 40 have no path hint, 36 values are not read (letter spacings, numbers written as text, a `string` type, shadow offsets, a dimension in `em`) |
| NL Design System, `@nl-design-system-unstable/start-design-tokens` 11.1.0 | 1945 of 3189 (61%) | 641 have no path hint, 224 alias a token that is not read, 232 have a `fontSize` or `lineHeight` `$type`, 129 a Tokens Studio `$type`, 18 values are not read |

### A file with another name

<a id="rule-import-file-names"></a>
The command picks the importer by the file's name: `*.tokens.json`, `*.tokens`, `*.resolver.json`, `resolver.json` and `tokens.json` (the last two are the names the DTCG adapter wrote up to 0.2.9) are the DTCG importer's. For a Refract export, import `theme.resolver.json`: the other files hold the values of one set (`base.tokens.json` the base values, no modes or brands), and importing one that a resolver beside it names gives the note `import.resolver-beside`. A file with another name (`variables.json` from a plugin) is refused with `cli.usage` until you rename it or write `--with dtcg`, which runs the importer on any file:

```sh
refract import figma-variables.json --with dtcg --out imported/theme.json
```

<a id="rule-import-legacy-today"></a>
A refused `{ value, type }` file writes no raw theme and the command exits 1, with `import.legacy-format` naming the tokens and `import.no-tokens` as the error. The older-draft case is only a note and writes the theme.

### Place a group by hand

<a id="rule-import-group-mapping"></a>
For a file without the profile you place a group by hand with `groupMapping`, a map from a DTCG path prefix (one or more whole segments) to the slot every token under it goes to, in `fromDTCG` (there is no flag for it). For the `figma.tokens.json` above, `{ misc: "layout.sizes" }` puts `misc.radius` at `layout.sizes.radius` instead of `borders.radius.misc-radius`:

<!-- docs-check: skip plain JavaScript run by node, outside the project's theme files -->
```js
import { fromDTCG } from "@refractkit/dtcg-import";
import { readFileSync } from "node:fs";

const resolver = readFileSync("figma.tokens.json", "utf8");
const { raw, messages } = await fromDTCG({ resolver, files: {} }, { groupMapping: { misc: "layout.sizes" } });
```

An entry for a slot the table does not have is ignored with `import.group-mapping`.

## Write an importer

<a id="rule-importer-contract"></a>
An importer is a function from its input to `{ raw, messages }`, with `messages` in the usual shape (`code`, `level`,
`path`, `problem`, `fix`). A package declares its importers in its `package.json`, and core's bin runs the one whose
pattern matches the file's name. Two matches, or none, are an error that names the packages. An importer is never
required to build.

```json
{
  "refract": {
    "importers": [{ "kind": "dtcg", "patterns": ["*.tokens.json", "*.tokens", "*.resolver.json", "resolver.json", "tokens.json"] }]
  }
}
```

<a id="rule-importer-call"></a>
The call is the whole contract. The package's default export is the function (the CommonJS build is read first), core calls it as `(input, options)` and the package must be a direct dependency of the project. `input` is `{ resolver, files }`: the text of the file you ran `import` on, and the text of every file its `$ref`s name, by the name the `$ref` uses. `options` is `{ load, file, extendsFrom, written }`: the loader of `extends` that `build` uses, the file the raw theme will be written to, and `extendsFrom(path, child?)`, the path a relative `extends` takes from the written files. The result may also carry `themes` (scoped children) and `pins`. `options.written(parent?)` is the path, from a child's folder, of the file the theme (or the child named `parent`) will be written to. A complete importer for a `*.colors.json` file of names and hex strings:

<!-- docs-check: skip plain JavaScript run by node, outside the project's theme files -->
```js
// node_modules/acme-colors-import/index.js
export default function fromColors(input, options) {
  const doc = JSON.parse(input.resolver); // { "brand": "#3b5bdb", "text": "#1f2937" }
  const messages = [];
  const colors = {};
  for (const [name, value] of Object.entries(doc)) {
    if (typeof value === "string") colors[name] = value;
    else messages.push({ code: "import.colour-skipped", level: "warning", path: name, problem: `${name} is not a colour string`, fix: "write a hex string" });
  }
  return { raw: { colors }, messages };
}
```

```json
{
  "name": "acme-colors-import",
  "type": "module",
  "main": "./index.js",
  "refract": {
    "importers": [{ "kind": "acme-colors", "patterns": ["*.colors.json"], "codes": { "import.colour-skipped": { "level": "warning" } } }]
  }
}
```

<a id="rule-importer-codes"></a>
`codes` lists the message codes the importer reports, each `import.<name>` with its level (`note`, `warning` or `error`) and an optional `doc`, the address of the page that explains it. A user can then set them in the config's `messages` (`"import.colour-skipped": "off"`): a misspelling gets the nearest code, and an error can't be lowered. The importer still gives each message its level. A declaration that can't be read (another level, a code outside `import.*`) is left out, with a `cli.usage` warning that names the package and the key, in `refract import` and `refract build`. A code you report and don't declare prints as given.

With the package in the project's `devDependencies`, `refract import brand.colors.json` writes `theme.json` (the bin adds `format: 2`) and prints the importer's messages:

```txt
warning[import.colour-skipped] size: size is not a colour string; write a hex string
wrote theme.json (83 bytes) from brand.colors.json with acme-colors-import; the raw theme is yours from here on
```

<a id="rule-import-programmatic"></a>
`@refractkit/dtcg-import` exports `fromDTCG(input, options?)`, which returns `{ raw, messages }` (and `themes`, `edits`
and `pins` when there are any). `options.groupMapping` places a group of a file without the profile by hand.

## Common mistakes

### Importing with no importer installed

The command is `refract import refract/dtcg/theme.resolver.json`. The importer is found when `@refractkit/dtcg-import` is in your `package.json`.

```txt
error[cli.usage] (root): no installed importer reads theme.resolver.json (none is installed); install an importer package, for example @refractkit/dtcg-import
```

## Next steps

- [Export](export.md): The files the adapter writes, and the profile an import reads.
- [CLI](../../reference/cli.md): `refract export` and `refract import`.
