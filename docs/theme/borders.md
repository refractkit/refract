# Borders

Borders are the edges of your theme: the rounding of corners, the width and style of lines, and the gap around a focus outline. Each value you write under `borders` prints as a CSS [variable](../start/glossary.md#rule-glossary-token) such as `--acme-radius-md` or `--acme-border-width`. A mixin bundles border declarations, so a card and a button share one definition. You need this page when your theme has rounded corners, lines or focus rings. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | solo, by hand ([persona 1](your-path.md#solo-by-hand-persona-1)) | radii, line widths, a style and an outline offset you write yourself |
| [Generated](#generated) | solo with seeds ([persona 2](your-path.md#solo-with-seeds-persona-2)) | a radius scale and widths from one seed each, a radius worked out from other values |
| [Team](#team) | small and product teams ([personas 3–4](your-path.md#small-team-persona-3)) | radii named for their use, border mixins a card, a button and a plain element share, with a focus ring |
| [Advanced](#advanced) | design-system and UI-library teams ([personas 5–6](your-path.md#design-system-team-persona-5)) | a radius per mode and per width, brands, a thicker line for high contrast |

Read down to the level that fits and stop there; [Your path](your-path.md#the-four-levels) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You write every value. Nothing is generated.

### Radii

Write the corner radii you use under `radius`. A number is px, and a string prints as written.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    radius: { none: 0, sm: 4, md: 8, lg: 16, xl: "1.5rem" },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-radius-none: 0px;
  --acme-radius-sm: 4px;
  --acme-radius-md: 8px;
  --acme-radius-lg: 16px;
  --acme-radius-xl: 1.5rem;
}
```

Use them in your CSS:

```css
.card {
  border-radius: var(--acme-radius-md);
}
```

### Widths, a style and an offset

There are four kinds of value: `width`, `style`, `offset` and `radius`. `base` is the plain step of a kind (`--acme-border-width`), and a name beside it is another step. `offset` is the space between an element and its outline, and prints as `--acme-outline-offset`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    width: { base: 1, thick: 2, heavy: 4 },
    style: "solid",
    offset: { base: 2, lg: 4 },
    radius: { none: 0, sm: 4, md: 8, full: 9999, circle: "50%" },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-border-width: 1px;
  --acme-border-width-thick: 2px;
  --acme-border-width-heavy: 4px;
  --acme-border-style: solid;
  --acme-outline-offset: 2px;
  --acme-outline-offset-lg: 4px;
  --acme-radius-none: 0px;
  --acme-radius-sm: 4px;
  --acme-radius-md: 8px;
  --acme-radius-full: 9999px;
  --acme-radius-circle: 50%;
}
```

<!-- level: generated personas=2 -->
## Generated

You give a seed. Refract makes the rest.

### A radius scale and widths from a seed

Give `radius` a `base` and a `scale` of factors, and each step is the base times its factor. Steps of your own (`none`, `full`) sit beside the scale. Change `base` to 6 and every step follows at the next build.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    // a seed of 4, each step is the seed times its factor
    radius: { base: 4, scale: { sm: 1, md: 2, lg: 4, xl: 6 }, none: 0, full: 9999 },
    width: { base: 1, scale: { thick: 2, heavy: 4 } },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-radius: 4px;
  --acme-radius-sm: 4px;
  --acme-radius-md: 8px;
  --acme-radius-lg: 16px;
  --acme-radius-xl: 24px;
  --acme-radius-none: 0px;
  --acme-radius-full: 9999px;
  --acme-border-width: 1px;
  --acme-border-width-thick: 2px;
  --acme-border-width-heavy: 4px;
}
```

### A radius from other values

A value written with the `tokens` tag may hold several tokens and a calculation. The radius of what sits inside a card is the card's radius less its border, so it follows both.

```ts theme
import { ref, tokens } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    width: { base: 1 },
    radius: {
      lg: 16,
      card: ref("borders.radius.lg"),
      // the radius inside a card: the card's radius less its border
      "card-inner": tokens`calc(${ref("borders.radius.card")} - ${ref("borders.width")})`,
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-border-width: 1px;
  --acme-radius-lg: 16px;
  --acme-radius-card: var(--acme-radius-lg);
  --acme-radius-card-inner: calc(var(--acme-radius-card) - var(--acme-border-width));
}
```

<!-- level: team personas=3,4 -->
## Team

The theme names what a value is for, so a new person reads the use, not the number.

### Radii named for their use

A [role](../start/glossary.md#rule-glossary-role) is a name that points at a step with `ref()`. A control and a card each have a radius, and to round all cards more you change one line, not every place that uses it.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    width: { base: 1, scale: { thick: 2 }, emphasis: ref("borders.width.thick") },
    radius: {
      base: 4,
      scale: { sm: 1, md: 2, lg: 4 },
      // names for use: change what they point at in one place
      control: ref("borders.radius.md"),
      card: ref("borders.radius.lg"),
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-border-width: 1px;
  --acme-border-width-thick: 2px;
  --acme-border-width-emphasis: var(--acme-border-width-thick);
  --acme-radius: 4px;
  --acme-radius-sm: 4px;
  --acme-radius-md: 8px;
  --acme-radius-lg: 16px;
  --acme-radius-control: var(--acme-radius-md);
  --acme-radius-card: var(--acme-radius-lg);
}
```

### Mixins a card and a button share

A [mixin](../start/glossary.md#rule-glossary-mixin) under `borders.mixins` is a bundle of declarations. A part pulls it in with `use`, on the part or under one of its [states](states.md), so the card, the button and anything else share one definition. A mixin that sits in a group is reached by its whole path, here `borders.mixins.focus.ring`. The line colour is a pair of a light and a dark value from [Colors](colors.md), so every border follows the theme mode with no line here for it.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: ["#cbd5e1", "#334155"], focus: "#6d28d9" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  borders: {
    width: { base: 1, scale: { thick: 2 } },
    style: "solid",
    offset: { base: 2 },
    radius: { base: 4, scale: { md: 2, lg: 4 }, card: ref("borders.radius.lg") },
    mixins: {
      hairline: { css: { borderColor: ref("colors.line"), borderWidth: ref("borders.width"), borderStyle: ref("borders.style") } },
      // a group of mixins: the path is borders.mixins.focus.ring
      focus: {
        ring: {
          css: { outlineWidth: ref("borders.width.thick"), outlineStyle: ref("borders.style"), outlineOffset: ref("borders.offset"), outlineColor: ref("colors.focus") },
        },
      },
    },
  },
  components: {
    card: {
      use: ["borders.mixins.hairline"],
      css: { borderRadius: ref("borders.radius.card"), padding: ref("layout.spacing.md") },
    },
    button: {
      element: "button",
      use: ["borders.mixins.hairline"],
      css: { borderRadius: ref("borders.radius.md"), padding: ref("layout.spacing.sm") },
      states: { focusVisible: { use: ["borders.mixins.focus.ring"] } },
    },
  },
} satisfies RawThemeInput;
```

The mixin's declarations print in each part that uses it:

```css output
.acme-card {
  border-color: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: var(--acme-border-style);
  border-radius: var(--acme-radius-card);
  padding: var(--acme-spacing-md);
}

.acme-button {
  border-color: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: var(--acme-border-style);
  border-radius: var(--acme-radius-md);
  padding: var(--acme-spacing-sm);
}
```

The ring prints under the button's `focus-visible`:

```css output
.acme-button:where(:focus-visible) {
  outline-width: var(--acme-border-width-thick);
  outline-style: var(--acme-border-style);
  outline-offset: var(--acme-outline-offset);
  outline-color: var(--acme-color-focus);
}
```

```html
<article class="acme-card">A card.</article>
<button class="acme-button">Save</button>
```

### A mixin on a plain element

`globals.elements` styles an element by its tag, with no class. It takes `use` too, so the same mixin that frames a card frames every `<button>` on the page.

```ts theme
import { ref, tokens } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: "#cbd5e1" },
  borders: {
    width: { base: 1 },
    style: "solid",
    // a whole border as one value
    mixins: { box: { css: { border: tokens`${ref("borders.width")} ${ref("borders.style")} ${ref("colors.line")}` } } },
  },
  globals: { elements: { button: { use: ["borders.mixins.box"] } } },
} satisfies RawThemeInput;
```

```css output
button {
  border: var(--acme-border-width) var(--acme-border-style) var(--acme-color-line);
}
```

<!-- level: advanced personas=5,6 -->
## Advanced

A radius can change by mode and by width, and a brand can re-seed the scale.

### A radius per mode

A `modes` table on a token gives it another value in a [mode](modes.md). Here the card is less round under `compact`. The table declares the `density` mode if nothing else has.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    radius: {
      base: 4,
      scale: { sm: 1, md: 2, lg: 4 },
      card: {
        base: ref("borders.radius.lg"),
        // under compact, the card takes the md radius
        modes: { density: { compact: ref("borders.radius.md") } },
      },
    },
  },
} satisfies RawThemeInput;
```

The `--acme-density-…` lines are switches Refract uses and `--acme-_pad-density-1` is padding it adds for the mode; you never write them. The rule for `compact` holds only what differs:

```css output
[data-acme-density="compact"] {
  --acme-radius-card: var(--acme-radius-md);
  --acme-density-default: var(--_,);
  --acme-density-compact: initial;
  --acme-_pad-density-1: 0;
}
```

### A radius from a width up

A token's `at` gives it another value from a [breakpoint](breakpoints.md) up. The base is the value below every width, and each `at` entry is the value from its width. The build prints a media block after the token's default.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768, lg: 1024 },
  borders: {
    radius: {
      md: 8,
      lg: 16,
      xl: 24,
      // md on small screens, lg from md up, xl from lg up
      card: { base: ref("borders.radius.md"), at: { md: ref("borders.radius.lg"), lg: ref("borders.radius.xl") } },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-radius-md: 8px;
  --acme-radius-lg: 16px;
  --acme-radius-xl: 24px;
  --acme-radius-card: var(--acme-radius-md);
}

@media (width >= 768px) {
  :root {
    --acme-radius-card: var(--acme-radius-lg);
  }
}

@media (width >= 1024px) {
  :root {
    --acme-radius-card: var(--acme-radius-xl);
  }
}
```

### Brands that re-seed the scale

A [brand](../start/first-hour.md#a-brand-on-a-section) states a few values on top of the theme. A brand that moves the `base` seed moves every step made from it, so one number gives a square brand and a soft one. A role that points at a step follows its step.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    radius: { base: 4, scale: { sm: 1, md: 2, lg: 4 }, card: ref("borders.radius.lg") },
  },
  brands: {
    square: { borders: { radius: { base: 0 } } },
    soft: { borders: { radius: { base: 6 } } },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="square"] {
  --acme-radius: 0px;
  --acme-radius-sm: 0px;
  --acme-radius-md: 0px;
  --acme-radius-lg: 0px;
  --acme-radius-card: var(--acme-radius-lg);
}

[data-acme-brand="soft"] {
  --acme-radius: 6px;
  --acme-radius-sm: 6px;
  --acme-radius-md: 12px;
  --acme-radius-lg: 24px;
  --acme-radius-card: var(--acme-radius-lg);
}
```

Set the brand on any element:

```html
<section data-acme-brand="soft">Rounder here.</section>
```

### A thicker line for high contrast

A mixin may hold a condition. `env: "more-contrast"` is true when the visitor asks the OS for more contrast, and prints inside the media query for it. A part that uses the mixin gets the thicker line only then.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: "#cbd5e1" },
  borders: {
    width: { base: 1, scale: { thick: 2 } },
    style: "solid",
    mixins: {
      hairline: { css: { borderColor: ref("colors.line"), borderWidth: ref("borders.width"), borderStyle: ref("borders.style") } },
      panel: { use: ["borders.mixins.hairline"], when: [{ if: { env: "more-contrast" }, css: { borderWidth: ref("borders.width.thick") } }] },
    },
  },
  components: { panel: { use: ["borders.mixins.panel"] } },
} satisfies RawThemeInput;
```

```css output
.acme-panel {
  border-color: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: var(--acme-border-style);
}

@media (prefers-contrast: more) {
  .acme-panel {
    border-width: var(--acme-border-width-thick);
  }
}
```

Moving from a design tool or another system? [DTCG import and export](../reference/dtcg-and-migrate.md) reads and writes these tokens. A [child theme](../start/glossary.md#rule-glossary-child-theme) states only the values it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- A radius that changes in a mode on a whole group, `modes: { density: { compact: { base: 3, card: ref("borders.radius.sm") } } }`: one entry re-seeds the scale and sets a role.
- A mode that you name in the `modes` key to give it a default and a list of values ([Modes](modes.md)).
- A radius for a width range, on a part: `when: [{ if: { at: { max: "md" } }, css: { borderRadius: ref("borders.radius.sm") } }]`, or `{ only: "md" }` or `{ min: "md", max: "lg" }` ([Breakpoints](breakpoints.md)).
- One-sided borders and corner radii in a mixin (`borderBlockEndWidth`, `borderStartStartRadius`).
- A focus ring that turns to the system colour in forced-colours mode: `if: { state: "focusVisible", env: "forced-colors" }`.
