# Typography
<!-- template: concept -->

The text of your theme, as CSS [variables](../start/glossary.md#rule-glossary-token): font families, sizes, weights, line heights and letter spacing.

Write one base size and a ratio and get a whole scale of sizes, instead of choosing seven by hand. Name a size for its use (`title`, `caption`) and a change of mind moves one line, not every component.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: "system-ui, sans-serif",

    // one base and a ratio make xs to 2xl
    fontSize: { base: 16, scale: "major-third" },
  },
} satisfies RawThemeInput;
```

```txt preview=specimen caption="the font and the scale of sizes"
--acme-font
--acme-text-sm
--acme-text-lg
--acme-text-2xl
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. Read a size in your own CSS by its variable: `font-size: var(--acme-text-lg)`.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `fontFamily`, `fontSize: { sm: 14, base: 16 }` | [a font and sizes you write](#a-font-sizes-and-weights) | Start |
| `fontWeight`, `lineHeight`, `letterSpacing` | [weights, line heights and letter spacing](#a-font-sizes-and-weights) | Start |
| `fontFaces` | [the `@font-face` rules for fonts you host](#fonts-you-host) | Start |
| `fontSize: { base, scale }` | [steps `xs` to `2xl` from one base](#a-scale-from-one-base) | Generated |
| `scale: 1.2` | [a ratio of your own](#a-scale-from-one-base) | Generated |
| a role: `title: ref(...)` | [sizes and fonts named for their use](#roles) | Team |
| `mixins` | [text styles a component pulls in](#text-styles-you-reuse) | Team |
| `scale: { steps, anchor }` | [your own steps and anchor](#control-the-scale) | Advanced |
| `rootSize`, `unit` | [other units](#units) | Advanced |
| `modes: { density }` | [a size that changes by mode](#a-density-mode) | Advanced |
| `brands` | [a brand with its own type](#brands-with-their-own-type) | Advanced |

Each section has a small badge for the level it suits; [Which level is mine?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## A font, sizes and weights

Write a family and the sizes you use. A number is px, and a size prints in `rem`, so 16 px is `1rem` and a visitor's larger browser font still scales it. `base` is the size with no name: it prints as `--acme-text`. A weight is a number or a word (`normal`, `bold`, `lighter` or `bolder`: [Values](../reference/values.md#values-typography-fontWeight)). A line height is a number or `normal` ([Values](../reference/values.md#values-typography-lineHeight)). Letter spacing is a number of `em`. `textTransform` is a CSS word (`none`, `capitalize`, `uppercase`, `lowercase`, `full-width` or `full-size-kana`: [Values](../reference/values.md#values-typography-textTransform)). All print as written. Read them in your CSS: `font-family: var(--acme-font)`, `font-size: var(--acme-text-sm)`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: "system-ui, sans-serif",
    fontSize: { sm: 14, base: 16, lg: 20 },
    fontWeight: { base: 400, bold: 700 },
    lineHeight: { base: 1.5, tight: 1.2 },
    letterSpacing: { tight: -0.02, wide: 0.05 }, // -0.02em, 0.05em
    textTransform: { caps: "uppercase" },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-font: system-ui, sans-serif;
  --acme-text: 1rem;
  --acme-text-sm: 0.875rem;
  --acme-text-lg: 1.25rem;
  --acme-font-weight: 400;
  --acme-font-weight-bold: 700;
  --acme-leading: 1.5;
  --acme-leading-tight: 1.2;
  --acme-tracking-tight: -0.02em;
  --acme-tracking-wide: 0.05em;
  --acme-text-transform-caps: uppercase;
}
```

### Fonts you host

`fontFaces` is keyed by family name and prints the `@font-face` rules for files your app serves. A string is the URL; the weight is 400 and the display is `swap` unless you say more (`display` takes `auto`, `block`, `swap`, `fallback` or `optional`: [Values](../reference/values.md#values-typography-fontFaces-display)). The family token names the family, as it does for any font.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: "Inter, system-ui, sans-serif",
    // the URL is one your app serves: a path from the root, or a full URL
    fontFaces: { Inter: "/fonts/inter-var.woff2" },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-font: Inter, system-ui, sans-serif;
}
```

The faces are not in `theme.css`. The build writes them to `refract/fonts.css`, beside it: one `@font-face` rule with `font-family: "Inter"`, `src: url("/fonts/inter-var.woff2") format("woff2")`, `font-weight: 400` and `font-display: swap`.

To load it, import the file once, beside the theme's CSS: `import "@refract-theme/fonts.css";` (`refract init` adds the line for you once the theme has faces: run it again after you add them). The build copies no font files. A font from a loader (next/font, Fontsource) or a provider (Google Fonts) needs no face here: write `fontFamily: { sans: { var: "--font-inter" } }` to read the variable it sets.

Also:

- Faces in full: `fontFaces: { Inter: { faces: [{ src, weight: "100 900", style: "italic", preload: true }], fallback: { local: "Arial", sizeAdjust: "107%" } } }` writes a variable font, an italic, a preload entry for the manifest and a fallback face that keeps the page from jumping while the font loads.

<!-- level: generated personas=2 -->
## A scale from one base

Give `fontSize` a `base` and a `scale`, and Refract makes the steps `xs` to `2xl` around it. `base` stays the size with no name, and `md` is the same size. The ratio is how much bigger each step is than the one below. Sizes are rounded to whole px. A number works as well as a name: `scale: 1.2` is your own ratio, and every step follows at the next build (`lg` is `1.1875rem`). The eight names ([all `scale` values](../reference/values.md#values-typography-fontSize-scale)):

| `scale` | Ratio | `lg` | `2xl` |
| --- | --- | --- | --- |
| `"minor-second"` | 1.067 | 17px | 19px |
| `"major-second"` | 1.125 | 18px | 23px |
| `"minor-third"` | 1.2 | 19px | 28px |
| `"major-third"` | 1.25 | 20px | 31px |
| `"perfect-fourth"` | 1.333 | 21px | 38px |
| `"augmented-fourth"` | 1.414 | 23px | 45px |
| `"perfect-fifth"` | 1.5 | 24px | 54px |
| `"golden"` | 1.618 | 26px | 68px |

`lg` and `2xl` are the sizes at `base: 16`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    // md is 16px; xs, sm, lg, xl and 2xl follow by the ratio
    fontSize: { base: 16, scale: "major-third" },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-text: 1rem;
  --acme-text-xs: 0.625rem;
  --acme-text-sm: 0.8125rem;
  --acme-text-md: 1rem;
  --acme-text-lg: 1.25rem;
  --acme-text-xl: 1.5625rem;
  --acme-text-2xl: 1.9375rem;
}
```

Also:

- A live scale: `fontSize: { base: 16, scale: "major-third", live: true }` prints every step as an expression over `--acme-text-ratio` and `--acme-text-px`, so setting them in CSS resizes the steps with no build (see [live](../start/glossary.md#rule-glossary-live)). A live scale may not have a `modes` table on a mode a visitor can flip.

> **Not built yet:** fluid sizes, `fluid: { to: "xl", base: 20 }` beside `base` and `scale`, are not built in this release: the build warns and skips the key.

### Control the scale

The full form of `scale` names the steps, says which one equals `base` (`anchor`) and how to round. A size you write beside the scale (`hero`) is a step of its own. The curve and the keys of the full form are in [Values](../reference/values.md#values-typography-fontSize-scale-curve).

The keys: `curve` (`"modular"` or `"multiples"`), `ratio` (a name from the table above, or a number above 1), `steps` (the names, default `xs` to `2xl`), `anchor` (the step that equals `base`, default `md`), `factors` (for `multiples`: `{ sm: 2, md: 4 }` is 2 and 4 times the base), `precision` (decimal places of the px value, 0 to 4) and `at` (pins a step to a value the scale does not move). The rest are in [Values](../reference/values.md#values-typography-fontSize-scale).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontSize: {
      base: 16,
      scale: {
        curve: "modular",
        ratio: 1.2,
        steps: ["2xs", "xs", "sm", "md", "lg", "xl"], // your own step names
        anchor: "md", // the step that equals base
        precision: 0, // round to whole px
      },
      hero: 72, // a step the scale does not make
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-text: 1rem;
  --acme-text-2xs: 0.5625rem;
  --acme-text-xs: 0.6875rem;
  --acme-text-sm: 0.8125rem;
  --acme-text-md: 1rem;
  --acme-text-lg: 1.1875rem;
  --acme-text-xl: 1.4375rem;
  --acme-text-hero: 4.5rem;
}
```

<!-- level: team personas=3,4 -->
## Roles

A role is a name for a use that points at a step or a family. A change of mind then moves one line, not every component.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: {
      base: "Inter, ui-sans-serif, system-ui, sans-serif",
      display: "'Fraunces', Georgia, serif",
      heading: ref("typography.fontFamily.display"),
    },
    fontSize: {
      base: 16,
      scale: "major-third",
      body: ref("typography.fontSize.md"),
      caption: ref("typography.fontSize.xs"),
      title: ref("typography.fontSize.xl"),
    },
    fontWeight: { base: 400, semibold: 600, heading: ref("typography.fontWeight.semibold") },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-font: Inter, ui-sans-serif, system-ui, sans-serif;
  --acme-font-display: 'Fraunces', Georgia, serif;
  --acme-font-heading: var(--acme-font-display);
  --acme-text: 1rem;
  --acme-text-xs: 0.625rem;
  --acme-text-sm: 0.8125rem;
  --acme-text-md: 1rem;
  --acme-text-lg: 1.25rem;
  --acme-text-xl: 1.5625rem;
  --acme-text-2xl: 1.9375rem;
  --acme-text-body: var(--acme-text-md);
  --acme-text-caption: var(--acme-text-xs);
  --acme-text-title: var(--acme-text-xl);
  --acme-font-weight: 400;
  --acme-font-weight-semibold: 600;
  --acme-font-weight-heading: var(--acme-font-weight-semibold);
}
```

To make titles bigger, change `title` to `ref("typography.fontSize.2xl")`; every use of `--acme-text-title` follows.

Also:

- A size at a width: put the width on the part that reads the size (`at: { md: { css: { fontSize: ref("typography.fontSize.xl") } } }`, see [Breakpoints](breakpoints.md)). A token's own `at` prints a media block for its variable too: `display: { base: ref("typography.fontSize.xl"), at: { md: ref("typography.fontSize.2xl") } }`.

<!-- level: team personas=3,4 -->
## Text styles you reuse

A text style, a [mixin](../start/glossary.md#rule-glossary-mixin), is a named bundle of type settings. A [component](../start/glossary.md#rule-glossary-component) pulls it in with `use`, and a style may use another; its own settings win.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: { base: "Inter, system-ui, sans-serif", display: "'Fraunces', Georgia, serif" },
    fontSize: { base: 16, scale: "major-third" },
    mixins: {
      body: { css: { fontFamily: ref("typography.fontFamily"), fontSize: ref("typography.fontSize.md") } },
      heading: { css: { fontFamily: ref("typography.fontFamily.display"), fontSize: ref("typography.fontSize.xl") } },
      lead: { use: ["typography.mixins.body"], css: { fontSize: ref("typography.fontSize.lg") } },
    },
  },
  components: {
    intro: { use: ["typography.mixins.lead"] },
    headline: { use: ["typography.mixins.heading"] },
  },
} satisfies RawThemeInput;
```

The two components print the styles they use:

```css output
.acme-intro {
  font-family: var(--acme-font);
  font-size: var(--acme-text-lg);
}

.acme-headline {
  font-family: var(--acme-font-display);
  font-size: var(--acme-text-xl);
}
```

The markup is `<h1 class="acme-headline">` and `<p class="acme-intro">`. The mixins print nothing of their own; only the components that use them do. `intro` took the family from `body` and the larger size from `lead`.

Also:

- A text style that changes at a width: a mixin takes `when: [{ if: { at: "md" }, css: { … } }]`.

<!-- level: advanced personas=5,6 -->
## Units, modes and brands

Change the unit the sizes print in, re-value them under a mode, or give a brand its own type.

### Units

A number is px. `rootSize` says what `1rem` is on your page, once, at the top: a page whose `html` is 62.5% has `rootSize: 10`, and 16 prints as `1.6rem`. A string prints as written, and a slot's `unit` changes its own unit: `"px"` or `"rem"` for a size (default `rem`), `"em"` or `"px"` for letter spacing (default `em`) ([Values](../reference/values.md#values-typography-fontSize-unit)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  rootSize: 10, // html is 62.5%: 1rem = 10px
  typography: {
    fontSize: {
      base: 16,
      scale: "major-third",
      legal: "0.6875rem", // a string is printed as written
    },
    letterSpacing: { unit: "px", tight: -0.5, wide: 0.6 }, // px, not em
  },
} satisfies RawThemeInput;
```

What `unit` takes: [Values](../reference/values.md#values-typography-letterSpacing-unit).

```css output
:root {
  --acme-text: 1.6rem;
  --acme-text-xs: 1rem;
  --acme-text-sm: 1.3rem;
  --acme-text-md: 1.6rem;
  --acme-text-lg: 2rem;
  --acme-text-xl: 2.5rem;
  --acme-text-2xl: 3.1rem;
  --acme-text-legal: 0.6875rem;
  --acme-tracking-tight: -0.5px;
  --acme-tracking-wide: 0.6px;
}
```

### A density mode

A `modes` table re-values a token under a [mode](../start/glossary.md#rule-glossary-mode) of your own. Under `density: compact` the scale re-derives from base 14, and a ratio written as a name sets only the ratio, so the steps stay. The build notes that it implied the mode `density` with the values `default` and `compact`; declare it in `modes` to change that.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontSize: {
      base: 16,
      scale: "major-third",
      modes: { density: { compact: { base: 14, scale: "minor-third" } } },
    },
    lineHeight: { base: 1.5, modes: { density: { compact: 1.35 } } },
  },
} satisfies RawThemeInput;
```

The rule for the compact values. The `--acme-density-…` lines are [mode switches](../adapters/css/your-css.md#the-mode-switches) and `--acme-_pad-density-1` is [mode padding](../adapters/css/your-css.md#mode-padding) that Refract adds, and you never write it. `xs` is not in the rule because it is 10 px in both densities, and a mode's rule holds only what differs.

```css output
[data-acme-density="compact"] {
  --acme-text: 0.875rem;
  --acme-text-sm: 0.75rem;
  --acme-text-md: 0.875rem;
  --acme-text-lg: 1.0625rem;
  --acme-text-xl: 1.25rem;
  --acme-text-2xl: 1.5rem;
  --acme-leading: 1.35;
  --acme-density-default: var(--_,);
  --acme-density-compact: initial;
  --acme-_pad-density-1: 0;
}
```

Set `data-acme-density="compact"` on any element to use the compact values there.

Also:

- A single size on a mode of its own: `control: { base: ref("typography.fontSize.md"), modes: { size: { sm: ref("typography.fontSize.sm"), lg: ref("typography.fontSize.lg") } } }` (the mode `size` is registered in `modes`, with `default: "md"`).

### Brands with their own type

A brand changes values only. A new ratio makes every step again, and every role that reads a step follows.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: { base: "Inter, ui-sans-serif, system-ui, sans-serif", heading: ref("typography.fontFamily") },
    fontSize: { base: 16, scale: "major-third", title: ref("typography.fontSize.xl") },
  },
  brands: {
    // a serif editorial brand on a wider scale: only the ratio changes, the steps stay
    editorial: {
      typography: {
        fontFamily: { heading: "'Fraunces', Georgia, serif" },
        fontSize: { scale: { ratio: "perfect-fourth" } },
      },
    },
  },
} satisfies RawThemeInput;
```

The rule for the brand:

```css output
[data-acme-brand="editorial"] {
  --acme-font-heading: 'Fraunces', Georgia, serif;
  --acme-text-xs: 0.5625rem;
  --acme-text-sm: 0.75rem;
  --acme-text-md: 1rem;
  --acme-text-lg: 1.3125rem;
  --acme-text-xl: 1.75rem;
  --acme-text-2xl: 2.375rem;
  --acme-text-title: var(--acme-text-xl);
}
```

Set `data-acme-brand="editorial"` on any element to use the brand there.

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes these tokens. A [child theme](child-themes.md) states only the type it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A ratio that is not a name

```ts theme fails
export default {
  typography: { fontSize: { base: 16, scale: "major-thrid" } },
};
```

```txt
theme.ts: error[shape.wrong-form] typography.fontSize.scale: "major-thrid" is not a named ratio; did you mean "major-third"?
```

### A role that names a size the scale does not make

```ts theme fails
import { ref } from "@refractkit/core";

export default {
  typography: {
    fontSize: { base: 16, scale: "major-third", title: ref("typography.fontSize.3xl") },
  },
};
```

```txt
theme.ts: error[ref.unknown-token] typography.fontSize.title.ref: unknown token "typography.fontSize.3xl"; did you mean one of "typography.fontSize.xl", "typography.fontSize.2xl"?
```

## Next steps

- [Colors](colors.md): One seed colour for a whole palette, and light and dark values.
- [Layout](layout.md): Spacing, widths and a container from one base, on the same scale idea.
- [Components](components.md): Use your sizes and text styles in a button, a card or a heading.
- [Modes](modes.md): Change a size by density or by any mode of your own.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=tokens typography` lists every type value with its variable.
- [Config › CSS](../reference/config.md#css): Which variables a build keeps and how to keep chosen ones.
- [DTCG import and export](../adapters/dtcg/export.md): Read and write these tokens from a design tool.
- [Glossary](../start/glossary.md): Scale, mixin, mode and the other words this page uses.
