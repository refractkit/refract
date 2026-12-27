# CSS: Loading less
<!-- template: guide -->

Load less of what the CSS adapter prints: a file per component, the font faces on their own, and a plain page with no bundler.

By default the adapter prints the theme into `theme.css` and your app loads that one file. Use this page when the stylesheet is bigger than a page needs, or when your app has no bundler to import it. Three more ways: [print fewer tokens](#print-fewer-tokens) (below), and on [Options](options.md) [`minify`](options.md#print-the-theme-twice) (3.0 kB to 2.6 kB for the button theme of Start) and [`derivations: false`](options.md#derivations) (about 20 kB of JavaScript, if you never call `retheme`).

## Quick start

With [`files: "components"`](../../reference/values.md#values-adapters-files) on the CSS adapter (`use: "css"`, one of the [adapter names](../../reference/values.md#values-adapters-use)) each component gets its own file, and a page imports the ones it uses (`@refract-theme` is the alias `refract init` adds in Next.js and Vite apps; elsewhere use `./refract/theme.css` by its relative path, [Your framework](../../start/your-framework.md) has each line):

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

## Load a file per component

<a id="rule-css-components-files"></a>
By default everything is in `theme.css`. With `files: "components"` each component also gets `components/<name>.css`, and `theme.css` keeps the tokens, the reset and the page rules. An app imports the components it uses after `theme.css`.

Every file starts with the same layer order ([the layer list](your-css.md#the-layer-list-at-the-top)), so the order the files load in does not matter between them. When a file per component pays, and the size budget, are in [Build config](../../theme/build-config.md#print-a-css-file-per-component); an example of the option beside the others is on [Options](options.md#files).

## Print fewer tokens

<a id="rule-css-trim"></a>
A default build already prints fewer tokens than the theme has. It scans every text file of the project, except the folders a Refract build wrote (an old `out` too), `node_modules`, `dist` and log files, and keeps the tokens that a rule of the theme, an alias, a structure or a scanned file reads, with what they read. The rest is left out of `theme.css`, and the build says so:

```txt
tokens: 4 of 18 printed (14 unread; content scan: walk, 3 files; tokens: "all" keeps them, tokens: { keep } keeps some; refract check --list=trimmed names them)
```

Three settings change it ([Values](../../reference/values.md#values-adapters-tokens) has the words `tokens` takes):

- `content: []` in the config turns the scan off, and every token prints. So does a project the scan found no file in. `content: ["./src/**/*.css"]` names the files to read instead of the whole project.
- `tokens: "all"` on the instance prints every token, whatever is read. It is the default with `package` or `link`, which print for apps you do not see ([Ship the output as a package](../ship-a-package.md)).
- `tokens: { keep: ["colors.text", "layout.spacing.*"] }` keeps those paths or globs on top of the used ones.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", tokens: { keep: ["colors.text"] } }],
} satisfies RefractConfig;
```

<a id="rule-css-trim-run-time"></a>
> **Note:** the scan reads text, so it cannot see a variable name that is put together at run time, comes from a CMS or is read by another package. `refract check --list=trimmed` names every token a build left out; keep the ones you need with `keep`, or print them all with `tokens: "all"`. [`manifest.json`](../every-build.md#rule-manifest-tokens) still lists a token the trim left out, marked `"trimmed": true`, though `theme.css` has no declaration of it; a script that reads a variable through the manifest must keep it.

## Load the fonts

<a id="rule-css-fonts"></a>
A theme with font faces (`fontFaces`) also has `fonts.css`, with the `@font-face` rules. Import it right after `theme.css`:

```txt
import "@refract-theme/theme.css";
import "@refract-theme/fonts.css";
```

`refract init` adds the second line once the theme has faces (run it again after you add them). The build copies no font files: your app serves them, at the URLs the faces name. [Typography](../../theme/typography.md#fonts-you-host) says what the faces and the files hold.

<a id="rule-css-fonts-base"></a>
Fonts on a CDN, or an app deployed under a path: `fontsBase` in the config is put before every root-absolute font URL, in `fonts.css` and in the manifest alike. A face `src: "/fonts/inter-var.woff2"` then reads:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  fontsBase: "https://cdn.acme.com/assets",
} satisfies RefractConfig;
```

```css
src: url("https://cdn.acme.com/assets/fonts/inter-var.woff2") format("woff2");
```

`fontsBase` is the deploy root, not the folder of the fonts: `fontsBase: "/fonts"` prints `/fonts/fonts/inter-var.woff2` and the build warns with `css.fonts-base-doubled` (drop the folder from `fontsBase` or from the `src`). A URL that is not root-absolute (`https://…`, a relative path) is left as written.

<a id="rule-css-preload"></a>
A face with `preload: true` is listed under `fonts` in the [manifest](../every-build.md#rule-manifest-fonts), as `{ href, type, family, crossorigin }` (with `brands` when only some brands name the family), for the framework's `<link rel="preload">`:

```json
{ "href": "/fonts/inter-var.woff2", "type": "font/woff2", "family": "Inter", "crossorigin": "anonymous" }
```

Turn the list into links in the framework's head. In Next.js, in the root layout (a server component), reading the manifest once:

<!-- docs-check: skip reads the manifest of a theme that has a preloaded face, which the worked example has not -->
```tsx
import manifest from "@refract-theme/manifest.json";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {manifest.fonts.map((f) => (
          <link key={f.href} rel="preload" href={f.href} as="font" type={f.type} crossOrigin={f.crossorigin} />
        ))}
      </head>
      <body>{children}</body>
    </html>
  );
}
```

A page with no framework writes the link by hand, as [below](#use-a-page-with-no-bundler) does.

## Use a page with no bundler

<a id="rule-css-plain-page"></a>
A page with no bundler links the files itself, root-relative, and needs a static server, because a page opened from disk would not load root-relative links. Link the theme first, then `fonts.css` when the theme has one, then your own sheet, and add the preload line of a face that has one:

```html
<link rel="preload" href="/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/refract/theme.css">
<link rel="stylesheet" href="/refract/fonts.css">
<link rel="stylesheet" href="/site.css">
```

`refract init` adds the first link (or, where `index.html` has no `</head>`, tells you to). Your own sheet goes after the theme's and, being unlayered, wins over the theme's layers; it can use the theme's variables. Your own script is a module:

```html
<link rel="stylesheet" href="/refract/theme.css">
<link rel="stylesheet" href="/site.css">
<button class="acme-button" data-acme-button-kind="soft">Save</button>
<script type="module" src="/site.js"></script>
```

To put your own CSS under the theme's here, name the layers in a first `<style>` or file ([Your CSS and the theme](your-css.md#lose-to-the-theme-with-a-layer-of-your-own)).

<a id="rule-css-plain-page-retheme"></a>
A script that changes colours at runtime imports `retheme` from `/refract/derivations.js`, the file the build writes beside `theme.css` (it exists once the theme derives something, as a ladder does):

```html
<script type="module">
  import { retheme } from "/refract/derivations.js";
  retheme.apply(document, { colors: { brand: "#e8590c" } });
</script>
```

When the page needs only colours known at build time, [`brands`](../../start/first-hour.md#put-a-brand-on-a-section) needs no script at all.

<a id="rule-css-plain-page-watch"></a>
A plain page's scripts have no dev server, so run `npx refract build --watch` in a second terminal while you edit: it rebuilds `./refract/` when the theme or the config changes, and a reload shows it.

## Common mistakes

### A value `files` does not take

```ts config fails shape.wrong-form
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "css", files: "everything" }],
} satisfies RefractConfig;
```

```txt
refract.config.ts: error[shape.wrong-form] adapters[1].files: files takes "components"; write files: "components" for a file per component, or remove it
```

## Next steps

- [Build config](../../theme/build-config.md#print-a-css-file-per-component): When a file per component pays, and the size budget.
- [Monorepo, deploy and Docker](../../guides/monorepo-deploy-docker.md): Building the folder in CI and in Docker.
