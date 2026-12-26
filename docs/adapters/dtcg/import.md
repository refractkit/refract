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
| `import.missing-file` | the resolver names a file the input does not have |
| `import.profile-version` | the profile is not version 2 (a version 1 file: `refract migrate` upgrades it) |
| `import.no-base` | a file with the profile has no `sets.base` |
| `import.bad-path` | a key or profile path goes through `__proto__`, `constructor` or `prototype` |
| `import.ref-refused`, `import.too-big` | a `$ref` is outside the project, absolute or a URL, or a file is over 50 MB |
| `import.bad-result` | the importer returned something that is not `{ raw, messages }` |
| `import.failed` | the importer threw, or the raw theme it returned fails core's check |

Any other `import.<code>` is a warning or a note about what the importer could not read or had to place by a guess. The CLI
adds `cli.write-failed` (exit 1) when the output cannot be written.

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
> **Not built yet:** Figma. A theme from a design tool in 0.2.0 comes through DTCG, as above.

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
