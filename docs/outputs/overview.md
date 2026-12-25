# Overview

What `refract build` writes and which of its files your app loads. The build prints one folder, `./refract/`, from your theme and the adapters in the config; this page lists it, the pages after it use it.

## Which files you load

| File | Load it | More |
| --- | --- | --- |
| `theme.css` | always: the tokens, the reset and the page rules, in layers, and the component rules too unless the CSS adapter writes a file per component | [CSS in your app](css-in-your-app.md) |
| `fonts.css` | when the theme has font faces (`fontFaces`), after `theme.css` | [Typography](../theme/typography.md#start) |
| `components/<name>.css` | only when the CSS adapter is written `{ use: "css", files: "components" }`, after `theme.css` | [Build config](../theme/build-config.md#a-css-file-per-component) |
| `components/<name>.js`, `index.js` | in your code, for the typed helpers, `scope()` and the theme data | [The manifest](manifest.md#the-typed-helpers), [Switching themes](switching-themes.md) |
| `derivations.js` | in your code, for `retheme` | [Switching themes](switching-themes.md#change-a-seed-at-run-time-retheme) |
| `manifest.json` | by tools, or by `createHelpers` on a page with no bundler | [The manifest](manifest.md) |
| `theme.json`, `dtcg/` | never by the page: they are for other tools | [JSON](json.md), [DTCG](dtcg.md) |
| `diagnostics.json`, `css-data.json` | never by the page: the build report and the editor's variable list | below |

## The output folder

The files below are those of an app named `acme-web` (prefix `acme`) with this theme:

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

<a id="rule-file-tokens-types"></a>
One more file is written outside the folder: `theme.tokens.d.ts`, the types of the theme's token paths (for `ref("…")`), beside `theme.ts`. It is gitignored with the folder.

<a id="rule-file-theme-css"></a>
`theme.css`: the theme's CSS, in its layers. `scopes/<name>.css` is one island's stylesheet, written when the theme has
an island.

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
none.

<a id="rule-file-raw"></a>
`raw.js` and `raw.d.ts`: the raw theme the folder was built from, so an app can `extends` it.

<a id="rule-file-manifest"></a>
`manifest.json`: the contract as data, described in [The manifest](manifest.md#the-manifest).

<a id="rule-file-diagnostics"></a>
`diagnostics.json`: what the contract leaves out: the rules each part and token owner has (`rules`), and the parts, axis
values and utilities that have none (`noRules`). It holds no selectors. It is for tools and is not an export.

<a id="rule-file-css-data"></a>
`css-data.json`: VS Code's CSS custom data, one entry per variable with its resolved value, so a variable completes and
hovers where app CSS uses it.

<a id="rule-file-ledger"></a>
`.refract-files`: the list of the files the last build wrote, one path a line.

<a id="rule-file-package"></a>
`package.json`: only when `link` or `package` is set in the config, which makes the folder a package.

<a id="rule-file-more"></a>
Other outputs add their own files when configured: `theme.json` (the JSON adapter), `dtcg/` (the DTCG adapter) and
`<name>/` for a named adapter instance. The `scss/`, `styled/` and `native/` outputs are not in 0.2.0.

<a id="rule-file-schemas"></a>
`@refractkit/core` exports the JSON Schemas of `manifest.json` and `diagnostics.json`, versioned and unversioned:
`@refractkit/core/manifest.v1.schema.json`, `@refractkit/core/manifest.schema.json`,
`@refractkit/core/diagnostics.v1.schema.json` and `@refractkit/core/diagnostics.schema.json`.

## Next

- [CSS in your app](css-in-your-app.md): where the stylesheet goes and how your own CSS sits beside it.
- [The manifest](manifest.md): the contract as data, and the helpers.
