# Configure adapters
<!-- template: guide -->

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

## Name an adapter: `use`

<a id="rule-adapters-key"></a>
<a id="rule-install-use"></a>
An entry is a short name (`"css"`), a package or a path, or an object with options: `{ use: "css", files: "components" }`. `use` names the adapter and core loads it from the project; it is one of ([every value](../reference/values.md#values-adapters-use)):

| `use` | Loads |
| --- | --- |
| `"css"`, `"json"`, `"dtcg"` | the first-party package of that name: `@refractkit/css`, `@refractkit/json`, `@refractkit/dtcg` |
| a package name, such as `"@acme/refract-less"` or `"acme-plain"` | that installed package: its default export |
| a path, such as `"./adapters/plain.ts"` | that file, relative to the project: its default export |

<a id="rule-install-export"></a>
A package name is `@scope/name` or a name with a dash; a bare `"plain"` is refused with `shape.pattern`. Export the adapter as the default: a named export is read only when it is the `use` string in camel case (`acme-plain` reads `acmePlain`; an export named `plain` is not read).

<a id="rule-install-config"></a>
In `refract.config.ts` write a name, a package or a path, with the instance's options beside it. The config is plain data, so it holds no adapter object.

<a id="rule-install-lookup"></a>
An adapter package is looked up as Node looks a package up: in `node_modules` in the project folder, then in every folder above it, up to the root. So an adapter installed in a parent folder is found, workspace or not. Commands and importers from other packages are looked for no higher than the project, or its workspace root. Yarn Plug'n'Play has no `node_modules`, so an adapter installed that way is not found: set `nodeLinker: node-modules` in `.yarnrc.yml`.

<a id="rule-install-not-installed"></a>
A `use` that is not installed fails that adapter instance alone, with `adapter.not-installed` naming the package to
install and the folders it looked in; the other instances still print and the build exits 1. A package that throws while it loads, one that exports no adapter (the message names the exports it looked for) and a path that is no file are `adapter.failed`.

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

For example `{ use: "css", out: "web" }` writes `refract/web/theme.css` and `refract/web/css-data.json` (and `fonts.css` with font faces; `refract/index.js` stays), `{ use: "json", out: "data" }` writes `refract/data/theme.json`, `{ use: "dtcg", out: "tok" }` writes `refract/tok/dtcg/`, and a DTCG instance with `name: "figma"` writes `refract/figma/` (`refract/tok/figma/` with that `out`).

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

The build writes `refract/theme.css` and `refract/theme.json` for `main`, and `refract-admin/theme.css` for `admin`.

An instance for a theme with no folder of its own (no `out`) is not built: `build.not-yet` says to give the theme an `out`.

## Leave out what an adapter cannot print: `skip`

<a id="rule-adapters-skip"></a>
`skip` accepts a known gap. It names token kinds, condition kinds or features ([Values](../reference/values.md#values-adapters-skip)), and core leaves them out of that instance's model, so the instance prints without them and the others are not affected. The theme has a `kind` axis on its button; skipping `axis` on the CSS instance prints the button's base rules only, and the build says what it left out:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", skip: ["axis"] }],
} satisfies RefractConfig;
```

The build notes what it left out with `adapter.skipped` (`2 rules (axis)`).

A name the adapter does print is the warning `adapter.skip-supported` (tokens that other tokens read would dangle), and a name that is no kind, condition or feature is the error `adapter.skip-unknown`, which lists the names. `skip: ["rules"]` on the JSON adapter prints tokens only.

## Messages

<a id="rule-adapters-messages"></a>
The `adapters` list gives the `adapter.*` messages (an instance that cannot load, print or print everything, and what `skip` left out; [`adapter.unknowable`](../reference/messages.md#adapter.unknowable) when a token over `{ var }` or `{ external }` has a value the build cannot know), the `config.*` ones for options, themes and shared files, and `name.clash` and `name.reserved`. [Messages](../reference/messages.md) explains each and what to do; a capability gap is answered by [`skip`](#rule-adapters-skip) or another adapter.

## Common mistakes

### Two instances with one name

```ts config fails name.clash
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "css" }],
} satisfies RefractConfig;
```

```txt
error[name.clash] adapters[1]: the adapter instance name "css" is used twice; give the second instance a `name` (also: adapters[0])
```

### A name the output already has

```ts config fails name.reserved
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "css", name: "components" }],
} satisfies RefractConfig;
```

```txt
error[name.reserved] adapters[1].name: "components" is reserved: it is a subpath of the output already; give the adapter instance another name
```

## Next steps

- [How adapters work](how-adapters-work.md): The output folder and the build step.
- [Write an adapter](custom/write-an-adapter.md): An adapter of your own.
