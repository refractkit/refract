# @refractkit/starter

The starter theme for [refract](https://www.npmjs.com/package/@refractkit/core): library-neutral foundations (colours from a brand seed, type, spacing, radii, shadows, modes, globals) and their utility classes, no components. `refract init --starter` writes the file below and five component templates.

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
    brand: "#3b5bdb",
    // a dark value is the second of a pair: surface: ["#ffffff", "#0b0b0f"],
  },
} satisfies RawThemeInput;
```

## Utility classes

The starter sets `utilities: true`: classes for spacing (`p-md`, `mt-sm`, `gap-lg`) and for background, text and border colours, with `hover:` and `focus-visible:`. Once your app loads `theme.css`, the build prints only the classes your files use. A theme you publish as a package prints all 873 (about 6 kB gzipped).

`utilities: null` leaves them out. An object replaces the starter's `true`, so name its set beside what you add, such as `keep`:

```ts
utilities: {
  spacing: true,
  colors: { include: { properties: ["bg", "text", "border"] }, states: ["hover", "focusVisible"] },
  keep: ["p-lg"],
},
```

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).

**Stability.** 0.x: pin the version; the starter's values can change in a 0.2.x release with a changelog note.
