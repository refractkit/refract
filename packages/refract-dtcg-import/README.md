# @refractkit/dtcg-import

The **DTCG importer** for refract, 0.2 (experimental until M2.1). It turns a [DTCG 2025.10](https://www.designtokens.org/)
resolver document and its token files into a raw theme: `await fromDTCG(input, options?) → { raw, messages }`, the shape every importer
returns (R-IN-7). Core checks the raw theme like a hand-written one.

```ts
import { fromDTCG } from "@refractkit/dtcg-import";

const { raw, messages, themes } = await fromDTCG({
  files: { "resolver.json": resolverText, "tokens.json": tokensText, "theme.dark.json": darkText },
});
```

- `fromDTCG` is async: it builds the pinned raw theme to check every pin (see "An edit is pinned"), through core's `@theme-registry/refract/build`, the peer dependency. Nothing else of the import needs a build.
- `options.load`: how a child theme's `extends` parent is read, as core's `load` build option does (a target `{ kind: "file", path }` or `{ kind: "package", name }` to a raw theme, or `{ theme, format }`). `options.file`: the file the raw theme will be written to, for a relative `extends`. A pin in a child is checked by building it, so without `load` a child's edits are not pinned.
- `options.groupMapping`: places a group of a file without the profile by hand (see "A file without the profile").
- `input.files`: each file by the name the resolver's `$ref`s use, parsed or as JSON text. `input.resolver` is optional;
  without it the importer reads `files["resolver.json"]`.
- `raw`: the raw theme. `messages`: what the importer could not read, in the conventions' shape (`code`, `level`, `path`,
  `problem`, `fix`). The importer does not throw on a well-formed document.
- `themes`: the scoped `themes` children the export carried (`{ route, selector?, theme }` per name), when there are any.
  They are config, not raw theme, so they come back beside it.
- `edits`: the cells another tool changed, `{ path, raw, cell, old, new, file, applied, readable }` each, when there are any (see "Edits made by another tool").
- `pins`: the edits the import kept in the raw theme, `{ path, cell, old, new, unpin }` each, when there are any (see "An edit is pinned").

The package's `package.json` declares the importer for the CLI (ADR 0009 decision 3):
`"refract": { "importers": [{ "kind": "dtcg", "patterns": ["*.tokens.json", "*.resolver.json", "resolver.json"] }] }`.

## From the command line

`refract import <file>` (core's verb, ADR 0009 decision 3) runs this importer when the file's name matches a pattern above (`--with dtcg` runs it on any file) and writes the raw theme it returns:

- The output is `theme.json` (or `theme.ts` with `--format ts`), the names `refract build` reads; `--out <path>` names another file and its extension (`.json` or `.ts`) is the format. An existing file is kept unless `--force`.
- The input is the resolver and every file its `$ref`s name: relative paths to regular files inside the project, at most 50 MB each. An absolute path or a URL is refused.
- `options.load` is the loader `refract build` uses for `extends` (a relative file, a package and its subpath exports), and `options.file` is the file the raw theme is written to, so a child theme's relative `extends` is read from there. A child's `extends` is kept as the export recorded it: write the child beside its parent, or the check that runs before the write says the parent is not found.
- Core's check runs on the raw theme before it is written; a message with level error (the importer's or the check's) writes nothing and exits 1. Each pin prints a line with its `unpin`.
- A `themes` child is written beside the output as `theme.<name>.json`, and the line to add to `themes` in `refract.config.ts` is printed. Nothing is written into the config.

The way back is `refract export dtcg`: a build of the config's dtcg adapter instances.

## A file with Refract's profile

A file written by `@refractkit/dtcg` with `profile: true` (the default output has none, and imports as tokens only) carries Refract's profile (`com.refractkit.profile`, version 2). It imports to the
raw theme it was exported from: the same entries, the same values as written, the same key order, and so the same model.
Each fact is read from the one place the writer put it (see "The profile" in `@refractkit/dtcg`'s README):

- The root's `settings`, `registry` and `owners` (components, mixins, presets, font faces, brands) go back to their keys,
  and each `leftOut` entry back to its path.
- A token or group with `raw` gets that entry, whole. A made token (`origin`: a ladder step, a scale step, a derivation, a
  composite) needs nothing: its generator's entry rebuilds it.
- Any other token is read from its `$value`, plus one cell per mode value from that mode's context file. A token with no `source` is at its own path; a token with no profile at all (added by another tool) is placed there too, and an edit to a plain token is applied with no `import.edited` (it has no `written`). It comes back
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
| `import.no-resolver` | error | no resolver document, and not exactly one token file (or a `tokens.json`) to import alone |
| `import.bad-json` | error | a file is not valid JSON (`path`: `files.<name>`) |
| `import.bad-file` | error | a file is not a JSON object |
| `import.missing-file` | error | the resolver names a file the input doesn't have (once per file) |
| `import.profile-version` | error | the profile is not version 2, or the file carries 0.1's profile (`com.theme-registry.refract.profile`, version 1): `refract migrate <file>` upgrades it (it reads the file as the 0.1 theme it was written from and writes a 0.2 theme) |
| `import.no-base` | error | the resolver has no `sets.base` (a file with the profile) |
| `import.bad-path` | error | a key or a profile path goes through `__proto__`, `constructor` or `prototype`; nothing is imported |
| `import.extends-imported` | warning | a child theme extended an object: there is no `extends` to write |
| `import.value-unread` | warning | a token's `$value`, or one of its mode cells, could not be read: it is left out |
| `import.no-tokens` | warning | a file without the profile has no token with a `$value` (an empty file, a lone resolver with no sources, a legacy file) |
| `import.legacy-format` | warning | tokens are written `{ value, type }` (Style Dictionary's own format, an older draft, Tokens Studio's), not read: write `$value` and `$type` |
| `import.tokens-studio` | warning | tokens use Tokens Studio's own `$type`s (`spacing`, `borderRadius`, `fontSizes`, `boxShadow`…): kept under `unplaced`; convert with `@tokens-studio/sd-transforms` |
| `import.unplaced` | warning | tokens are in no slot (no slot takes the `$type`, no hint matched, a tie, no `$type`, an address already taken, an unreadable alias): kept under `unplaced`, each with its reason; the fix is a `groupMapping` entry |
| `import.alias-unplaced` | warning | a token aliases a token that is unplaced, a mixin or not in the files (it holds the value as a literal, or is kept unplaced) |
| `import.alias-cycle` | warning | tokens alias each other in a cycle: kept under `unplaced` |
| `import.value-unread` | warning | a token's value could not be read (the token is kept under `unplaced`) |
| `import.composite-modes` | warning | a composite has another value in a mode: a mixin takes no mode cell, so the cell is kept under `unplaced` |
| `import.group-mapping` | warning | a `groupMapping` entry names a slot the table does not have; it is ignored |
| `import.resolver-skipped` | warning | something of the resolver was not applied: a set or modifier `resolutionOrder` leaves out, an entry it cannot read, a pointer source |
| `import.tokens-studio-sets` | warning | a Tokens Studio single-file export (`$themes`, `$metadata`): its sets are top-level keys, so aliases cannot resolve; export one file per set, or use `@tokens-studio/sd-transforms` |
| `import.pinned` | note, warning | an edit was kept in the raw theme: `<path> (<cell>): <old> → <new>, kept as …`; `path` is where the pin is, `fix` how to unpin it (see "An edit is pinned") |
| `import.edited` | note, warning | a cell's `$value` differs from the profile's `written` beyond the kind's tolerance, or a file added a cell (see "Edits made by another tool"): a note when the edit is applied (a plain token), a warning when it is not or cannot be read; `path` is the raw path |
| `import.edits` | note | the summary: how many edits were found, applied and not applied |
| `import.alias-inlined` | note | a tool replaced aliases by the values they resolve to: not an edit |
| `import.unit-changed` | note | a length written in rem for px, or the reverse, at 16 px per rem: not an edit |
| `import.deleted` | note | cells of the profile are gone from the files |
| `import.context-unmatched` | warning | a modifier context the export did not declare (added or renamed by another tool): its files are not compared |
| `import.unbuildable` | warning | a plain token's value in the files does not build (the build error is in the message); the raw theme keeps it as written, and the pins are verified without it |
| `import.no-source` | warning | a token another tool added under a group the profile carries (a generator's, or a context cell with no base token): it is not placed, the group is rebuilt from its raw entry |
| `import.renamed` | note | a name was written as the grammar's name rule needs it: normalised (`Brand Blue` is `brand-blue`), joined (a slot holds tokens one level deep), a reserved name (`base`, `default`, `at`, `unit`, `step`, `var`… and `on` under a colour) given a trailing `_`, a modifier named `brand` made `brand_` |
| `import.prefix-kept` | note | dropping the prefix before a hint would have clashed with another token, so the prefix stays in the name (`filled-button-container`); one note per prefix |
| `import.context-only` | note | a token exists only in a context that is not the default: it is the base |
| `import.line-height-px` | note | a line height number above 4 was read as px (Figma writes pixels as numbers) |
| `import.scheme-guessed` | note | a value of the `theme` mode other than `light` or `dark` got a colour scheme guessed from its name (`dark`, `night` are dark) |
| `import.prefix-dropped` | note | the segments before a path hint were dropped (`md.sys.color.primary` is `colors.primary`); one note per prefix |
| `import.legacy-values` | note | older-draft values (hex strings, `"16px"`, `"200ms"`) were read as 2025.10 values |
| `import.opacity-percent` | note | an opacity above 1 was read as a percentage (Figma's 0 to 100) |
| `import.colour-lifted` | note | a colour inside a shadow or a gradient became a colour token (`colors.shadow-md-color`): a structured field holds a reference |
| `import.summary` | note | placed, unplaced and renamed counts, once per tokens-only import |
| `import.order-ignored` | note | the profile's `order` is neither a map nor a list |

## A file without the profile

A DTCG file from any other tool (a Style Dictionary build, a Figma variables export) imports as **tokens only**: the raw theme core builds
with no error. No generator, ladder or derivation is guessed; values are literals. A token with no `$type` takes the nearest group's (DTCG 2025.10 group type inheritance), and a colour with no `alpha` is opaque, so the plain default export of `@refractkit/dtcg` imports here. Messages of one kind are one message that lists the paths.

```ts
const { raw, messages } = await fromDTCG({ files }, { groupMapping: { misc: "layout.sizes" } });
```

- **The resolver** is read as DTCG 2025.10 reads it: `resolutionOrder` when present (else every set, then every modifier), sources in order
  (a file, a set, or tokens written inline), a later source over an earlier one. A modifier's default context is applied to the base; its
  other contexts are the tokens' `modes` cells. A resolver with modifiers and no sets imports. With no resolver, one token file imports
  alone (`files["tokens.json"]`, or the only file). Anything not applied has an `import.resolver-skipped` message.
- **Modes.** Each modifier is a registry mode: `modes.<name>: { values: [...contexts], default }`, names kebab-cased. A modifier whose
  contexts are `false` and `true` is an on/off mode (`values: [true]`, the `false` file is the base); on by default it is `values: [on, off]`
  with `default: on`. No binding is guessed. A modifier with one context folds into the base (no one-value mode). A modifier named `brand`
  (any case) is `brand_`: `brand` is the generated brand mode's name. The theme mode gets a guessed `scheme` for a value that is not
  `light` or `dark`. A token found only in a non-default context is the base (`import.context-only`). When a default context overrides an
  earlier value, the other contexts get a cell with the earlier value; a set later in `resolutionOrder` than a modifier wins in every
  context. Two modes that both have a cell for a token get the combination written under the first cell.
- **Placement.** A token's `$type` picks the slots that take it (an alias without one takes its target's), then the slots' path hints
  (`@theme-registry/refract/slots.json`) choose: a hint matches whole path segments anywhere in the path (colours too; camelCase is
  kebab-cased first), the longest match wins, a slot's weak hints count only when no strong hint matches. The segments before the hint
  are dropped, the segments after it are the member name; when the hint is the last segment, the segment before it and the hint word name
  the token (`control.padding` is `layout.spacing.control-padding`). When dropping the prefix would clash with another token, the prefix
  stays in the name (`import.prefix-kept`) and nothing is unplaced for it. A `color` needs no hint. A number whose strong hint names a length slot
  (`spacing.4`) is a length, read as px.
- **Names** are written as the grammar's name rule needs them (letters, digits, `-`, `_`): kebab-cased, and two paths with one name are
  a clash (the second is unplaced). A name the grammar reserves (the table in ADR 0002 decision 4: `default`, `at`, `unit`, `step`,
  `harmony`, `external`, `var`, `local`, `literal`, `ratio`, `px`…, read from core's `RESERVED_TOKEN_NAMES`) gets a trailing `_`. A slot holds tokens one level deep, so a longer path is joined with `-`; a colour is a token and its
  children, and `.base` or `$root` there is the colour's own value (`colors.brand-primary: { base, hover }`). Anywhere else a member named
  `base` is written `base_`.
- **Units.** A `{ value: 16, unit: "px" }` in a slot that reads rem or em (`typography.fontSize`, `letterSpacing`) or no unit
  (`lineHeight`) is written `"16px"`; a composite's members follow the same rule through the slot of the same name (`letterSpacing: 2px`
  is `"2px"`). An opacity group whose largest value is above 1 is read as percentages (decided per group); a line height number above 4
  is px (`import.line-height-px`). Under a strong hint or a `groupMapping`, a `number` reaches the font weight, integer and length slots
  and a `string` reaches the font family slot (Figma writes them so).
- **Older drafts.** Hex-string colours and `"16px"` / `"200ms"` strings are read, with one note. Tokens Studio types and `{ value, type }`
  files get a warning that names the form and the fix; they are never an empty result without a message.
- **Aliases.** `{a.b}` and `{ "$ref": "#/a/b" }` become `{ ref: "<placed path>" }`. An alias to an unplaced token or a mixin holds that
  token's value as a literal.
- **Composites.** A `typography` or `border` token is a foundation mixin: `typography.mixins.<name>` (a leading `typography` or
  `text` segment is dropped), `borders.mixins.<name>`. Its mode cells are kept under `unplaced[<path>] = { modes }`.
- **Shadows and gradients** hold colours as colour tokens, so a literal colour inside one is written as a token (`import.colour-lifted`):
  one colour token per field, its base the literal, its mode cells the cells' colours, so the shadow keeps one reference; a taken name
  gets a numeric suffix.
- **Where it came from.** Every placed entry's `$extensions["com.refractkit.profile"]` is `{ source: "<its raw path>", name?: "<the
  producer's DTCG path, where it differs>", ids?: { figma } }` (ADR 0002 decision 4). A renamed mode and its values are recorded in
  the raw theme's top-level `$extensions["com.refractkit.profile"].modeNames` (`{ <mode>: { name, values?: { <value>: <original> } } }`).
- **Ids and notes.** A token's `$description` and `$extensions` stay on its entry; Figma's `variableId` is also written as the entry's
  `$extensions["com.refractkit.profile"].ids.figma`, which the exporter writes back; `$deprecated` is kept as `.deprecated`.
- **Unplaced.** A token no slot takes stays under the raw theme's top-level `$extensions["com.refractkit.profile"].unplaced`, keyed by DTCG
  path, as one shape, `{ token?, modes? }`: the token as written (absent when the token is placed and only some of its mode cells could
  not be kept), and the cells it has in each mode, as written. The export writes that setting back
  to the root's `settings`, so a re-export keeps it.
- **`groupMapping`.** `{ "<path prefix>": "<slot path>" }` places every token under a prefix of one or more whole segments in that slot
  (`layout.sizes`, `colors`, `typography.fontSize`…), naming each after the rest of its path; the longest prefix wins, and it wins over
  hints. The slot must take the token's `$type`, or the token stays unplaced with a message. A composite takes a slot of its own
  domain, or `<domain>.mixins`.

## Edits made by another tool

Every token of an export carries `written` (`@refractkit/dtcg`'s "The profile"): the value it exported in each cell a file
prints. The import compares each cell's `$value` with it, and reports every cell another tool changed. What happens to the
edit depends on the token:

- A **plain** token (no `raw`, no `origin`, no group above carrying `raw`) is read from its `$value`, so its edit is
  **applied** to the raw theme and listed (`applied: true`).
- Any other token is rebuilt from its `raw` or its generator (a ladder or scale step, a derivation, a composite, a member
  of a group that carries `raw`), and every token of a child theme's export imports from `own`. Its edit is listed and
  **not applied** (`applied: false`): the raw theme is what the profile says. It is **pinned** instead (see "An edit is pinned").

A cell counts as edited when its `$value` differs from the `written` for it beyond the kind's tolerance, never by
comparing with a re-derivation: a seed changed in a tool that doesn't know the profile leaves every derived cell equal to
its `written`, so none of them is reported, and a tool that re-serialises values reports nothing. Both sides are read to
one form first (`src/tolerance.ts`):

| Kind (`$type`) | Edited when |
|---|---|
| `color` | a channel (read in 8 bits) differs by more than one step, or alpha does. A hex string, a colour in `srgb-linear`, `display-p3`, `oklab`, `oklch`, `hsl` or `hwb`, and a `hex` that disagrees with the components are read as the main import reads them (the valid `hex` wins). Another space is compared in its own space, a hue wrapping at 360 |
| `dimension` | another unit, or `\|Δ\| > 0.001` in the same unit; `"12px"` is `{ value: 12, unit: "px" }`; px and rem that are equal at 16 px per rem are not an edit |
| `number`, `fontWeight` | `\|Δ\| > 1e-6 × max(1, \|written\|)`; a named weight against a number is an edit |
| `duration` | another unit, or `\|Δ\| > 0.5` ms (`0.0005` s) |
| `cubicBezier` | any of the four `\|Δ\| > 0.001` |
| `fontFamily`, `strokeStyle` keywords, strings | not equal after trimming; a family list item by item |
| composites | any member by its own kind; arrays by position, a length change is an edit |

`$type` is read from the token, else from the groups above it, else (in a context file) from the base token. An alias is
compared as text, trimmed and without `.$root`; an alias a tool replaced by the value it resolves to (in that cell, through
chains, member by member for a composite) is **not** an edit. A combination cell (`theme=dark,tone=danger`) is in no file, so no tool
can edit it. A cell a file holds that the profile did not write (a dark value added to a ladder step) is an edit with
`old: undefined`. A context the export did not declare (the modifier's profile lists its `contexts`; a context a tool added or renamed) is a
warning (`import.context-unmatched`) and its files are not read, for a plain token's cells too. (A file written before the modifier listed its contexts is
judged by the cells its `written` knows.) A token with no `written` is a plain one (Q1374): its edit is read from its `$value` and applied, and it is not listed.

`edits` holds one entry per cell: `{ path, raw, cell, old, new, file, applied, readable }`.

- `path`: the token's DTCG path (a `$root` token at its group's path).
- `raw`: the raw path to change to keep the edit. The token's entry (`colors.border`), `<entry>.base` when the entry is
  `{ base, modes }`, `<entry>.ladder` for a bare seed, the cell's entry `<entry>.modes.<mode>.<context>` for a context
  cell, and for a generator's step the generator (`colors.neutral.ladder`; the step is the last segment of `path`, pinned by `at`).
- `cell`, `old`, `new`: the cell's key, the `$value` the profile wrote, the `$value` now (as in the files).
- `readable`: `false` when the new value is one this import cannot read; it is never applied and never pinned.

Messages: one `import.edited` per cell that is not kept (`path` the `raw` path; level `note` when applied (only for a file that carries `written` on a token the import reads from its `$value`: an export before step 251), `warning` when not
applied or not readable; `problem` `<cell>: <old> → <new>` as `#66656b → #99636b` or `16px → 18px`; `fix` names the file and
the raw place; a pinned cell's is the `import.pinned` below), one `import.edits` summary note (`N edits found: A applied, B not applied`, or `A applied, P pinned, K not kept` when any was pinned), and grouped notes for what is not an
edit: `import.alias-inlined`, `import.unit-changed` (px for rem), and `import.deleted` (a cell the files lost: a made
token or cell is rebuilt from the profile; a token no file holds is left out, and one removed from every file leaves nothing to compare;
a plain token or plain cell has no `written` and is not listed).

### An edit is pinned

Each readable edit the import does not apply is written into the raw theme, so the edit is kept (ADR 0009 decision 3), but
only when the pin is **verified** (Q1164): the pinned raw theme is built (core's `build`, no adapters) and its model compared,
cell by cell, with the model of the import without the pin. Only the edited cells and the tokens that read them may differ,
and each pinned cell must **show the edit** (a colour within one 8-bit step of the file's; any other value by its numbers and
text, at 16 px per rem). A pin that does not build, moves any other cell, or does not show its edit (another pin of the run
decides it) is undone, and its edit stays an `import.edited` warning whose `fix` says why and what to write by hand. The pins
are verified together first; when that fails each is checked alone, and the ones that hold are verified together, so the good
pins stay (a pin that fails costs one build). The result is deterministic. A pinned step or cell **stops following the
seed**: it is the value the other tool wrote, until the pin is removed.

The imported raw theme is built once even when no edit was found. A plain token has no `written`, so an unbuildable value of it
(an opacity of 1.3) cannot be undone to the value the export held: the raw theme keeps it as the file has it, and `import.unbuildable`
(a warning on its path, with the build error) says so. The pins are verified against a copy without that entry, so one bad plain value
does not hold the others back. An applied edit of a file written before step 251 (a plain token with `written`) is still undone, the value
the profile wrote stays, and its `import.edited` becomes a warning naming the build error.

- A **ladder step** is pinned with `ladder.at`. A **default** edit is every context without a cell of its own (the files
  resolve them to the base), so it goes in the token's `ladder` (`colors.brand.ladder.at.600`), and each context that has its
  own written cell and was not edited to that colour is pinned back to the colour it had, as `ladder.at` in that cell's entry.
  A **mode cell's** edit is `ladder.at` inside that cell's entry (`colors.brand.modes.theme.dark.ladder.at.600`): only `at`
  is written there, it merges with the token's ladder (with or without a seed in the cell), and nothing of the ladder is
  copied. A bare `ladder: "#6d28d9"` seed becomes `{ base: "#6d28d9", ladder: { at } }`; editing the seed itself is a literal
  in its place (the entry's `base` once a step of it was pinned in the same run). A seed pin says how many tokens follow it.
- A **scale step** is pinned with `scale.at`, the same way (the default cell's edit in the token's `scale`, a mode cell's in that cell's
  entry, other cells with their own written value pinned back). A number of px is written as a number, a time as a number of ms, and a
  length in `rem` or `em` as the string in its unit (`"2rem"`; a rem is never converted, the root size is the theme's). A scale written as a
  shorthand becomes the object form to hold the pin (`scale: 1.25` is `{ ratio: 1.25, at }`, a factor map `{ factors, at }`); a pin alone
  on such a scale is undone by restoring the shorthand whole (``restore `layout.spacing.scale` to 1.25``), so the raw theme comes back as
  it was (Q1189). When other pins share the scale, each unpin names its own leaf (``delete `layout.spacing.scale.at.lg` ``), and the last
  one undone leaves `{ ratio, at: {} }`: the same model and another export, as for a ladder.
- **Any other** made or `raw` cell becomes a literal where it already lives: a `{ base, modes }` entry's `base` for `default`
  (its mode cells stay; so does a group's `palette`), the cell's entry in a group's mode-first table
  (`colors.accent.modes.theme.dark.subtle`) or in the token's own `modes` table, and a bare value becomes `{ base, modes }`. An
  alias or a derivation (a `contrast` pick too) whose cell was edited becomes a literal there; an edit to another alias is kept
  as the alias. A colour is written as hex (`oklch(...)` becomes `#1ae61a`). A cell that held a number takes a number: a length
  of 14 px is `14`, and 1.125 rem, which the export writes for 18 px, is `18` (16 px per rem; the line says so). A composite is
  written whole, without a member the export filled in and the raw theme did not have.
- A **child theme's** edit is pinned into the child's own layer, in the same forms, so it stays a delta on the parent; the
  check builds the child through `options.load` (without it the warning says to pass it). A step of a parent's bare
  `ladder: "#…"` is not pinned: the warning gives the form to write in the child, `{ base: <the parent's seed>, ladder: { at } }`.
- Not kept (the warning's `fix` says why): a step of a `harmony` (no pin form yet: its steps are generated and a
  token of the same name would clash), a ladder or scale step whose new value is an alias (a scale step takes a number or a px/rem/em length), the ladder's own (anchor) step, which
  re-anchors the ladder, a pin that does not build (a literal colour inside a shadow), and any pin of a theme the import
  itself cannot build. A mixin's edit is checked by the build only (the model has no mixin values to compare).
- `import.pinned` is a **warning** when the pin replaces a value the raw theme had in that place (a literal, a seed, a
  reference, an `at`, a derivation) and a **note** when it adds a place. The line says "in the base" only where the entry has one.

`pins` has one `{ path, cell, old, new, unpin }` per pinned cell: the token's path, the cell key, the old and new value as a
person reads them (`#c9c8ce`, `16px`, `{colors.neutral.700}`, `(none)` for a cell a file added), and `unpin`, the sentence that
undoes it. **Each `unpin` is independent** of the others (Q1168): it is computed against the final raw theme, as the difference
to the same theme without that pin, so executing any one of them, alone or in any order, restores that cell only. It is
``delete `colors.brand.ladder.at.600` `` (the leaf the pin made), ``restore `colors.brand.ladder.at.600` to {"l":80,"c":0.5}``
(the author's value the pin replaced), or, for the first pin on a bare seed, the sentences that give the seed back
(``restore `colors.brand.ladder` to "#6d28d9"; delete `colors.brand.base` ``); when other pins share the entry it names the
leaf. Several operations are joined by `; `, each ``delete `path` `` or ``restore `path` to <JSON>``. For a composite, `old` and
`new` are the changed members (`[0].blur: 0px`). Following every `unpin` and building again gives the model of the export; when
two pins shared a bare seed, the last one undone leaves it as `{ base, ladder: { at: {} } }`, the same model and another
export. A child's seed pin gives the seed back as the hex the profile wrote (the parent's own text is only in the parent). Each
pin is one `import.pinned` note or warning (`path` where the pin is, `fix` the unpin sentence) in place of that cell's `import.edited`.

A cell a context file **adds** (a token the profile did not write there) is applied when its token carries a profile `source`
(the import reads it) and is pinned otherwise, so the raw theme has it either way.
