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

## Browser targets

The contract is three version floors: **Chrome and Edge 125, Safari 18, Firefox 128** (the label is Baseline 2024; ADR 0010 decision 1, R-OUT-5). Chrome 125 is set by `round()`. SCSS and styled-components print the same CSS and inherit these targets. For older
browsers print with `values: "baked"`. The printed CSS never uses `@scope`, and uses relative colour syntax (`oklch(from ...)`) and `color-mix()` only in live trees (a live seed, or a source over `{ external }` or `{ var }`).
`test/allow-list.test.ts` checks every file the adapter prints for the goldens and the examples corpus against lists of at-rules, functions (in values and in at-rule parameters), pseudo-classes and pseudo-elements, and that relative colour stays in live trees.
Properties and values are not checked there; the three-engine browser gate (`pnpm browser:check`) reads the computed styles in Chromium, Firefox and WebKit.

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
