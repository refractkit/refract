# Overview

A build takes your themes in and prints them as the formats you ask for. Refract is the model of your theme; each output format is an adapter, and the build writes what the adapters print into one folder, `./refract/`. CSS is the adapter most apps use, JSON and DTCG print the same theme as data, and you can [write your own](write-an-adapter.md). This page says what the build is made of, which files it writes and which of them your app loads; each adapter has its own page.

## The adapters

<a id="rule-adapters-key"></a>
`adapters` in `refract.config.ts` lists what the build prints. Each entry is an adapter instance: a short name (`"css"`), a package or a path, or an object with options: `{ use: "css", files: "components" }`. With no config the build prints CSS. The keys every instance takes are `use`, `name`, `theme` (which of the config's themes it prints), `out` (a folder under the output) and `skip`, `minify` and `banner`; the options of one adapter are on its page and all of them in the [config reference](../reference/config.md#adapters).

<a id="rule-adapters-built"></a>
These adapters are built in 0.2.0:

| Adapter | Prints | Status | Page |
| --- | --- | --- | --- |
| `css` | `theme.css`, the stylesheet, and the files beside it | stable | [CSS](css.md) |
| `json` | `theme.json`, the theme as data for a script or a pipeline | experimental | [JSON](json.md) |
| `dtcg` | `dtcg/`, DTCG 2025.10 files for a design tool | experimental | [DTCG](dtcg.md) |

`scss`, `styled-components` and `react-native` are not built yet: an instance of one fails the build and writes nothing, so leave it out until it arrives ([the table](../reference/config.md#adapters) lists them).

<a id="rule-adapters-instances"></a>
Several instances of one adapter print one theme two ways; the second needs a `name`. Where an instance prints: the first CSS or JSON instance at the top of the folder, a second CSS instance in the folder of its `name` (`refract/lite/`), and the DTCG adapter in `dtcg/` (or the folder of its `name`). `out` puts an instance under that folder instead: for CSS it moves `theme.css` and `css-data.json` (the helpers stay at the top), for DTCG the whole set. This config prints the theme twice, once as written and once minified with a banner:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "css", name: "lite", minify: true, banner: "Acme theme" }],
} satisfies RefractConfig;
```

<a id="rule-adapters-list"></a>
Whatever the adapters are, they print one theme: a token has one value in every output, and the manifest, the checks and the diagnostics are the build's, not an adapter's.

## Which files you load

<a id="rule-files-load"></a>
Only the CSS adapter writes files a page or a bundle loads; the data adapters write files for tools.

| File | Written by | Load it | More |
| --- | --- | --- | --- |
| `theme.css` | CSS | always: the tokens, the reset and the page rules, in layers, and the component rules too unless the adapter writes a file per component | [CSS](css.md) |
| `fonts.css` | CSS | when the theme has font faces (`fontFaces`), after `theme.css` | [Typography](../theme/typography.md#start) |
| `components/<name>.css` | CSS, `files: "components"` | after `theme.css`, the ones you use | [CSS](css.md#rule-css-components-files) |
| `components/<name>.js`, `index.js` | CSS | in your code, for the typed helpers, `scope()` and the theme data | [Manifest and helpers](manifest.md#the-typed-helpers), [Switching themes](switching-themes.md) |
| `derivations.js` | CSS | in your code, for `retheme` | [Switching themes](switching-themes.md#change-a-seed-at-run-time-retheme) |
| `manifest.json` | every build with an adapter | by tools, or by `createHelpers` on a page with no bundler | [Manifest and helpers](manifest.md) |
| `theme.json` | JSON | never by the page: it is for other tools | [JSON](json.md) |
| `dtcg/` | DTCG | never by the page: it is for design tools | [DTCG](dtcg.md) |
| `diagnostics.json` | every build with an adapter | never by the page: the build report | [below](#rule-file-diagnostics) |
| `css-data.json` | CSS | never by the page: the editor's variable list | [below](#rule-file-css-data) |

## The output folder

The files below are those of an app named `acme-web` (prefix `acme`) with this theme and the default adapter, CSS:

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


<a id="rule-folder-artifact"></a>
`refract build` writes every output into one folder in the project, `./refract/` (`out` in the config). It is a build
artifact: regenerated on every build, deterministic, and not committed. A fresh clone has no folder until `refract
build` runs, which `prepare`, `prebuild` and `refract dev` do.

<a id="rule-folder-alias"></a>
App code imports the folder through one alias, `@refract-theme` (`alias` in the config): `@refract-theme/theme.css`,
`@refract-theme/components/button`. The bare name reaches `index.js`. `init` sets the alias in your tsconfig and, for a
bundler that does not read it, in the bundler config.

<a id="rule-folder-files"></a>
The files of the build above, in the folder:

```txt
refract/.refract-files
refract/_runtime.d.ts
refract/_runtime.js
refract/components/button.d.ts
refract/components/button.js
refract/css-data.json
refract/derivations.d.ts
refract/derivations.js
refract/diagnostics.json
refract/index.d.ts
refract/index.js
refract/manifest.json
refract/raw.d.ts
refract/raw.js
refract/theme.css
```

### Every build

<a id="rule-file-tokens-types"></a>
One file is written outside the folder: `theme.tokens.d.ts`, the types of the theme's token paths (for `ref("…")`), beside `theme.ts`. It is gitignored with the folder.

<a id="rule-file-manifest"></a>
`manifest.json`: the contract as data, described in [Manifest and helpers](manifest.md#the-manifest). Every build with at least one adapter writes it, so a build with only the JSON or the DTCG adapter has it too.

<a id="rule-file-raw"></a>
`raw.js` and `raw.d.ts`: the raw theme the folder was built from, so an app can `extends` it.

<a id="rule-file-diagnostics"></a>
`diagnostics.json`: what the contract leaves out: the rules each part and token owner has (`rules`), and the parts, axis
values and utilities that have none (`noRules`). It holds no selectors. It is for tools and is not an export.

<a id="rule-file-ledger"></a>
`.refract-files`: the list of the files the last build wrote, one path a line.

<a id="rule-file-package"></a>
`package.json`: only when `link` or `package` is set in the config, which makes the folder a package.

<a id="rule-file-schemas"></a>
`@refractkit/core` exports the JSON Schemas of `manifest.json` and `diagnostics.json`, versioned and unversioned:
`@refractkit/core/manifest.v1.schema.json`, `@refractkit/core/manifest.schema.json`,
`@refractkit/core/diagnostics.v1.schema.json` and `@refractkit/core/diagnostics.schema.json`.

<a id="rule-file-empty-adapters"></a>
With `adapters: []` the build prints no CSS and no JavaScript: it checks the theme and writes the token types and the type declarations of the import alias (`index.d.ts`, `components/*.d.ts`), for a monorepo's theme package.

### The CSS adapter

<a id="rule-file-theme-css"></a>
`theme.css`: the theme's CSS, in its layers. `scopes/<name>.css` is one island's stylesheet, written when the theme has
an island. `fonts.css` and `components/<name>.css` are on the [CSS page](css.md).

<a id="rule-file-index"></a>
`index.js` and `index.d.ts`: `scope`, `elements`, `portalHost`, `portalProps` and the theme data (`theme`), with
`createHelpers`, `toAttrs`, `toHtml`, `apply` and `selector` re-exported.

<a id="rule-file-components"></a>
`components/<name>.js` and `.d.ts`: one module per component, its name in kebab case (`components/icon-button`), so a
bundle ships only the components it imports. `structures/<domain>.js` and `.d.ts` is the same for a domain's generated
owners (`structures/layout`: columns, stacks, grids and the container).

<a id="rule-file-runtime"></a>
`_runtime.js` and `_runtime.d.ts`: the small runtime the modules share (the part helper, `scope`, `selector`, `toAttrs`,
`toHtml`, `apply`, the development warnings) and the types they share. The modules import no other package, so the folder
works from any link or layout. It computes no style.

<a id="rule-file-derivations"></a>
`derivations.js` and `derivations.d.ts`: `retheme` with the data and the colour functions it runs. The build writes them
when the theme derives something (a ladder, a scale, a role, a token another token reads), so a values-only theme has
none. `derivations: false` on the CSS instance turns them off.

<a id="rule-file-css-data"></a>
`css-data.json`: VS Code's CSS custom data, one entry per variable with its resolved value, so a variable completes and
hovers where app CSS uses it.

### The data adapters

<a id="rule-file-more"></a>
The JSON adapter writes `theme.json` ([JSON](json.md)); the DTCG adapter writes `dtcg/` ([DTCG](dtcg.md)). Neither writes helpers or CSS, because the helpers belong to the class-based adapter. A second instance of any adapter writes into `<name>/`. The `scss/`, `styled/` and `native/` outputs are not in 0.2.0.

## Next

- [CSS](css.md): where the stylesheet goes and how your own CSS sits beside it.
- [Manifest and helpers](manifest.md): the contract as data, and the helpers.
- [JSON](json.md) and [DTCG](dtcg.md): the theme as data.
- [Write an adapter](write-an-adapter.md): a format of your own.
