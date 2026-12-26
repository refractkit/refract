# Colors
<!-- template: concept -->

The colours of your theme, as CSS [variables](../start/glossary.md#rule-glossary-token) your whole app reads.

Write one seed colour and get a full palette, shades 50 to 950, instead of choosing eleven hex values by hand. Give any colour a light and a dark value as a pair, and change the seed later: every shade and role that reads it follows at the next build.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // one seed makes brand.50 to brand.950
    brand: { ladder: "#6d28d9" },

    // [light, dark]
    surface: ["#ffffff", "#111827"],
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the brand ladder from one seed, and a light and dark pair"
--acme-color-brand
--acme-color-brand-*
--acme-color-surface
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. Read a colour in your own CSS by its variable: `background: var(--acme-color-brand)`.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `brand: "#6d28d9"` | [one variable](#one-colour) | Start |
| `sand: { 50: …, 500: … }` | [a palette you write out yourself](#more-colours-and-a-palette-of-your-own) | Start |
| `surface: [light, dark]` | [a light and a dark value](#light-and-dark) | Start |
| `ladder` | [shades 50 to 950 from one seed](#a-palette-from-one-seed) | Generated |
| `harmony` | [a second palette with the hue turned](#related-hues) | Generated |
| `alpha`, `shift`, `adjust` | [a colour made from another](#colours-made-from-colours) | Generated |
| `palette` and roles | [colours named for their use, with a readable text colour](#roles) | Team |
| `ladder: { labels, anchor }` | [only the shades you want, a fixed anchor](#control-the-ladder) | Advanced |
| `modes` on a group | [all of a group's dark values in one place](#a-groups-values-per-mode) | Advanced |
| `modes: { tone }` | [a mode of your own](#a-mode-of-your-own) | Advanced |
| `brands` | [a few values switched by one attribute](#brands-on-one-page) | Advanced |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before.

<!-- level: start personas=1 -->
## Start

You write the colours. Nothing is generated.

### One colour

Write a colour under `colors`; it prints as one variable. The build prints every colour as `oklch()`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9" },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
}
```

### More colours and a palette of your own

Add more colours. A group of numbered shades is a palette you write out yourself, and each shade is its own variable (`--acme-color-sand-500`).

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

### Light and dark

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

> **Note:** The `--acme-theme-light` and `--acme-theme-dark` lines, and `var(--_,)`, are switches Refract uses; you never write them.

Set `data-acme-theme` to `light` or `dark` on any element to choose for that part of the page:

```html preview caption="an element that is always dark"
<section
  data-acme-theme="dark"
  style="background: var(--acme-color-surface);
         color: var(--acme-color-text); padding: 12px 16px">
  <p>Always dark.</p>
</section>
```

<!-- level: generated personas=2 -->
## Generated

You give a seed. Refract makes the rest.

### A palette from one seed

Give `ladder` a seed and Refract makes the [ladder](../start/glossary.md#rule-glossary-ladder): the [shades](../start/glossary.md#rule-glossary-shade) `brand.50` to `brand.950`. The example at the top of this page is one: `brand: { ladder: "#6d28d9" }`, with the seed as the shade nearest its own lightness. The seed can be hex, `rgb()`, `hsl()` or `oklch()`.

> **Note:** The build may print a note that some of the lightest and darkest shades were fitted to what screens can show. That is expected.

### Related hues

`harmony` adds palettes with the hue turned. `complement` makes one, turned 180 degrees; the other four schemes make two or three. When the source is a ladder, each new palette is a full ladder of shades, named after its source.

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

All five schemes, with the names they give and how far each turns the hue:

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

### Colours made from colours

`alpha`, `shift` and `adjust` make a colour from another, so a change of the brand colour reaches them at the next build.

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

<!-- level: team personas=3,4 -->
## Team

The theme says what a colour is for, so a new person reads the use, not the shade.

### Roles

A role names a colour by its use, so a new person reads `accent.hover`, not a shade. It names its [palette](../start/glossary.md#rule-glossary-palette) once, each number is a shade, a pair gives a dark value, and `contrast` picks the more readable text colour over the role.

```ts theme
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    // a palette written out (a seed with `ladder` works the same)
    violet: { 100: "#ede9fe", 300: "#c4b5fd", 600: "#7c3aed", 700: "#6d28d9" },
    white: "#ffffff",
    ink: "#0a0a0a",

    // a role names its palette once; a number is that palette's shade
    accent: {
      palette: "violet",
      base: 600,
      hover: 700,
      subtle: 100,
      text: [700, 300], // a pair: light, dark
      on: contrast("colors.accent", [ref("colors.white"), ref("colors.ink")]), // the more readable text colour over it
    },
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the role and its shades"
--acme-color-accent*
```

```css output
:root {
  --acme-color-violet-100: oklch(0.9433 0.0284 294.5878);
  --acme-color-violet-300: oklch(0.8112 0.1013 293.5712);
  --acme-color-violet-600: oklch(0.5413 0.2466 293.009);
  --acme-color-violet-700: oklch(0.4907 0.2412 292.5809);
  --acme-color-white: oklch(1 0 0);
  --acme-color-ink: oklch(0.1448 0 0);
  --acme-color-accent: var(--acme-color-violet-600);
  --acme-color-accent-hover: var(--acme-color-violet-700);
  --acme-color-accent-subtle: var(--acme-color-violet-100);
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

> **Note:** The `--acme-theme-…` lines are the same switches as before.

To move the role to another palette, add `blue: { ladder: "#2563eb" }` to `colors` and change `palette: "violet"` to `palette: "blue"`; every line of the role follows. A [brand](brands.md) or a [child theme](child-themes.md) can do the same.

<!-- level: advanced personas=5,6 -->
## Advanced

One theme serves several modes and brands, and you control the generated parts.

### Control the ladder

`labels` makes only the shades you list, and `anchor` says which shade the seed is.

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

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-brand-100: oklch(0.9462 0.028 292.5809);
  --acme-color-brand-300: oklch(0.8263 0.095 292.5809);
  --acme-color-brand-500: oklch(0.6537 0.2034 292.5809);
  --acme-color-brand-700: oklch(0.4907 0.2412 292.5809);
  --acme-color-brand-900: oklch(0.3169 0.1765 292.5809);
  --acme-color-blue: oklch(0.5461 0.2152 262.8809);
  --acme-color-blue-50: oklch(0.975 0.0117 262.8809);
  --acme-color-blue-100: oklch(0.9366 0.0302 262.8809);
  --acme-color-blue-200: oklch(0.8662 0.0654 262.8809);
  --acme-color-blue-300: oklch(0.7766 0.1132 262.8809);
  --acme-color-blue-400: oklch(0.6614 0.1795 262.8809);
  --acme-color-blue-500: oklch(0.5461 0.2152 262.8809);
  --acme-color-blue-600: oklch(0.4768 0.2152 262.8809);
  --acme-color-blue-700: oklch(0.4151 0.2067 262.8809);
  --acme-color-blue-800: oklch(0.3534 0.176 262.8809);
  --acme-color-blue-900: oklch(0.2917 0.1453 262.8809);
  --acme-color-blue-950: oklch(0.23 0.1146 262.8809);
}
```

### A group's values per mode

A `modes` table gives a group other values for a [mode](../start/glossary.md#rule-glossary-mode); `theme` has `dark`, and one table keeps all of a group's dark values in one place.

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

```css output
:root {
  --acme-color-muted: oklch(0.967 0.0029 264.5419);
  --acme-color-muted-text: oklch(0.4461 0.0263 256.8018);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-theme])) {
    --acme-color-muted: oklch(0.2781 0.0296 256.848);
    --acme-color-muted-text: oklch(0.7137 0.0192 261.3246);
    --acme-theme-light: var(--_,);
    --acme-theme-dark: initial;
    color-scheme: dark;
  }
}
```

### A mode of your own

Name a mode of your own, here `tone`, and give a colour its values for each; the base values are the default.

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

Set the mode on any element:

```html preview caption="the default fill and the danger tone"
<button
  style="background: var(--acme-color-fill);
         color: var(--acme-color-fill-on); padding: 8px 16px">Save</button>
<button
  data-acme-tone="danger"
  style="background: var(--acme-color-fill);
         color: var(--acme-color-fill-on); padding: 8px 16px">Delete</button>
```

### Brands on one page

A brand changes values only. A new seed makes its whole ladder again, and every role that reads the seed follows.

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

Set the brand on any element:

```html preview caption="an element in the ocean brand"
<section
  data-acme-brand="ocean"
  style="background: var(--acme-color-accent);
         color: #ffffff; padding: 12px 16px">
  <p>Ocean blue here.</p>
</section>
```

Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- Live seeds: `live: true` on a ladder prints shades that follow a variable you set in CSS (see [live](../start/glossary.md#rule-glossary-live)).
- Pins: `ladder: { at: { 50: "#f0fdfa", 100: { l: 95 } } }` fixes or adjusts single shades.
- The `linear` curve: `ladder: { curve: "linear", labels: [100, 500, 900] }` makes the older, evenly stepped ladder.
- A third `theme` value (such as `dim`) with its own `modes` entry.
- Re-anchored brands: a brand that moves a far seed's `anchor`, so the roles that read shades stay readable.

## Common mistakes

The build stops with a message that names the key and says what to write instead. These are the four people meet first; your editor may flag some of them before the build does. Each line shows the message the build prints, without the theme's name.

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

### The spelling `colour`

The key is `colors`; the build says so.

```ts theme fails
export default {
  colour: { brand: "#6d28d9" },
};
```

```txt
theme.ts: error[shape.unknown-key] colour: unknown key in the top level; did you mean "colors"?
```

## Next steps

- [Modes](modes.md): Switch colours by the visitor's choice or by the place on the page: light and dark, or a mode of your own such as `tone`.
- [Brands](brands.md): Repaint a section or a whole app with a second seed; the roles that read the seed follow.
- [Typography](typography.md): Fonts, sizes and weights, written by hand or generated as a scale.
- [Components](components.md): Use your colours in a button, a card or a badge, with variations as attributes.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=tokens colors` lists every colour with its value and its variable.
- [Config › CSS](../reference/config.md#css): Which variables a build keeps (`tokens`: `"used"` or `"all"`) and how to keep chosen ones.
- [Messages](../reference/cli.md#messages-and---json): How a build error reads, and the same messages as `--json`.
- [Glossary](../start/glossary.md): Ladder, shade, pair, palette, mode and the other words this page uses.
