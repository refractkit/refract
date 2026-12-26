# DTCG import

`refract import` reads a design tool's DTCG 2025.10 file and writes the raw theme it returns.

A file exported by the [DTCG adapter](export.md) with the profile comes back as the raw theme it was written from, so a design tool's file becomes a theme you own. It is **experimental** through 0.2.x: the shape can change in a 0.2.x release, with a changelog note. The importer is its own package, `@refractkit/dtcg-import` ([the packages](export.md#rule-dtcg-packages)): no theme needs it to build. A 0.1 theme is read by [Migrate](../../reference/migrate.md), and every option of the adapter is in the [config reference](../../reference/config.md#dtcg).

## Quick start

<a id="rule-import-roundtrip"></a>
A round trip, exported and imported back into the project. Export with the profile, which keeps the authoring form (a ladder, a derivation), so the import returns the theme you wrote:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "dtcg", profile: true }],
} satisfies RefractConfig;
```

What `use` takes: [Values](../../reference/values.md#values-adapters-use).

`theme.ts` and `theme.json` side by side are `config.two-files`
(exit 2 on the next build), so give `--out` a file of its own and name it in `themes`, or delete the old theme:

```sh
npm install -D @refractkit/dtcg-import
refract export dtcg
refract import refract/dtcg/resolver.json --out imported/theme.json
```

```txt
wrote imported/theme.json (1042 bytes) from refract/dtcg/resolver.json with @refractkit/dtcg-import; the raw theme is yours from here on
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
| `--out <path>` | the file to write; its extension (`.json` or `.ts`) is the format. Default `theme.json`, the name `build` reads |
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
| `import.missing-file` | the resolver names a file the input does not have |
| `import.profile-version` | the profile is not version 2 (a version 1 file: `refract migrate` upgrades it) |
| `import.no-base` | a file with the profile has no `sets.base` |
| `import.bad-path` | a key or profile path goes through `__proto__`, `constructor` or `prototype` |
| `import.ref-refused`, `import.too-big` | a `$ref` is outside the project, absolute or a URL, or a file is over 50 MB |
| `import.bad-result` | the importer returned something that is not `{ raw, messages }` |
| `import.failed` | the importer threw, or the raw theme it returned fails core's check |

Every other `import.<code>` is a warning or a note about what the importer could not read or had to place by a guess; none stops the run (each is linked to [Messages](../../reference/messages.md)). The CLI adds `cli.write-failed` (exit 1) when the output cannot be written. The ones you meet most:

| Code | Level | When | What to do |
| --- | --- | --- | --- |
| [`import.summary`](../../reference/messages.md#import-summary) | note | always: `placed 3, unplaced 0, renamed 0 of 3 tokens` | nothing, unless a count is not what you expected |
| [`import.unplaced`](../../reference/messages.md#import-unplaced) | warning | no slot takes a token; it is kept under the profile with the reason | add a `groupMapping` entry for its prefix |
| [`import.renamed`](../../reference/messages.md#import-renamed), [`import.prefix-dropped`](../../reference/messages.md#import-prefix-dropped), [`import.prefix-kept`](../../reference/messages.md#import-prefix-kept) | note | a name was rewritten for the raw theme's name rule, or a group's prefix was dropped before the path hint (or kept to avoid a clash) | add a `groupMapping` entry to choose the name |
| [`import.value-unread`](../../reference/messages.md#import-value-unread) | warning | a value could not be read as 2025.10; the token or cell is kept under `unplaced` | write the value by hand |
| [`import.legacy-values`](../../reference/messages.md#import-legacy-values) | note | values written as older drafts were read as 2025.10 | write 2025.10 objects when you can |
| [`import.legacy-format`](../../reference/messages.md#import-legacy-format), [`import.no-tokens`](../../reference/messages.md#import-no-tokens) | warning | `{ value, type }` tokens were not read, so no token was found | [preprocess the file](#rule-import-tools) |
| [`import.edits`](../../reference/messages.md#import-edits), [`import.edited`](../../reference/messages.md#import-edited), [`import.pinned`](../../reference/messages.md#import-pinned) | note, warning | a generated value was edited in the tool; it is pinned and each line says how to undo it | [see the pin rules](#rule-import-pin) |
| [`import.group-mapping`](../../reference/messages.md#import-group-mapping) | warning | a `groupMapping` entry names a slot the slots table does not have | use a slot from the message |

## Import a file from a design tool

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

<a id="rule-figma-not-yet"></a>
> **Not built yet:** a Figma plugin for 0.2. A theme from a design tool in 0.2.0 comes through DTCG files, as above; [the next section](#take-a-file-from-a-design-tool) says what each producer's file gives.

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

## Take a file from a design tool

<a id="rule-import-tools"></a>
Refract writes DTCG 2025.10 and reads it back; a design tool is in the loop when it can read and write a 2025.10 file set (a resolver and token files, as [Export](export.md#read-the-resolver) writes). No tool has been tested end to end for 0.2.0, so the path that is proven is Refract to Refract: export, edit the files or let a tool edit them, import. For a tool that exports its own variables (Figma variables through a plugin, Tokens Studio, Style Dictionary), what comes in depends on the file it writes:

| The file | What `refract import` does | The messages |
| --- | --- | --- |
| DTCG 2025.10 with the profile (Refract's own export) | the raw theme it was exported from, edits pinned | `import.edited`, `import.pinned` |
| DTCG 2025.10 from any producer | tokens only, placed by path hints; modifiers become modes | `import.summary` (`placed 3, unplaced 0`), `import.renamed` |
| An older DTCG draft: colours as `"#4c6ef5"`, dimensions as `"8px"` | read as 2025.10 values | note `import.legacy-values`, listing the tokens |
| `{ value, type }` tokens (Tokens Studio, Style Dictionary 3) | not read | warnings `import.legacy-format` and `import.no-tokens`: preprocess with `@tokens-studio/sd-transforms`, or let Style Dictionary 4 write `$value` and `$type`, then import again |

<a id="rule-import-file-names"></a>
The command picks the importer by the file's name: `*.tokens.json`, `*.resolver.json` and `resolver.json` are the DTCG importer's. A file with another name (`tokens.json` from a plugin, `variables.json`) is refused with `cli.usage` until you rename it or write `--with dtcg`, which runs the importer on any file:

```sh
refract import figma-variables.json --with dtcg --out imported/theme.json
```

<a id="rule-import-legacy-today"></a>
> **Note:** in 0.2.0 a refused `{ value, type }` file still writes an empty raw theme (18 bytes) and exits 0, with the two warnings above; read the warnings, not the exit code (pending: the command is to write nothing and fail). The older-draft case is only a note and writes the theme.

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
    "importers": [{ "kind": "dtcg", "patterns": ["*.tokens.json", "*.resolver.json", "resolver.json"] }]
  }
}
```

<a id="rule-importer-call"></a>
The call is the whole contract. The package's default export is the function (the CommonJS build is read first), core calls it as `(input, options)` and the package must be a direct dependency of the project. `input` is `{ resolver, files }`: the text of the file you ran `import` on, and the text of every file its `$ref`s name, by the name the `$ref` uses. `options` is `{ load, file }`: the loader of `extends` that `build` uses, and the file the raw theme will be written to. The result may also carry `themes` (scoped children) and `pins`. A complete importer for a `*.colors.json` file of names and hex strings:

<!-- docs-check: skip plain JavaScript run by node, outside the project's theme files -->
```js
// node_modules/acme-colors-import/index.js
export default function fromColors(input, options) {
  const doc = JSON.parse(input.resolver); // { "brand": "#4c6ef5", "text": "#1f2937" }
  const messages = [];
  const colors = {};
  for (const [name, value] of Object.entries(doc)) {
    if (typeof value === "string") colors[name] = value;
    else messages.push({ code: "acme-colors.skipped", level: "warning", path: name, problem: `${name} is not a colour string`, fix: "write a hex string" });
  }
  return { raw: { colors }, messages };
}
```

```json
{
  "name": "acme-colors-import",
  "type": "module",
  "main": "./index.js",
  "refract": { "importers": [{ "kind": "acme-colors", "patterns": ["*.colors.json"] }] }
}
```

With the package in the project's `devDependencies`, `refract import brand.colors.json` writes `theme.json` (the bin adds `format: 2`) and prints the importer's messages:

```txt
warning[acme-colors.skipped] size: size is not a colour string; write a hex string
wrote theme.json (83 bytes) from brand.colors.json with acme-colors-import; the raw theme is yours from here on
```

<a id="rule-import-programmatic"></a>
`@refractkit/dtcg-import` exports `fromDTCG(input, options?)`, which returns `{ raw, messages }` (and `themes`, `edits`
and `pins` when there are any). `options.groupMapping` places a group of a file without the profile by hand.

## Common mistakes

### Importing with no importer installed

The command is `refract import refract/dtcg/resolver.json`. The importer is found when `@refractkit/dtcg-import` is in your `package.json`.

```txt
error[cli.usage] (root): no installed importer reads resolver.json (none is installed); install an importer package, for example @refractkit/dtcg-import
```

## Next steps

- [Export](export.md): The files the adapter writes, and the profile an import reads.
- [CLI](../../reference/cli.md): `refract export` and `refract import`.
