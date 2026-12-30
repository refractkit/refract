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

The starter sets `utilities: true`: classes for spacing (`p-md`, `mt-sm`, `gap-lg`) and for background, text and border colours, with `hover:` and `focus-visible:`. An app's CSS holds only the classes its files use. Until a file loads `theme.css` or has a class of the theme, and in a theme you publish as a package, all 893 print (about 6 kB gzipped). A component helper takes them as overrides (`button({}, { paddingInline: "lg" })`), and loads the code for that (0.5 kB gzipped) only when the build finds the words of one in your files.

A component or a part whose class is also a utility class, such as `text-muted`, is an error: rename it, or leave the token out with `utilities: { colors: { exclude: ["muted"] } }`.

`utilities: null` leaves them out. An object adds to the starter's set, so name only what you add or change:

```ts
utilities: {
  radii: true, // one family more
  keep: ["p-lg"],
},
```

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).

**Stability.** 0.x: pin the version; the starter's values can change in a 0.2.x release with a changelog note.
