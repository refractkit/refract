# The adapter contract
<!-- template: guide -->

The reference for writing an adapter: the one entry of core an adapter imports, the spec `defineAdapter` checks, what `print` receives, and how to read the model.

Look a key up here instead of reading the source of the adapters Refract ships; [Write an adapter](write-an-adapter.md) builds one from nothing.

<a id="rule-contract-freeze"></a>
The contract is **frozen**, and grows by [levels](#rule-spec-api): level 1 came with 0.2.4, level 2 with 0.2.8. A stable export or member changes or goes only in a minor `0.x` release with a migration note (`0.3.0`, say), never in a patch; a new export, a new member of `core` or an optional field may arrive in any release. A few parts stay experimental: they are marked `@experimental` in the types, and a `0.2.x` patch may change them, with a changelog note ([the list](#rule-contract-experimental)).

<a id="rule-contract-experimental"></a>
These stay experimental:

| What | Until |
| --- | --- |
| the part queries `core.entries`, `core.resolve`, `core.contexts` and `core.mergeEntries`, with `PartContext`, `PartEntry` and `Resolved` | the React Native adapter |
| `contract` in the adapter spec | the styled-components adapter |
| `ScopeInfo`, `ScopeCopy` and the model's `scope` and `scopes` | scoped themes print their rule changes |
| what follows from how CSS works: `context.tokens`, `context.containerOrder` and `context.nests`; a varying value's `hash`, `at`, `suffix`, `fallback` and `unlisted`, with the `"fallback"` and `"unlisted"` leaves; an owner's `selector`; a mode's `pad`, `padded`, `flip` and `generated`; `core.surfaceSubjects` and `SurfaceSubjects` | the SCSS and styled-components adapters |
| `Message`, `Edit` and `Suggestion` | an adapter needs them frozen |
| the option builder's own workings: what a node holds (`tag`, `opts`, `partial()`, `props`, `item`, `values` and the rest), and `missingEdit`, `missingHint`, `tsOptional` and `tsRequired` of a `Prop`. The builder functions, `Infer` and the node types' names are stable | no date |
| the derivation data (`model.derivations` and the `Derivation*` types), the browser floor (`floor`, `AdapterFloor`), `ctx.raw`, `ctx.layers`, `ctx.subpath`, `themePeers`, and the queries for tools `core.checks`, `core.tokenInfo`, `core.uncovered` and `core.twinsOf`, with `ColourCheck` and `TokenInfo` | no date |

## Quick start

The smallest adapter names itself, says which kinds of value it prints and returns the files to write:

```ts
import { defineAdapter } from "@refractkit/core/adapter";

export default defineAdapter({
  name: "paths",
  capabilities: { kinds: ["color", "length", "number", "string"], cascade: "tokens" },
  print(model, core) {
    return [{ path: "paths.txt", contents: `${core.values(model).map((t) => t.path).join("\n")}\n` }];
  },
});
```

The sections below say what each part of that is: [the entry](#rule-contract-entry), [the spec](#rule-spec-required) and [the call](#rule-call-print).

## The entry

<a id="rule-contract-entry"></a>
The contract is the `./adapter` entry of core, `@refractkit/core/adapter`: `defineAdapter`, the model's own types, and
the types an adapter writes against. It is the one public contract: Refract's CSS, JSON and DTCG adapters use nothing
else, and a third-party adapter has no other door.

<a id="rule-contract-translator"></a>
An adapter is a translator. It receives the finished model, whole and read-only, with core's helpers, its options and
its output folder. It never changes a value or a winner. It chooses what to read and how to
spell it, and may write any file under its output, a file of its own included.

<a id="rule-contract-no-subsystems"></a>
There is no third-party subsystem API in 0.2: a theme cannot register a new foundation. The contract here is for
outputs only.

## The spec

<a id="rule-spec-required"></a>
`defineAdapter(spec)` checks the spec once and returns the adapter. It throws on a spec that cannot print. Three things
are required:

- `name`: the short name of the adapter, a non-empty string.
- `capabilities`: what the adapter prints (below).
- `print(model, core, ctx)`: returns the files to write, `[{ path, contents }]`, or a promise of them.

<a id="rule-spec-optional"></a>
These are optional:

| Key | What it is for |
| --- | --- |
| `exports(model, core, ctx)` | the subpaths the instance adds to the generated package's `exports` (`{ "./tokens.txt": "tokens.txt" }`: the subpath, then the file or pattern it reaches, both relative to the instance's folder, with or without the leading `./`), and to the manifest's `outputs` |
| `defaults` | the effective defaults of the options, listed first in the manifest's `outputs.<instance>.options` |
| `markup(model, core, ctx)` | the class side of the manifest's own entries, for a CSS-family adapter |
| `contract(model, core, ctx)` | the adapter's own markup or type contract for a non-class output, listed in `manifest.json` under `outputs.<instance>.contract` |
| `floor(files)` | the browser floor of what the instance printed, for an adapter with a browser target |
| `options` | the schema the build checks an instance's options with, built with `@refractkit/core/options`; see [below](#rule-spec-options) |
| `api` | the contract level the adapter is written for ([below](#rule-spec-api)); absent is `1` |
| `peers` | the packages the printed files import, with their version ranges ([below](#rule-spec-peers)) |
| `themePeers` | the packages the printed files import because the theme names them ([below](#rule-spec-peers)) |
| `codes` | the message codes the adapter reports, `{ "<name>.<code>": { level, doc? } }`: the config's `messages` can set them ([Declare your message codes](write-an-adapter.md#declare-your-message-codes)) |

<a id="rule-spec-options"></a>
Give `options` a schema and the build checks each instance's options against it, as it does for a built-in adapter: a wrong value gets the shape messages, a key the schema does not have gets `config.adapter-option` with the nearest option named, and the build does not print `config.adapter-unchecked`. Build the schema with `@refractkit/core/options`: `obj`, `str`, `num`, `bool`, `lit`, `oneOf`, `arr`, `rec`, `choice` and `unknown`, with `opt` and `req` for a key. In `obj`, a bare node (`header: str()`) is a **required** key and `opt(str())` an optional one. The node types (`AnyNode`, `ObjNode`, `Prop`) and `Infer<node>`, the TypeScript type of a node, come from `@refractkit/core/options` too (and the types from `@refractkit/core/adapter`). The root must be an `obj`. Both entries are frozen with the rest of the contract.

```ts
import { defineAdapter } from "@refractkit/core/adapter";
import { obj, oneOf, opt, str } from "@refractkit/core/options";

const options = obj({ header: opt(str()), names: opt(oneOf(["path", "identifier"])) });

export default defineAdapter({
  name: "plain",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  options,
  print: (model, core, ctx) => {
    // ctx.options is { header?: string; names?: "path" | "identifier" }, plus core's skip
    return [{ path: "tokens.txt", contents: ctx.options.header ?? "" }];
  },
});
```

<a id="rule-spec-options-core-keys"></a>
Core owns these keys of every instance: `use`, `name`, `theme`, `out`, `skip`, `minify`, `banner` and `tokens`. Leave them out of the schema: the build never hands them to it (`skip` is still in `ctx.options`, typed `readonly string[] | undefined`, and core checks what it holds). Any other key, whatever a built-in adapter calls it (`files`, `shadow`, `modes`, `prefix`), is your schema's: core applies none of the built-ins' option shapes to a package adapter. `adapter` and `outDir` are retired 0.1 options and refused on every instance. Without `options` the build notes `config.adapter-unchecked` (once from the config and once from the adapter, "the adapter gave no options schema, so its options are not checked") for any instance that carries a key besides `use`, and an option of yours is read from `ctx.options` as written. `defaults` lists your options' defaults in the manifest either way. An `options` that is not an `obj` schema made with `@refractkit/core/options` fails the instance with a message that names the adapter as the fault.

An adapter that declares them shows them in `manifest.json`: [`exports`, `defaults` and `contract` in the `outputs` entry](../every-build.md#rule-manifest-outputs-example). `floor(files)` returns `{ chrome, safari, firefox, by, features }` (the lowest version of each browser, the feature that sets it and every feature found), and the build summary prints it as the CSS adapter's does; a `floor` that throws or returns a bad shape gives the warning `build.floor-failed` and the summary has no floor line.

<a id="rule-spec-api"></a>
`api` is the contract level, a whole number from 1; absent means `1`. A model member added later belongs to a higher level, and core gives an adapter the model of its own level, so an adapter keeps working when the model grows.

Level `2` (core 0.2.8) adds [sizes that grow with the window](../../theme/typography.md#sizes-that-grow-with-the-window). A length in the model may then have `fluid: { max, from, to, follow }` beside its `value`, which is the small end, and in a `live` scale a token's `value` may be an expression of the kind `fluid`. State `api: 2` once your adapter prints both ends, with `"@refractkit/core": "^0.2.8"` as its peer range. Below level 2, an adapter with the cascade `tokens` or `resolve` gets the small ends as plain lengths, and the build says so with the note `adapter.level`; one with `layers` is refused for a theme that has such sizes (`adapter.capability`), because a page would look right only in a small window.

A level the installed core does not know fails the instance with a message naming both levels; anything that is not a whole number from 1 makes `defineAdapter` throw. `api`, `peers` and `core.unknown` came with `@refractkit/core` 0.2.4: an adapter that uses one of them states `"@refractkit/core": "^0.2.4"` or higher as its peer range, because an older core does not read the two keys and has no `core.unknown`.

<a id="rule-spec-peers"></a>
`peers` names the packages the printed files import, each with a version range, as an object or as a function of the instance's options:

```ts
import { defineAdapter } from "@refractkit/core/adapter";

export default defineAdapter({
  name: "styled",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  api: 2,
  peers: { "styled-components": "^6.1.0", react: ">=18 <20 || ^20.1" },
  print: () => [{ path: "styled.js", contents: 'import styled from "styled-components";\n' }],
});
```

The `peers` of the generated `manifest.json` have, for each package, the versions that every instance accepts, so one list covers the whole build. A range is written with `^`, `~`, `>=`, `>`, `<=`, `<`, an exact or partial version (`18`, `18.2.0`), `18.x`, `*`, and `||` between alternatives; comparators separated by a space all hold. Prereleases, hyphen ranges, tags and `workspace:` are not read. A lone range is listed in the same short form as a merged one. A range in another form, or a name that is not an npm package name, fails the instance that gives it (`adapter.failed`); ranges that leave no version fail the later instance (`adapter.peer-clash`). `peers` is for what the printed files import, never for `@refractkit/core`: that one is your adapter package's own peer dependency.

A package that only the theme names, such as the library in a part's `element`, comes from `themePeers(raw)`: it gets the raw theme and returns the same kind of object (`*` for any version), which is listed with `peers`; for a package in both, `peers` wins. Like `peers`, it is also read for an instance that a build with `--only` leaves out. It is [experimental](#rule-contract-experimental).

<a id="rule-spec-unknown-capability"></a>
A key in `capabilities` that the installed core does not know is a note of the build (`adapter.unknown-capability`, naming the closest known key), not an error: a newer adapter still loads on an older core in its peer range. The [conformance suite](test-it.md) fails it, so a misspelt key does not ship. A known key with a value of the wrong kind (`utilities: "yes"`) fails the instance (`adapter.failed`).

<a id="rule-spec-capabilities"></a>
`capabilities` has two required keys. `kinds` lists the value kinds the adapter prints (`FIRST_PARTY_KINDS` is all of
them: `color`, `length`, `number`, `string`, `shadow`, `transition`, `gradient`, `animation`, `keyframes`, `strokeStyle`,
`ratio`, `fontFamily`, `fontWeight`, `lineHeight`, `textTransform`, `integer`, `opacity`, `time`, `easing`). `cascade` says
how the target cascades:

| `cascade` | The target | Example |
| --- | --- | --- |
| `"tokens"` | prints tokens only, no rules | DTCG, JSON tokens, Swift, Kotlin |
| `"layers"` | has the CSS cascade and layers | CSS |
| `"resolve"` | has no cascade: the adapter prints each part's resolved styles | React Native |

<a id="rule-spec-tier2"></a>
With `cascade: "layers"` or `"resolve"` an adapter also states what it prints beyond tokens: `rules`, `conditions` (the
condition kinds it prints), `pseudoElements`, `utilities`, `instanceParts`, `strategies` and `family`. A `"tokens"` adapter that
sets any of them is refused by `defineAdapter`, because a token adapter prints no rules. With `utilities: false` core
leaves the utility rules out of the model and gives one `build.not-yet` warning per instance.

<a id="rule-spec-family"></a>
`family: "css"` marks an adapter that styles elements through the theme's class names: CSS, Sass, styled-components, Less.
It is the only family. When several members build one theme, the files they would all print alike are printed once:

- `derivations.js` and `derivations.d.ts` (what `retheme` loads): the member prints them itself, when `ctx.first` is
  `true`. That is the first member in the config, also when the build leaves it out (`--only`) or it fails; a build where
  it fails has an error and no `derivations.js`. Your own files, such as the stylesheet, don't depend on `ctx.first`.
- the component helpers (`components/*.js`), `index.js` and `_runtime.js`, and the class names in the manifest: core
  writes them, from the first member whose `markup` gives `classes`. A member without class names gets none.

Without a `family`, `ctx.first` is `true` on the first instance of your adapter. A core older than the one that added
`family` refuses the adapter, so state yours as the lowest version of its peer range on `@refractkit/core`.

<a id="rule-spec-capability-check"></a>
Capabilities are checked per adapter instance, before `print` runs. An instance that cannot print something in the
theme writes nothing and reports each unprintable kind, condition or feature with its source path (`adapter.capability`);
every other instance still prints, and the build exits 1. An instance's `skip` accepts known gaps by kind (`"length"`),
condition kind (`"has"`) or feature (`"utilities"`, `"pseudoElements"`, `"instanceParts"`, `"rules"`); core leaves
them out of that instance's model and lists them in `adapter.skipped`. An unknown entry is an error with a suggestion.

## The call

<a id="rule-call-print"></a>
`print(model, core, ctx)` runs once for the theme and, when the config prints brands as islands (`brands: "island"`: [Values](../../reference/values.md#values-brands)), once for each brand before it, so a brand is its own call with its own folder. By default a brand is a mode of the theme and is not a call of its own: its values are in `t.modes` as `brand=<name>`. `model` is the
finished model, `core` is the set of helpers, and `ctx` is:

| `ctx` | Holds |
| --- | --- |
| `out` | the folder the instance writes under |
| `name` | the instance's name |
| `subpath` | the instance's folder inside the package, `""` for the package's own folder: a module you print there reaches core's modules (`components/button.js`) from it; experimental |
| `options` | the instance's options as written in the config, beyond the keys core owns (`use`, `name`, `theme`, `out`, `minify`, `banner`, `tokens`; [the list](#rule-spec-options-core-keys)); `skip` is carried too. The build checks them against the adapter's `options` schema when it gave one. The manifest's `outputs.<instance>.options` also lists `skip` and `minify` |
| `prefix` | the app's prefix |
| `rootSize` | the root font size in px, for a px literal inside an expression |
| `theme` | the name of the `themes` entry |
| `brand` | the brand's name on a brand's call (only with `brands: "island"`); absent on the theme's, and always absent when brands are modes |
| `brands` | on the theme's call, the names of the brands that have a call of their own, for a file that spans them |
| `first` | `true` on the first instance of this adapter in the config, `false` on a later one; with a [`family`](#rule-spec-family), `true` on the first instance of the family that prints this theme's page sheet: one with `shadow` or its own `prefix` counts only when there is no other |
| `root` | the config's `root`, the selector of the theme root (`:root` by default) |
| `minify`, `banner` | the instance's `minify` and `banner` |
| `raw` | the raw theme as authored, merged with `extends` and before `apply` expands, frozen; for an adapter that carries the raw theme's own entries, as the DTCG profile does |
| `layers` | what a child theme wrote before the merge (`own`, `extends`, `children`), for an adapter that carries it |
| `report(message)` | adds a message at a source path |

<a id="rule-call-files"></a>
A file is `{ path, contents, role? }`; `role: "derivations"` marks the derivations module, whose size the build reports. The path is under the instance's folder, `/`-separated, never absolute and never
containing `..`. `contents` is text, or bytes for a binary file. A path returned by two calls fails the instance: there is
no replace. An adapter names its brand files from `ctx.brand`.

<a id="rule-call-folder"></a>
The instance's folder is the theme's output folder for the first instance of an adapter, and `<name>/` inside it for
every later one: two instances of one adapter write side by side without clashing. `exports` and `ctx.name` are how an
adapter puts its own files under its name. The first instances of two different adapters share the top folder, so [file names must differ](write-an-adapter.md#rule-contract-shared-output).

<a id="rule-call-report"></a>
`ctx.report({ code, path, level, problem, fix, sources? })` (`sources` lists the other source paths a message is about, such as every member of a clash) adds a message at a source path; the build prints it like any other,
and an error fails the instance. Leave `level` out for a declared code: it is the level in `codes` (and core's for a core code); a code nobody declares needs one, and a report without it fails the instance. A message reported as an error is never lowered or switched off by the config's `messages`. A third-party adapter's codes are `<adapter name>.<code>`; any other code fails the
instance. An undeclared code with a level prints as given; the conformance suite (`@refractkit/conformance`) fails an adapter that reports one, or that reports a declared code with another level.

<a id="rule-call-frozen"></a>
The model is a frozen copy: it never holds the caller's objects, and the helpers on `core` are the recommended way to
read it. A helper called with a model it did not build throws.

## A brand's own file

<a id="rule-call-islands"></a>
With `brands: "island"`, or a brand with [`route: "island"`](../../reference/values.md#values-brands-route), `print` gets a call for that brand, with its name in `ctx.brand`. Its file declares the tokens the brand changes under `[data-<prefix>-brand="<name>"]`, the attribute `core.modeAttributeName("brand", { prefix })` spells. Which tokens those are is in `model.scope`, which is [experimental](#rule-contract-experimental): `changed` lists them and the tokens that read them, `depth` picks the layer.

```ts
import type { ThemeModel } from "@refractkit/core/adapter";

// `line` writes one token's declaration, as `tokenLine` does on the page of rules
export const brandFile = (model: ThemeModel, brand: string, attribute: string, line: (path: string) => string[]): string => {
  const changed = model.scope?.changed ?? [];
  const moded = changed.find((path) => model.tokens.find((t) => t.path === path)?.vary?.length);
  if (moded !== undefined) throw new Error(`the brand ${brand} changes ${moded}, which has a value for each mode, and this function writes one value`);
  const lines = changed.flatMap(line).join("\n    ");
  return `@layer refract.scopes.d${model.scope?.depth ?? 1} {\n  [${attribute}="${brand}"] {\n    ${lines}\n  }\n}\n`;
};
```

A token with a value for each mode needs mode blocks under the brand's attribute too, and the function stops at one. Name the file from the brand (`scopes/<name>.css`), and add it to `exports` and to `markup`'s `scopes`.

## Reading the model

<a id="rule-model-values"></a>
A token adapter starts from `core.values(model)`: one entry per token, with its `path`, its `value` at the defaults as a
typed value (a colour as numbers that `core.spell(value, "hex")` writes, a length with its unit, a time in ms), its
values per combination of the modes it changes in, through what it reads too (`modes`), its responsive values (`when`), the path it aliases when it
is a plain reference, its derivation as data when it is not a literal, and `print`: `"resolved"` or `"expression"`, the
form the model fixes. An adapter follows `print` and never decides it. The alias, the derivation and `print` are those that hold at
the default modes, as `value`. `core.valueAt` and `core.entryAt` read one token in any combination of modes; a mode or a value the theme
doesn't have throws. Checking a value's `kind` gives its exact type. A value core cannot know (over `{ external }` or `{ var }`) has no `value`, and core has
already reported it; [print its name all the same](write-an-adapter.md#rule-contract-no-value).

<a id="rule-model-dep"></a>
`dep` is a shorter list for an adapter that prints **every** expression as an expression, as CSS does with `var()`: the modes the
token's own text changes in. An alias of a themed colour prints the same `var()` in every theme, so its `dep` leaves the theme
out. Use it only if you print each value with `print: "expression"`, and each of its `fields` marked `"expression"`, that way. If
you print a resolved value for any of them (a shadow with its colour as a hex, say), use `modes`: with `dep` the shadow would
keep its light colour in dark mode.

`core.combos(model, entry.dep ?? [])` lists every combination of those modes, the last varying fastest (an on/off mode gives
`false`, `true`; no mode gives `[{}]`), and `core.entryAt(model, entry.path, combo)` gives what is printed in each. Width entries are
not part of that: they stay in `when`.

`modes` and `when` give the token's value anywhere:

1. Take the `when` entries that hold: the width is inside `condition` (`min` included, `max` not), and the modes in `combo` (if any) are the current ones.
2. The one with the most modes in its `combo` wins; between two with as many, the last.
3. When none holds, take the entry of `modes` for the current modes; a token without one has its `value` everywhere.

An entry marked `via` is not one the token itself writes: it is the width of a token it reads or, with the token's own path, a mode's
value that beats one of its width entries. An adapter that prints references as references (`var()`) can leave these out; one that prints
values needs them.

<a id="rule-model-types"></a>
The model's own types are exported from `./adapter`, read-only: tokens, modes, the registry (breakpoints, containers,
states), the context, rules, owners, parts, conditions and bands. Reading is free at every tier. The helpers are
conveniences over the same model, not the only way in.

<a id="rule-model-unknown"></a>
The unions of the model (an expression's `kind`, an owner's `kind`, a typed value's `kind`) may get members at a higher level. End a `switch` over one with `default: return core.unknown(node);`. Core gives an adapter the model of its `api` level, so this should never run; if it does, it throws, the message names the member and the instance fails, also when the adapter catches the error. A value's `kind` includes kinds with no type of their own (`transition`, `gradient`, …), so give [each kind in your `capabilities.kinds` a `case`](write-an-adapter.md#print-times-shadows-and-easings) before that default.

```ts
import { defineAdapter } from "@refractkit/core/adapter";
import type { Core, Expr } from "@refractkit/core/adapter";

const describe = (core: Core, node: Expr): string => {
  switch (node.kind) {
    case "literal": return "a value";
    case "ref": return `the token ${node.path}`;
    case "local": return `the component variable ${node.path}`;
    case "external": return `the outside token ${node.name}`;
    case "var": return `the variable ${node.name}`;
    case "derive": return `the function ${node.fn}`;
    case "struct": return `a ${node.valueKind}`;
    default: return core.unknown(node);
  }
};

export default defineAdapter({
  name: "sources",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  print(model, core) {
    const lines = model.tokens.map((t) => `${t.path}: ${describe(core, t.value)}`);
    return [{ path: "sources.txt", contents: `${lines.join("\n")}\n` }];
  },
});
```

<a id="rule-model-queries"></a>
An adapter that prints rules reads them through the part queries, which are core's and need no names: `core.parts(model)`
lists the parts, `core.entries(model, part)` gives a part's ordered entries, `core.mergeEntries` merges a list in one
context, `core.contexts(model, part)` lists the contexts the part tells apart, `core.resolve(model, part, context)` gives
the winning declarations there as typed values with their source paths, `core.uncovered` says what the queries do not
model, and `core.checks(model)` gives the colour checks as data. The order of an entry is the model's, never the
adapter's. All of these but `core.parts` are experimental ([the list](#rule-contract-experimental)).

<a id="rule-model-entries"></a>
`entries()` is for an adapter with no cascade. It prints each part's entries once, with the token values per mode,
instead of one object per context. `resolve(context)` equals the entries filtered by the context and merged in order, so
`resolve()` and `contexts()` remain for tools and conformance tests. A rule-reading adapter:

```ts
import { FIRST_PARTY_KINDS, defineAdapter } from "@refractkit/core/adapter";

export default defineAdapter({
  name: "parts",
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "resolve", rules: true, pseudoElements: false, utilities: false },
  print(model, core) {
    const lines = core.parts(model).flatMap((part) =>
      core.entries(model, part).map((e) => `${part} ${JSON.stringify(e.when)}: ${e.declarations.length} declarations`),
    );
    return [{ path: "parts.txt", contents: `${lines.join("\n")}\n` }];
  },
});
```

For the theme of the [CLI page](../../reference/cli.md) it writes `parts.txt`:

```txt
button.root {}: 3 declarations
button.root {"axis":{"kind":"soft"}}: 2 declarations
button.root {"axis":{"kind":"solid"}}: 2 declarations
```

<a id="rule-model-utilities"></a>
A utility rule (`owner.kind` `"utility"`, only with `utilities: true` in the capabilities) puts its class under its prefix's condition. A mixin's class (`owner.path` `"utilities.mixins"`) has several rules of one `owner.name`, and their conditions are any a part's rule can have: a pseudo-element, a `has`, or a `within` of a named part, which has `read` as in a part's rule. Two of the others read an element around the class. A `within` whose `part` is `GROUP_PART` (`"group"`, exported from `./adapter`) is a `group-` prefix: an ancestor marked `data-<prefix>-group` (`modeAttributeName("group", { prefix })`), never the element itself and never a part, so do not look the name up among the components. Test `owner.kind` first, and for a utility `within.part`: only `GROUP_PART` is the marked ancestor, any other is a part. Only this `within` has `data`, the ancestor's `data-` attributes, where an empty value means the attribute is present. A `mode` (`{ theme: "dark" }`, the prefix `dark:`) holds on or below an element with the mode's attribute at that value, on or below a part whose `sets` fixes it (under the `sets` rule's own condition), and, when the context's mode has a `bind` for the value, in that media query while the root has no attribute of the mode. The CSS package's `selector()` prints all of these.

<a id="rule-model-shape"></a>
A model has `version`, `context`, `tokens`, `rules` and `derivations`, and, when the theme has scoped themes, `scope` or `scopes`. `context` is the registry (`breakpoints`, `containers`, `modes`, `vocabulary`, `kinds`, `axes`, `fontFaces`, `rootSize`, `queryUnit`, `external`, `instances`, `containerOrder`, `nests`, `tokens`); `derivations` is the data `retheme` runs (`seeds`, `tokens`, `resolved`, `ladders`, `scales`, `functions`). A token has `path`, `kind`, `value`, `computed`, `overrides`, `reads`, `vary`, `dep`, `cells`, `form`, `unit`, `live`, `description`, `extensions`, `generators`, `source` and `rawPath`. All of it is read-only, and stable except `derivations`, `scope`, `scopes` and the parts of `context`, a token's varying values and a mode that [the list](#rule-contract-experimental) names.

<a id="rule-model-rules"></a>
A rule has an `owner`, an optional `part`, a `condition`, a `band`, an `order`, a `tier` and its `declarations`. The shapes you meet when you print one:

- `owner` is an object, `{ kind: "part" | "mixin" | "global" | "structural", path }`, such as `{ kind: "part", path: "components.button" }`; with `part` (`root`) it names the part.
- A declaration is `{ property, value, source }`: the property as written in the theme (`paddingBlock`), its `source` path in the theme, and `value`, an expression node.
- An expression node has a `kind`: `literal` (`value`, a typed value), `ref` (`path` of a token), `local` (`path` of a component variable), `external` (`name`), `var` (`name`, optional `fallback`), `derive` (`fn`, `args`, optional `params`) and `struct` (`valueKind`, `layers`, each field an expression).

<a id="rule-model-shapes"></a>
**Conditions.** `rule.condition` holds only the keys that apply; `{}` is the base. Every key must hold.

| Key | Shape | Holds when |
| --- | --- | --- |
| `state` | `{ all?, any?, not? }`, lists of state names | the element is in all of `all`, one of `any`, none of `not` |
| `aria`, `data` | `{ name: value }`, the name without `aria-` or `data-`; a bare `data` name has the value `""` | the element has the attribute |
| `axis` | `{ axis: value }`, values as strings | the component's choice is that value |
| `mode` | `{ mode: value \| true }` | the mode has that value. On token overrides and utility rules; a part keeps its mode values in `varying` |
| `at` | `{ min?, max?, only? }`: breakpoint names or widths (`"700px"`); `max` is not included | the window is that wide (`rangePx`) |
| `container` | `{ container: range }`, sizes from `context.containers` | the container is that wide |
| `env` | a list of names (`reduced-motion`, `print`) and `{ dir }`, a text direction | the environment matches |
| `has` | `{ part?, state?, aria?, axis? }` | something inside matches |
| `within` | the same, with a qualified `part` (`card.root`), and `has?`, `data?`, `depth?`, `disabled?` | a part above matches; `rule.read` says how far up to look and whether to exclude disabled ones |
| `pseudo` | a name (`before`, `placeholder`) | the rule styles that pseudo-element |

**States.** `context.vocabulary.states` lists `{ name, core, band, position, members?, as? }`. A core state matches `CORE_STATE_MEMBERS[name]` and any `members` the theme added. A member is one of `{ state }` (that state's members), `{ aria }`, `{ data }` (an attribute name, a list that must all be there, or `{ name: value }`) or `{ class }`.

**`Varying`.** `rule.varying` holds the declarations that change with a mode ([an example](print-rules.md#print-a-part-that-changes-in-a-mode)).

| Field | Shape |
| --- | --- |
| `property` | as in a declaration |
| `modes` | the modes read, in order |
| `cells` | `[{ mode: { theme: "dark" }, value, source }]`, `value` an expression |
| `base?` | the value where no cell applies |
| `suffix`, `at`, `fallback?`, `unlisted?`, `hash?` | the condition's part of the variable's name, the place among the declarations, and what to write where the part has no value: [experimental](#rule-contract-experimental) |

`core.varyingAt(v, combo)` gives the leaf for one combination: `{ kind: "value", value }`, or the experimental `fallback` and `unlisted`.

An adapter that prints rules takes `core.compose(model)` (the rules with each part's `use` folded in), orders them by `core.cascadeKey` and names each condition with `core.conditionOf`. [Print a component's rules](print-rules.md) does it for one button. This adapter writes the first declaration of every rule, in the order a stylesheet would print them:

```ts
import { FIRST_PARTY_KINDS, defineAdapter } from "@refractkit/core/adapter";

export default defineAdapter({
  name: "rules",
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", rules: true, pseudoElements: false, utilities: false },
  print(model, core) {
    const cmp = (a: readonly number[], b: readonly number[]) => {
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
      return 0;
    };
    const rules = [...core.compose(model)].sort((a, b) => cmp(core.cascadeKey(model, a), core.cascadeKey(model, b)));
    const lines = rules.map((r) => `${JSON.stringify(r.owner)}.${r.part} [${core.conditionOf(model, r).key}] ${r.band} ${JSON.stringify(r.declarations[0])}`);
    return [{ path: "rules.txt", contents: `${lines.join("\n")}\n` }];
  },
});
```

For the theme of the [CLI page](../../reference/cli.md) it writes `rules.txt` (the lines are long; each is one rule):

```txt
{"kind":"part","path":"components.button"}.root [base] base {"property":"paddingBlock","value":{"kind":"ref","path":"layout.spacing.sm"},"source":"components.button.css.paddingBlock"}
{"kind":"part","path":"components.button"}.root [kind=soft] base {"property":"background","value":{"kind":"ref","path":"colors.surface"},"source":"components.button.axes.kind.soft.css.background"}
{"kind":"part","path":"components.button"}.root [kind=solid] base {"property":"background","value":{"kind":"ref","path":"colors.brand"},"source":"components.button.axes.kind.solid.css.background"}
```

<a id="rule-core-members"></a>
`core` has 40 members. Tier 1 is what a token adapter needs; tier 2 what an adapter that prints rules adds. 

| Member | Returns | Tier |
| --- | --- | --- |
| `values(model)` | one entry per token: path, value, per-mode values, aliases, derivation | 1 |
| `valueAt(model, path, modes?, { width? })`, `entryAt(model, path, modes?)` | a token's value, or its whole entry, in any combination of modes; `valueAt` with `width` (px) at that viewport width (its `at` entries, what it reads read there) | 1 |
| `combos(model, modes)` | every combination of the given modes' values, the last varying fastest; `[{}]` for none | 1 |
| `spell(value, form)` | a colour as `"hex"`, `"rgb"` or `"oklch"` | 1 |
| `tokenInfo(model, path)` | a token for a tool: source, values per combination, reads, dependents | 1 |
| `parts(model)` | every part, qualified (`button.root`) | 2 |
| `entries(model, part)` | a part's ordered entries, for an adapter with no cascade | 2 |
| `resolve(model, part, context?)`, `contexts(model, part)` | the winners in a context; every context the part tells apart | 2 |
| `mergeEntries(model, part, list, context)` | the winners as expressions, from a list of entries | 2 |
| `uncovered(model, part)` | what the queries do not model, so a tool can say so | 2 |
| `compose(model)` | every rule with each part's `use` folded in (the input of the CSS and JSON adapters) | 2 |
| `cascadeKey(model, rule)` | a rule's place in the cascade across parts (lower prints first) | 2 |
| `conditionOf(model, rule)` | a rule's condition as data: its short `key` (`kind=soft:hover`, `base`), the condition object and `negatesDisabled` | 2 |
| `varyingAt(varying, combo)` | the leaf of a rule's varying value under a full mode combination | 2 |
| `walk(expr, visitor)` | visits an expression as data, parents first; return `false` to skip children | 2 |
| `unknown(node)` | throws, naming a model member the adapter does not know ([the switch](#rule-model-unknown)) | 1 |
| `surfaceSubjects(model)` | what `themeSurface` and the scoped reduced-motion floor apply to | 2 |
| `longhandsOf(property)`, `overlaps(a, b)`, `twinsOf(longhand, dir)` | the longhands a property sets; whether two properties set a common one; the other spelling of a longhand in a writing direction | 2 |
| `checks(model)` | every text and background pair of every part and context with its WCAG 2 ratio and APCA Lc | 2 |

The naming helpers return the build's own spelling, so two adapters agree:

| Helper | Names |
| --- | --- |
| `variableName(path)`, `identifier(path)`, `kebab(s)`, `camel(s)`, `segments(path)` | a token's variable, an identifier, a case, the segments of a path |
| `className(component)`, `anchorName(component)`, `attributeName(component, axis)`, `modeAttributeName(mode)` | a part's class, its anchor class, an axis attribute, a mode's attribute |
| `toggleName(mode, value)`, `padName(mode, k)`, `pxSeedName(scalePath)` | the helper variables of a mode toggle, a padding property and a scale's px seed |
| `componentVarName(component, name)`, `mixinVarName(mixin, name)`, `partVarName(component, part, property)` | a component's own variable, a mixin's, a part's |
| `keyframesName(name)`, `containerAnchorName(name)` | a keyframes name, a container's anchor class |

`./adapter` also exports these values besides `defineAdapter`, the type guards and `FIRST_PARTY_KINDS`: `BANDS` (the cascade bands in order), `CORE_STATE_MEMBERS` (the core states with their selectors), `layerNames(depth?)` (the cascade layer names in order), `boundPx(bound, context)` (a width or a breakpoint name in px) and `rangePx(range, context)` (a breakpoint range as the px interval it covers), `isA11yEnv(condition)` (whether a rule sits in the `refract.env` layer: an accessibility setting such as `reduced-motion`, not `print` or `dir`), and 14 of the 17 naming helpers as plain functions (`variableName`, `padName` and `pxSeedName` are on `core` only).

<a id="rule-package-exports"></a>
The first-party packages' own exports are not part of the contract: `@refractkit/css` exports `floorOf`, `FLOOR_FEATURES`, `layerStatement`, `selector`, `fontsFile`, `forcedColorsFixes` and more, and `@refractkit/dtcg` exports `dtcgShape`, `dtcgValue`, `fromDTCGValue` and `DTCG_TYPES`. The freeze does not cover them, so they can change in a 0.2.x patch; an adapter of yours reads the model through `core`.

<a id="rule-model-no-cascade"></a>
A value with no cascade-free form (a `join` with `var()`, a `calc()` over viewport units, a value over `{ external }` or
`{ var }`) is reported as unprintable for an adapter that has no cascade. A fluid step prints its small end and is
reported. Opaque CSS text is printed as written by a CSS-family adapter; any other adapter reports it once per token.

<a id="rule-model-names"></a>
The naming helpers ([the table above](#rule-core-members)) are on `core`, and a
printer asks them for a name instead of building one. `core.variableName` already applies the theme's namespaces (`colors.brand` is `--acme-color-brand`, `typography.fontSize.md` is `--acme-text-md`), so don't map them yourself. Two tokens that spell to one name in the adapter's format are a
clash the adapter reports.

## The utility catalogue

Every class name comes from one table, the catalogue: for each CSS property its short name (`p`, `bg`, `rounded`), its keywords (`flex`, `w-full`), the token domains it reads in order (the first is the one whose tokens need no path) and its family. The package publishes it as data, [`@refractkit/core/catalogue.json`](https://unpkg.com/@refractkit/core/schema/catalogue.v1.json) (put `@<version>` after `core` in the link for the version you installed; `import catalogue from "@refractkit/core/catalogue.json" with { type: "json" }`, typed by `CatalogueData` of `@refractkit/core/query`, with no cast). With it and your theme, any tool derives the same utility names the build does. The exceptions: the build makes no class for the base token of the `spacing` family (no bare `p` or `gap`), for [a token the property can't print](../../reference/utility-names.md#a-token-a-property-cant-print), or for a live scale's own `ratio` and `px`.

The file stays `catalogue.v1.json` while its JSON shape holds; it becomes `v2` only when the shape changes. An optional key added to the file is not a shape change: `starter` (the families `utilities: true` prints) and a short's `root` (the property that owns a shared short's bare name) were added in 0.2, `since` in 0.2.3. A change that renames a utility (a short added to a property that had none, so `scroll-margin-md` becomes `scroll-m-md`) is a listed change: the changeset names it as a rename, and the old class is what `migrate` and `check` are to report.

An adapter of your own reads the classes from the model ([Reading the model](#reading-the-model)): each has `owner.kind` `"utility"`, the class in `owner.name` and as a selector in `owner.selector`. An adapter whose capabilities say `utilities: false` gets none of them, with a warning.

### Read the file

- Each key of `properties` is a CSS property in camelCase. An entry has its own `keywords`, `domains` and `family`, which serve `css` values and overrides; each of its `shorts` has its own copies, and those drive the names (`filter` has `family: null` and no domains at the entry, and `blur` and `drop-shadow` each their own). `kind` is the model's token kind of the value (`color`, `length`, `time`), or `null` when only keywords fit.
- When `shorts` is empty a keyword is a whole class name (`flex-col`), and a token's utility uses the CSS name; otherwise a keyword is the word after the short (`w` and `full` give `w-full`). A short that sets several properties (`size`, `rounded-t`) sits under one property only, so to list every short, flatten every entry's `shorts`.
- To derive a name: `paddingInline` has the short `px` and the domain `layout.spacing`, so the token `layout.spacing.md` is the class `px-md` (the short, a dash, the token's path inside the first domain). `margin` has `negative: true`, so the same token also gives `-m-md`. `outlineWidth` has `bare: "px"`, so `outline-2` is `2px`; `bare` is `"px"`, `"percent"` (`opacity-50` is `0.5`) or `"number"` (`font-600`), and an optional `bareRange` (`min`, `max`, `int`) bounds it. A bare `0` needs no flag: it is read wherever `kind` is `length`.
- When two things make one name, `since` says which has it: the release a property's names came with (`"0.2.3"`), or a short's own; without it, 0.2.0. The earlier release wins. Of two of one later release, the short's owner (`root`) wins, then a keyword over a token. Two of 0.2.0 are an error.

Filter functions with no token kind (`brightness`, `contrast`, `grayscale`, `saturate`) and `truncate` have no row; `filters` lists `blur`, `backdrop-blur` and `drop-shadow` only. Short names follow Tailwind v4's, logical ones included (`mbs`, `inset-bs`, `rounded-ss`, `max-inline`). Two differ: `start` and `end` keep their names where Tailwind now writes `inset-s` and `inset-e`, and `inlineSize` and `blockSize` have no short, because `inline` and `block` are classes of `display`.

## Common mistakes

### A token adapter that sets rules

Thrown by `defineAdapter`:

```txt
defineAdapter: x is a token adapter (cascade "tokens") and sets capabilities.rules; remove it: a token adapter prints no rules
```

### A path returned twice, or one outside the folder

The adapter is the walkthrough's `plain`.

```txt
error[adapter.failed] adapters[1]: the instance plain printed t.txt twice; give each file its own path: a brand's files go under their own name
error[adapter.failed] adapters[1]: the instance plain printed a file with no usable path ("../t.txt"); give each file a relative path of `/`-separated names, with no `..`, `.`, `\` or drive letter
```

## Next steps

- [Write an adapter](write-an-adapter.md): A walkthrough from a small working adapter.
- [Test it](test-it.md): Check an adapter against the model.
- [Configure adapters](../configure-adapters.md#print-one-theme-two-ways): Instances, `name`, `theme` and `out`.
