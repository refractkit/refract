# @refractkit/core

Refract turns one theme file into the formats your stack needs; the CSS (stable), JSON and DTCG (experimental) adapters ship today. The CSS has variables for your tokens, one class per component, and attributes for a component's variations. This package is the core and the `refract` command.

```sh
npm install -D @refractkit/core @refractkit/css
npx @refractkit/core init   # or write theme.ts by hand
```

The smallest theme (`theme.ts`), built with `npx refract build` into `./refract/`:

```ts
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).

**Stability.** 0.x: pin the version. The output interface (`@refractkit/core/adapter`) is experimental until the 0.2 contract freeze: it is public from 0.2.0, but a change can ship in a 0.2.x patch with a changelog note, and an adapter states a peer range on `@refractkit/core`.
