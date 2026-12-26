# Build config

`refract.config.ts` holds the choices about how the theme is printed: the prefix of every name, the folder the output goes to, which outputs to write, which themes to build. The theme file says what the look is; the config says where and how it is written out. One theme printed to CSS needs no config at all, so this page is for the moment a choice needs one. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | what you get with no config, then a prefix, a folder and a second output |
| Generated | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | none: a config holds choices, not seeds |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | a CSS file per component, a size budget, a scan of your files, a check in CI |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | several themes, partials, a shared or published output, and the settings that live in the theme |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. The config is a TypeScript file next to your theme that Node runs without a build step, so it uses erasable syntax only (no enums, no namespaces). Every key and every adapter option is in the [config reference](../reference/config.md). The command line is in the [CLI reference](../reference/cli.md), and the first hour with a config is in [the config](../start/first-hour.md#3-the-config).

<!-- level: start personas=1 -->
## Start

You change one setting at a time, and each has a default.

### No config

`npx @refractkit/core init` writes a small theme and wires your app. It writes no config when one theme printed to CSS needs none; it writes a small one only when your package name gives no usable prefix or you chose another adapter. This is the theme it writes: values only.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

It prints the values as variables. The font family is `--acme-font` and the size `--acme-text`:

```css output
:root {
  --acme-color-brand: oklch(0.5896 0.2054 268.6184);
  --acme-color-text: oklch(0.2781 0.0296 256.848);
  --acme-color-surface: oklch(1 0 0);
  --acme-font: system-ui, sans-serif;
  --acme-text: 1rem;
  --acme-spacing: 4px;
}
```

The defaults stand in for a config that is not there:

| Setting | Default |
| --- | --- |
| `prefix` | from the `name` in your `package.json`: a scoped name gives its scope, any other gives the part before the first `-` (`@acme/web`, `acme-web` and `acme-ui-kit` all give `acme`); `rf` when there is no `package.json` |
| `out` | `./refract`, the folder the build writes |
| `alias` | `@refract-theme`, the name your app imports the folder by |
| `themes` | one theme, `./theme.ts` |
| `adapters` | `["css"]` |

### A prefix of your own

`prefix` starts every variable, class and attribute. Set it when the package name is not the one you want.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  prefix: "ds",
} satisfies RefractConfig;
```

With it, the theme above prints `--ds-color-brand` where it printed `--acme-color-brand`, and a button is `.ds-button` with `data-ds-…` attributes. The variables, classes and attributes all share the one setting. A changed prefix renames every one of them, so change it before your CSS and markup are written, or change both together.

### Where the output goes

`out` is the folder the build writes, and `alias` is the name your app imports it by. The first theme takes both.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  out: "./styles/theme",
  alias: "@theme",
} satisfies RefractConfig;
```

The build now writes `./styles/theme/` (with `theme.css` in it). The wiring that `init` wrote still names the old folder and alias, so change your CSS import to `@theme/theme.css` and the `paths` entry of your tsconfig (and the alias of your bundler) to match. Until then the app fails with "module not found".

### A second output

An output is an adapter, and `adapters` lists them. The CSS adapter is the default; add `json` for the tokens as data, which a docs site or a custom renderer reads.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "json"],
} satisfies RefractConfig;
```

The JSON adapter is its own package: `npm install -D @refractkit/json`. The build then also writes `theme.json` into the folder ([JSON](../adapters/json.md)). The DTCG output is `"dtcg"`, from `@refractkit/dtcg` ([DTCG](../adapters/dtcg/export.md)).

<!-- level: team personas=3,4 -->
## Team

You tell the build what your product needs: how big the CSS may be, which files read it, and what CI checks.

### A CSS file per component

By default the CSS is one file, `theme.css`. With `files: "components"` on the CSS adapter, each component also gets its own file, `components/<name>.css`, and `theme.css` keeps the tokens, the reset and the page rules. An app loads only the components it uses.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", files: "components" }],
} satisfies RefractConfig;
```

An adapter written as `{ use, … }` is an instance with options. For a theme with a `button` and a `card`, the folder holds `theme.css`, `components/button.css` and `components/card.css`, and an app imports `@refract-theme/components/button.css` after `theme.css`. Every file starts with the same layer order, so the order does not depend on which file loads first.

### A size budget

`budget.css` is the number of bytes the CSS may print, over `theme.css` and every component file. Over it, the build warns.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  budget: { css: "120kB", strict: true },
} satisfies RefractConfig;
```

With `strict: true` a budget that is over fails the build instead, and nothing is written. The message names the costliest parts, for example: `css prints 3,068 B of CSS in theme.css and the component files, 2,068 B over 1kB; the costliest are component button (1,140 B), component card (903 B)`. Every build also reports bytes per layer and per component, in `refract/diagnostics.json`.

The build reads the files of your project for the variable names they use. Once your code reads one variable, a token nothing reads is left out of `theme.css`, and the summary says how many (`css: 1 of 3 tokens printed`). `content` says which files to read, and `content: []` turns the scan off, so every token prints.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  content: ["./src/**/*.{ts,tsx,css}"],
  adapters: [{ use: "css", tokens: { keep: ["colors.text"] } }],
} satisfies RefractConfig;
```

`tokens: { keep: […] }` on the CSS adapter keeps the paths you name even when no file reads them (a variable your markup builds at run time); `tokens: "all"` prints every token and turns the trim off.

`npx refract check` builds in memory, lists every fault at once with its fix, and writes nothing. It exits 1 on an error, so it is a CI step as it stands. `npx refract build --check` fails when the output files on disk are older than the theme, for a project that commits them ([CLI reference](../reference/cli.md#rule-build-check)). `messages` moves a message to another level, by its code: a note you want to stop on becomes an error. A child's additions have a setting of their own, `additions: "error"`, which fails the build at each path a child adds without `$new: true` ([Child themes](child-themes.md#say-what-is-new)).

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  additions: "error",
  messages: { "value.mapped-count": "off" },
} satisfies RefractConfig;
```

A message that is an error cannot be lowered. `"off"` hides a note or a warning; the code of each message is in its line of the output.

<!-- level: advanced personas=5,6 -->
## Advanced

You build more than one theme, share the output, and choose where each setting lives.

### More than one theme

`themes` lists the theme files. An entry is `{ name?, theme, … }`; the short form is a list of paths, and the name is then the file name. The first theme takes the top-level `out` and `alias`. Every further theme has a folder of its own, `./refract-<name>/`, and an alias of its own, `@refract-<name>`, unless it sets them, or sets a `package`, which writes a publishable package under that name.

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

A child with a `route` is a scoped theme: it prints its token values into the output of the theme that builds it (a rule it changes is not printed yet, and a structural change is refused: [Child themes](child-themes.md#what-a-scoped-child-may-change)). `route: "island"` writes a file of its own, `scopes/<name>.css`; `route: "mode"` prints into `theme.css`, with a `selector` of one class or attribute. `brands` on a theme says how that theme's own `brands` print: `"island"` makes each an island, so outgrowing the default is one line. [Brands](brands.md#brands-that-take-their-own-file) shows each form.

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

`include` merges more files into a theme before the build. A component's theme file can sit beside the component, or a design tool's export can be a partial of a theme you keep in code. The same component or mixin in two files is an error that names both.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  themes: [{ name: "main", theme: "./theme.ts", include: ["./buttons.theme.ts"] }],
} satisfies RefractConfig;
```

```ts
import { ref } from "@refractkit/core";

export default { components: { button: { css: { background: ref("colors.brand") } } } };
```

The first theme already reads `src/**/*.theme.ts` as partials with no config. An `include` is only for files that live elsewhere, and it replaces that default: write `"src/**/*.theme.ts"` in the list too, or those files are no longer read.

### Several apps, one theme

A theme that several apps share is a source file, and each app builds its own output from it, so two apps with different themes never share a folder. [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md) walks through it, with `init --theme` and `init --app`. Two config keys change how the output is shared. `link: true` writes it as a linked package (`@refractkit/manifest`) so every app imports one name, and `link: "@acme/theme"` names the package. `package: "@acme/theme"` writes a versioned, publishable package under that name instead. Both write into a `manifest` folder under the theme's own output folder (the build's last line names it, such as `wrote 11 files to ./theme/out/manifest`); the package asks you to set its `version` before you publish it. Set both and the build stops with an error that names both: `link and package are both set`.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  package: "@acme/theme",
} satisfies RefractConfig;
```

### Where a setting lives

Some settings sound like config and are not. A rule of the look belongs in the theme, so a published theme carries it with no app paths; a choice about the build belongs in the config. A key in the wrong file is an error that lists the keys that file allows.

| Setting | Lives in | Written as |
| --- | --- | --- |
| prefix, output folder, adapters, themes | config | `prefix`, `out`, `alias`, `adapters`, `themes` |
| the unit media queries print in | theme | `queryUnit: "em"` |
| the reduced-motion floor | theme | `globals: { reducedMotion: true }` ([Animation](animation.md#less-motion-for-everyone-who-asks)) |
| the forced-colors fix | an adapter instance | `adapters: [{ use: "css", forcedColors: true }]` |
| the files the scan reads | config | `content` |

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

### Not built in this release

A setting that is not built yet is skipped with a warning that names it, and the rest builds. These two build with the warning:

```ts config expect=build.not-yet
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", sourceMap: true }],
  budget: { classAtoms: 30 },
} satisfies RefractConfig;
```

`sourceMap` is a source map from each printed declaration back to its theme line, and `budget.classAtoms` counts atoms under an output strategy that is not built. An adapter that is not built (`scss`, `styled-components`) and `strategy: "atomic"` are errors that name them, and the other adapter instances still write their files. `refract check --strict` makes every warning of this kind an error.

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes the theme, and a Figma export carries the prefix in its profile, so the config sets none. A [child theme](child-themes.md) states only what it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- The Figma-first config: a theme file that is a design tool's export, with `include` partials written in code.
- `utilities` and the `content` scan for stacked utility classes: utilities are not built in this release ([Utilities](utilities.md)).
- `readable` (a comment with the resolved value after each expression, on in `refract dev`), `strictTokens` (a path that is not a token is a TypeScript error), `root` and `fontsBase`.
- A JSON theme with `format: 2` and `$schema`, the monorepo `init` flags, and `refract diff` and `refract lint`, which are not built in this release ([CLI reference](../reference/cli.md)).
