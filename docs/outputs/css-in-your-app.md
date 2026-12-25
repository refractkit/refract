# CSS in your app

How the stylesheet the build writes gets into your app, in which order, and where your own CSS sits beside it. The files themselves are listed in the [Overview](overview.md).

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

## Next

- [Switching themes](switching-themes.md): a mode, a brand or a seed after the build.
- [The manifest](manifest.md): the markup contract, and the helpers that write the class and attributes.
