# Layout
<!-- template: concept -->

The space of your theme, as CSS [variables](../start/glossary.md#rule-glossary-token): spacing steps, gutters, widths and aspect ratios, and the container, columns, stacks and grids built from them.

Write one seed and a list of factors and get a whole spacing scale, or one number and get a twelve-column grid, instead of writing every length and grid rule by hand.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    // one seed: each step is the seed times its factor
    spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6 } },
  },
} satisfies RawThemeInput;
```

```txt preview=bars caption="four spacing steps from one seed"
--acme-spacing-*
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. Read a step in your own CSS by its variable: `padding: var(--acme-spacing-md)`.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `spacing: { sm: 8, md: 16 }` | [spacing steps you write](#write-spacing-steps) | Start |
| `gutters`, `sizes`, `aspectRatio` | [gutters, widths and aspect ratios](#gutters-widths-and-aspect-ratios) | Start |
| `spacing: { base, scale }` | [a spacing scale from one seed](#generate-a-scale-from-one-seed) | Generated |
| `columns: 12` | [a column grid from a count](#columns-from-a-count) | Generated |
| a role: `control-x: ref(...)` | [spacing named for its use](#roles) | Team |
| `container` | [a page container](#the-page-container) | Team |
| `stacks`, `grids` | [named stacks and grids](#build-stacks-and-grids) | Team |
| `mixins` | [padding and a stack a part pulls in](#share-padding-and-a-stack-between-parts) | Team |
| `spacing: { scale: { at } }` | [a pinned step](#pin-one-step) | Advanced |
| `unit`, `rootSize` | [other units](#units) | Advanced |
| `modes: { density }` | [a density mode](#add-a-density-mode) | Advanced |
| `brands` | [a brand with its own rhythm](#give-brands-their-own-rhythm) | Advanced |

**Also works here:**

- Functions ([Functions](../reference/functions.md)): [`multiply`](../reference/functions.md#multiply) and [`round`](../reference/functions.md#round) on a step, a gutter or a width; [`add`](../reference/functions.md#add) takes a length (`"2px"`) there. An aspect ratio that is a number takes `multiply`, `round`, `pow` and `add` with a plain number, never a ratio string such as `"16 / 9"`; `pow` works on nothing else here ([a length worked out from another](#work-out-a-length-from-another)).
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): a light and dark pair (`[16, 24]`), `{ var, fallback }`, ``tokens`calc(…)` `` and `{ literal }` on a step, a gutter or a width; on an aspect ratio a pair and `{ var }` only.
- Modes and widths: a [`modes` table](#add-a-density-mode) and an [`at` entry](breakpoints.md#change-a-token-at-a-width) on any token here.
- [Mixins](#share-padding-and-a-stack-between-parts), and the typed helpers of the structures ([`structures/layout`](#use-the-structures-from-code)).
- Notes: `$description` on a token, on `layout`, on `columns`, on a stack, a grid and the container ([Add a note to a token](anatomy.md#add-a-note-to-a-token)).

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## Spacing

Write the steps by hand, or generate the whole scale from one seed.

### Write spacing steps

Write the steps you use under `spacing`. A number is px, and a layout length prints in px.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: { xs: 4, sm: 8, md: 16 },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing-xs: 4px;
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 16px;
}
```

Also:

- A length at a width: put the width on the part that reads it (`at: { md: { css: { paddingBlock: ref("layout.spacing.lg") } } }`). A token's own `at` prints a media block for its variable too: `gutters: { base: 16, at: { md: 24 } }`.

### Generate a scale from one seed

Give `spacing` a `base` and a `scale` of factors, and each step is the base times its factor. Change `base` to 5 and every step follows at the next build. A named ratio grows the steps by a ratio instead, as on [Typography](typography.md#a-scale-from-one-base): `scale` takes a map of factors, a number above 1, or `"minor-second"`, `"major-second"`, `"minor-third"`, `"major-third"`, `"perfect-fourth"`, `"augmented-fourth"`, `"perfect-fifth"` or `"golden"` ([Values](../reference/values.md#values-layout-spacing-scale)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    // the seed is 4px; md is 4 x 4 = 16px
    spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8, "2xl": 12 } },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing: 4px;
  --acme-spacing-xs: 4px;
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 16px;
  --acme-spacing-lg: 24px;
  --acme-spacing-xl: 32px;
  --acme-spacing-2xl: 48px;
}
```

Also:

- A live scale: `spacing: { base: 4, scale: { … }, live: true }` prints every step as `calc(var(--acme-spacing) * 4)`, so setting `--acme-spacing` in CSS moves every step with no build (see [live](../start/glossary.md#rule-glossary-live)). A live scale may not have a `modes` table on a mode a visitor can flip.
- Steps of your own beside a scale: `touch: 44`, `none: 0` or `pull: -4` are steps the scale does not make. No step is named `ratio` or `px`, nor `curve`, `factors`, `steps`, `anchor`, `precision`, `fluid` or `at` ([the reserved words](anatomy.md#avoid-the-reserved-words)).
- A seed from another token: `base` may be a reference, `spacing: { base: ref("layout.sizes.seed"), scale: { sm: 1, md: 2 } }` prints `--acme-spacing: var(--acme-sizes-seed)`. It must be a number or a length: a text such as `"clamp(1rem, 2vw, 2rem)"` cannot grow a scale (`build.generator-invalid`: a scale grows from a number).
- A [mode](#add-a-density-mode) changes a step's value, or the seed or the factors, but never adds a step the scale does not have (`build.token-mode-adds`).

### Spacing that grows with the window

`fluid` beside `base` and `scale` gives the seed of a large window, and every step grows between the two widths. A gap may run between two steps, as `section` does here.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 320, md: 768, xl: 1280 },
  layout: {
    spacing: {
      base: 4, // the seed up to 320px
      scale: { sm: 2, md: 4, xl: 8 },
      fluid: { from: "sm", to: "xl", base: 5 }, // the seed from 1280px
      section: { ref: "layout.spacing.md", fluid: { from: "sm", to: "xl", value: ref("layout.spacing.xl") } },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing: 4px;
  --acme-spacing-sm: clamp(8px, 7.3333px + 0.2083vw, 10px);
  --acme-spacing-md: clamp(16px, 14.6667px + 0.4167vw, 20px);
  --acme-spacing-xl: clamp(32px, 29.3333px + 0.8333vw, 40px);
  --acme-spacing-section: clamp(16px, 8px + 2.5vw, 40px);
}
```

It works on `gutters`, `sizes` and the `borders` lengths too. The keys, the container form and what a mode or a brand may change are in [Sizes that grow with the window](typography.md#sizes-that-grow-with-the-window). A scale of factors has no `ratio` at its large end: both ends share the factors.

### Pin one step

The long form of `scale` is `{ curve: "multiples", factors: { … } }` ([`curve`](../reference/values.md#values-typography-fontSize-scale-curve)), and `at` lives in it: `at` sets one step by hand and the rest stay generated. A pin is a value, not a factor, so a change of `base` does not move it.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: {
      base: 4,
      scale: { curve: "multiples", factors: { sm: 2, md: 4, lg: 6 }, at: { md: 14 } }, // md is pinned at 14px
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing: 4px;
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 14px;
  --acme-spacing-lg: 24px;
}
```

<!-- level: start personas=1 -->
## Gutters, widths and aspect ratios

A number is px. A px string follows the slot's unit like a number (a rem slot prints `"24px"` as `1.5rem`), and a string in any other unit, or a function, prints as written. An aspect ratio is a number above 0 (`1.5`) or a string of two numbers above 0 around a slash (`"16 / 9"`), never a unit and not a keyword such as `auto`. A width cannot be below 0 (`shape.out-of-range`), and 0 or less is refused for an aspect ratio; a spacing step and a gutter can (`pull: -4` under [Generate a scale](#generate-a-scale-from-one-seed)). The variable names are `--acme-gutter-…`, `--acme-sizes-…` and `--acme-aspect-…`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    gutters: { sm: 12, md: 16, lg: 24 },
    sizes: { full: "100%", page: "min(100%, 72rem)", prose: 680 },
    aspectRatio: { video: "16 / 9" },
  },
} satisfies RawThemeInput;
```

```txt preview=bars caption="the three gutters"
--acme-gutter-*
```

```css output
:root {
  --acme-gutter-sm: 12px;
  --acme-gutter-md: 16px;
  --acme-gutter-lg: 24px;
  --acme-sizes-full: 100%;
  --acme-sizes-page: min(100%, 72rem);
  --acme-sizes-prose: 680px;
  --acme-aspect-video: 16 / 9;
}
```

Also:

- A scale for widths: `sizes: { base: 240, scale: { curve: "modular", ratio: "perfect-fifth", steps: ["xs", "sm", "md", "lg", "xl"], anchor: "md" } }`.
- A live scale over a ratio (`live: true`, with `curve: "modular"`) prints the base, `--acme-sizes-ratio` and `--acme-sizes-px`, and each step as `round()` and `pow()` over them, so setting the two in CSS resizes every step with no build. It raises the browser floor the build reports to Chrome 125 and Firefox 118, and it takes no `modes` table on a mode a visitor can flip (`value.live-table`).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    sizes: {
      base: 240,
      scale: { curve: "modular", ratio: "perfect-fifth", steps: ["sm", "md", "lg"], anchor: "md" },
      live: true,
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-sizes: 240px;
  --acme-sizes-ratio: 1.5;
  --acme-sizes-px: 240;
  --acme-sizes-sm: calc(round(calc(var(--acme-sizes-px) * pow(var(--acme-sizes-ratio), -1)), 1) * 1px);
  --acme-sizes-md: calc(round(calc(var(--acme-sizes-px) * pow(var(--acme-sizes-ratio), 0)), 1) * 1px);
  --acme-sizes-lg: calc(round(calc(var(--acme-sizes-px) * pow(var(--acme-sizes-ratio), 1)), 1) * 1px);
}
```

<!-- level: generated personas=2 -->
## Columns from a count

`columns` makes a grid of that many columns. Markup sets how many columns a column spans, as an attribute: `<div class="acme-row"><div class="acme-col" data-acme-col-span="4">`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: true, // the standard widths: sm 640, md 768, lg 1024, xl 1280, 2xl 1536
  layout: {
    columns: 12, // spans 1 to 12 and offsets 0 to 11
  },
} satisfies RawThemeInput;
```

The first rules of the grid:

```css output
.acme-row {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
}

.acme-col {
  grid-column-end: span 12;
}

.acme-col:where([data-acme-col-span="1"]) {
  grid-column-end: span 1;
}
```

An offset moves a column's start the same way: `<div class="acme-col" data-acme-col-span="4" data-acme-col-offset="2">` starts it at the third column (offsets are 0 to 11, and 0 is the start). Spans and offsets that change at a width, such as `data-acme-col-span-md` and `data-acme-col-offset-md`, are on the [Breakpoints](breakpoints.md#column-spans-from-a-width) page. The build also makes an `acme-container` class, a centred full-width box, which the Team level shapes.

Also:

- Columns with a gap: `columns: { size: 12, gap: ref("layout.gutters.md") }`, or a gap for each direction, `gap: { x: 16, y: 8 }`, which prints `column-gap` and `row-gap` on `acme-row`.

<!-- level: team personas=3,4 -->
## Roles

A role names a use and points at a step, so a change of mind moves one line. A gutter may read a spacing step too, to keep the two on one scale.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: {
      base: 4,
      scale: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8, "2xl": 12 },
      // a role is a child of the same token
      "control-x": ref("layout.spacing.md"),
      "control-y": ref("layout.spacing.sm"),
      "stack-gap": ref("layout.spacing.lg"),
      section: ref("layout.spacing.2xl"),
    },
    gutters: { sm: 12, md: ref("layout.spacing.md"), lg: 24 },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing: 4px;
  --acme-spacing-xs: 4px;
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 16px;
  --acme-spacing-lg: 24px;
  --acme-spacing-xl: 32px;
  --acme-spacing-2xl: 48px;
  --acme-spacing-control-x: var(--acme-spacing-md);
  --acme-spacing-control-y: var(--acme-spacing-sm);
  --acme-spacing-stack-gap: var(--acme-spacing-lg);
  --acme-spacing-section: var(--acme-spacing-2xl);
  --acme-gutter-sm: 12px;
  --acme-gutter-md: var(--acme-spacing-md);
  --acme-gutter-lg: 24px;
}
```

To give controls more room, change `control-x` to `ref("layout.spacing.lg")`; every use of `--acme-spacing-control-x` follows.

### Work out a length from another

A step, a gutter or a width may be worked out from another token, so a change to the source follows. `multiply(source, factor)` and `add(source, length)` print a `calc()` over the source's variable; `add` takes a length, so write `"2px"`, not `2`. `round` works here too, and `pow` only on a numeric aspect ratio (all in [Functions](../reference/functions.md)).

```ts theme
import { add, multiply } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: {
      base: 4,
      scale: { sm: 2, md: 4, lg: 6 },
      gap: multiply("layout.spacing.md", 1.5), // 1.5 times md
      nudge: add("layout.spacing.sm", "2px"), // 2px more than sm
    },
    gutters: { base: 16, wide: multiply("layout.gutters", 2) },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing: 4px;
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 16px;
  --acme-spacing-lg: 24px;
  --acme-spacing-gap: calc(var(--acme-spacing-md) * 1.5);
  --acme-spacing-nudge: calc(var(--acme-spacing-sm) + 2px);
  --acme-gutter: 16px;
  --acme-gutter-wide: calc(var(--acme-gutter) * 2);
}
```

<!-- level: team personas=3,4 -->
## The page container

`container` makes the `acme-container` class: full width, centred, with an inset at the sides and a widest width. Each child is a variant that changes only what it writes, set by an attribute: `<article class="acme-container" data-acme-container-variant="prose">`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    gutters: { lg: 24 },
    sizes: { page: 1152, prose: 720 },
    container: {
      base: "fluid", // full width up to maxWidth
      inset: ref("layout.gutters.lg"),
      maxWidth: ref("layout.sizes.page"),
      prose: { maxWidth: ref("layout.sizes.prose") },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-gutter-lg: 24px;
  --acme-sizes-page: 1152px;
  --acme-sizes-prose: 720px;
}

.acme-container {
  box-sizing: border-box;
  inline-size: 100%;
  margin-inline: auto;
  padding-inline: var(--acme-gutter-lg);
  max-inline-size: var(--acme-sizes-page);
}

.acme-container:where([data-acme-container-variant="prose"]) {
  max-inline-size: var(--acme-sizes-prose);
}
```

Also:

- More container forms: `base` is `"fixed"` (steps through the breakpoint widths) or `"fluid"` (full width up to `maxWidth`) ([Values](../reference/values.md#values-layout-container-base)), `maxWidth: "none"` lifts a cap, and `direction` (`"row"` or `"column"`), `align` and `justify` make a flex bar.
- <a id="rule-container-max-width"></a>A fluid container's `maxWidth` is a token, any length, `none` or a breakpoint name; any other word is an error that names the declared breakpoints (`build.structure-max-width`). A `fixed` container's is a breakpoint name or a px number (`maxWidth: "xl"`, `1200`), never a token: `maxWidth: ref("layout.sizes.page")` on a fixed container is an error (`build.structure-max-width`). A name that is both a breakpoint and a `sizes` step is refused for the same reason.
- A container that changes at a width: `when: [{ if: { at: "md" }, inset: 32 }]` prints a media rule that sets the inset from `md` up. A `when` entry takes `inset`, `maxWidth` (fluid only: it cannot change a fixed container's) and the flex keys `direction`, `align` and `justify`, and its `if` takes a breakpoint, or `{ max }`, `{ only }` or `{ min, max }`. A literal width (`"700px"`) is refused there (`name.invalid`: declare it as a breakpoint first).
- A variant's keys are `base`, `inset`, `maxWidth`, `direction`, `align` and `justify`, and it holds only what it writes: the rest comes from the container. A `"fluid"` variant of a `"fixed"` container with no `maxWidth` of its own lifts the cap (`max-inline-size: none`), and a variant with a `maxWidth` of its own sets that.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: {
    gutters: { sm: 12, lg: 24 },
    container: {
      base: "fixed",
      maxWidth: "md",
      inset: ref("layout.gutters.sm"),
      full: { base: "fluid" }, // lifts the cap
      bar: { direction: "row", align: "center", inset: ref("layout.gutters.lg") },
      when: [{ if: { at: "md" }, inset: ref("layout.gutters.lg") }], // the inset grows from md up
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-container {
  box-sizing: border-box;
  inline-size: 100%;
  margin-inline: auto;
  padding-inline: var(--acme-gutter-sm);
}

@media (width >= 768px) {
  .acme-container {
    max-inline-size: 768px;
    padding-inline: var(--acme-gutter-lg);
  }
}

.acme-container:where([data-acme-container-variant="full"]) {
  max-inline-size: none;
}

.acme-container:where([data-acme-container-variant="bar"]) {
  padding-inline: var(--acme-gutter-lg);
  display: flex;
  flex-direction: row;
  align-items: center;
}
```

<!-- level: team personas=3,4 -->
## Build stacks and grids

A stack is a flex row or column with a gap; a grid is a CSS grid. Each one you name gets its own class, `acme-stack-<name>` or `acme-grid-<name>`, and the gap is a `ref()` to a step. Use them as `<div class="acme-stack-column">`. A stack's `direction` is `"row"` (side by side) or `"column"` (one under the other, the default) ([Values](../reference/values.md#values-layout-stacks-direction)).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: { sm: 8, md: 16 },
    stacks: {
      column: { direction: "column", gap: ref("layout.spacing.md") },
      toolbar: { direction: "row", gap: ref("layout.spacing.sm"), align: "center", justify: "space-between" },
    },
    grids: {
      cards: { templateColumns: "repeat(auto-fill, minmax(16rem, 1fr))", gap: ref("layout.spacing.md") },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 16px;
}

.acme-grid-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: var(--acme-spacing-md);
}

.acme-stack-column {
  display: flex;
  flex-direction: column;
  gap: var(--acme-spacing-md);
}

.acme-stack-toolbar {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: var(--acme-spacing-sm);
}
```

The keys of a stack and a grid, and the property each prints:

| Stack key | Prints |
| --- | --- |
| `direction` | `flex-direction` (`"row"`, `"column"`; the default is a column) |
| `gap` | `gap`, a `ref()` or a length |
| `align`, `justify` | `align-items`, `justify-content` |
| `wrap` | `flex-wrap` (a CSS word: `"wrap"`, `"nowrap"`, `"wrap-reverse"`) |
| `inline` | `true` makes it `display: inline-flex` |

| Grid key | Prints |
| --- | --- |
| `templateColumns`, `templateRows` | `grid-template-columns`, `grid-template-rows` |
| `autoColumns`, `autoRows` | `grid-auto-columns`, `grid-auto-rows` |
| `gap` | `gap` |
| `justifyItems`, `alignItems` | `justify-items`, `align-items` |
| `justifyContent`, `alignContent` | `justify-content`, `align-content` |

A `gap` is a `ref()` to a step, a number (px) or a length string.

Also:

- A stack or grid that changes at a width: its `when: [{ if: { at: "md" }, direction: "row" }]` entry (see [Breakpoints](breakpoints.md)). An entry may set any key of the stack or grid (a stack's `inline` too), and its `if` takes a breakpoint, `{ max }`, `{ only }` or `{ min, max }`; a literal width (`"700px"`) is refused (`name.invalid`).
- The names the structures print are taken (a part whose class is one, such as the part `sm` of a component `stack`, is the warning `name.class-twice`): a [component](components.md) named `row`, `col`, `container`, `stack-<name>` or `grid-<name>`, for a structure the theme has, would print the same class, and the build stops: `error[name.clash] components.row: the component row prints the class of the structure layout.columns; rename the component`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  layout: {
    spacing: { sm: 8, md: 16 },
    stacks: {
      bar: {
        direction: "column",
        gap: ref("layout.spacing.sm"),
        when: [
          { if: { at: { only: "sm" } }, gap: ref("layout.spacing.md"), wrap: "wrap" },
          { if: { at: { min: "md", max: "lg" } }, direction: "row", inline: true },
        ],
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-stack-bar {
  display: flex;
  flex-direction: column;
  gap: var(--acme-spacing-sm);
}

@media (640px <= width < 768px) {
  .acme-stack-bar {
    flex-wrap: wrap;
    gap: var(--acme-spacing-md);
  }
}

@media (768px <= width < 1024px) {
  .acme-stack-bar {
    display: inline-flex;
    flex-direction: row;
  }
}
```

### Use the structures from code

The build writes a typed helper for the structures, `refract/structures/layout.js` with its `.d.ts`, which returns the class and the attributes of a structure so markup does not spell them: `layout.columns.row()`, `layout.columns.col({ span: { base: 6, md: 4 } })`, `layout.stacks.bar()`, `layout.grids.cards()` and `layout.container({ variant: "prose" })`. The span, the offset and a variant are checked by your editor. (`@refract-theme` is the alias of the `refract/` folder the build writes, which [Getting started](../start/getting-started.md) sets up; without the alias, import it by its relative path.) [Helpers](../adapters/css/helpers.md#rule-helper-structure) says how to spread the result into markup.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: true,
  layout: {
    spacing: { sm: 8 },
    columns: 12,
    stacks: { bar: { direction: "row", gap: ref("layout.spacing.sm") } },
    container: { base: "fluid", wide: { maxWidth: 1600 } },
  },
} satisfies RawThemeInput;
```

```ts
import layout from "@refract-theme/structures/layout";

export const col = layout.columns.col({ span: { base: 12, md: 6 } }); // { className: "acme-col", "data-acme-col-span": "12", … }
export const bar = layout.stacks.bar(); // { className: "acme-stack-bar" }
export const wide = layout.container({ variant: "wide" }); // { className: "acme-container", "data-acme-container-variant": "wide" }
```

<!-- level: team personas=3,4 -->
## Mixins

A mixin bundles spacing declarations, so a part states them once.

### Share padding and a stack between parts

A [mixin](../start/glossary.md#rule-glossary-mixin) under `layout.mixins` is a bundle of declarations. A part pulls it in with `use`, so a card and a panel share one padding, and anything that stacks its children shares one gap (`<article class="acme-card">`, `<section class="acme-panel">`). The mixin reads spacing steps by `ref()`, so a change to a step, or to the mixin, reaches every part that uses it.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: { sm: 8, md: 16, lg: 24 },
    mixins: {
      padded: { css: { paddingBlock: ref("layout.spacing.md"), paddingInline: ref("layout.spacing.lg") } },
      stack: { css: { display: "flex", flexDirection: "column", gap: ref("layout.spacing.sm") } },
    },
  },
  components: {
    card: { use: ["layout.mixins.padded", "layout.mixins.stack"] },
    panel: { use: ["layout.mixins.padded"] },
  },
} satisfies RawThemeInput;
```

The mixin's declarations print in each part that uses it:

```css output
.acme-card {
  padding-block: var(--acme-spacing-md);
  padding-inline: var(--acme-spacing-lg);
  display: flex;
  flex-direction: column;
  gap: var(--acme-spacing-sm);
}

.acme-panel {
  padding-block: var(--acme-spacing-md);
  padding-inline: var(--acme-spacing-lg);
}
```

The mixins print nothing of their own; only the parts that use them do.

<!-- level: advanced personas=5,6 -->
## Units, modes and brands

Change the unit the lengths print in, re-value them under a mode, or give a brand its own rhythm.

### Units

A layout length prints in px. A slot's `unit` is `"px"` or `"rem"` ([Values](../reference/values.md#values-typography-fontSize-unit)); a slot with `unit: "rem"` prints rem, divided by `rootSize`, which says what `1rem` is on your page: a page whose `html` is 62.5% has `rootSize: 10`, and 16 prints as `1.6rem`. A slot with no unit stays px. A string in px follows the slot's unit like a number: in this rem slot `"24px"` prints `2.4rem`, while `"1rem"`, `"50%"` and `calc()` print as written.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  rootSize: 10, // html is 62.5%: 1rem = 10px
  layout: {
    spacing: { unit: "rem", base: 4, scale: { sm: 2, md: 4, lg: 6 } },
    gutters: { sm: 12, md: 16 }, // no unit: px
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing: 0.4rem;
  --acme-spacing-sm: 0.8rem;
  --acme-spacing-md: 1.6rem;
  --acme-spacing-lg: 2.4rem;
  --acme-gutter-sm: 12px;
  --acme-gutter-md: 16px;
}
```

### Add a density mode

A `modes` table re-values a token under a [mode](../start/glossary.md#rule-glossary-mode) of your own. Under `density: compact` the whole scale re-bases from 3, because the entry sets the seed only and the factors stay. The build notes that it implied the mode `density` with the values `default` and `compact`; declare it in `modes` to change that.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: {
      base: 4,
      scale: { sm: 2, md: 4, lg: 6 },
      modes: { density: { compact: { base: 3 } } },
    },
  },
} satisfies RawThemeInput;
```

The rule for the compact values. The `--acme-density-…` lines are [mode switches](../adapters/css/your-css.md#the-mode-switches) and `--acme-_pad-density-1` is [mode padding](../adapters/css/your-css.md#mode-padding) that Refract adds, and you never write it.

```css output
[data-acme-density="compact"] {
  --acme-spacing: 3px;
  --acme-spacing-sm: 6px;
  --acme-spacing-md: 12px;
  --acme-spacing-lg: 18px;
  --acme-density-default: var(--_,);
  --acme-density-compact: initial;
  --acme-_pad-density-1: 0;
}
```

Set `data-acme-density="compact"` on any element to use the compact values there. Under a mode or a brand a factor scale takes new factors (`scale: { md: 3 }`) or a new `base`, never a ratio, and never a new step.

A length you write by hand takes a `modes` table too, on the length itself: write it as an object with `base`, and give a mode value a number, a reference, or an object with its own `base` and its own width (`at`). Two modes on one length nest as on [Modes](modes.md#combine-two-modes).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: {
    spacing: { sm: { base: 8, modes: { density: { compact: 6 } } } },
    // under compact: 16px, and 20px from md up
    gutters: { page: { base: 24, modes: { density: { compact: { base: 16, at: { md: 20 } } } } } },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-density="compact"] {
  --acme-spacing-sm: 6px;
  --acme-gutter-page: 16px;
  --acme-density-default: var(--_,);
  --acme-density-compact: initial;
  --acme-_pad-density-1: 0;
}

@media (width >= 768px) {
  [data-acme-density="compact"] {
    --acme-gutter-page: 20px;
  }
}
```

### Give brands their own rhythm

A brand changes values only. A new seed makes every step again, and every role and structure that reads a step follows.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 }, "stack-gap": ref("layout.spacing.lg") },
    stacks: { column: { direction: "column", gap: ref("layout.spacing.stack-gap") } },
  },
  brands: {
    // a looser rhythm: seed 5 makes sm 10, md 20, lg 30
    roomy: { layout: { spacing: { base: 5 } } },
  },
} satisfies RawThemeInput;
```

The rule for the brand:

```css output
[data-acme-brand="roomy"] {
  --acme-spacing: 5px;
  --acme-spacing-sm: 10px;
  --acme-spacing-md: 20px;
  --acme-spacing-lg: 30px;
  --acme-spacing-stack-gap: var(--acme-spacing-lg);
}
```

Set `data-acme-brand="roomy"` on any element to use the brand there.

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes these tokens. A [child theme](child-themes.md) states only the lengths it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A step that is not a length

```ts theme fails
export default {
  layout: { spacing: { md: "wide" } },
};
```

```txt
theme.ts: error[shape.pattern] layout.spacing.md: "wide" is not a length; write a number with a unit (px rem em % vw vh vi …), 0, a function (calc(), clamp(), min(), max(), var(), env(), any name(…)), a keyword (inherit, initial, unset, revert, …) or write { literal: "wide" } to print it as written
```

### A column count that is not a number

```ts theme fails
export default {
  layout: { columns: "twelve" },
};
```

```txt
theme.ts: error[shape.no-branch] layout.columns: expected a column count (12) or { size, gap? }, got "twelve"; write a column count (12) or { size, gap? }
```

### A fixed container that reads a token

```ts theme fails
import { ref } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: { sizes: { page: 900 }, container: { base: "fixed", maxWidth: ref("layout.sizes.page") } },
};
```

```txt
theme.ts: error[build.structure-max-width] layout.container.maxWidth: a fixed container's maxWidth is a breakpoint name or a px width (900, "900px"), not a token; write a breakpoint name or a px width, or make the container "fluid" (it takes a token or any length)
```

### A ratio over a scale of factors

```ts theme fails
export default {
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, modes: { density: { compact: { scale: "minor-third" } } } } },
};
```

```txt
theme.ts: error[merge.ratio-over-factors] layout.spacing.modes.density.compact.scale: a ratio is written over a scale of factors, and a factor map has no ratio: the steps would be dropped; write the full form, scale: { curve: "modular", ratio: …, steps: […] } to change the curve, or { factors: {…} } to change the factors
```

## Next steps

- [Breakpoints](breakpoints.md): Change a span, a stack or a step at a width.
- [Containers](containers.md): Let a part read the size of its own box.
- [Components](components.md): Use your spacing in a button, a card or a page.
- [Modes](modes.md): Tighten every step with a density mode of your own.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=tokens layout` lists every length with its value and its variable.
- [Glossary](../start/glossary.md): Mode, brand, prefix and the other words this page uses.
