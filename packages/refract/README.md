# @refractkit/core

Refract turns one theme file into CSS: variables for your tokens, one class per component, and attributes for a component's variations. This package is the core and the `refract` command.

```sh
npm install -D @refractkit/core @refractkit/css
npx @refractkit/core init   # or write theme.ts by hand
```

The smallest theme (`theme.ts`), built with `npx refract build` into `./refract/`:

```ts
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

Docs: <https://refract.style>. Coming from 0.1: [the 0.1 → 0.2 guide](https://github.com/theme-registry/refract/blob/main/docs/guides/migrate-from-0.1.md).

**Stability.** 0.x: pin the version. The output interface (`@refractkit/core/adapter`) is experimental until the 0.2 contract freeze: it is public from 0.2.0, but a change can ship in a 0.2.x patch with a changelog note, and an adapter states a peer range on `@refractkit/core`.
