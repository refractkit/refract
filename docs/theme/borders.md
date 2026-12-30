# Borders
<!-- template: concept -->
<!-- docs-check: values-ok unit is explained with its two values in the same bullet -->

The edges of your theme, as CSS [variables](../start/glossary.md#rule-glossary-token): corner radii, line widths and styles, and the gap around a focus outline.

Write one seed and get a whole radius scale, and change the seed to make the corners square or soft in one line. A mixin bundles border declarations, so a card and a button share one definition.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    // one seed makes sm to xl: the seed times each factor
    radius: { base: 4, scale: { sm: 1, md: 2, lg: 4, xl: 6 } },
  },
} satisfies RawThemeInput;
```

```html preview caption="the radii sm, md, lg and xl"
<div style="display:flex; gap:16px; padding:16px; background:#f3f4f6">
  <div style="width:64px; height:40px; background:#6d28d9; border-radius:var(--acme-radius-sm)"></div>
  <div style="width:64px; height:40px; background:#6d28d9; border-radius:var(--acme-radius-md)"></div>
  <div style="width:64px; height:40px; background:#6d28d9; border-radius:var(--acme-radius-lg)"></div>
  <div style="width:64px; height:40px; background:#6d28d9; border-radius:var(--acme-radius-xl)"></div>
</div>
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. Read a radius in your own CSS by its variable: `border-radius: var(--acme-radius-md)`.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `radius: { sm: 4, md: 8 }` | [corner radii you write](#radii) | Start |
| `width`, `style`, `offset` | [line widths, a style and an outline offset](#widths-a-style-and-an-offset) | Start |
| `radius: { base, scale }` | [a radius scale and widths from one seed](#generate-a-radius-scale-and-widths) | Generated |
| `tokens` | [a radius worked out from other values](#work-a-radius-out-from-other-values) | Generated |
| a role: `card: ref(...)` | [radii named for their use](#roles) | Team |
| `mixins` | [border bundles a card and a button share, with a focus ring](#share-a-border-between-a-card-and-a-button) | Team |
| `globals.elements` | [the same bundle on a plain element](#put-a-mixin-on-a-plain-element) | Team |
| `modes` | [a radius per mode](#change-a-radius-per-mode) | Advanced |
| `at` | [a radius from a width up](#change-a-radius-from-a-width-up) | Advanced |
| `brands` | [a brand that re-seeds the scale](#re-seed-the-scale-in-a-brand) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

**Also works here:**

- Functions: [`multiply`](../reference/functions.md#multiply), [`add`](../reference/functions.md#add) and [`round`](../reference/functions.md#round) on a radius, a width or an offset (`wide: multiply("borders.radius", 3)` prints `calc(var(--acme-radius) * 3)`).
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): ``tokens`…` `` and `{ var }`, and `{ literal }` for a plain value such as `"50%"`.
- Modes and widths: a light and dark pair; a [`modes` table](modes.md) and an [`at` entry](breakpoints.md#change-a-token-at-a-width) on any token here.
- [Mixins](#mixins), and `when` on a part that reads a token.
- Notes: `$description` on a token ([Add a note to a token](anatomy.md#add-a-note-to-a-token)).

<!-- level: start personas=1 -->
## Radii

One scale of corners: write the steps, generate them from a seed, or work one out from others, and say when a radius changes.

### Write radii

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

### Generate a radius scale and widths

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

### Work a radius out from other values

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

### Change a radius per mode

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

The `--acme-density-…` lines are [mode switches](../adapters/css/your-css.md#the-mode-switches) and `--acme-_pad-density-1` is [mode padding](../adapters/css/your-css.md#mode-padding) that Refract adds, and you never write it. The rule for `compact` holds only what differs:

```css output
[data-acme-density="compact"] {
  --acme-radius-card: var(--acme-radius-md);
  --acme-density-default: var(--_,);
  --acme-density-compact: initial;
  --acme-_pad-density-1: 0;
}
```

Also:

- A radius that changes in a mode on a whole group, `modes: { density: { compact: { base: 3, card: ref("borders.radius.sm") } } }`: one entry re-seeds the scale and sets a role.
- A mode that you name in the `modes` key to give it a default and a list of values ([Modes](modes.md)).

### Change a radius from a width up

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

Also:

- A radius for a width range, on a part: `when: [{ if: { at: { max: "md" } }, css: { borderRadius: ref("borders.radius.sm") } }]`, or `{ only: "md" }` or `{ min: "md", max: "lg" }` ([Breakpoints](breakpoints.md)).

<!-- level: start personas=1 -->
## Widths, a style and an offset

There are four kinds of value: `width`, `style`, `offset` and `radius` (above). `base` is the plain step of a kind (`--acme-border-width`), and a name beside it is another step. `offset` is the space between an element and its outline, and prints as `--acme-outline-offset`. A `style` is a CSS line style, written as a word and printed as written:

| `style` | The line |
| --- | --- |
| `"solid"` | a continuous line |
| `"dashed"` | a row of dashes |
| `"dotted"` | a row of dots |
| `"double"` | two lines with a gap |
| `"groove"`, `"ridge"` | an engraved and a raised look |
| `"inset"`, `"outset"` | the box looks pressed in, or raised |
| `"none"`, `"hidden"` | no line (`hidden` wins over a neighbour in a table) |

The same ten words are in [Values](../reference/values.md#values-borders-style). A radius, a width and an offset take a number (px, or rem with `unit`) or a CSS length string (`"0.5rem"`, `"calc(…)"`). A width also takes a CSS keyword such as `thin`, `medium` or `thick`; for a radius or an outline offset write a length. A radius and a width start at 0 (a negative one is an error); an outline `offset` may be negative.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: {
    width: { base: 1, thick: 2, heavy: 4 },
    style: "solid",
    offset: { base: 2, lg: 4 },
    radius: { full: 9999, circle: "50%" },
  },
} satisfies RawThemeInput;
```

```html preview caption="three widths, a circle and a full radius"
<div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap; padding:16px; background:#f3f4f6">
  <div style="width:56px; height:36px; background:#fff; border:var(--acme-border-width) var(--acme-border-style) #6d28d9"></div>
  <div style="width:56px; height:36px; background:#fff; border:var(--acme-border-width-thick) var(--acme-border-style) #6d28d9"></div>
  <div style="width:56px; height:36px; background:#fff; border:var(--acme-border-width-heavy) var(--acme-border-style) #6d28d9"></div>
  <div style="width:36px; height:36px; background:#6d28d9; border-radius:var(--acme-radius-circle)"></div>
  <div style="width:72px; height:32px; background:#6d28d9; border-radius:var(--acme-radius-full)"></div>
</div>
```

```css output
:root {
  --acme-border-width: 1px;
  --acme-border-width-thick: 2px;
  --acme-border-width-heavy: 4px;
  --acme-border-style: solid;
  --acme-outline-offset: 2px;
  --acme-outline-offset-lg: 4px;
  --acme-radius-full: 9999px;
  --acme-radius-circle: 50%;
}
```

Also:

- `unit` sits beside `base` and sets the unit a whole kind prints in: `radius: { base: 4, unit: "rem", scale: { sm: 1, md: 2 } }` prints `0.25rem` and `0.5rem` (`rootSize` says what `1rem` is). The scale takes every form it takes elsewhere, a named ratio included ([Values](../reference/values.md#values-typography-fontSize-scale)).
- `live: true` beside `base` and `scale` prints each step as an expression over the base, `calc(var(--acme-border-width) * 2)`, so setting the base in CSS moves every step (see [live](../start/glossary.md#rule-glossary-live)). A scale that must round, such as a z-index, raises the browser floor to Chrome 125 and Firefox 118.
- Every kind here takes what a radius takes: `at` for a width, `when` with a range, and a pair, `style: ["solid", "dashed"]`, for light and dark.
- A `live` scale with a named ratio also prints `--acme-radius-ratio` and `--acme-radius-px`; set either in CSS and every step follows.
- The same with words: `apply: "rounded-md border-thick outline-offset-lg"` ([the words](../reference/values.md#the-apply-words), [Utility words](utilities.md)). A `-t`, `-b`, `-l`, `-r` after `rounded` or `border` names one side. `rounded-none` and `rounded-full` need no token: they print `border-radius: 0` and `border-radius: 9999px`. The word for an outline width, `outline-thick`, prints `outline-style: solid` as well as the width, so the outline shows; a `border-…` width word sets the width only, so set a style beside it.
- A focus ring that turns to the system colour in forced-colours mode: `if: { state: "focusVisible", env: "forced-colors" }` (the state names: [Values](../reference/values.md#values-states-names); the `env` values: [Components](components.md#style-for-the-visitors-setting-or-print), [Values](../reference/values.md#values-colors-mixins-when-if-env)).

<!-- level: team personas=3,4 -->
## Roles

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

<!-- level: team personas=3,4 -->
## Mixins

A mixin bundles border declarations, so a part states them once.

### Share a border between a card and a button

A [mixin](../start/glossary.md#rule-glossary-mixin) under `borders.mixins` is a bundle of declarations. A part pulls it in with `use`, on the part or under one of its [states](states.md), so the card, the button and anything else share one definition (`<article class="acme-card">`, `<button class="acme-button">`). A mixin that sits in a group is reached by its whole path, here `borders.mixins.focus.ring`. The line colour is a pair of a light and a dark value from [Colors](colors.md), so every border follows the theme mode with no line here for it.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: ["#cbd5e1", "#334155"], focus: "#6d28d9" },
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
      css: { borderRadius: ref("borders.radius.card") },
    },
    button: {
      element: "button",
      use: ["borders.mixins.hairline"],
      css: { borderRadius: ref("borders.radius.md") },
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
}

.acme-button {
  border-color: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: var(--acme-border-style);
  border-radius: var(--acme-radius-md);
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

Also:

- A whole border as one value: `mixins: { box: { css: { border: tokens`${ref("borders.width")} ${ref("borders.style")} ${ref("colors.line")}` } } }` (import `ref` and `tokens` from `@refractkit/core`) prints `border: var(--acme-border-width) var(--acme-border-style) var(--acme-color-line)`.
- A thicker line for high contrast: a mixin holds a condition, `panel: { use: ["borders.mixins.hairline"], when: [{ if: { env: "more-contrast" }, css: { borderWidth: ref("borders.width.thick") } }] }`. `env: "more-contrast"` is true when the visitor asks the OS for more contrast, and prints inside `@media (prefers-contrast: more)`; a part that uses the mixin gets the thicker line only then.
- One-sided borders and corner radii in a mixin (`borderBlockEndWidth`, `borderStartStartRadius`).

### Put a mixin on a plain element

`globals.elements` styles an element by its tag, with no class, and takes `use` too. The mixin that frames a card frames every `<button>` on the page:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: ["#cbd5e1", "#334155"] },
  borders: {
    width: { base: 1 },
    style: "solid",
    mixins: {
      hairline: { css: { borderColor: ref("colors.line"), borderWidth: ref("borders.width"), borderStyle: ref("borders.style") } },
    },
  },
  globals: { elements: { button: { use: ["borders.mixins.hairline"] } } },
} satisfies RawThemeInput;
```

```css output
button {
  border-color: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: var(--acme-border-style);
}
```

<!-- level: advanced personas=5,6 -->
## Brands

### Re-seed the scale in a brand

A [brand](brands.md) states a few values on top of the theme. A brand that moves the `base` seed moves every step made from it, so one number gives a square brand and a soft one. A role that points at a step follows its step.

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

Set `data-acme-brand="soft"` on any element to use the brand there.

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes these tokens. A [child theme](child-themes.md) states only the values it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### The key `radii`

```ts theme fails
export default {
  borders: { radii: { md: 8 } },
};
```

```txt
theme.ts: error[shape.unknown-key] borders.radii: unknown key in borders (keys: mixins, width, radius, offset, style); did you mean "radius"?
```

### A line style that is not a style

```ts theme fails
export default {
  borders: { style: "soild" },
};
```

```txt
theme.ts: error[shape.pattern] borders.style: "soild" is not a border style keyword; did you mean "solid"? (allowed: none, hidden, dotted, dashed, solid, double, groove, ridge, inset, outset)
```

## Next steps

- [Colors](colors.md): Give lines a light and a dark colour, so every border follows the mode.
- [States](states.md): Put a focus ring on a part's `focus-visible` state.
- [Brands](brands.md): Re-seed the radius scale for a square or a soft brand.
- [Effects](effects.md): Add the shadows that go with your edges.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=tokens borders` lists every border value with its variable.
- [Glossary](../start/glossary.md): Mixin, role, brand and the other words this page uses.
