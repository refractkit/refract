# @theme-registry/refract-css

The **CSS adapter** for [refract](https://www.npmjs.com/package/@theme-registry/refract) — lowers a
theme Model to `:root` custom properties + class rules. The batteries-included default adapter.

**Docs, live playground & API:** <https://refract.style>

```bash
npm install @theme-registry/refract @theme-registry/refract-css
```

```ts
import { createTheme } from "@theme-registry/refract";
import { createCssAdapter } from "@theme-registry/refract-css";

const theme = createTheme(raw, { adapter: createCssAdapter() });
theme.css;        // full stylesheet — :root vars + .classes
theme.classes;    // recipe → className map
```

Emit modes (`single` / `split` / `subsystem` / `components`), inline value baking, scope namespacing,
an opt-in cascade `@layer`, and naming overrides — see the [CSS adapter docs](https://refract.style/adapters/css.html).
Peer-depends on `@theme-registry/refract`.

## Font files

A theme with `typography.fontFaces` also gets `fonts.css` beside `theme.css` (subpath `./fonts.css`, listed in the manifest's `outputs`): one `@font-face` per face, in written order, then each family's `"<Family> Fallback"` face over `local()`. Families an island or a `route: "mode"` child adds are in the same file. A theme with no faces writes no `fonts.css`; it holds no layered rule, so it has no `@layer` statement. The build copies no font file.

`fontsBase` is the deploy root, not the fonts folder: it goes in front of every root-absolute `src` (`"https://cdn.example.com"` + `/fonts/inter.woff2`), the way Vite's `base` does. It takes `/…`, `//…` or `http(s)://…` with no `?` or `#`; a full URL `src` is printed as written.

Link it next to the theme sheet, and turn the manifest's `fonts` into preload links (a brand-specific face lists its `brands`):

```html
<link rel="stylesheet" href="/theme.css" />
<link rel="stylesheet" href="/fonts.css" />
```

```ts
import manifest from "./refract/manifest.json" with { type: "json" };
const links = manifest.fonts
  .filter((f) => f.brands === undefined || f.brands.includes(activeBrand))
  .map((f) => `<link rel="preload" as="font" href="${f.href}"${f.type ? ` type="${f.type}"` : ""} crossorigin="${f.crossorigin}">`);
```

A one-line family (`Inter: "/fonts/inter.woff2"`) is weight 400: for a variable font write `weight: "100 900"`. For the `fallback` metrics (`sizeAdjust`, `ascentOverride`, ...) take the numbers from a metrics tool such as fontaine or capsize.

## Browser targets

**The build summary's floor** (`refract build`, `--json`, `refract dev`): the base is Chrome and Edge 111, Safari 15.4, Firefox 113, and each feature the printer wrote beyond it raises a line (range media, `forced-colors`, `:has()`, containers, `:dir()`, `:user-invalid`, `:popover-open`, `round()`, `pow()`, relative colour). The line reads `floor (Refract's output): Chrome 111, Safari 16.4 (range media), Firefox 113`; `--json` also lists every feature found in `floor.features`. It covers what Refract prints for tokens, rules and the reset; the text of your own `css` fields is not scanned. The table is `src/floor.ts`; its numbers are checked against caniuse-lite, and `PREFIXED` against Lightning CSS, in `packages/browser-tests`. The paragraph below is the older, stricter contract the allow-list test still uses.

The contract is three version floors: **Chrome and Edge 125, Safari 18, Firefox 128** (the label is Baseline 2024; ADR 0010 decision 1, R-OUT-5). Chrome 125 is set by `round()`. SCSS and styled-components print the same CSS and inherit these targets. For older
browsers print with `values: "baked"`. The printed CSS never uses `@scope`, and uses relative colour syntax (`oklch(from ...)`) and `color-mix()` only in live trees (a live seed, or a source over `{ external }` or `{ var }`).
`test/allow-list.test.ts` checks every file the adapter prints for the goldens and the examples corpus against lists of at-rules, functions (in values and in at-rule parameters), pseudo-classes and pseudo-elements, and that relative colour stays in live trees.
Properties and values are not checked there; the three-engine browser gate (`pnpm browser:check`) reads the computed styles in Chromium, Firefox and WebKit.

## Toolchains

The printed CSS was run through three minifiers at the three floors above (Lightning CSS 1.32 with `minify` and `targets`, cssnano 10.2 with its default preset, esbuild 0.28 with the `css` loader, `minify` and `target`), for the worked example and its island, the same with `files: "components"`, extras, harmony and the number functions (`pow()`, `round()`). After each tool, the computed values of the properties the theme declares equal the model's (Chromium, Firefox and WebKit for Lightning CSS; Chromium for cssnano and esbuild; `packages/browser-tests/test/toolchain.test.ts`). The layers keep their order in every file, and `pow()`, `round()`, `mod()` and `oklch()` are kept (`calc()` is reduced where it wraps an argument of another math function, `round(calc(a * 2), 1px)` as `round(a * 2, 1px)`: the same value). A static `pow(1.2, 3)` or `round(up, 13.3px, 1px)` is folded to its number by Lightning CSS and cssnano, which is what they should do.

| Tool | The `@layer` statement | Rule order | Numbers |
| --- | --- | --- | --- |
| esbuild (css loader) | kept, first in every file | kept | as written |
| cssnano (default preset) | kept, first in every file | not kept in `theme.css` and `components/button.css`: its merge joins rules with one body that were not neighbours and moves them. Safe for Refract's output, which prints no legacy aliases (the same property under two names), so the moved rules never change a computed value; it is not safe for hand-written CSS in the same layer. | as written |
| Lightning CSS | split over the layer blocks, with the same order in every file (ADR 0007 decision 6 allows this form); nothing to do | kept | read as 32-bit floats, so about 6 significant digits (`281.2883` is printed `281.287994`); it writes a `background` shorthand's position as `0 0` (`0px 0px`, the same place as `0% 0%`) |

- cssnano with hand-written CSS in the same layer: `cssnano({ options: { merge: { rules: false } } })` keeps the order (cssnano 10 syntax; the cssnano 9 forms `{ mergeRules: false }` and `{ preset: ["default", ...] }` throw a `TypeError` in 10).
- Keep the statement first in every file you serve if you can: it makes the layer order independent of load order. The components files, the island files and `theme.css` read the same in any load order after each tool (checked: button, island, theme against theme, button, island).

Per stack, from the versions installed in this repository (check your version for anything marked so):

| Stack | What minifies the CSS | To do |
| --- | --- | --- |
| Vite 8.1.5 | Lightning CSS for a client build when `build.cssMinify` is not set (`cssMinify` defaults to `!!build.minify`; the Lightning branch runs unless it is `"esbuild"`), with `build.cssTarget` defaulting to `build.target`, `baseline-widely-available` = Chrome and Edge 111, Firefox 114, Safari 16.4 (checked statically: the layers' order, rule order and functions are kept at that target) | nothing |
| Next (Turbopack, webpack) | not installed here: check your version | nothing expected; run the toolchain check on your build |
| PostCSS with cssnano | cssnano's default preset, as tested | nothing; opt out of rule merging only for hand-written CSS in the same layer |

## First paint: no flash of the wrong theme

An element with **no** theme attribute follows the OS with no script (the sheet binds `dark` to
`prefers-color-scheme`), and an attribute always beats the OS. For a visitor's own choice, set the attribute
before the first frame in one of two ways. `firstPaint` (from the subpath `@theme-registry/refract-css/first-paint`,
so an app's server layout never imports the adapter itself) prints both for your theme. The prefix and the mode's
values come from the theme's registry: with the build result, `result.model.context.modes.theme.values` (the build result's `model`; absent when the build has an error), and the
prefix is the one in your config.

```ts
import { firstPaint } from "@theme-registry/refract-css/first-paint";
const fp = firstPaint({ prefix: "df", values: result.model.context.modes["theme"].values, nonce });
fp.scriptTag;                 // 1. the inline script (`nonce` is optional)
fp.serverAttribute("dark");   // 2. the server form: data-df-theme="dark" (HTML-escaped)
```

1. **Inline script**, in `<head>` before the stylesheet: sets `data-df-theme` from the stored choice
   (`localStorage["df-theme"]`, or `refract-theme` with an empty prefix; a value the theme does not declare is
   ignored). `<` is written `\u003c`, so nothing in it can close the tag. "System" is the absent attribute: a
   three-way switch writes `light`, `dark`, or removes the attribute and the stored choice.

   ```html
   <script>(function(){try{var v=localStorage.getItem("df-theme");if(["light","dark"].indexOf(v)>-1)document.documentElement.setAttribute("data-df-theme",v)}catch(e){}})()</script>
   ```

2. **Server form**: the server writes the attribute into the HTML it sends (the choice read from a cookie):
   `<html data-df-theme="dark">`.

Pick one place for the choice, storage (script) or cookie (server): mixing them desynchronises. Add
`<meta name="color-scheme" content="light dark">` so the browser's own page colours match before the sheet loads. In
React, put `suppressHydrationWarning` on `<html>`: the script changes the attribute before hydration.
One call prints one mode; an on/off mode and one script for several modes are not covered yet.

MIT © Petyo Stoyanov
