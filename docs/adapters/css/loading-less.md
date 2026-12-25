# CSS: Loading less

By default the adapter prints everything into `theme.css` and your app loads that one file. This page is for when you want to load less of it, or load it where there is no bundler: a file per component, the font faces, and a plain page. You need it when the stylesheet is bigger than a page needs, or when your app has no bundler to import it.

## A file per component

<a id="rule-css-components-files"></a>
By default everything is in `theme.css`. With `files: "components"` on the CSS adapter each component also gets `components/<name>.css`, and `theme.css` keeps the tokens, the reset and the page rules. An app imports the components it uses after `theme.css`:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", files: "components" }],
} satisfies RefractConfig;
```

```txt
import "@refract-theme/theme.css";
import "@refract-theme/components/button.css";
```

Every file starts with the same layer order, so the order the files load in does not matter between them. When a file per component pays, and the size budget, are in [Build config](../../theme/build-config.md#a-css-file-per-component); an example of the option beside the others is on [Options](options.md#files).

## Fonts

<a id="rule-css-fonts"></a>
A theme with font faces (`fontFaces`) also has `fonts.css`, with the `@font-face` rules. Import it right after `theme.css`:

```txt
import "@refract-theme/theme.css";
import "@refract-theme/fonts.css";
```

`refract init` adds the second line once the theme has faces (run it again after you add them). The build copies no font files: your app serves them, at the URLs the faces name. [Typography](../../theme/typography.md#start) says what the faces and the files hold.

<a id="rule-css-preload"></a>
A face with `preload: true` is listed under `fonts` in the [manifest](../every-build.md#rule-manifest-fonts), as `{ href, type, family, crossorigin }`, for the framework's `<link rel="preload">`.

## A page without a bundler

<a id="rule-css-plain-page"></a>
A page with no bundler links the files itself, root-relative, and needs a static server, because a page opened from disk would not load root-relative links. Link the theme first, then `fonts.css` when the theme has one, then your own sheet, and add the preload line of a face that has one:

```html
<link rel="preload" href="/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/refract/theme.css">
<link rel="stylesheet" href="/refract/fonts.css">
<link rel="stylesheet" href="/site.css">
```

Run `npx refract build --watch` in a second terminal while you edit: it rebuilds `./refract/` when the theme or the config changes, and a reload shows it. [Getting started](../../start/getting-started.md#a-plain-page-without-a-bundler) has the whole page, with a script. To put your own CSS under the theme's here, name the layers in a first `<style>` or file ([Your CSS and the theme](your-css.md#your-css-in-a-layer-under-the-theme)).

## More

- [Build config](../../theme/build-config.md#a-css-file-per-component): when a file per component pays.
- [Typography](../../theme/typography.md#start): font faces.
- [Monorepo, deploy and Docker](../../guides/monorepo-deploy-docker.md): building the folder in CI and in Docker.
- [Options](options.md): the other options of the adapter.
