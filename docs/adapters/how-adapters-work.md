# How adapters work
<!-- template: guide -->

A build prints your theme in the formats you ask for, and each format is an adapter: CSS or Sass for an app, JSON and DTCG as data, or one you [write yourself](custom/write-an-adapter.md).

Every adapter reads the same [theme model](../start/glossary.md#rule-glossary-theme-model), the finished theme, so a token has one value in your stylesheet, your data files and your design tool's file, and you keep nothing in step by hand.

## Quick start

One build prints one theme in every adapter you name:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb" },
} satisfies RawThemeInput;
```

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "json", "dtcg"],
} satisfies RefractConfig;
```

`json` and `dtcg` ([adapter names](../reference/values.md#values-adapters-use)) are [their own packages](#install-the-package-of-an-adapter); `refract build` then writes the colour into each file, as the same value in that file's format:

```txt
theme.css         --acme-color-brand: oklch(0.5256 0.1988 268.0378);
theme.json        "colors.brand": { "value": { …, "hex": "#3b5bdb" } }
dtcg/base.tokens.json  "brand": { "$value": { …, "hex": "#3b5bdb" } }
```

## Pick an adapter

<a id="rule-adapters-built"></a>
An adapter prints the finished theme in one format; the [glossary](../start/glossary.md#rule-glossary-adapter) says what an adapter and an adapter instance are. These adapters are built in 0.2, each with its own pages:

| Adapter | Prints | Status | Pages |
| --- | --- | --- | --- |
| `css` | `theme.css`, the stylesheet, and the files beside it | stable | [CSS](css/start.md) |
| `scss` | `scss/`, a Sass module: the stylesheet, variables and mixins | stable | [SCSS](scss/start.md) |
| `styled-components` | `styled/`, components, `GlobalStyle`, tokens and helpers for styled-components | stable | [styled-components](styled-components/start.md) |
| `json` | `theme.json`, the theme as data for a script or a pipeline | stable | [JSON](json.md) |
| `dtcg` | `dtcg/`, DTCG 2025.10 files for a design tool | experimental | [DTCG export](dtcg/export.md), [import](dtcg/import.md) |
| your own | whatever you write | yours; the [contract](custom/contract.md#rule-contract-freeze) is frozen | [Custom](custom/write-an-adapter.md) |

> **Not built yet:** `react-native`. An instance of it fails the build and writes nothing, so leave it out until it arrives ([the table](../reference/config.md#adapters) lists them).

<a id="rule-adapters-list"></a>
The manifest, the checks and the diagnostics are the build's, not an adapter's. How to ask for one adapter, and for several, is in [Configure adapters](configure-adapters.md).

### Install the package of an adapter

Everything is published under `@refractkit/*`, and each package has its own version. `init` installs the first two (with `--adapter scss`, `@refractkit/scss` and `sass` in place of the CSS adapter; with `--adapter styled-components`, `@refractkit/styled-components` and `styled-components`); add the others when you need them, as in `npm install -D @refractkit/json`.

| Package | What it is | Status | Read |
| --- | --- | --- | --- |
| `@refractkit/core` | the core and the `refract` command | stable | [CLI](../reference/cli.md) |
| `@refractkit/css` | the CSS adapter | stable | [CSS](css/start.md) |
| `@refractkit/scss` | the SCSS adapter | stable | [SCSS](scss/start.md) |
| `@refractkit/json` | the JSON adapter | stable | [JSON](json.md) |
| `@refractkit/dtcg` | the DTCG adapter | experimental | [DTCG export](dtcg/export.md) |
| `@refractkit/dtcg-import` | reads DTCG files into a raw theme | experimental | [DTCG import](dtcg/import.md) |
| `@refractkit/migrate` | `refract migrate`, 0.1 to 0.2 | experimental | [Migrate from 0.1](../guides/migrate-from-0.1.md) |
| `@refractkit/starter` | a starter theme you extend by its seeds | experimental | [The first hour](../start/first-hour.md) |
| `@refractkit/tools` | `refract audit` and `refract explain` | experimental | [CLI](../reference/cli.md) |
| `@refractkit/manifest` | a stub package that the build's linked output replaces; it fails loudly if installed alone | internal | [What every build writes](every-build.md) |

## Where the files go

<a id="rule-folder-artifact"></a>
`refract build` writes every output into one folder in the project, `./refract/` (`out` in the config). It is a build
artifact: regenerated on every build, deterministic, and not committed. A fresh clone has no folder until `refract
build` runs, which `prepare`, `prebuild` and your `dev` script do.

<a id="rule-folder-files"></a>
The files of an app named `acme-web` (prefix `acme`) with the default adapter, CSS, and one `button` component with a `kind` axis:

`package.json` holds `{ "type": "module", "sideEffects": ["**/*.css", "**/*.scss"] }`, so Node reads the `.js` files as modules and a bundler leaves out what a page doesn't use; `raw.js` and `raw.d.ts` are written only with `package` or `link`.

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
refract/package.json
refract/theme.css
```

<a id="rule-file-more"></a>
The SCSS adapter writes `scss/` ([SCSS](scss/start.md)); the styled-components adapter `styled/` ([styled-components](styled-components/start.md)); the JSON adapter writes `theme.json` ([JSON](json.md)); the DTCG adapter writes `dtcg/` ([DTCG](dtcg/export.md)). The JSON and DTCG adapters write no helpers or CSS, because the helpers belong to the class-based adapters. A second instance of any adapter writes into `<name>/`. The `native/` output is not in 0.2.

The files every build has are in [What every build writes](every-build.md); the CSS adapter's, and which of them an app loads, are in [CSS › Add it to your app](css/start.md#the-files-it-writes); the JSON and DTCG adapters' on their pages.

<a id="rule-folder-alias"></a>
App code imports the folder through one alias, `@refract-theme` (`alias` in the config): `@refract-theme/theme.css`,
`@refract-theme/components/button`. The bare name reaches `index.js`. `init` sets the alias in your tsconfig and, for a
bundler that does not read it, in the bundler config.

<a id="rule-css-build-step"></a>
The output is a build artifact (gitignored), whichever adapters made it. `init` adds `refract build` before your app's scripts, so a fresh clone and CI build it first, and makes `dev` rebuild the theme on every save: through [the Vite or Next plugin](../start/your-framework.md#rule-vite-plugin), or with [`refract dev`](../start/your-framework.md#rule-other-bundlers) in front of your command elsewhere. A library in a workspace, CI freshness and Docker are in [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md).

## Outputs

<a id="rule-outputs"></a>
Where the output goes after the build depends on who reads it. Three choices, from the simplest.

### Build it where it is used

<a id="rule-output-build"></a>
The default: `./refract/` is gitignored, and every machine (a fresh clone, CI, a Docker build) runs `refract build` first. Nothing to commit or deploy; your app's build reads the folder and bundles what it imports.

### Commit it, or deploy it by hand

<a id="rule-output-commit"></a>
To keep the output in the repository, take `/refract/` out of `.gitignore` (`init` adds it; leave `*.tokens.d.ts` ignored) and commit the folder. Run `refract build --check` in CI so a stale folder fails the build ([CI](../guides/ci.md)), and check that no `.dockerignore` pattern hides it. For a static site that needs no bundler, what you deploy is two files: `theme.css` and, when the theme has font faces, `fonts.css`; link them from your pages ([a page without a bundler](css/loading-less.md#use-a-page-with-no-bundler)).

### Print into another folder

<a id="rule-output-out"></a>
`out` puts the whole output in a folder of your choice, for a one-off target such as a static folder a server already serves: `out: "public/theme"` writes `public/theme/theme.css` and the rest. The alias does not follow: change the `@refract-theme` paths in the tsconfig and the bundler's alias to the new folder. A further theme has its own `out` ([Config](../reference/config.md#rule-config-top)).

### Ship it as a package

<a id="rule-output-package"></a>
For several apps, or to publish the theme, build it as a package with `package` or `link`: the folder is then `theme/out/manifest/` with a `package.json` of its own, and apps import it by one name. [Ship the output as a package](ship-a-package.md) has the keys, the version and `npm publish`.

## Common mistakes

### Asking for an adapter that is not built

The config is `adapters: ["css", "react-native"]`. The other instances still print and the build exits 1.

```txt
error[adapter.not-yet] adapters[1]: the react-native adapter is not supported yet (arrives in a later 0.2 release): the instance native writes nothing; remove the instance for now
```

## Next steps

- [Configure adapters](configure-adapters.md): `use`, `name`, `theme`, `out`, and several instances of one adapter.
- [What every build writes](every-build.md): The manifest, the raw theme, the diagnostics and the token types.
