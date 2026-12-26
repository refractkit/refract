# How adapters work

A build takes your themes in and prints them as the formats you ask for. Refract is the model of your theme; each output format is an adapter, and the build writes what the adapters print into one folder, `./refract/`. CSS is the adapter most apps use, JSON and DTCG print the same theme as data, and you can [write your own](custom/write-an-adapter.md). This page says what an adapter is, which ones are built, where the files go and how an app builds and reaches them. [Configure adapters](configure-adapters.md) says how to ask for one.

## Themes in, instances out

<a id="rule-adapters-built"></a>
An adapter prints the finished theme in one format; the [glossary](../start/glossary.md#rule-glossary-adapter) says what an adapter and an adapter instance are. These adapters are built in 0.2.0, each with its own pages:

| Adapter | Prints | Status | Pages |
| --- | --- | --- | --- |
| `css` | `theme.css`, the stylesheet, and the files beside it | stable | [CSS](css/start.md) |
| `json` | `theme.json`, the theme as data for a script or a pipeline | experimental | [JSON](json.md) |
| `dtcg` | `dtcg/`, DTCG 2025.10 files for a design tool | experimental | [DTCG export](dtcg/export.md), [import](dtcg/import.md) |
| your own | whatever you write | experimental | [Custom](custom/write-an-adapter.md) |

`scss`, `styled-components` and `react-native` are not built yet: an instance of one fails the build and writes nothing, so leave it out until it arrives ([the table](../reference/config.md#adapters) lists them).

<a id="rule-adapters-list"></a>
Whatever the adapters are, they print one theme: a token has one value in every output, and the manifest, the checks and the diagnostics are the build's, not an adapter's.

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

<a id="rule-file-more"></a>
The JSON adapter writes `theme.json` ([JSON](json.md)); the DTCG adapter writes `dtcg/` ([DTCG](dtcg/export.md)). Neither writes helpers or CSS, because the helpers belong to the class-based adapter. A second instance of any adapter writes into `<name>/`. The `scss/`, `styled/` and `native/` outputs are not in 0.2.0.

The files every build has are in [What every build writes](every-build.md); the CSS adapter's, and which of them an app loads, are in [CSS › Start](css/start.md#the-files-it-writes); the JSON and DTCG adapters' on their pages.

## The packages

Everything is published under `@refractkit/*`, and each package has its own version. `init` installs the first two; add the others when you need them.

| Package | What it is | Status | Read |
| --- | --- | --- | --- |
| `@refractkit/core` | the core and the `refract` command | stable | [CLI](../reference/cli.md) |
| `@refractkit/css` | the CSS adapter | stable | [CSS](css/start.md) |
| `@refractkit/json` | the JSON adapter | experimental | [JSON](json.md) |
| `@refractkit/dtcg` | the DTCG adapter | experimental | [DTCG export](dtcg/export.md) |
| `@refractkit/dtcg-import` | reads DTCG files into a raw theme | experimental | [DTCG import](dtcg/import.md) |
| `@refractkit/migrate` | `refract migrate`, 0.1 to 0.2 | experimental | [Migrate from 0.1](../guides/migrate-from-0.1.md) |
| `@refractkit/starter` | a starter theme you extend by its seeds | experimental | [The first hour](../start/first-hour.md) |
| `@refractkit/tools` | `refract audit` and `refract explain` | experimental | [CLI](../reference/cli.md) |
| `@refractkit/manifest` | a stub package that the build's linked output replaces; it fails loudly if installed alone | internal | [What every build writes](every-build.md) |

## The build step in an app

<a id="rule-css-build-step"></a>
The output is a build artifact (gitignored), whichever adapters made it. `init` adds `refract build` before your app's scripts, so a fresh clone and CI build it first, and wraps `dev` so the theme rebuilds on every save. A library in a workspace, CI freshness and Docker are in [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md).

## Next

- [Configure adapters](configure-adapters.md): `use`, `name`, `theme`, `out`, and several instances of one adapter.
- [What every build writes](every-build.md): the manifest, the raw theme, the diagnostics and the token types.
- [CSS](css/start.md): the adapter an app loads.
