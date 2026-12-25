# @refractkit/css

The CSS adapter for [refract](https://www.npmjs.com/package/@refractkit/core): it prints the theme as CSS (`theme.css`: the layer statement, the token variables, the classes).

```sh
npm install -D @refractkit/core @refractkit/css
```

Name it in `refract.config.ts` (it is the default when there is no config):

```ts
import type { RefractConfig } from "@refractkit/core/config";

export default {
  prefix: "df",
  adapters: ["css"],
} satisfies RefractConfig;
```

## First paint

An element with no theme attribute follows the OS. To set a visitor's own choice before the first frame, put this script in `<head>` before the stylesheet, or write the attribute on the server: `<html data-df-theme="dark">` (prefix `df`; `firstPaint` from `@refractkit/css/first-paint` prints both for your theme).

```html
<script>(function(){try{var v=localStorage.getItem("df-theme");if(["light","dark"].indexOf(v)>-1)document.documentElement.setAttribute("data-df-theme",v)}catch(e){}})()</script>
```

Docs: <https://refract.style>. Coming from 0.1: [the 0.1 → 0.2 guide](https://github.com/theme-registry/refract/blob/main/docs/guides/migrate-from-0.1.md).

**Stability.** 0.x: pin the version. It follows core's output interface, which can change in a 0.2.x release with a changelog note.
