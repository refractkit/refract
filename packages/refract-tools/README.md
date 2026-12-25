# @refractkit/tools

Command-line tools for [refract](https://www.npmjs.com/package/@refractkit/core): `refract audit` (contrast) and `refract explain` (what a printed class or variable is). They plug into core's `refract` bin.

```sh
npm install -D @refractkit/core @refractkit/tools
```

For this theme (`theme.ts`, prefix `acme`), run them in the project folder:

```ts
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: { base: 16, sm: 14, lg: 20 } },
  layout: { spacing: { base: 4, sm: 8, md: 16 } },
  components: {
    card: {
      parts: { root: { css: { padding: "1rem" } }, header: { css: { fontWeight: 600 } } },
      axes: { tone: { plain: { css: { opacity: 1 } }, muted: { css: { opacity: 0.7 } } } },
    },
  },
} satisfies RawThemeInput;
```


```sh
npx refract audit
npx refract explain --class acme-card
```

Docs: <https://refract.style>. Coming from 0.1: [the 0.1 → 0.2 guide](https://github.com/theme-registry/refract/blob/main/docs/guides/migrate-from-0.1.md).

**Stability.** Experimental through 0.2.x: it can change in a 0.2.x release, with a changelog note.
