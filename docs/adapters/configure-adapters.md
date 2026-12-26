# Configure adapters

`adapters` in `refract.config.ts` lists what the build prints: add a second format, give an adapter an option, print one theme two ways or use an adapter of your own.

With no config, or with no `adapters` key, the build prints CSS and nothing else; you write the key only when you want more. Every key is also in the [config reference](../reference/config.md#adapters).

## Quick start

Each entry of `adapters` is an adapter instance. This config prints the theme twice, once as written and once minified with a banner:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "css", name: "lite", minify: true, banner: "Acme theme" }],
} satisfies RefractConfig;
```

What `use` takes: [Values](../reference/values.md#values-adapters-use).

## Name an adapter: `use`

<a id="rule-adapters-key"></a>
<a id="rule-install-use"></a>
An entry is a short name (`"css"`), a package or a path, or an object with options: `{ use: "css", files: "components" }`. `use` names the adapter and core loads it from the project; it is one of:

| `use` | Loads |
| --- | --- |
| `"css"`, `"json"`, `"dtcg"` | the first-party package of that name: `@refractkit/css`, `@refractkit/json`, `@refractkit/dtcg` |
| a package name, written `@scope/name` or as a name with a dash, such as `"@acme/refract-less"` or `"acme-plain"` (a bare `"plain"` is refused: `shape.pattern`) | that installed package: its default export, else the export that is the `use` string in camel case (`acme-plain` reads `acmePlain`; a `plain` export is not read), so export the adapter as the default |
| a path, such as `"./adapters/plain.ts"` | that file, relative to the project: its default export |

<a id="rule-install-config"></a>
In `refract.config.ts` write a name, a package or a path, with the instance's options beside it. The config is plain data, so it holds no adapter object.

<a id="rule-install-not-installed"></a>
A `use` that is not installed fails that adapter instance alone, with `adapter.not-installed` naming the package to
install; the other instances still print and the build exits 1. The same message is given for a package that is installed but has neither a default export nor the camel-case export, and for a path with no file; the message then still says "not installed" and gives an `npm install` line, so look at the export (pending: the message is to say which export it looked for). A package that throws while it loads is `adapter.failed`.

## Give an instance options

<a id="rule-adapters-shared"></a>
<a id="rule-install-options"></a>
Write the instance as an object, with the options beside `use`: `{ use: "css", files: "components" }`.

The keys every instance takes are `use`, `name`, `theme` (which of the config's themes it prints), `out` (a folder under the output) and `skip`, `minify` and `banner`. The options of one built adapter are on its page ([CSS](css/options.md), [JSON](json.md#options), [DTCG](dtcg/export.md#options)) and all of them in the [config reference](../reference/config.md#adapters). The config does not check the options of an adapter of your own: the build notes that, and that adapter's own documentation says what they are.

## Print one theme two ways

<a id="rule-adapters-instances"></a>
<a id="rule-instances-names"></a>
Several instances of one adapter print one theme two ways; the second needs a `name`: `adapters: [{ use: "css" }, { use: "css", name: "css-components", files: "components" }]`.

Each instance has a unique `name`. It defaults to the short name for a first-party adapter, and to the `use` string for a path or a package (`./adapters/plain.ts` is listed as `adapters/plain.ts`), which is why a path or a package instance is best given a `name`: `{ use: "./adapters/plain.ts", name: "plain" }`. An instance is listed in `manifest.json` under `outputs.<name>` with its adapter and its options. A name that is a subpath the output already has (`components`, `scopes`, `raw`, `structures`, `utilities`, `derivations`), or the short name of another adapter's first instance, is reserved.

The Quick start config is such a pair: `lite` prints into `refract/lite/`.

<a id="rule-adapters-where"></a>
The first CSS or JSON instance prints at the top of the folder, a second CSS instance in the folder of its `name` (`refract/lite/`), and the DTCG adapter in `dtcg/` (or the folder of its `name`). `out` puts an instance under that folder instead: for CSS it moves `theme.css`, `css-data.json` and `fonts.css` (the helpers stay at the top), for JSON the file, for DTCG the whole set. The trees, for one instance each:

| The instance | Writes |
| --- | --- |
| `{ use: "css", out: "web" }` | `refract/web/theme.css`, `refract/web/css-data.json`, `refract/web/fonts.css`; `refract/index.js` stays |
| `{ use: "json", out: "data" }` | `refract/data/theme.json` |
| `{ use: "dtcg", out: "tok" }` | `refract/tok/dtcg/resolver.json`, `tokens.json` and the mode files |
| `{ use: "dtcg", name: "figma" }` | `refract/figma/resolver.json` … |
| `{ use: "dtcg", name: "figma", out: "tok" }` | `refract/tok/figma/resolver.json` … |

<a id="rule-instances-isolation"></a>
Two instances writing one file, or one writing under another's folder, fail the later instance with
`config.shared-output`. One instance failing never stops the others.

## Print another theme: `theme`

<a id="rule-instances-theme"></a>
An instance with a `theme` prints that one of the config's `themes` entries; an instance with none prints every theme, each into its own folder. A project with several themes, and what each one needs in the config, is in [Build config](../theme/build-config.md#more-than-one-theme). A theme can serve several outputs when values only need formatting; a child theme with overrides is for values that differ per platform (fonts, touch targets, density), never a `platform` mode.

With a `main` theme and an `admin` child that has its own folder, this config prints CSS for both and JSON for `main` only:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  themes: [
    { name: "main", theme: "./theme.ts" },
    { name: "admin", theme: "./admin.ts", out: "./refract-admin" },
  ],
  adapters: ["css", { use: "json", theme: "main" }],
} satisfies RefractConfig;
```

```txt
refract/theme.css, refract/theme.json, refract/manifest.json …
refract-admin/theme.css, refract-admin/manifest.json …
```

An instance that names a theme with no folder of its own (a `themes` entry with no `out`) is not built: the build warns with `build.not-yet`, "give the theme an out, or remove the instance for now". A name that is no entry is `config.unknown-theme`.

## Leave out what an adapter cannot print: `skip`

<a id="rule-adapters-skip"></a>
`skip` accepts a known gap. It names token kinds, condition kinds or features ([Values](../reference/values.md#values-adapters-skip)), and core leaves them out of that instance's model, so the instance prints without them and the others are not affected. The theme has a `kind` axis on its button; skipping `axis` on the CSS instance prints the button's base rules only, and the build says what it left out:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", skip: ["axis"] }],
} satisfies RefractConfig;
```

```txt
note[adapter.skipped] adapters[0]: the instance css leaves out what its skip names: 2 rules (axis); nothing to do: it is the gap skip accepts; remove an entry to print it (also: components.button.axes.kind.solid, components.button.axes.kind.soft)
```

A name the adapter does print is a warning, because tokens that other tokens read would dangle (`skip: ["shadow"]` on the CSS adapter):

```txt
warning[adapter.skip-supported] adapters[0]: the instance css skips shadow, which the adapter prints: its shadow tokens are left out and anything that references them dangles; remove shadow from skip, or leave it if the gap is intended
```

and a name that is no kind, condition or feature is the error `adapter.skip-unknown`, which lists the names. The JSON adapter takes `skip: ["rules"]` to print tokens only.

## Messages

<a id="rule-adapters-messages"></a>
The messages the `adapters` list gives, each linked to [Messages](../reference/messages.md).

| Code | Level | When | What to do |
| --- | --- | --- | --- |
| [`adapter.not-installed`](../reference/messages.md#adapter-not-installed) | error | `use` names a package or path that cannot be loaded | install it, or fix the export (above) |
| [`adapter.failed`](../reference/messages.md#adapter-failed) | error | an adapter threw, or returned a bad file path | read the message; the other instances still print |
| [`adapter.capability`](../reference/messages.md#adapter-capability) | error | the theme has a kind or feature the adapter does not print | use an adapter that prints it, or [`skip`](#rule-adapters-skip) it |
| [`adapter.skipped`](../reference/messages.md#adapter-skipped) | note | `skip` left something out | nothing to do |
| [`adapter.skip-supported`](../reference/messages.md#adapter-skip-supported) | warning | `skip` names a kind the adapter does print | remove the entry, or keep it if the gap is meant |
| [`adapter.skip-unknown`](../reference/messages.md#adapter-skip-unknown) | error | `skip` names something that is no kind, condition or feature | use one of the names in the message |
| [`adapter.unknowable`](../reference/messages.md#adapter-unknowable) | warning | a token over `{ var }` or `{ external }` has a value the build cannot know, so a token adapter leaves it out | write a literal or a derivation of known values, or `skip` the kind |
| [`config.adapter-option`](../reference/messages.md#config-adapter-option) | error | an option the built adapter does not take | use a key from the list in the message |
| [`config.adapter-unchecked`](../reference/messages.md#config-adapter-unchecked) | note | the options of an adapter of your own are not checked | expected: see [the contract](custom/contract.md#rule-spec-options) |
| [`config.shared-output`](../reference/messages.md#config-shared-output) | error | two instances write one file | give each its own `name` or `out` |
| [`config.unknown-theme`](../reference/messages.md#config-unknown-theme) | error | an instance's `theme` names no entry | use a name from the message |
| [`name.clash`](../reference/messages.md#name-clash), [`name.reserved`](../reference/messages.md#name-reserved) | error | a name used twice, or one the output already has | give the instance another `name` |

## Common mistakes

### Two instances with one name

The config is `adapters: ["css", { use: "css" }]`.

```txt
error[name.clash] adapters[1]: the adapter instance name "css" is used twice; give the second instance a `name` (also: adapters[0])
```

### A name the output already has

The config is `adapters: ["css", { use: "css", name: "components" }]`.

```txt
error[name.reserved] adapters[1].name: "components" is reserved: it is a subpath of the output already; give the adapter instance another name
```

## Next steps

- [How adapters work](how-adapters-work.md): The output folder and the build step.
- [Write an adapter](custom/write-an-adapter.md): An adapter of your own.
