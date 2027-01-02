# Build config
<!-- template: concept -->

`refract.config.ts` holds the choices about how the theme is printed: the prefix of every name, the output folder, which outputs to write, which themes to build.

The theme file says what the look is; the config says where and how it is written out. One theme printed to CSS needs no config at all, so you reach for this page only when a choice needs one.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses). Every key and every adapter option is in the [config reference](../reference/config.md).

## Quick start

You need no config to start: this theme builds as it is. `npx @refractkit/core init` writes a small theme and wires your app. It writes no config when one theme printed to CSS needs none; it writes a small one only when your package name gives no usable prefix or you chose another adapter. This is the theme it writes: values only.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="printed with the default prefix, acme, from the package name"
--acme-color-*
```

It prints the values as variables. The font family is `--acme-font` and the size `--acme-text`. The defaults stand in for a config that is not there:

| Setting | Default |
| --- | --- |
| `prefix` | from the `name` in your `package.json`: a scoped name gives its scope, any other gives the part before the first `-` (`@acme/web`, `acme-web` and `acme-ui-kit` all give `acme`); `rf` when there is no `package.json` |
| `out` | `./refract`, the folder the build writes |
| `alias` | `@refract-theme`, the name your app imports the folder by |
| `themes` | one theme: the first of `./theme.ts`, `./theme.js` and `./theme.json` (two of them stop the build with `config.two-files`, which names both) |
| `adapters` | `["css"]` |
| `raw` | off in an app build; on with `package` or `link`, which write `raw.js` and `raw.d.ts` for an app that extends the theme |

The config is a TypeScript file next to your theme that Node runs without a build step, so it uses erasable syntax only (no enums, no namespaces). It may also be `refract.config.js` or `refract.config.json`. The command line is in the [CLI reference](../reference/cli.md), and the first hour with a config is in [the config](../start/first-hour.md#3-the-config).

Other settings: `minify` and `banner` on any adapter instance (`adapters: [{ use: "css", minify: true, banner: "/* acme theme */" }]`) minify the CSS and put a comment at the top of `theme.css`; `readable` on the CSS adapter instance adds a comment with the resolved value after each expression (on in `refract dev`); `strictTokens: false` stops typing `ref()` by your token paths; `root` is the selector the tokens print on, and `fontsBase` is put before every root-absolute font URL. A JSON theme with `format: 2` and `$schema`, the monorepo `init` flags, and `refract diff` and `refract lint` are in the [CLI reference](../reference/cli.md); `diff` and `lint` are not built in this release.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `prefix`, `out`, `alias` | [your own prefix, output folder and import name](#names-and-folders) | Start |
| `adapters`, `files` | [a second output, a CSS file per component](#add-a-second-output) | Start |
| `budget`, `content`, `tokens` | [a size budget, and which tokens are printed](#size) | Team |
| `npx refract check`, `messages`, `additions` | [a check in CI, and messages moved to another level](#checks-in-ci) | Team |
| `themes` | [several themes in one build](#more-than-one-theme) | Advanced |
| `brands`, `route`, `selector` | [how brands and scoped themes print](#brands-and-scoped-themes) | Advanced |
| `include` | [partials of a theme](#partials-of-a-theme) | Advanced |
| `link`, `package` | [a shared or published output](#share-or-publish-the-output) | Advanced |
| theme or config? | [settings that live in the theme](#settings-that-live-in-the-theme) | Advanced |
| `sourceMap` | [settings not built yet](#settings-not-built-yet) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## Names and folders

### Choose a prefix

`prefix` starts every variable, class and attribute. Set it when the package name is not the one you want.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  prefix: "ds",
} satisfies RefractConfig;
```

With it, the theme above prints `--ds-color-brand` where it printed `--acme-color-brand`, and a button is `.ds-button` with `data-ds-…` attributes. The variables, classes and attributes all share the one setting. A changed prefix renames every one of them, so change it before your CSS and markup are written, or change both together. A Figma export carries the prefix in its profile, so the config sets none ([DTCG import and export](../adapters/dtcg/export.md)).

### Choose where the output goes

`out` is the folder the build writes, and `alias` is the name your app imports it by. The first theme takes both.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  out: "./styles/theme",
  alias: "@theme",
} satisfies RefractConfig;
```

The build now writes `./styles/theme/` (with `theme.css` in it). The wiring that `init` wrote still names the old folder and alias, so change your CSS import to `@theme/theme.css` and the `paths` entry of your tsconfig (and the alias of your bundler) to match. Until then the app fails with "module not found".

<!-- level: start personas=1 -->
## Outputs

### Add a second output

The CSS adapter is the default; add `json` ([the adapter names](../reference/values.md#values-adapters-use)) for the tokens as data, which a docs site or a custom renderer reads.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "json"],
} satisfies RefractConfig;
```

The JSON adapter is its own package: `npm install -D @refractkit/json`. The build then also writes `theme.json` into the folder ([JSON](../adapters/json.md)). The DTCG output is `"dtcg"`, from `@refractkit/dtcg` ([DTCG](../adapters/dtcg/export.md)).

### Print a CSS file per component

By default the CSS is one file, `theme.css`. With [`files: "components"`](../reference/values.md#values-adapters-files) on the CSS adapter, each component also gets its own file, `components/<name>.css`, and `theme.css` keeps the tokens, the reset and the page rules. An app loads only the components it uses.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", files: "components" }],
} satisfies RefractConfig;
```

An adapter written as `{ use, … }` is an instance with options. For a theme with a `button` and a `card`, the folder holds `theme.css`, `components/button.css` and `components/card.css`, and an app imports `@refract-theme/components/button.css` after `theme.css`. Every file starts with the same layer order, so the order does not depend on which file loads first.

<!-- level: team personas=3,4 -->
## Size

### Set a size budget

`budget.css` is the number of bytes the CSS may print, over `theme.css` and every component file. Over it, the build warns.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  budget: { css: "120kB", strict: true },
} satisfies RefractConfig;
```

With `strict: true` a budget that is over fails the build instead, and nothing is written. The message names the costliest parts, for example: `css prints 3,068 B of CSS in theme.css and the component files, 2,068 B over 1kB; the costliest are component button (1,140 B), component card (903 B)`. Every build also reports bytes per layer and per component, in `refract/diagnostics.json`.

`budget.classAtoms` is the most shared classes (atoms) one part may carry under `strategy: "atomic"` ([Values](../reference/values.md#values-strategy); [Composed and atomic](../adapters/strategies.md) says what that prints). A part with more warns, and with `strict: true` fails the build. The message names the parts with the most. Split such a part, or use `strategy: "composed"`. Under `composed` there are no atoms, and the build only notes that. An `atomic` build also prints a line about them, such as `shared classes: 195 (80 on two or more parts), 4 per part (median), 19 at most (button.root)`, and `refract/diagnostics.json` has the details.

### Choose which tokens are printed

The build reads the files of your project for the variable names they use. Once your code reads one variable, a token nothing reads is left out of `theme.css`, and the summary says how many (`tokens: 1 of 3 printed`). `content` says which files to read, and `content: []` turns the scan off, so every token prints. For a theme with `utilities` the build reads the same files for the classes they use, and prints only those ([Utility classes](utility-classes.md#what-is-printed)).

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  content: ["./src/**/*.{ts,tsx,css}"],
  adapters: [{ use: "css", tokens: { keep: ["colors.text"] } }],
} satisfies RefractConfig;
```

`tokens: { keep: […] }` on the CSS adapter keeps the paths you name even when no file reads them (a variable your markup builds at run time); `tokens` takes `"used"` (only the tokens something reads, the default in an app build with `content`), `"all"` (every token, and the trim is off; the default with `package` or `link`) or `{ keep: […] }` (`"used"` plus the paths you name) ([Values](../reference/values.md#values-adapters-tokens)).

<!-- level: team personas=3,4 -->
## Checks in CI

`npx refract check` builds in memory, lists every fault at once with its fix, and writes nothing. It exits 1 on an error, so it is a CI step as it stands. `npx refract build --check` fails when the output files on disk are older than the theme, for a project that commits them ([CLI reference](../reference/cli.md#rule-build-check)). `messages` moves a message to another level, by its code: a note you want to stop on becomes an error. A child's additions have a setting of their own, `additions: "error"`, which fails the build at each path a child adds without `$new: true` ([Child themes](child-themes.md#say-what-is-new)).

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  additions: "error",
  messages: { "value.mapped-count": "off" },
} satisfies RefractConfig;
```

`additions` is `"note"` (the default) or `"error"` for an addition of a child theme that is not marked `$new: true` ([Values](../reference/values.md#values-additions)). `messages` takes `"off"`, `"note"`, `"warning"` or `"error"` for each code ([Values](../reference/values.md#values-messages)). A message that is an error cannot be lowered. `"off"` hides a note or a warning; the code of each message is in its line of the output.

<!-- level: advanced personas=5,6 -->
## Several themes

### More than one theme

`themes` lists the theme files. An entry is `{ name?, theme, … }`; the short form is a list of paths, and the name is then the file name. The first theme takes the top-level `out` and `alias`. Every further theme has a folder of its own, `./refract-<name>/`, and an alias of its own, `@refract-<name>`, unless it sets them, or sets a `package`, which writes a publishable package under that name. With two themes, `main` and `admin`, and the adapters `css` and `json`, the build writes `./refract/` and `./refract-admin/`, each with its own `theme.css` and `theme.json`.

<!-- diagram: build-config -->

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  themes: [
    { name: "main", theme: "./theme.ts" },
    { name: "admin", theme: "./admin.ts", additions: "error" },
    { name: "kit", theme: "./kit.ts", package: "@acme/kit" },
    { name: "docs", theme: "./docs.ts", out: "./site-theme", alias: "@site/theme" },
  ],
} satisfies RefractConfig;
```

Here `admin` and `docs` are [child themes](child-themes.md) of `main`. The build writes `./refract/`, `./refract-admin/`, `./refract-kit/manifest` (the package) and `./site-theme/`. `additions: "error"` makes any addition of a child that is not marked `$new: true` an error; the default is a note. A name used twice is an error.

### Brands and scoped themes

A child with a `route` is a scoped theme: it prints its token values into the output of the theme that builds it (a rule it changes is not printed yet, and a structural change is refused: [Child themes](child-themes.md#what-a-scoped-child-may-change)). `route: "island"` writes a file of its own, `scopes/<name>.css`; `route: "mode"` prints into `theme.css`, with a `selector` of one class or attribute ([Values](../reference/values.md#values-themes-route)). `brands` on a theme says how that theme's own `brands` print: `"island"` makes each an island, so outgrowing the default is one line. [Brands](brands.md#print-a-brand-in-its-own-file) shows each form. ([Values](../reference/values.md#values-brands-route))

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  themes: [
    { name: "main", theme: "./theme.ts", brands: "island" },
    { name: "blue", theme: "./blue.ts", route: "island" },
    { name: "partner", theme: "./partner.ts", route: "mode", selector: ".partner" },
  ],
} satisfies RefractConfig;
```

### Partials of a theme

`include` merges more files into a theme before the build. A component's theme file can sit beside the component, or a design tool's export can be a partial of a theme you keep in code. The other way round works too: the theme file is the export, and the partials are written in code. The same component or mixin in two files is an error that names both. A partial is an ordinary theme file, for example `export default { components: { button: { css: { background: ref("colors.brand") } } } }`.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  themes: [{ name: "main", theme: "./theme.ts", include: ["./buttons.theme.ts"] }],
} satisfies RefractConfig;
```

The first theme already reads `src/**/*.theme.ts` as partials with no config. An `include` is only for files that live elsewhere, and it replaces that default: write `"src/**/*.theme.ts"` in the list too, or those files are no longer read.

<!-- level: advanced personas=5,6 -->
## Share or publish the output

A theme that several apps share is a source file, and each app builds its own output from it, so two apps with different themes never share a folder. [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md) walks through it, with `init --theme` and `init --app`. Two config keys change how the output is shared. `link: true` writes it as a linked package (`@refractkit/manifest`) so every app imports one name, and `link: "@acme/theme"` names the package. `package: "@acme/theme"` writes a versioned, publishable package under that name instead. Both write into a `manifest` folder under the theme's own output folder (the build's last line names it, such as `wrote 11 files to ./theme/out/manifest`); the package asks you to set its `version` before you publish it ([what the folder holds and how an app imports it](../adapters/ship-a-package.md)). Set both and the build stops with an error that names both: `link and package are both set`.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  package: "@acme/theme",
} satisfies RefractConfig;
```

<!-- level: advanced personas=5,6 -->
## Settings that live in the theme

Some settings sound like config and are not. A rule of the look belongs in the theme, so a published theme carries it with no app paths; a choice about the build belongs in the config. A key in the wrong file is an error that lists the keys that file allows (the first mistake below).

| Setting | Lives in | Written as |
| --- | --- | --- |
| prefix, output folder, adapters, themes | config | `prefix`, `out`, `alias`, `adapters`, `themes` |
| the unit media queries print in | theme | `queryUnit: "em"` |
| the reduced-motion floor | theme | `globals: { reducedMotion: true }` ([Animation](animation.md#less-motion-for-everyone-who-asks)) |
| the forced-colors fix | an adapter instance | `adapters: [{ use: "css", forcedColors: true }]` |
| the files the scan reads | config | `content` |

### Print media queries in em

`queryUnit` prints the width of every media query in `px`, `em` or `rem`, at 16px to the unit.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  queryUnit: "em",
  layout: { gutters: { base: 16, at: { md: 24 } } },
} satisfies RawThemeInput;
```

The width of the `md` breakpoint prints as `48em`, which is 768 at 16px to the em:

```css output
@media (width >= 48em) {
  :root {
    --acme-gutter: 24px;
  }
}
```

<!-- level: advanced personas=5,6 -->
## Settings not built yet

> **Not built yet:** Most settings that are not built are skipped with a warning that names them, and the rest builds; an adapter that is not built is an error.

This one builds with the warning, `adapters: [{ use: "css", sourceMap: true }]`: `sourceMap` is a source map from each printed declaration back to its theme line. An adapter that is not built (`react-native`) is an error that names it, and the other adapter instances still write their files. `refract check --strict` makes every warning of this kind an error.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A config key written in the theme

```ts theme fails
export default {
  prefix: "ds",
  colors: { brand: "#6d28d9" },
};
```

```txt
theme.ts: error[shape.unknown-key] prefix: prefix is a key of refract.config.ts, not of the theme; move it to refract.config.ts: prefix: "ds" (the prefix of tokens from outside the theme is external: { prefix })
```

### A query unit that is not one

```ts theme fails
export default {
  breakpoints: { md: 768 },
  queryUnit: "pt",
};
```

```txt
theme.ts: error[shape.wrong-form] queryUnit: queryUnit "pt" is not a unit; write px, em or rem
```

## Next steps

- [Config reference](../reference/config.md): Every key and every adapter option, in one list.
- [Child themes](child-themes.md): What each theme in `themes` may change over its parent.
- [Brands](brands.md): The three ways to print a brand, and when to move one to its own file.
- [CLI reference](../reference/cli.md): `build`, `check` and the flags that make a CI step.

