# Write an adapter

How to write an adapter: a package that prints the finished theme in a format of your own, with the same contract the
CSS, JSON and DTCG adapters are written against. The contract is **experimental until the 0.2 contract freeze**: it is
public from 0.2.0, but a change can ship in a 0.2.x patch with a changelog note, and an adapter states a peer range on
`@refractkit/core`. The [glossary](../start/glossary.md#rule-glossary-adapter) says what an adapter and an adapter
instance are.

## The contract in one adapter

<a id="rule-contract-entry"></a>
The contract is the `./adapter` entry of core, `@refractkit/core/adapter`: `defineAdapter`, the model's own types, and
the types an adapter writes against. It is the one public contract: Refract's CSS, JSON and DTCG adapters use nothing
else, and a third-party adapter has no other door.

<a id="rule-contract-minimal"></a>
A complete adapter that prints every token as one line of `tokens.txt`:

```ts
// Experimental until the 0.2 contract freeze: this contract may change in a 0.2.x patch, with a changelog note.
import { FIRST_PARTY_KINDS, defineAdapter, isColor, isLength, isNumber, isString } from "@refractkit/core/adapter";
import type { EntryValue, File } from "@refractkit/core/adapter";

export const plain = defineAdapter({
  name: "plain",
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "tokens" },
  print(model, core, ctx) {
    const text = (v: EntryValue | undefined): string => {
      if (v === undefined) return "";
      if (isColor(v)) return core.spell(v, "hex");
      if (isLength(v)) return `${v.value}${v.unit}`;
      if (isNumber(v) || isString(v)) return String(v.value);
      return JSON.stringify(v);
    };
    const lines = core.values(model).flatMap((t) => [
      `${t.path} = ${text(t.value)}`,
      ...t.modes.map((m) => `${t.path} [${Object.entries(m.combo).map(([k, x]) => `${k}=${x}`).join(",")}] = ${text(m.value)}`),
    ]);
    if (lines.length === 0) ctx.report({ code: "plain.empty", path: "colors", level: "note", problem: "the theme has no tokens", fix: "add a token" });
    const path = ctx.brand === undefined ? "tokens.txt" : `brands/${ctx.brand}/tokens.txt`;
    const files: File[] = [{ path, contents: `${lines.join("\n")}\n` }];
    return files;
  },
});

export default plain;
```

<a id="rule-contract-minimal-output"></a>
Built for the app `acme-web` with the theme of the [CLI page](../reference/cli.md), `tokens.txt` has lines such as:

```txt
colors.brand = #4c6ef5
colors.brand.50 = #f3f7ff
colors.surface = #ffffff
colors.surface [theme=light] = #ffffff
colors.surface [theme=dark] = #0e1117
```

<a id="rule-contract-values"></a>
A value is an `EntryValue`. A colour is its numbers, which `core.spell(value, "hex" | "rgb" | "oklch")` writes as text. A
length is `{ kind: "length", value, unit }`, a number `{ kind: "number", value }`, a string `{ kind: "string", value }`, a time
`{ kind: "time", value, unit: "ms" }`, an easing `{ kind: "easing", value }` and a shadow `{ kind: "shadow", value: layers }`,
each layer holding its fields as values. The guards `isColor`, `isLength`, `isNumber` and `isString` narrow a value to the
first four. A token that depends on a mode has one more entry per combination in `t.modes` (`{ combo, value }`, `combo`
naming only the modes it depends on); `core.valueAt(model, path, { theme: "dark" })` reads one token in any combination.

<a id="rule-contract-test"></a>
Test an adapter without installing it: the programmatic `build()` takes a third argument, `{ adapters }`, that maps the names in
the config to adapter objects (a name needs a hyphen, as a package name has), and returns each instance's files as text in `outputs`.

```ts continues
import { build } from "@refractkit/core/build";

const adapters = { "refract-plain": plain };
const result = await build(
  { format: 2, colors: { brand: "#4c6ef5", surface: ["#ffffff", "#0e1117"] } },
  { prefix: "acme", adapters: ["refract-plain"] },
  { adapters },
);
console.log(result.outputs["refract-plain"]?.["tokens.txt"]);
const empty = await build({ format: 2 }, { prefix: "acme", adapters: ["refract-plain"] }, { adapters });
console.log(empty.messages.map((m) => m.code));
```

<a id="rule-contract-report"></a>
`ctx.report` adds a message at a source path, as `plain.empty` does for a theme with no tokens. A third-party adapter's
codes are `<adapter name>.<code>`, so `plain.empty`; a code outside that namespace fails the instance.

<a id="rule-contract-translator"></a>
An adapter is a translator. It receives the finished model, whole and read-only, with core's helpers, its options and
its output folder. It never changes a value or a winner. It chooses what to read and how to
spell it, and may write any file under its output, a file of its own included.

<a id="rule-contract-no-subsystems"></a>
There is no third-party subsystem API in 0.2: a theme cannot register a new token domain. The contract here is for
outputs only.

## Installing and naming an adapter

<a id="rule-install-use"></a>
An adapter is named in the config's `adapters` by `use`, and core loads it from the project. `use` is one of:

| `use` | Loads |
| --- | --- |
| `"css"`, `"json"`, `"dtcg"` | the first-party package of that name: `@refractkit/css`, `@refractkit/json`, `@refractkit/dtcg` |
| a package name, such as `"@acme/refract-less"` | that installed package: its default export, else the export named after it |
| a path, such as `"./adapters/plain.ts"` | that file, relative to the project: its default export |

<a id="rule-install-config"></a>
In `refract.config.ts` write a name, a package or a path, with the instance's options beside it. The config is plain data,
so it holds no adapter object.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "./adapters/plain.ts", name: "plain" }],
} satisfies RefractConfig;
```

<a id="rule-install-object"></a>
The programmatic `build()` of `@refractkit/core/build` takes `{ adapters: { name: adapterObject } }` as its third argument, so a
test or a tool runs an adapter without installing it.

<a id="rule-install-package"></a>
A published adapter is an ordinary package whose default export is the value `defineAdapter` returned. Give it
`@refractkit/core` as a peer dependency with the range it was written against, and name it so people find it.

<a id="rule-install-not-installed"></a>
A `use` that is not installed fails that adapter instance alone, with `adapter.not-installed` naming the package to
install; the other instances still print and the build exits 1. A package that throws while it loads is `adapter.failed`.

<a id="rule-install-options"></a>
Options beyond the shared keys (`name`, `theme`, `out`, `skip`, `minify`, `banner`) arrive in `ctx.options`. A
third-party adapter's options are not checked by the config: the build notes that, and the adapter's own documentation
says what they are.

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
| `contract(model, core)` | the adapter's own markup or type contract for a non-class output, listed in `manifest.json` under `outputs.<instance>.contract` |
| `floor(files)` | the browser floor of what the instance printed, for an adapter with a browser target |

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
condition kinds it prints), `pseudoElements`, `utilities`, `instanceParts` and `strategies`. A `"tokens"` adapter that
sets any of them is refused by `defineAdapter`, because a token adapter prints no rules.

<a id="rule-spec-capability-check"></a>
Capabilities are checked per adapter instance, before `print` runs. An instance that cannot print something in the
theme writes nothing and reports each unprintable kind, condition or feature with its source path (`adapter.capability`);
every other instance still prints, and the build exits 1. An instance's `skip` accepts known gaps by kind (`"length"`),
condition kind (`"has"`) or feature (`"utilities"`, `"pseudoElements"`, `"instanceParts"`, `"rules"`); core leaves
them out of that instance's model and lists them in `adapter.skipped`. An unknown entry is an error with a suggestion.

## The call

<a id="rule-call-print"></a>
`print(model, core, ctx)` runs once per layer: once for each brand, then once for the theme, last. `model` is the
finished model, `core` is the set of helpers, and `ctx` is:

| `ctx` | Holds |
| --- | --- |
| `out` | the folder the instance writes under |
| `name` | the instance's name |
| `options` | the instance's options as written in the config |
| `prefix` | the app's prefix |
| `rootSize` | the root font size in px, for a px literal inside an expression |
| `theme` | the name of the `themes` entry |
| `brand` | the brand's name on a brand's call; absent on the theme's |
| `brands` | on the theme's call, the brand names, for a file that spans brands |
| `first` | `true` on the first instance of this adapter in the config, `false` on a later one |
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
adapter puts its own files under its name.

<a id="rule-call-report"></a>
`ctx.report({ code, path, level, problem, fix, sources? })` (`sources` lists the other source paths a message is about, such as every member of a clash) adds a message at a source path; the build prints it like any other,
and an error fails the instance. A third-party adapter's codes are `<adapter name>.<code>`; any other code fails the
instance.

<a id="rule-call-frozen"></a>
The model is a frozen copy: it never holds the caller's objects, and the helpers on `core` are the recommended way to
read it. A helper called with a model it did not build throws.

## Reading the model

<a id="rule-model-values"></a>
A token adapter starts from `core.values(model)`: one entry per token, with its `path`, its `value` at the defaults as a
typed value (a colour as numbers that `core.spell(value, "hex")` writes, a length with its unit, a time in ms), its
values per combination of the modes it depends on (`modes`), its responsive values (`when`), the path it aliases when it
is a plain reference, its derivation as data when it is not a literal, and `print`: `"resolved"` or `"expression"`, the
form the model fixes. An adapter follows `print` and never decides it. `core.valueAt` and `core.entryAt` read one token
in any combination of modes. A value core cannot know (over `{ external }` or `{ var }`) has no `value`, and core has
already reported it.

<a id="rule-model-types"></a>
The model's own types are exported from `./adapter`, read-only: tokens, modes, the registry (breakpoints, containers,
states), the context, rules, owners, parts, conditions and bands. Reading is free at every tier. The helpers are
conveniences over the same model, not the only way in.

<a id="rule-model-queries"></a>
An adapter that prints rules reads them through the part queries, which are core's and need no names: `core.parts(model)`
lists the parts, `core.entries(model, part)` gives a part's ordered entries, `core.mergeEntries` merges a list in one
context, `core.contexts(model, part)` lists the contexts the part tells apart, `core.resolve(model, part, context)` gives
the winning declarations there as typed values with their source paths, `core.uncovered` says what the queries do not
model, and `core.checks(model)` gives the colour checks as data. The order of an entry is the model's, never the
adapter's.

<a id="rule-model-entries"></a>
`entries()` is for an adapter with no cascade. It prints each part's entries once, with the token values per mode,
instead of one object per context. `resolve(context)` equals the entries filtered by the context and merged in order, so
`resolve()` and `contexts()` remain for tools and conformance tests. A rule-reading adapter:

```ts
// Experimental until the 0.2 contract freeze.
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

For the theme of the [CLI page](../reference/cli.md) it writes `parts.txt`:

```txt
button.root {}: 3 declarations
button.root {"axis":{"kind":"soft"}}: 2 declarations
button.root {"axis":{"kind":"solid"}}: 2 declarations
```

<a id="rule-model-no-cascade"></a>
A value with no cascade-free form (a `join` with `var()`, a `calc()` over viewport units, a value over `{ external }` or
`{ var }`) is reported as unprintable for an adapter that has no cascade. A fluid step prints its small end and is
reported. Opaque CSS text is printed as written by a CSS-family adapter; any other adapter reports it once per token.

<a id="rule-model-names"></a>
The naming helpers (`variableName`, `className`, `attributeName`, `identifier`, `kebab`, `camel`) are on `core`, and a
printer asks them for a name instead of building one. Two tokens that spell to one name in the adapter's format are a
clash the adapter reports.

## Instances

<a id="rule-instances-names"></a>
An adapter may be configured several times, as named adapter instances: `adapters: [{ use: "css" }, { use: "css", name:
"css-components", files: "components" }]`. Each instance has a unique `name`. It defaults to the short name for a first-party adapter, and to the `use` string for a
path or a package (`./adapters/plain.ts` is listed as `adapters/plain.ts`), which is why the examples on this page give
`name`. An instance is listed in `manifest.json` under `outputs.<name>` with its adapter and its options. A name that is a subpath the
output already has (`components`, `scopes`, `raw`, `structures`, `utilities`, `derivations`), or the short name of another
adapter's first instance, is reserved.

<a id="rule-instances-theme"></a>
An instance builds from another `themes` entry with `theme`: `{ use: "react-native", theme: "native" }`. One theme serves
web and native when values only need formatting. A child theme with overrides is for values that differ per platform
(fonts, touch targets, density), never a `platform` mode.

<a id="rule-instances-isolation"></a>
Two instances writing one file, or one writing under another's folder, fail the later instance with
`config.shared-output`. One instance failing never stops the others.

## Checking an adapter

<a id="rule-conformance-private"></a>
The conformance suite is not public in 0.2.0: it is a private package of the Refract repository and is published with the
contract freeze. Until then test an adapter as [above](#rule-contract-test).

<a id="rule-conformance-suite"></a>
What it will check: the suite says what "the same theme in every format" means for a third-party adapter. It has one form for
each value of `cascade`, all on the same fixtures: `"tokens"` compares every printed token value, per mode combination,
with the model's; `"layers"` renders the output in a browser and compares computed styles with the fixtures' expected
winners; `"resolve"` compares the adapter's printed styles per context.

<a id="rule-conformance-token"></a>
You write one function, `read`, that turns the adapter's files back into values, and the suite builds its fixtures with
your adapter beside a probe. It checks that every token is there, with the right value in every mode combination, that
no token is a ghost, that two builds print equal bytes, and that a stub adapter that fails does not stop yours. A colour
compares within one 8-bit channel when it is hex and within 0.05 ΔE in any other form.

<a id="rule-conformance-status"></a>
The `"tokens"` and `"layers"` forms are built. The `"resolve"` form is not built yet.

## Where this is going

<a id="rule-contract-freeze"></a>
Until the freeze a change to the contract ships in a 0.2.x patch with a changelog note. At the freeze the fields that are
stable are named: additions are allowed after, and a removal is a major change.
