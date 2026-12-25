# CSS

The CSS adapter prints your theme as a stylesheet: the variables, the reset, the page rules and one class per part of every component, in cascade layers. It is the stable output and the one an app loads. This page says what it writes, how the stylesheet gets into your app and where your own CSS sits beside it, and ends with the adapter's options. The files of the whole build are in the [Overview](overview.md).

## What it prints

<a id="rule-css-prints"></a>
`theme.css` is the stylesheet. A theme with font faces also has `fonts.css`, and with `files: "components"` each component also gets `components/<name>.css`. Beside the CSS the adapter writes what an app imports: the typed helpers (`index.js`, `components/<name>.js`) and `derivations.js` for `retheme`, plus `css-data.json` for the editor. [Manifest and helpers](manifest.md) covers the helpers; the [Overview](overview.md#the-output-folder) lists every file.

<a id="rule-css-install"></a>
It is the package `@refractkit/css`, and the one adapter a build prints when the config names none. Name it in `adapters` to give it options: `{ use: "css", files: "components" }`.

## Load `theme.css` once

<a id="rule-css-one-import"></a>
`theme.css` is the stylesheet: the variables, the reset and, unless you ask for a file per component (below), one class per part, all in cascade layers. Load it once, before your own CSS. In a Next.js or Vite app it is one import in the root layout or the entry file, through the `@refract-theme` alias:

```txt
import "@refract-theme/theme.css";
```

`refract init` adds the line (and the alias) for you; [Getting started](../start/getting-started.md#setup) lists everything it changes. A theme with font faces also has `fonts.css`: import it right after, `import "@refract-theme/fonts.css"`. The build copies no font files; see [Typography](../theme/typography.md#start) for what the faces and the files hold.

<a id="rule-css-plain-page"></a>
A page with no bundler links the file itself, root-relative, and needs a static server: [Getting started](../start/getting-started.md#a-plain-page-without-a-bundler) has the page, and `npx refract build --watch` for rebuilding while you edit.

<a id="rule-css-components-files"></a>
By default everything is in `theme.css`. With `files: "components"` on the CSS adapter each component also gets `components/<name>.css`, and an app imports the ones it uses after `theme.css`. Every file starts with the same layer order, so the order the files load in does not matter between them. The config is in [Build config](../theme/build-config.md#a-css-file-per-component).

## Layers: your CSS under the theme, or over it

<a id="rule-css-layers"></a>
Every rule of the theme is in a layer whose name starts with `refract.` (`refract.tokens`, `refract.reset`, `refract.base.parts`, and so on). The first lines of `theme.css` declare them all in their order; `theme.layers` in [`manifest.json`](manifest.md#rule-manifest-theme) lists the same names for a tool.

<a id="rule-css-unlayered"></a>
CSS outside any layer beats every layer, so a plain `button { … }` or `* { padding: 0 }` in a stylesheet of yours beats the theme, whatever its specificity. That is useful for one deliberate override and surprising for a template's leftover rules, which `refract init` warns about ([Getting started](../start/getting-started.md#rule-template-rules)).

<a id="rule-css-own-layer"></a>
To keep your rules in order with the theme's, put them in a layer, `@layer app { … }`, and say which side of `refract` it is.

To win over the theme, name the layer after it. This line can sit anywhere, since `refract` is already declared by then:

```css
@layer refract, app;
```

To lose to the theme (your rules are defaults it refines), the order has to be declared before the theme's own declaration, so a line after `theme.css` does nothing. Put it in a file of its own, `layers.css`, and import that file above `theme.css`:

```css
/* layers.css */
@layer app, refract;
```

```txt
import "./layers.css";
import "@refract-theme/theme.css";
```

 A CSS variable the theme prints is yours to set at any layer: `:root { --acme-color-brand: … }` in `app` wins in the second order, and [Switching themes](switching-themes.md) changes variables without CSS of your own.

## Frameworks and bundlers

<a id="rule-css-alias"></a>
App code reaches the output through one alias, `@refract-theme`. `init` writes it into the `tsconfig` that checks your app and, for a bundler that does not read `tsconfig` paths, into the bundler config ([Overview](overview.md#rule-folder-alias)).

<a id="rule-css-build-step"></a>
The output is a build artifact (gitignored). `init` adds `refract build` before your app's scripts, so a fresh clone and CI build it first, and wraps `dev` so the theme rebuilds on every save. A library in a workspace, CI freshness and Docker are in [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md).

<a id="rule-css-preload"></a>
A face with `preload: true` is listed under `fonts` in the [manifest](manifest.md#rule-manifest-fonts), as `{ href, type, family, crossorigin }`, for the framework's `<link rel="preload">`.

## Options

<a id="rule-css-options"></a>
Write the adapter as an object to set an option. The keys every adapter takes (`name`, `theme`, `out`, `skip`, `minify`, `banner`) are in the [config reference](../reference/config.md#keys-of-every-adapter); these are the CSS adapter's own:

<!-- config-docs: adapter:css -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `files` | `"components"` | not set | `components`: also print a file per component. |
| `values` | `"baked"`, `{ baked: { <mode>: string } }` | not set | `baked`: print literal values resolved at the defaults, or { baked: { &lt;mode&gt;: &lt;value&gt; } } for one combination. **Not built yet:** `"baked"` and its object form (arrives in a later 0.2 release); the instance prints nothing (`adapter.not-yet`). |
| `sourceMap` | `boolean` | `false` | Write a source map back to the raw theme's paths. **Not built yet:** the option (arrives in a later 0.2 release); skipped with a warning, an error with `--strict`. |
| `forcedColors` | `boolean` | `false` | Print the forced-colors fix derived from each part's rules. |
| `readable` | `boolean` | `false` (on in `refract dev` and `refract build --watch`, for a css or scss instance that does not set it) | Print a comment with the resolved value after each expression (a toggle, a calc, a live step). Never printed with minify. |
| `shadow` | `"inherit"`, `"isolated"` | not set | Print a sheet for shadow roots: inherit (no root defaults) or isolated (rooted at :host). **Not built yet:** the option (arrives in a later 0.2 release); skipped with a warning, an error with `--strict`. |
| `prefix` | `string` | not set | A prefix for this instance's output (a shadow: isolated sheet needs its own). |
| `derivations` | `boolean` | `true` | Print derivations.js (the theme's derivation data and functions, for retheme) from the first css instance. Default: true; false turns it off. |
| `tokens` | `"used"`, `"all"`, `{ keep: string[] }` | used in an app build with content, all with package or link, or with no content | `used` prints only the tokens a rule, an alias, a structure or a scanned file reads (and what they read); all prints every token; { keep: [paths or globs] } is used plus every token the entries match (\* one segment, \*\* any depth). |
<!-- /config-docs -->

<a id="rule-css-options-example"></a>
A second instance with its own `name` prints the same theme again beside the first, for a shorter file to ship or a copy for another tool. This config also prints a file per component and every token, not only the ones a file reads:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [
    { use: "css", files: "components", tokens: "all", forcedColors: true },
    { use: "css", name: "lite", minify: true, banner: "Acme theme" },
  ],
} satisfies RefractConfig;
```

<a id="rule-css-lite-folder"></a>
The first instance writes at the top of the folder (`refract/theme.css`, `refract/components/button.css`); `lite` writes `refract/lite/theme.css` and `refract/lite/css-data.json`, and the helpers stay with the first instance. `minify: true` also drops the comment of a `readable` build, which is on in `refract dev` and `refract build --watch` and off in a plain `refract build`.

## More

- [Overview](overview.md): the files of a build and which of them you load.
- [Switching themes](switching-themes.md): a mode, a brand or a seed after the build.
- [Manifest and helpers](manifest.md): the markup contract, and the helpers that write the class and attributes.
- [Config](../reference/config.md#css): every option, with the ones not built yet.
- [Build config](../theme/build-config.md#a-css-file-per-component): when a file per component pays.
