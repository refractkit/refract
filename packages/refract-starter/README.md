# @refractkit/starter

The starter theme for [refract](https://www.npmjs.com/package/@refractkit/core): library-neutral foundations (colours from a brand seed, type, spacing, radii, shadows, modes, globals), no components. `refract init --starter` writes the file below and five component templates.

```sh
npm install -D @refractkit/core @refractkit/css @refractkit/starter
```

A theme extends it and moves the look by a seed:

```ts
import type { RawThemeInput } from "@refractkit/core";
import starter from "@refractkit/starter";

export default {
  format: 2,
  extends: starter,
  colors: {
    brand: "#4c6ef5",
    // a dark value is the second of a pair: surface: ["#ffffff", "#0b0b0f"],
  },
} satisfies RawThemeInput;
```

Docs: <https://refract.style>. Coming from 0.1: [the 0.1 → 0.2 guide](https://github.com/theme-registry/refract/blob/main/docs/guides/migrate-from-0.1.md).

**Stability.** 0.x: pin the version; the starter's values can change in a 0.2.x release with a changelog note.
