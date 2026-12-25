# Layout

Layout is the space of your theme: the steps of spacing between things, gutters, widths, aspect ratios, and the page structures built from them: a container, a column grid, stacks and grids. Each length you write under `layout` prints as a CSS [variable](../start/glossary.md#rule-glossary-token) such as `--acme-spacing-md`, and a structure prints a class such as `acme-container`. You need this page when you write your own theme file. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | spacing steps, gutters, widths and aspect ratios you write yourself |
| [Generated](#generated) | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | a whole spacing scale from one seed, a column grid from a count |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | spacing named for its use, a page container, named stacks and grids |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | a pinned step, units, a density mode, brands with their own rhythm |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You write every length. Nothing is generated.

### Spacing steps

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

Use them in your CSS:

```css
.card {
  padding: var(--acme-spacing-md);
  gap: var(--acme-spacing-sm);
}
```

### Gutters, widths and aspect ratios

A number is px and a string prints as written. An aspect ratio is a string with no unit. The variable names are `--acme-gutter-…`, `--acme-sizes-…` and `--acme-aspect-…`.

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

<!-- level: generated personas=2 -->
## Generated

You give a seed. Refract makes the rest.

### A spacing scale from one seed

Give `spacing` a `base` and a `scale` of factors, and each step is the base times its factor. Change `base` to 5 and every step follows at the next build.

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

### Columns from a count

`columns` makes a grid of that many columns. Markup sets how many columns a column spans, as an attribute.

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

```html
<div class="acme-row">
  <div class="acme-col" data-acme-col-span="4">A third</div>
  <div class="acme-col" data-acme-col-span="8">Two thirds</div>
</div>
```

Spans that change at a width, such as `data-acme-col-span-md`, are on the [Breakpoints](breakpoints.md#column-spans-from-a-width) page. The build also makes an `acme-container` class, a centred full-width box, which the Team level shapes.

<!-- level: team personas=3,4 -->
## Team

The theme says what a length is for, so a new person reads the use, not the step.

### Roles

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

### The page container

`container` makes the `acme-container` class: full width, centred, with an inset at the sides and a widest width. Each child is a variant that changes only what it writes, set by an attribute.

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

```html
<main class="acme-container">
  <article class="acme-container" data-acme-container-variant="prose">A narrower column.</article>
</main>
```

### Stacks and grids

A stack is a flex row or column with a gap; a grid is a CSS grid. Each one you name gets its own class, `acme-stack-<name>` or `acme-grid-<name>`, and the gap is a `ref()` to a step.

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

```html
<div class="acme-stack-column">
  <div class="acme-stack-toolbar">Title and actions</div>
  <div class="acme-grid-cards">Cards</div>
</div>
```

<!-- level: advanced personas=5,6 -->
## Advanced

One theme serves several densities and brands, and you control the generated steps.

### Pin one step

`scale.at` sets one step by hand and the rest stay generated. A pin is a value, not a factor, so a change of `base` does not move it.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: {
      base: 4,
      scale: { curve: "multiples", factors: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8 }, at: { md: 14 } },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing: 4px;
  --acme-spacing-xs: 4px;
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 14px;
  --acme-spacing-lg: 24px;
  --acme-spacing-xl: 32px;
}
```

### Units

A layout length prints in px. A slot with `unit: "rem"` prints rem, divided by `rootSize`, which says what `1rem` is on your page: a page whose `html` is 62.5% has `rootSize: 10`, and 16 prints as `1.6rem`.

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

### A density mode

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

The rule for the compact values. The `--acme-density-…` lines are switches Refract uses and `--acme-_pad-density-1` is padding it adds for the mode; you never write them.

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

Set the mode on any element:

```html
<section data-acme-density="compact">
  <p>Tighter spacing here.</p>
</section>
```

### Brands with their own rhythm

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

Set the brand on any element:

```html
<section data-acme-brand="roomy">
  <div class="acme-stack-column">Looser here.</div>
</section>
```

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes these tokens. A [child theme](child-themes.md) states only the lengths it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- A live scale: `spacing: { base: 4, scale: { … }, live: true }` prints every step as `calc(var(--acme-spacing) * 4)`, so setting `--acme-spacing` in CSS moves every step with no build (see [live](../start/glossary.md#rule-glossary-live)). A live scale may not have a `modes` table on a mode a visitor can flip.
- Steps of your own beside a scale: `touch: 44`, `none: 0` or `pull: -4` are steps the scale does not make.
- A scale for widths: `sizes: { base: 240, scale: { curve: "modular", ratio: "perfect-fifth", steps: ["xs", "sm", "md", "lg", "xl"], anchor: "md" } }`.
- More container forms: `base: "fixed"` steps through the breakpoint widths, `maxWidth: "none"` lifts a cap, and `direction`, `align` and `justify` make a flex bar.
- Columns with a gap: `columns: { size: 12, gap: ref("layout.gutters.md") }`.
- A stack or grid that changes at a width: its `when: [{ if: { at: "md" }, direction: "row" }]` entry (see [Breakpoints](breakpoints.md)).
- A length at a width: put the width on the part that reads it (`at: { md: { css: { paddingBlock: ref("layout.spacing.lg") } } }`). A token's own `at` prints a media block for its variable too: `gutters: { base: 16, at: { md: 24 } }`.
- Fluid steps, `fluid: { to: "xl", base: 5 }` beside `base` and `scale`, are not built in this release: the build warns and skips the key.
