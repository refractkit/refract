# Colors
<!-- template: concept -->

The colours of your theme, as CSS [variables](../start/glossary.md#rule-glossary-token) your whole app reads.

Give one brand colour and get a full palette, light and dark values and readable text colours, worked out at build time. Change the seed and every shade and role that reads it follows: no hex values copied by hand, no dark-mode overrides to keep in sync.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // one seed makes brand.50 to brand.950
    brand: { ladder: "#6d28d9" },

    text: "#111827",

    // [light, dark]
    surface: ["#ffffff", "#111827"],
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the brand ladder from one seed, and a light and dark pair"
--acme-color-brand
--acme-color-brand-*
--acme-color-text
--acme-color-surface
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. Read a colour in your own CSS by its variable: `background: var(--acme-color-brand)`.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `text: "#111827"` | [one colour variable](#one-colour) | Start |
| `sand: { 50: …, 500: … }` | [a palette you write out shade by shade](#write-a-palette-shade-by-shade) | Start |
| `surface: [light, dark]` | [a colour per mode](#light-and-dark) | Start |
| `brand: { ladder: seed }` | [a palette, shades 50 to 950](#a-palette-from-a-seed) | Generated |
| `harmony` | [a second palette with the hue turned](#related-hues) | Generated |
| `alpha`, `shift`, `adjust` | [a colour made from another](#colours-from-colours) | Generated |
| `palette` and roles | [colours named for their use](#roles) | Team |
| `mixins` | [a surface and text colour pair a part pulls in](#share-a-surface-and-its-text-colour) | Team |
| `labels`, `anchor`, `at`, `curve`, `lightness` | [control over the generated steps](#control-the-steps) | Advanced |
| `live: true` | [a palette that follows a variable you set in CSS](#a-seed-the-page-changes) | Advanced |
| `at`, `when`, `{ var }`, `{ external }`, ``tokens`…` `` | [a colour that changes by width, reads a variable of another system, is mixed by the browser or is a system colour](#a-colour-that-changes-by-width-or-reads-a-variable) | Advanced |
| `modes`, `brands` | [a mode of your own, a few values switched by one attribute](#modes-and-brands) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## One colour

Write a colour under `colors`; it prints as one variable, as `oklch()` whatever you wrote.

### Write a colour in any syntax

A colour is a hex value (`"#0a5"`, `"#00aa55"`, or with alpha, `"#00aa5580"`), `rgb()`, `hsl()`, `oklch()`, a CSS name (`"rebeccapurple"`), `"transparent"` or `"currentColor"`. The stylesheet prints `currentColor` as written (`--acme-color-edge: currentColor`), so it takes the text colour of the element that reads it; the build cannot know its value, so the JSON file holds it as `{ "unknown": "keyword" }` and the DTCG files leave it out with a note. Anything else is refused: `color()` and `color-mix()` are not read as a colour (write a mix with [`tokens`](../reference/functions.md#tokens)). Angles take `deg`, `turn`, `grad` or `rad`, `%` in `oklch()` is of a chroma of 0.4 (`oklch(60% 25% 290)`), `none` is 0, and `rgba()` with commas is read. Colours are printed inside sRGB: an `oklch()` outside it has its chroma lowered, with a warning (`value.colour-mapped`) that gives the value to write instead.

```txt
theme.ts: warning[value.colour-mapped] colors.ok: the seed oklch(60% 0.3 30) is outside sRGB; the build lowers its chroma from 0.3 to 0.2406 (lightness and hue kept); write oklch(0.6 0.2406 30) to keep the seed inside sRGB, or accept the lowered chroma
```

### Write a palette shade by shade

A group of numbered shades is a palette you write out yourself, and each shade is its own variable (`--acme-color-sand-500`). A colour can be written with a plain name too.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // plain colours: one variable each
    brand: "#6d28d9",
    white: "white",
    black: "#0a0a0a",

    // a palette you write out yourself, shade by shade
    sand: {
      50: "#faf7f2", 100: "#f2ebe0",
      200: "#e4d6c1", 300: "#d1bb99",
      500: "#a8875a", 700: "#6f5737",
      900: "#3b2e1d",
    },
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="plain colours and a palette written out"
--acme-color-*
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-white: oklch(1 0 0);
  --acme-color-black: oklch(0.1448 0 0);
  --acme-color-sand-50: oklch(0.9771 0.0074 80.7212);
  --acme-color-sand-100: oklch(0.9425 0.0165 79.3504);
  --acme-color-sand-200: oklch(0.8818 0.0322 78.1423);
  --acme-color-sand-300: oklch(0.8021 0.0523 78.6216);
  --acme-color-sand-500: oklch(0.6439 0.0733 74.4996);
  --acme-color-sand-700: oklch(0.4734 0.0564 73.738);
  --acme-color-sand-900: oklch(0.311 0.0338 73.5092);
}
```

<!-- level: start personas=1 -->
## Light and dark

A [pair](../start/glossary.md#rule-glossary-pair) gives a colour one value for light and one for dark, and the page follows the visitor's system setting.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // [light, dark]
    surface: ["#ffffff", "#111827"],
    text: ["#111827", "#f9fafb"],
    border: ["#e5e7eb", "#374151"],
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="each colour, light and dark"
--acme-color-*
```

```css output
:root {
  --acme-color-surface: oklch(1 0 0);
  --acme-color-text: oklch(0.2101 0.0318 264.6645);
  --acme-color-border: oklch(0.9276 0.0058 264.5313);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-theme])) {
    --acme-color-surface: oklch(0.2101 0.0318 264.6645);
    --acme-color-text: oklch(0.9846 0.0017 247.8389);
    --acme-color-border: oklch(0.3729 0.0306 259.7328);
    --acme-theme-light: var(--_,);
    --acme-theme-dark: initial;
    color-scheme: dark;
  }
}
```

> **Note:** The `--acme-theme-light` and `--acme-theme-dark` lines, and `var(--_,)`, are [mode switches](../adapters/css/your-css.md#the-mode-switches).

Set `data-acme-theme` to `light` or `dark` on any element to choose for that part of the page:

```html preview caption="an element that is always dark"
<section
  data-acme-theme="dark"
  style="background: var(--acme-color-surface);
         color: var(--acme-color-text); padding: 12px 16px">
  <p>Always dark.</p>
</section>
```

Write the pair as an array. An object with the keys `light` and `dark` is two colours, `surface-light` and `surface-dark`, and not one colour with a dark value: the build warns `shape.mode-pair` and names the fix.

```txt
theme.ts: warning[shape.mode-pair] colors.surface: colors.surface: its children light, dark are the theme mode's values: two tokens, not one token with a dark value; write surface: [<light>, <dark>] (the pair), or rename the children if they are shades
```

### Put a group's dark values in one place

A `modes` table gives a group other values for a [mode](../start/glossary.md#rule-glossary-mode); `theme` has `dark`, and one table keeps all of a group's dark values together. It prints the same dark block as a pair.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // a group's dark values, all in one place
    muted: {
      base: "#f3f4f6",
      text: "#4b5563",
      modes: { theme: { dark: { base: "#1f2937", text: "#9ca3af" } } },
    },
  },
} satisfies RawThemeInput;
```

**Also works here:**

- Functions: [`alpha`](../reference/functions.md#alpha), [`shift`](../reference/functions.md#shift), [`adjust`](../reference/functions.md#adjust) and [`contrast`](../reference/functions.md#contrast) ([the list](../reference/functions.md)); `contrast` not over a [live](#a-seed-the-page-changes) seed or a ``tokens`…` `` colour.
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): `{ var }`, `{ external }` (needs `external.prefix`), ``tokens`…` `` on a colour or in the dark cell of a pair, `{ step }` in a [role](#anatomy-of-a-role).
- Modes and widths: a pair, a [`modes` table](modes.md), an [`at` entry](breakpoints.md#change-a-token-at-a-width) and a `when` of widths only.
- [Mixins](#mixins), and `when` on a part that reads a colour.
- Notes: `$description` on a colour written in the base form ([Add a note to a token](anatomy.md#add-a-note-to-a-token)).

<!-- level: generated personas=2 -->
## A palette from a seed

Give `ladder` a seed and Refract makes the [ladder](../start/glossary.md#rule-glossary-ladder): the [shades](../start/glossary.md#rule-glossary-shade) `brand.50` to `brand.950`, instead of eleven hex values chosen by hand. For the seed `#6d28d9` the ladder is `50` `#f7f5ff`, `100` `#edeaff`, `200` `#dcd6ff`, `300` `#c8bbff`, `400` `#ae98ff`, `500` `#9870ff`, `600` `#8247f4`, `700` `#6d28d9` (the seed), `800` `#5500b3`, `900` `#3b0081` and `950` `#230052`.

<!-- diagram: colors-ladder -->

### Generate a palette

`brand: { ladder: "#6d28d9" }` makes `brand.50` to `brand.950`, with the seed as the shade nearest its own lightness. The seed can be hex, `rgb()`, `hsl()` or `oklch()`.

> **Note:** The build may print a note that some of the lightest and darkest shades were fitted to what screens can show. That is expected.

The three lightest shades keep only part of the seed's chroma (30 %, 50 % and 75 % for 50, 100 and 200), so the pale end is not tinted as strongly as the seed. A seed with almost no chroma (below 0.05, a grey) is stepped by a table with a darker end: 800, 900 and 950 have 33, 21 and 13 in it in place of 39, 31 and 23 (the printed lightness also depends on the seed).

> **Warning:** A seed is written once: `ladder` and `base` together are an error. Write `ladder: <seed>` alone, or `base: <seed>` with `ladder: true`; a ladder that takes options, such as `ladder: { labels: [...] }`, keeps its seed in `base`.

### Use a different seed in dark

Give the seed a light and a dark value as a pair, `ladder: [light, dark]`, and the palette is made again for dark. The general form puts the seed for one value of a [mode](../start/glossary.md#rule-glossary-mode) under `modes.<mode>.<value>`, as `accent` does.

A dark seed is usually much lighter than the light one, so the build notes `value.far-seed` for a pair: the dark seed takes the step nearest its lightness (here 400), and roles that read the lighter steps are squeezed. That is expected. To keep the roles on their steps, write the dark entry with an `anchor`, as `accent` does; [A seed far from the middle](brands.md#a-seed-far-from-the-middle) shows the same fix on a brand.

```ts theme
import { adjust } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // [light seed, dark seed]
    primary: { ladder: ["#6d28d9", "#a78bfa"] },

    // a palette from another colour (below): it follows primary's light and dark
    secondary: { ladder: adjust("colors.primary", { c: 0.3 }) },

    // the general form: a seed for one value of a mode, kept on its step
    accent: {
      ladder: "#16a34a",
      modes: { theme: { dark: { base: "#4ade80", ladder: { anchor: 400 } } } },
    },
  },
} satisfies RawThemeInput;
```

The entry for one value of a mode takes `anchor` and `at` as well, so a dark ladder may keep its seed on a step and pin a shade, and an `at` written in the entry takes the same settings; a [brand](brands.md#pin-a-shade-in-a-brand) takes them the same way. A label the token does not have is an error (`build.token-mode-adds`), and so is a `curve`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    primary: {
      base: "#6d28d9",
      ladder: { labels: [300, 700] },
      modes: {
        theme: {
          // the dark seed, kept on its step, with one shade pinned for dark only
          dark: { base: "#c4b5fd", ladder: { anchor: 300, at: { 700: "#4c1d95" } } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-primary: oklch(0.4907 0.2412 292.5809);
  --acme-color-primary-300: oklch(0.8263 0.095 292.5809);
  --acme-color-primary-700: oklch(0.4907 0.2412 292.5809);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}
@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-theme])) {
    --acme-color-primary: oklch(0.8112 0.1013 293.5712);
    --acme-color-primary-300: oklch(0.8112 0.1013 293.5712);
    --acme-color-primary-700: oklch(0.3796 0.1783 293.7446);
    --acme-theme-light: var(--_,);
    --acme-theme-dark: initial;
    color-scheme: dark;
  }
}
```

```txt
theme.ts: error[build.token-mode-adds] colors.primary.modes.theme.dark.ladder: 750 is a label the entry adds, and a mode never adds a token; write colors.primary.ladder with 750 first, then its pin for this mode
theme.ts: error[build.generator-invalid] colors.primary.modes.theme.dark.ladder: a mode entry cannot change the ladder's curve (table); write the curve on the token
```

### Make a palette from another colour

The seed can be another colour: `ref("colors.primary")`, `"{colors.primary}"` in JSON, or a function, as `secondary` does above (a palette with less chroma). The palette follows that colour's light and dark values by itself, so it is made again for dark with no entry of its own. A shade is a token too, so `ref("colors.primary.200")` reads one ([Colours from colours](#colours-from-colours)).

### Control the steps

`labels` makes only the shades you list, and `anchor` says which shade the seed is: one of `50`, `100`, `200`, `300`, `400`, `500`, `600`, `700`, `800`, `900` or `950`. Without it the seed is the shade nearest its lightness ([Values](../reference/values.md#values-colors-ladder-anchor)). The base variable, `--acme-color-brand`, is still printed.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // fewer shades: only these five are made
    brand: { base: "#6d28d9", ladder: { labels: [100, 300, 500, 700, 900] } },

    // a fixed anchor: the seed is blue.500, whatever its lightness
    blue: { base: "#2563eb", ladder: { anchor: 500 } },
  },
} satisfies RawThemeInput;
```

`ladder.curve: "linear"` makes the older, evenly stepped ladder: with no `labels` it makes 50 to 950, lightness running 95 down to 5, and `labels` may be any numbers from 0 to 1000. `lightness: [hi, lo]` sets the two ends (0 to 100, `hi` above `lo`; it is refused beside the default `"table"` curve, and `anchor` is refused beside `"linear"`). `curve` is `"table"` (the default) or `"linear"` ([Values](../reference/values.md#values-colors-ladder-curve)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // an even ladder from lightness 96 down to 10, on labels of your own
    grey: { base: "#888888", ladder: { curve: "linear", labels: [0, 500, 1000], lightness: [96, 10] } },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-grey: oklch(0.6268 0 0);
  --acme-color-grey-0: oklch(0.96 0 0);
  --acme-color-grey-500: oklch(0.53 0 0);
  --acme-color-grey-1000: oklch(0.1 0 0);
}
```

`ladder.at` pins single shades: a colour fixes one, and `{ l: 95 }` sets only its lightness (an object needs `l`; `c` and `h` are optional). The pinned shade is printed as asked and the rest of the ladder is made around it.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    teal: { base: "#0d9488", ladder: { labels: [50, 100, 500], at: { 50: "#f0fdfa", 100: { l: 95 } } } },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-teal: oklch(0.6002 0.1038 184.704);
  --acme-color-teal-50: oklch(0.9836 0.0142 180.72);
  --acme-color-teal-100: oklch(0.95 0.0721 184.704);
  --acme-color-teal-500: oklch(0.6002 0.1038 184.704);
}
```

A pin may also add a shade outside the eleven: `at: { 750: "#5b21b6" }` makes `brand-750`; any other label in `labels` needs a pin. A colour pin is fixed; an object pin follows its seed, and `{ l, c, h }` reads as lightness, a multiplier of the seed's chroma and a number added to its hue. A palette made from the seed by [`harmony`](#related-hues) keeps its own steps where the source has a colour pin, and makes an object pin again from its own seed.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: {
      base: "#6d28d9",
      ladder: {
        labels: [100, 700, 900],
        at: {
          // a label outside the eleven: pin it, and the ladder makes it
          750: "#5b21b6",
          // an object pin follows the seed: l is the lightness, c multiplies its chroma, h adds to its hue
          850: { l: 35, c: 0.5, h: 20 },
        },
      },
    },
    // a colour pin stays on its palette; an object pin is made again for every palette from the seed
    sky: {
      base: "#0ea5e9",
      ladder: { labels: [500, 900], at: { 200: { l: 90 }, 900: "#0c4a6e" } },
      harmony: "complement",
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-brand-100: oklch(0.9462 0.028 292.5809);
  --acme-color-brand-700: oklch(0.4907 0.2412 292.5809);
  --acme-color-brand-750: oklch(0.432 0.2106 292.7591);
  --acme-color-brand-850: oklch(0.35 0.1206 312.5809);
  --acme-color-brand-900: oklch(0.3169 0.1765 292.5809);
  --acme-color-sky: oklch(0.6847 0.1479 237.3225);
  --acme-color-sky-200: oklch(0.9 0.0557 237.3225);
  --acme-color-sky-500: oklch(0.6847 0.1479 237.3225);
  --acme-color-sky-900: oklch(0.3912 0.0845 240.8759);
  --acme-color-sky-complement: oklch(0.6847 0.1479 57.3225);
  --acme-color-sky-complement-200: oklch(0.9 0.0627 57.3225);
  --acme-color-sky-complement-500: oklch(0.6847 0.1479 57.3225);
  --acme-color-sky-complement-900: oklch(0.3187 0.0769 57.3225);
}
```

```txt
theme.ts: error[build.generator-invalid] colors.brand.ladder.labels: the label 750 is not in the table curve (50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950) and has no pin; pin it in at (at: { 750: "#…" }), or use curve: "linear"
```

<!-- level: generated personas=2 -->
## Related hues

`harmony` adds palettes with the hue turned, so a second brand colour is worked out and not picked by eye.

### Generate complementary colours

`complement` makes one palette, turned 180 degrees. When the source is a ladder, each new palette is a full ladder of shades, named after its source.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // brand-complement is a second palette, the hue turned 180 degrees
    brand: { ladder: "#0d9488", harmony: "complement" },
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the brand ladder and the complement ladder from it"
--acme-color-brand-*
```

```css output
:root {
  --acme-color-brand: oklch(0.6002 0.1038 184.704);
  --acme-color-brand-50: oklch(0.975 0.0312 184.704);
  --acme-color-brand-100: oklch(0.9414 0.0519 184.704);
  --acme-color-brand-200: oklch(0.8799 0.0779 184.704);
  --acme-color-brand-300: oklch(0.8016 0.1038 184.704);
  --acme-color-brand-400: oklch(0.7009 0.1038 184.704);
  --acme-color-brand-500: oklch(0.6002 0.1038 184.704);
  --acme-color-brand-600: oklch(0.519 0.0916 184.704);
  --acme-color-brand-700: oklch(0.4467 0.0788 184.704);
  --acme-color-brand-800: oklch(0.3745 0.0661 184.704);
  --acme-color-brand-900: oklch(0.3022 0.0533 184.704);
  --acme-color-brand-950: oklch(0.23 0.0406 184.704);
  --acme-color-brand-complement: oklch(0.6002 0.1038 4.704);
  --acme-color-brand-complement-50: oklch(0.975 0.0128 4.704);
  --acme-color-brand-complement-100: oklch(0.9414 0.0308 4.704);
  --acme-color-brand-complement-200: oklch(0.8799 0.0668 4.704);
  --acme-color-brand-complement-300: oklch(0.8016 0.1038 4.704);
  --acme-color-brand-complement-400: oklch(0.7009 0.1038 4.704);
  --acme-color-brand-complement-500: oklch(0.6002 0.1038 4.704);
  --acme-color-brand-complement-600: oklch(0.519 0.1038 4.704);
  --acme-color-brand-complement-700: oklch(0.4467 0.1038 4.704);
  --acme-color-brand-complement-800: oklch(0.3745 0.1038 4.704);
  --acme-color-brand-complement-900: oklch(0.3022 0.1038 4.704);
  --acme-color-brand-complement-950: oklch(0.23 0.0925 4.704);
}
```

### All five schemes

Five schemes in all ([`harmony` in Values](../reference/values.md#values-colors-harmony)), each with the names it gives and how far it turns the hue:

| Scheme | Palettes it adds | Names | Hue turn |
|---|---|---|---|
| `complement` | 1 | `brand-complement` | +180° |
| `analogous` | 2 | `brand-analogous1`, `brand-analogous2` | -30°, +30° |
| `split-complement` | 2 | `brand-split1`, `brand-split2` | +150°, +210° |
| `triadic` | 2 | `brand-triadic1`, `brand-triadic2` | +120°, +240° |
| `tetradic` | 3 | `brand-tetradic1`, `brand-complement`, `brand-tetradic2` | +90°, +180°, +270° |

```txt preview=wheel caption="one wheel per scheme, from the same brand colour"
colors.brand complement analogous split-complement triadic tetradic
```

To name the palettes yourself, write the scheme as a key and list one name per palette: `harmony: { triadic: ["violet", "amber"] }` makes `brand-violet` and `brand-amber`. The list is as long as the scheme.

### What the new palettes follow

A member is made from its source's seed, so it follows the source: the dark seed of a pair gives the member its own dark value, and a [brand](brands.md) that gives the source a new seed turns the hue of the new seed. Where the source's chroma does not fit sRGB at the turned hue, the member is duller, and the build notes it (`value.mapped-srgb`) with the way to keep the chroma.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // brand-complement is made from both seeds, light and dark
    brand: { base: ["#0d9488", "#5eead4"], ladder: { labels: [500] }, harmony: "complement" },
  },
} satisfies RawThemeInput;
```

```txt
theme.ts: note[value.mapped-srgb] colors.brand-complement: chroma lowered to fit sRGB in colors.brand.base: 0.1251 → 0.0847: the member is duller than its source there; fine if intended; for a member that keeps its chroma, lower the source's chroma or set the member by hand
```

```css output
:root {
  --acme-color-brand: oklch(0.6002 0.1038 184.704);
  --acme-color-brand-500: oklch(0.6002 0.1038 184.704);
  --acme-color-brand-complement: oklch(0.6002 0.1038 4.704);
  --acme-color-brand-complement-500: oklch(0.6002 0.1038 4.704);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-theme])) {
    --acme-color-brand: oklch(0.8549 0.1251 181.0707);
    --acme-color-brand-500: oklch(0.8549 0.1251 181.0707);
    --acme-color-brand-complement: oklch(0.8549 0.0847 1.0707);
    --acme-color-brand-complement-500: oklch(0.8549 0.0847 1.0707);
    --acme-theme-light: var(--_,);
    --acme-theme-dark: initial;
    color-scheme: dark;
  }
}
```

The scheme and the names are the theme's. A brand that repeats the theme's `harmony` builds; one that writes another scheme is refused, because the members it would add are tokens the theme does not have (`merge.scoped-structure`, once for each); write the scheme on the theme.

<!-- level: generated personas=2 -->
## Colours from colours

A colour can be made from another, so a change of the brand colour reaches it at the next build. [Functions](../reference/functions.md) lists every one, with its options and ranges.

### Lighter, darker, see-through

`alpha` sets the opacity, `shift` moves the lightness by points and `adjust` changes the lightness, chroma or hue.

```ts theme
import { alpha, shift, adjust } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: "#6d28d9",
    ink: "#0a0a0a",

    overlay: alpha("colors.ink", 0.5), // 50 % opaque
    "brand-deep": shift("colors.brand", -12), // 12 lightness points darker
    "brand-muted": adjust("colors.brand", { c: 0.4 }), // chroma x 0.4
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="colours made from the brand colour"
--acme-color-*
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-ink: oklch(0.1448 0 0);
  --acme-color-overlay: oklch(0.1448 0 0 / 0.5);
  --acme-color-brand-deep: oklch(0.3707 0.2065 292.5809);
  --acme-color-brand-muted: oklch(0.4907 0.0965 292.5809);
}
```

### Pick from a shade, and the mode follows

A path can name a shade: `ref("colors.primary.700")` reads it, and `adjust("colors.primary.200", { c: 0.5 })` changes it. A reference follows the modes by itself: `shift("colors.surface", -10)` has a light value and a dark value because `surface` does. There is no way to name one mode's value ("surface as it is in dark"); write the dark value you want as its own colour.

```ts theme
import { ref, adjust, shift } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    primary: { 200: "#ddd6fe", 700: "#6d28d9" },
    surface: ["#ffffff", "#111827"],

    link: ref("colors.primary.700"), // a shade
    "primary-soft": adjust("colors.primary.200", { c: 0.5 }), // a shade, changed
    "surface-raised": shift("colors.surface", -10), // follows the modes by itself
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-primary-200: oklch(0.8943 0.0549 293.2829);
  --acme-color-primary-700: oklch(0.4907 0.2412 292.5809);
  --acme-color-surface: oklch(1 0 0);
  --acme-color-link: var(--acme-color-primary-700);
  --acme-color-primary-soft: oklch(0.8943 0.0274 293.2829);
  --acme-color-surface-raised: oklch(0.9 0 0);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-theme])) {
    --acme-color-surface: oklch(0.2101 0.0318 264.6645);
    --acme-color-surface-raised: oklch(0.1101 0.0318 264.6645);
    --acme-theme-light: var(--_,);
    --acme-theme-dark: initial;
    color-scheme: dark;
  }
}
```

Every function, with its options and ranges: [Functions](../reference/functions.md).

<!-- level: team personas=3,4 -->
## Roles

A role names a colour by its use, so a new person reads `accent.hover`, not a shade. It names its [palette](../start/glossary.md#rule-glossary-palette) once, and each key is a shade of it. In the example below `accent` reads shades of `violet`: `base` is 600, `hover` 700, `subtle` 100, `banana` 200, `text` 700 in light and 300 in dark, and `on` is white or ink, whichever `contrast()` finds more readable over the role.

<!-- diagram: colors-roles -->

### Anatomy of a role

Only `palette`, `base` and `on` are special; every other key is a name you pick, and `hover`, `subtle` and `text` are conventions, not keywords. `on` is reserved: a key named `on` is the text colour over the role.

| Part | What it gives | Example |
| --- | --- | --- |
| `palette` | the palette the numbers come from (special) | `palette: "violet"` |
| `base` | the role's own variable, `--acme-color-accent` (special) | `base: 600` |
| `on` | the text colour over the role, `--acme-color-accent-on` (reserved) | `on: contrast(…)` |
| any other name | `--acme-color-accent-<name>`; `hover`, `subtle` and `text` are the usual ones | `banana: 200` |

A value is a shade number, a `[light, dark]` pair of shade numbers or colours, a colour, a `ref()` or a function ([Functions](../reference/functions.md)).

A key may also be written as a token, with a `base` and the keys any token has: `$description`, a `modes` table, `at` or `when` (widths). A shade whose label is not a plain number is `{ step: "750a" }`. A key has no keys of its own: `hover: { deeper: 600 }` is an error (`shape.too-deep`), so write `hover-deeper` on the role.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: {
    violet: { 100: "#ede9fe", 600: "#7c3aed", 700: "#6d28d9", "750a": "#5b21b6" },
    accent: {
      palette: "violet",
      base: 600,
      // a child written as a token: a base, with a note, a width or a mode of its own
      hover: { base: 700, $description: "the pressed shade", at: { md: 600 } },
      soft: { base: 100, modes: { theme: { dark: 700 } } },
      // a shade whose label is not a plain number
      line: { step: "750a" },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-violet-100: oklch(0.9433 0.0284 294.5878);
  --acme-color-violet-600: oklch(0.5413 0.2466 293.009);
  --acme-color-violet-700: oklch(0.4907 0.2412 292.5809);
  --acme-color-violet-750a: oklch(0.432 0.2106 292.7591);
  --acme-color-accent: var(--acme-color-violet-600);
  --acme-color-accent-hover: var(--acme-color-violet-700);
  --acme-color-accent-soft: var(--acme-color-violet-100);
  --acme-color-accent-line: var(--acme-color-violet-750a);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

@media (width >= 768px) {
  :root {
    --acme-color-accent-hover: var(--acme-color-violet-600);
  }
}
```

```txt
theme.ts: error[shape.too-deep] colors.accent.hover: "hover" holds a name (deeper): a child has no children of its own (depth is token → child); write them on the token as "hover-deeper", or give "hover" a base
```

```ts theme
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // a palette written out (a seed with `ladder` works the same)
    violet: { 100: "#ede9fe", 200: "#ddd6fe", 300: "#c4b5fd", 600: "#7c3aed", 700: "#6d28d9" },
    white: "#ffffff",
    ink: "#0a0a0a",

    accent: {
      palette: "violet", // special: the palette the numbers come from
      base: 600, // special: the role's own variable
      hover: 700, // a name you pick, a shade of the palette
      subtle: 100,
      banana: 200, // any name works
      text: [700, 300], // a pair: light, dark
      on: contrast("colors.accent", [ref("colors.white"), ref("colors.ink")]), // a function
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-violet-100: oklch(0.9433 0.0284 294.5878);
  --acme-color-violet-200: oklch(0.8943 0.0549 293.2829);
  --acme-color-violet-300: oklch(0.8112 0.1013 293.5712);
  --acme-color-violet-600: oklch(0.5413 0.2466 293.009);
  --acme-color-violet-700: oklch(0.4907 0.2412 292.5809);
  --acme-color-white: oklch(1 0 0);
  --acme-color-ink: oklch(0.1448 0 0);
  --acme-color-accent: var(--acme-color-violet-600);
  --acme-color-accent-hover: var(--acme-color-violet-700);
  --acme-color-accent-subtle: var(--acme-color-violet-100);
  --acme-color-accent-banana: var(--acme-color-violet-200);
  --acme-color-accent-text: var(--acme-color-violet-700);
  --acme-color-accent-on: oklch(1 0 0);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-theme])) {
    --acme-color-accent-text: var(--acme-color-violet-300);
    --acme-theme-light: var(--_,);
    --acme-theme-dark: initial;
    color-scheme: dark;
  }
}
```

To move the role to another palette, add `blue: { ladder: "#2563eb" }` to `colors` and change `palette: "violet"` to `palette: "blue"`; every line of the role follows. A [brand](brands.md) or a [child theme](child-themes.md) can do the same.

### Readable text on a role

```txt
on: contrast("colors.accent", [ref("colors.white"), ref("colors.ink")])
```

`contrast` picks the more readable of two or more colours over the role, in each mode, so `on` is chosen by the build and not by eye: in the role above it gave white on `violet-600`. `on` is the one reserved key of a role, and it is written as the example shows. [Functions › contrast](../reference/functions.md#contrast) has the options: a list of backgrounds, the APCA method, and what the build says when no candidate reads well. To check every text and background pairing of your parts at once, run [`refract audit`](../reference/cli.md#refract-audit); it comes with `@refractkit/tools`.

<!-- level: team personas=3,4 -->
## Mixins

A mixin bundles colour declarations, so a part states them once.

### Share a surface and its text colour

A [mixin](../start/glossary.md#rule-glossary-mixin) under `colors.mixins` is a bundle of declarations. A part pulls it in with `use`, so the card and the banner share one pair of a background and a text colour (`<article class="acme-card">`, `<aside class="acme-banner">`). The colours are tokens read by `ref()`, so each follows the theme mode, and one change to the mixin reaches every part that uses it.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    surface: ["#ffffff", "#111827"],
    text: ["#1f2937", "#f3f4f6"],
    mixins: {
      solid: { css: { backgroundColor: ref("colors.surface"), color: ref("colors.text") } },
    },
  },
  components: {
    card: { use: ["colors.mixins.solid"] },
    banner: { use: ["colors.mixins.solid"], css: { borderBlockEnd: "1px solid currentColor" } },
  },
} satisfies RawThemeInput;
```

The mixin's declarations print in each part that uses it:

```css output
.acme-card {
  background-color: var(--acme-color-surface);
  color: var(--acme-color-text);
}

.acme-banner {
  background-color: var(--acme-color-surface);
  color: var(--acme-color-text);
  border-block-end: 1px solid currentColor;
}
```

The mixin prints nothing of its own; only the parts that use it do.

<!-- level: advanced personas=5,6 -->
## A seed the page changes

`live: true` beside `ladder` prints the shades as CSS that reads the seed's own variable, so the page can change one variable (`--acme-color-brand`, from a script or a user setting) and every shade follows, with no rebuild. The shades come from the browser, not the build.

```ts theme expect=value.live-drift
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#0d9488", live: true } },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.6002 0.1038 184.704);
  --acme-color-brand-50: oklch(from var(--acme-color-brand) 97.5% calc(c * 0.3) h);
  --acme-color-brand-100: oklch(from var(--acme-color-brand) 94.1438% calc(c * 0.5) h);
  --acme-color-brand-200: oklch(from var(--acme-color-brand) 87.9908% calc(c * 0.75) h);
  --acme-color-brand-300: oklch(from var(--acme-color-brand) 80.1596% c h);
  --acme-color-brand-400: oklch(from var(--acme-color-brand) 70.091% c h);
  --acme-color-brand-500: var(--acme-color-brand);
  --acme-color-brand-600: oklch(from var(--acme-color-brand) 51.8955% c h);
  --acme-color-brand-700: oklch(from var(--acme-color-brand) 44.6717% c h);
  --acme-color-brand-800: oklch(from var(--acme-color-brand) 37.4478% c h);
  --acme-color-brand-900: oklch(from var(--acme-color-brand) 30.2239% c h);
  --acme-color-brand-950: oklch(from var(--acme-color-brand) 23% c h);
}
```

`live` works on a plain colour too, with no ladder: the colours made from it with `alpha`, `shift` or `adjust` are printed as relative colours of the variable, so they follow it.

```ts theme
import { alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // a plain colour the page can change; a colour made from it reads the variable
    accent: { base: "#0d9488", live: true },
    overlay: alpha("colors.accent", 0.5),
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-accent: oklch(0.6002 0.1038 184.704);
  --acme-color-overlay: oklch(from var(--acme-color-accent) l c h / 0.5);
}
```

The price is the browser: relative colours need Chrome 131, Safari 18 or Firefox 133, and the build's floor line says so. The build also warns `value.live-drift` when the browser would clip a shade that the build would have fitted to sRGB. Four things a live seed cannot do, each an error with the fix in its message:

- A pair or a table on a mode the user flips (`brand: { ladder: ["#0d9488", "#5eead4"], live: true }`): `value.live-table`. Set the seed per [brand](brands.md) instead, or put `flip: false` on a mode only your code sets ([Modes](modes.md#set-the-keys-of-a-mode)).
- `contrast()` over the seed (`on: contrast("colors.brand", …)`): `value.function-live`, because the pick needs colours the build knows. Write the text colour as a plain colour, or drop `live`.
- `live` on a token that reads another one: `value.live-not-literal`. Put `live` on the literal seed.
- A seed written by a function: the same rule; the seed is a literal colour.

### Keep dark mode on a live palette

A live seed has no pair for dark, but the roles you build on it can: a colour that takes a pair of shades of the palette stays live and still changes with the theme mode.

```ts theme expect=value.live-drift
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: { ladder: "#0d9488", live: true },
    // shade 600 in light, shade 300 in dark
    accent: { palette: "brand", base: [600, 300] },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-theme="dark"] {
  --acme-color-accent: var(--acme-color-brand-300);
  --acme-theme-light: var(--_,);
  --acme-theme-dark: initial;
  color-scheme: dark;
}
```

Change `--acme-color-brand` from a script and `accent` follows in both modes.

<!-- level: advanced personas=5,6 -->
## A colour that changes by width or reads a variable

A colour token takes the same extra forms as any other token, each taught where it belongs:

- **By width.** `brand: { base: "#111111", at: { md: "#222222" } }`, or `when: [{ if: { at: { max: "md" } }, value: "#333333" }]`, prints the base and a media rule ([Breakpoints](breakpoints.md#change-a-token-at-a-width)).
- **Another system's variable.** `{ external: "colors.brand" }` reads a variable a parent system prints, and `{ var: "--os-accent", fallback: "#00f" }` any other ([Child themes](child-themes.md#read-another-systems-variables)).
- **A mix the browser works out.** ``tokens`color-mix(in oklch, ${ref("colors.brand")}, white)` `` prints `color-mix(in oklch, var(--acme-color-brand), white)`, and the browser mixes it, with no change to the floor ([Functions](../reference/functions.md#tokens)). `alpha` and `shift` over it are printed as relative colours, which do raise the floor to Chrome 131, Safari 18, Firefox 133; `contrast` cannot read it (`css.no-form`).

### Use the browser's own colours

A CSS system colour (`Canvas`, `CanvasText`, `LinkText`) and `light-dark()` are colours only the browser can work out, so a plain `"Canvas"` is refused: the build cannot map it into sRGB, and another output (a JSON file, a design tool) could not know its value. The message names the fix:

```txt
theme.ts: error[shape.out-of-range] colors.page: "Canvas" is a CSS system colour: the browser and the user's settings pick its value, so Refract cannot map it; write a colour literal, or tokens`Canvas` ({ join: ["Canvas"] } in JSON) to print it as written
```

Write it with [`tokens`](../reference/functions.md#tokens) and it prints as written. `light-dark()` follows the element's `color-scheme`, which a theme with a light and dark pair sets.

```ts theme
import { tokens } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // the browser's own colours, printed as written
    page: tokens`Canvas`,
    "page-text": tokens`CanvasText`,
    // the browser picks one by the colour scheme, which the pair below sets
    edge: tokens`light-dark(#e5e7eb, #374151)`,
    surface: ["white", "black"],
  },
} satisfies RawThemeInput;
```

The colours print in `:root`, and the pair adds the dark rules as usual:

```css output
:root {
  --acme-color-page: Canvas;
  --acme-color-page-text: CanvasText;
  --acme-color-edge: light-dark(#e5e7eb, #374151);
  --acme-color-surface: oklch(1 0 0);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}
```

<!-- level: advanced personas=5,6 -->
## Modes and brands

One theme serves several modes and brands: a mode switches values by an attribute on any element, and a brand changes the seeds.

### Add a mode of your own

Name a mode of your own, here `tone`, and give a colour its values for each; the base values are the default. A third `theme` value (such as `dim`) also needs the mode declared, with a `scheme` that says whether it is light or dark; see [Modes](modes.md#add-a-third-theme-value). The mode that declares a `scheme` is the theme mode, whatever it is called ([Modes](modes.md#name-the-theme-mode-yourself)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // a mode of your own: tone, with the values neutral and danger (the base values are its default)
    fill: {
      base: "#6d28d9",
      on: "#ffffff",
      modes: {
        tone: {
          neutral: { base: "#374151" },
          danger: { base: "#dc2626" },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-tone="neutral"] {
  --acme-color-fill: oklch(0.3729 0.0306 259.7328);
  --acme-tone-default: var(--_,);
  --acme-tone-neutral: initial;
  --acme-tone-danger: var(--_,);
}

[data-acme-tone="danger"] {
  --acme-color-fill: oklch(0.5771 0.2152 27.325);
  --acme-tone-default: var(--_,);
  --acme-tone-neutral: var(--_,);
  --acme-tone-danger: initial;
}
```

Set the mode on any element: `data-acme-tone="danger"`.

### Put brands on one page

A brand changes values only. A new seed makes its whole ladder again, and every role that reads the seed follows. A brand whose seed is far from the middle keeps the roles that read shades readable with an `anchor` ([A seed far from the middle](brands.md#a-seed-far-from-the-middle)).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: { ladder: "#6d28d9" },
    white: "#ffffff",
    accent: { palette: "brand", base: ref("colors.brand"), hover: 800, subtle: 100, on: ref("colors.white") },
  },

  brands: {
    // values only: a new seed re-derives the whole ladder, and every role that reads it follows
    ocean: { colors: { brand: "#0369a1" } },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="ocean"] {
  --acme-color-brand: oklch(0.5 0.1193 242.749);
  --acme-color-brand-50: oklch(0.975 0.0129 242.749);
  --acme-color-brand-100: oklch(0.9468 0.0277 242.749);
  --acme-color-brand-200: oklch(0.895 0.0558 242.749);
  --acme-color-brand-300: oklch(0.8292 0.093 242.749);
  --acme-color-brand-400: oklch(0.7445 0.1193 242.749);
  --acme-color-brand-500: oklch(0.6599 0.1193 242.749);
  --acme-color-brand-600: oklch(0.5752 0.1193 242.749);
  --acme-color-brand-700: oklch(0.5 0.1193 242.749);
  --acme-color-brand-800: oklch(0.41 0.0987 242.749);
  --acme-color-brand-900: oklch(0.32 0.077 242.749);
  --acme-color-brand-950: oklch(0.23 0.0554 242.749);
  --acme-color-accent: var(--acme-color-brand);
  --acme-color-accent-hover: var(--acme-color-brand-800);
  --acme-color-accent-subtle: var(--acme-color-brand-100);
}
```

Set the brand on any element: `data-acme-brand="ocean"`.

Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Your editor may flag some of them before the build does. Each line shows the message the build prints, without the theme's name.

### A hex colour without its `#`

```ts theme fails
export default {
  colors: { brand: "6d28d9" },
};
```

```txt
theme.ts: error[shape.out-of-range] colors.brand: "6d28d9" is a hex colour without its #; write "#6d28d9"
```

### A role that names a shade its palette does not have

```ts theme fails
export default {
  colors: {
    violet: { 100: "#ede9fe", 600: "#7c3aed" },
    accent: { palette: "violet", base: 650 },
  },
};
```

```txt
theme.ts: error[ref.unknown-token] colors.accent: unknown token "colors.violet.650"; did you mean "colors.violet.600"?
```

### A light and dark pair with three values

```ts theme fails
export default {
  colors: { surface: ["#ffffff", "#111827", "#222222"] },
};
```

```txt
theme.ts: error[shape.wrong-form] colors.surface: a light/dark pair has two values, got 3; write both ([light, dark]), or put the values in a modes table (modes: { theme: { dark: … } })
```

### A seed and a base together

```ts theme fails
export default {
  colors: { brand: { base: "#6d28d9", ladder: ["#6d28d9", "#a78bfa"] } },
};
```

```txt
theme.ts: error[build.generator-invalid] colors.brand.ladder: ladder and base both give the value; write ladder: <seed> alone, or base: <seed> with ladder: true
```

## Next steps

- [Modes](modes.md): Switch colours by the visitor's choice or by the place on the page: light and dark, or a mode of your own such as `tone`.
- [Brands](brands.md): Repaint a section or a whole app with a second seed; the roles that read the seed follow.
- [Typography](typography.md): Fonts, sizes and weights, written by hand or generated as a scale.
- [Components](components.md): Use your colours in a button, a card or a badge, with axes as attributes.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=tokens colors` lists every colour with its value and its variable.
- [Config › CSS](../reference/config.md#css): Which variables a build keeps (`tokens`: `"used"` or `"all"`) and how to keep chosen ones.
- [Messages](../reference/cli.md#messages-and---json): How a build error reads, and the same messages as `--json`.
- [Glossary](../start/glossary.md): Ladder, shade, pair, palette, mode and the other words this page uses.
