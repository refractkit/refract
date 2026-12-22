# @refractkit/dtcg-import

The **DTCG importer** for refract, 0.2 (experimental until M2.1). It turns a [DTCG 2025.10](https://www.designtokens.org/)
resolver document and its token files into a raw theme: `fromDTCG(input) → { raw, messages }`, the shape every importer
returns (R-IN-7). Core checks the raw theme like a hand-written one.

```ts
import { fromDTCG } from "@refractkit/dtcg-import";

const { raw, messages, themes } = fromDTCG({
  files: { "resolver.json": resolverText, "tokens.json": tokensText, "theme.dark.json": darkText },
});
```

- `input.files`: each file by the name the resolver's `$ref`s use, parsed or as JSON text. `input.resolver` is optional;
  without it the importer reads `files["resolver.json"]`.
- `raw`: the raw theme. `messages`: what the importer could not read, in the conventions' shape (`code`, `level`, `path`,
  `problem`, `fix`). The importer does not throw on a well-formed document.
- `themes`: the scoped `themes` children the export carried (`{ route, selector?, theme }` per name), when there are any.
  They are config, not raw theme, so they come back beside it.

The package's `package.json` declares the importer for the CLI (ADR 0009 decision 3):
`"refract": { "importers": [{ "kind": "dtcg", "patterns": ["*.tokens.json", "*.resolver.json", "resolver.json"] }] }`.

## A file with Refract's profile

A file written by `@refractkit/dtcg` carries Refract's profile (`com.refractkit.profile`, version 2). It imports to the
raw theme it was exported from: the same entries, the same values as written, the same key order, and so the same model.
Each fact is read from the one place the writer put it (see "The profile" in `@refractkit/dtcg`'s README):

- The root's `settings`, `registry` and `owners` (components, mixins, presets, font faces, brands) go back to their keys,
  and each `leftOut` entry back to its path.
- A token or group with `raw` gets that entry, whole. A made token (`origin`: a ladder step, a scale step, a derivation, a
  composite) needs nothing: its generator's entry rebuilds it.
- Any other token is read from its `$value`, plus one cell per mode value from that mode's context file. It comes back
  bare (`12`) or as an entry (`{ base, modes, $description }`). A px length and a ms time come back as numbers, the
  grammar's own form. The writer puts the authored text in `raw` when it was written another way (`"12px"`).
- A group keeps its `$description`, its other `$extensions` and its settings (`unit`). A token that is also a group
  (DTCG's `$root`) comes back as the group object: `base`, then its children, then its `modes`.
- The modifier the build generates for brand-mode brands (`generated: true`) is skipped. The brands' values are in the
  root's `owners.brands`.
- The profile's `order` puts every key back in its written place.

A **child theme** imports to the child: its `extends` and its own layer, verbatim. When it extended an object, not a named
theme or package, nothing names the parent, so the raw theme has no `extends`. The warning `import.extends-imported`
asks you to add one.

## Messages

| Code | Level | When |
|---|---|---|
| `import.no-resolver` | error | no resolver document was passed |
| `import.bad-json` | error | a file is not valid JSON (`path`: `files.<name>`) |
| `import.bad-file` | error | a file is not a JSON object |
| `import.missing-file` | error | the resolver names a file the input doesn't have (once per file) |
| `import.no-profile` | error | the document carries no Refract profile (the tokens-only import arrives with M1.T7.S4) |
| `import.profile-version` | error | the profile is not version 2 (`refract migrate` upgrades version 1) |
| `import.no-base` | error | the resolver has no `sets.base` |
| `import.bad-path` | error | a key or a profile path goes through `__proto__`, `constructor` or `prototype`; nothing is imported |
| `import.extends-imported` | warning | a child theme extended an object: there is no `extends` to write |
| `import.no-source` | warning | a token has no profile `source` (another tool added it): it is not imported |
| `import.value-unread` | warning | a token's `$value`, or one of its mode cells, could not be read: it is left out |
| `import.order-ignored` | note | the profile's `order` is neither a map nor a list |

## Edits made by another tool

The import reads a profile-bearing file as the export wrote it. An edit to a plain token's `$value`, or to one of its
mode cells, comes back. These edits are not read yet, and no message says so (a later version pins and reports them):
- a token whose profile carries `raw` (a non-hex colour, an alias, `"12px"`);
- a made token (a ladder step, a scale step);
- anything in a child theme's export (it imports from `own`).
