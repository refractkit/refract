# Breakpoints

A [breakpoint](../start/glossary.md#rule-glossary-breakpoint) is a name for a width, such as `md` for 768 px. You declare the names under `breakpoints`; a part, a column or a stack then changes from a width up, written by name, and the build prints the media query. You need this page when something in your theme should look different on a small and a large screen. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | the standard widths, your own widths, a part that changes from a width up |
| [Generated](#generated) | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | a container and column spans that follow the widths you declared |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | a part below a width, a component axis that markup sets per width |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | one width band, widths as length strings, the query unit, the widths in a script |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You name the widths and say what changes at each.

### A part at md

A breakpoint is a minimum width. `breakpoints: true` declares the standard set: `sm` 640, `md` 768, `lg` 1024, `xl` 1280 and `2xl` 1536 (px). A part's `at` map gives it other rules from a width up: this hero pads the `md` step, and the `lg` step from `md` up.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: true, // sm 640, md 768, lg 1024, xl 1280, 2xl 1536
  layout: { spacing: { md: 16, lg: 24 } },
  components: {
    hero: {
      css: { paddingBlock: ref("layout.spacing.md") },
      at: { md: { css: { paddingBlock: ref("layout.spacing.lg") } } },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-hero {
  padding-block: var(--acme-spacing-md);
}

@media (width >= 768px) {
  .acme-hero {
    padding-block: var(--acme-spacing-lg);
  }
}
```

```html
<section class="acme-hero">Padded more from 768px up.</section>
```

A theme that writes no `breakpoints` and names one in `at` gets the same set, and the build says so in a note. Writing `true` makes a reader see it.

### Your own widths

Write a name and a width in px for each. A name is letters, digits, `-` and `_`. Refract orders them by width, not by the order you wrote them, and a name that something else in the theme already uses, such as the state `hover`, is an error.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 600, md: 768, lg: 1024 },
  layout: { spacing: { sm: 8, md: 16, lg: 24 } },
  components: {
    hero: {
      css: { paddingBlock: ref("layout.spacing.sm") },
      at: {
        md: { css: { paddingBlock: ref("layout.spacing.md") } },
        lg: { css: { paddingBlock: ref("layout.spacing.lg") } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-hero {
  padding-block: var(--acme-spacing-sm);
}

@media (width >= 768px) {
  .acme-hero {
    padding-block: var(--acme-spacing-md);
  }
}

@media (width >= 1024px) {
  .acme-hero {
    padding-block: var(--acme-spacing-lg);
  }
}
```

Declaring `breakpoints` replaces the standard set, so a name outside the list is an error.

<!-- level: generated personas=2 -->
## Generated

Things Refract generates read the widths you declared.

### A container that steps with the widths

A container of `base: "fixed"` is as wide as each breakpoint from there up, capped by `maxWidth`, a breakpoint name or a px number.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 576, md: 768, lg: 1024 },
  layout: {
    container: { base: "fixed", maxWidth: "lg" }, // never wider than the lg breakpoint
  },
} satisfies RawThemeInput;
```

```css output
.acme-container {
  box-sizing: border-box;
  inline-size: 100%;
  margin-inline: auto;
}

@media (width >= 576px) {
  .acme-container {
    max-inline-size: 576px;
  }
}

@media (width >= 768px) {
  .acme-container {
    max-inline-size: 768px;
  }
}

@media (width >= 1024px) {
  .acme-container {
    max-inline-size: 1024px;
  }
}
```

### Column spans from a width

A column grid makes a span attribute for each breakpoint. `data-acme-col-span` holds at every width, and `data-acme-col-span-md` from `md` up. An offset of 0 resets a smaller breakpoint's offset.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: { columns: 4 },
} satisfies RawThemeInput;
```

The rules from `md` up, the first two:

```css output
@media (width >= 768px) {
  .acme-col:where([data-acme-col-span-md="1"]) {
    grid-column-end: span 1;
  }

  .acme-col:where([data-acme-col-span-md="2"]) {
    grid-column-end: span 2;
  }
}
```

```html
<div class="acme-row">
  <div class="acme-col" data-acme-col-span="4" data-acme-col-span-md="2">Half from md up</div>
  <div class="acme-col" data-acme-col-span="4" data-acme-col-span-md="2">Half from md up</div>
</div>
```

<!-- level: team personas=3,4 -->
## Team

The theme says what changes at a width, so a new person reads the rule, not the media query.

### Below a width

A name is a minimum, so a rule for small screens is written `{ max }`: below that width. `{ max: "md" }` is below 768 px and `"md"` begins at 768 px, so no width matches both and they never overlap.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  components: {
    banner: {
      css: { display: "grid", gridTemplateColumns: "1fr 1fr" },
      when: [
        // below md: one column, centred
        { if: { at: { max: "md" } }, css: { gridTemplateColumns: "1fr", textAlign: "center" } },
      ],
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-banner {
  display: grid;
  grid-template-columns: 1fr 1fr;
}

@media (width < 768px) {
  .acme-banner {
    grid-template-columns: 1fr;
    text-align: center;
  }
}
```

`at: { md: … }`, as on the Start level, is the short form of `when: [{ if: { at: "md" }, css: … }]`; they are one entry.

### An axis that changes by width

An [axis](../start/glossary.md#rule-glossary-axis) is a component's own variation. Write `$responsive: true` on it and markup can set it per breakpoint, with the attribute and a width suffix.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: { spacing: { md: 16 } },
  components: {
    actions: {
      css: { display: "flex", gap: ref("layout.spacing.md") },
      axes: {
        direction: {
          $responsive: true,
          column: { css: { flexDirection: "column" } },
          row: { css: { flexDirection: "row" } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-actions {
  display: flex;
  gap: var(--acme-spacing-md);
}

.acme-actions:where(:not([data-acme-actions-direction]), [data-acme-actions-direction="column"]) {
  flex-direction: column;
}

.acme-actions:where([data-acme-actions-direction="row"]) {
  flex-direction: row;
}

@media (width >= 768px) {
  .acme-actions:where([data-acme-actions-direction-md="column"]) {
    flex-direction: column;
  }

  .acme-actions:where([data-acme-actions-direction-md="row"]) {
    flex-direction: row;
  }
}
```

```html
<div class="acme-actions" data-acme-actions-direction="column" data-acme-actions-direction-md="row">
  <button>Save</button>
  <button>Cancel</button>
</div>
```

This is a column at every width and a row from `md` up. Without `$responsive` the axis has one attribute.

<!-- level: advanced personas=5,6 -->
## Advanced

You control the edges of each band and how widths are written.

### One band and ranges

`{ only: "sm" }` is `sm` up to the next breakpoint. `{ min: "md", max: "lg" }` is a range from one breakpoint up to but not including another. A narrower range wins over a wider one it sits inside. Two ranges that cross (a name, which is a minimum, against a `max`) and set the same property are an error, and the message names the entry to add.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    banner: {
      css: { paddingBlock: ref("layout.spacing.sm"), gap: ref("layout.spacing.sm") },
      when: [
        { if: { at: { only: "sm" } }, css: { paddingBlock: ref("layout.spacing.md") } },
        { if: { at: { min: "md", max: "lg" } }, css: { gap: ref("layout.spacing.md") } },
      ],
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-banner {
  padding-block: var(--acme-spacing-sm);
  gap: var(--acme-spacing-sm);
}

@media (768px <= width < 1024px) {
  .acme-banner {
    gap: var(--acme-spacing-md);
  }
}

@media (640px <= width < 768px) {
  .acme-banner {
    padding-block: var(--acme-spacing-md);
  }
}
```

### Widths as length strings, and the query unit

A width may be a px number or a length string: `"36rem"` and `"48em"` convert at 16 px per unit, whatever `rootSize` says, because a media query reads the browser's own size. `queryUnit` says what the thresholds print in: `"px"` (the default), `"em"` or `"rem"`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: "36rem", md: "48em", lg: "1024px" }, // 576, 768 and 1024 px
  queryUnit: "em", // print the queries in em
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    hero: {
      css: { paddingBlock: ref("layout.spacing.sm") },
      at: { md: { css: { paddingBlock: ref("layout.spacing.md") } } },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-hero {
  padding-block: var(--acme-spacing-sm);
}

@media (width >= 48em) {
  .acme-hero {
    padding-block: var(--acme-spacing-md);
  }
}
```

### The widths in a script

The manifest lists every breakpoint with its px width and a query string ready for `matchMedia`, so a script reads the widths the theme declared and none is written twice.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 640, md: 768 },
  colors: { ink: "#0e1117" },
} satisfies RawThemeInput;
```

The `breakpoints` entry of `refract/manifest.json` for this theme:

```json
{
  "breakpoints": {
    "sm": { "px": 640, "query": "(width >= 640px)" },
    "md": { "px": 768, "query": "(width >= 768px)" }
  }
}
```

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes your tokens. A [child theme](child-themes.md) states only what it changes. Every variable the build prints is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- A token at a width: `gutters: { base: 16, at: { md: 24 } }` prints a `@media (width >= 768px)` block after the token's default, so `--acme-gutter` is 24px from md up (`when: [{ if: { at: "md" }, value: 24 }]` is the long form). A mode's own value holds at every width; a mode value that changes by width writes its own `at`. Combinations follow the same rule: a token that depends on two modes (or on a brand and a mode) has the value of each combination at each width, so `compact` with `dark` gets the combination's own cell if it writes one, else the single-mode cell, whatever the attributes' elements (both on one element or split across `html` and a `div`).
- Utilities across widths, `utilities: { spacing: { at: ["md", "lg"] } }` (classes such as `md:p-lg`): the `utilities` key is not built in this release, so the build warns and skips it. The `md:` prefix of [`apply`](../start/first-hour.md#widths-the-standard-set-and-md) works today.
- Stacks and grids that change at a width: their `when: [{ if: { at: "md" }, direction: "row" }]` entry takes the same names (see [Layout](layout.md)).
- Media helpers for styled-components (`media.up("md")`) arrive with that adapter; the manifest above works today.
- A width with no name: `at: { "700px": { css: { … } } }` or `when: [{ if: { at: "700px" }, css: { … } }]` also works, for a rule that needs one odd width.
