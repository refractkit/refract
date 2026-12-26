# Utilities

Utility classes are small classes that do one thing, such as `p-md` for padding or `bg-brand-600` for a background, each named by a token. **The `utilities` key is not built in this release.** A theme that has it still builds, with a warning, and prints no utility classes. This page says what to use today: the same utility words, written on a part with `apply`, which are built.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | utility words on a part, and the words that need no token |
| Generated | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | none: a word reads a token, and makes none |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | a word under a state or a width, and in dark |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | words beside `css` and inside a choice of a part |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

## Not built in this release

This is the form that is not built. It is accepted, so a theme written for the next release keeps building. The build skips it, warns with `build.not-yet`, and prints your tokens and parts as usual, with no utility class in the output.

```ts theme expect=build.not-yet
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },
  utilities: { spacing: true, colors: { states: ["hover"] } },
} satisfies RawThemeInput;
```

The key is for markup that wants a class per token, such as `p-md` in a template, in place of a part's own class. What builds today instead:

- The tokens are CSS variables, so your own CSS can use them: `padding: var(--acme-spacing-md)`.
- A part's class carries its whole look, and its choices are attributes ([Components](components.md)).
- `apply` writes a part's look as utility words, and prints the same rules as `css` would. It is the rest of this page.

<!-- level: start personas=1 -->
## Start

You write the words. A word is a property and a token: a name from your theme.

### Utility words on a part

`apply` is a string of utility words, separated by spaces. The build reads each word against your tokens at build time and prints the rule that `css` would have: `px-md` is `padding-inline` with the `md` step of `layout.spacing`, `rounded-md` is the `md` radius, `bg-brand-600` is a background from the `600` shade of `brand`, and `text-surface` is a text colour. A word that names nothing is an error that says so, so a typo is found at the build. Nothing of this reaches your markup: it is theme data, printed as the part's rule.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },
  borders: { radius: { md: 8 } },
  components: {
    button: {
      element: "button",
      apply: "px-md py-sm rounded-md bg-brand-600 text-surface hover:bg-brand-700",
    },
  },
} satisfies RawThemeInput;
```

The `hover:` word became a rule of its own, in the layer of the interactive states, under `@media (hover: hover)`.

```css output
.acme-button {
  padding-inline: var(--acme-spacing-md);
  padding-block: var(--acme-spacing-sm);
  border-radius: var(--acme-radius-md);
  background-color: var(--acme-color-brand-600);
  color: var(--acme-color-surface);
}

@media (hover: hover) {
  .acme-button:where(:hover) {
    background-color: var(--acme-color-brand-700);
  }
}
```

```html
<button class="acme-button">Save</button>
```

### Words with no token

Some words need no token: a keyword (`flex`, `w-full`), a name from a size you declared (`max-w-page` reads `layout.sizes.page`), and a value of your own in square brackets (`px-[10px]`). A minus in front makes a negative margin, `-mt-xs`. The words that read a token start with the property: `p`, `m` and `gap` for spacing, `bg` and `text` for colours, `text` and `font` for type, `rounded` for radii and `shadow` for shadows. The `alpha` in the example below is one of the [functions](../reference/functions.md#alpha).

```ts theme
import { alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: { ink: "#0e1117", surface: "#ffffff" },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 }, sizes: { page: 1152 } },
  typography: { fontSize: { sm: 14, md: 16, lg: 20 }, fontWeight: { bold: 700 } },
  borders: { radius: { md: 8 } },
  effects: { shadow: { md: { offsetY: 4, blur: 12, color: alpha("colors.ink", 0.15) } } },
  components: {
    card: {
      apply: "flex gap-sm p-md max-w-page w-full text-lg font-bold rounded-md shadow-md bg-surface text-ink -mt-xs px-[10px]",
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-card {
  display: flex;
  gap: var(--acme-spacing-sm);
  padding: var(--acme-spacing-md);
  max-width: var(--acme-sizes-page);
  width: 100%;
  font-size: var(--acme-text-lg);
  font-weight: var(--acme-font-weight-bold);
  border-radius: var(--acme-radius-md);
  box-shadow: var(--acme-shadow-md);
  background-color: var(--acme-color-surface);
  color: var(--acme-color-ink);
  margin-top: calc(-1 * var(--acme-spacing-xs));
  padding-inline: 10px;
}
```

<!-- level: team personas=3,4 -->
## Team

A word can hold only under a condition, and a theme names the conditions once.

### A word under a state or a width

A prefix with a colon makes the word hold under a condition: a state (`hover:`, `disabled:`) or a [breakpoint](breakpoints.md) (`md:`, from that width up). Prefixes may be written in any order.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: { surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },
  effects: { opacity: { disabled: 0.45 } },
  components: {
    button: {
      element: "button",
      apply: "p-sm md:p-lg bg-brand-600 text-surface hover:bg-brand-700 disabled:opacity-disabled",
    },
  },
} satisfies RawThemeInput;
```

The width and the disabled word print where those conditions print. The hover rule skips a disabled button, because the part styles `disabled`, as in [States](states.md).

```css output
@media (width >= 768px) {
  .acme-button {
    padding: var(--acme-spacing-lg);
  }
}
```

```css output
@media (hover: hover) {
  .acme-button:where(:hover:not(:disabled, [disabled], [aria-disabled="true"])) {
    background-color: var(--acme-color-brand-700);
  }
}
```

```css output
.acme-button:where(:disabled, [disabled], [aria-disabled="true"]) {
  opacity: var(--acme-opacity-disabled);
}
```

### A word in dark

The value of a [mode](modes.md), here `dark:`, holds the word only in that mode. The build prints the two values as a variable that the mode switches (`--acme-theme-light` and `--acme-theme-dark` are [mode switches](../adapters/css/your-css.md#the-mode-switches)), and the property reads it. The build notes that the declaration varies by mode.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { theme: { values: ["light", "dark"] } },
  colors: { brand: { ladder: "#6d28d9" }, white: "#ffffff" },
  components: {
    button: {
      element: "button",
      apply: "bg-brand-600 text-white dark:bg-brand-500",
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-button {
  --_acme-button-root-background-color: var(--acme-theme-light, var(--acme-color-brand-600)) var(--acme-theme-dark, var(--acme-color-brand-500));
  background-color: var(--_acme-button-root-background-color);
  color: var(--acme-color-white);
}
```

<!-- level: advanced personas=5,6 -->
## Advanced

`apply` sits wherever `css` sits.

### Words beside `css`, and in a choice

A part may hold `apply` and `css` together: the words print first, so a `css` longhand wins over a shorthand word (here `paddingInline` over `p-sm`). A property that both set under the same condition is an error. An axis value takes `apply` too, so a choice of the part, such as its tone, is a line of words.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#6d28d9" }, white: "#ffffff" },
  layout: { spacing: { xs: 4, sm: 8, md: 16 } },
  borders: { radius: { md: 8 } },
  components: {
    chip: {
      apply: "p-sm rounded-md hover:text-white",
      css: { paddingInline: "10px" },
      axes: {
        tone: {
          solid: { apply: "bg-brand-600 text-white" },
          soft: { apply: "bg-brand-100 text-brand-800" },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-chip {
  padding: var(--acme-spacing-sm);
  border-radius: var(--acme-radius-md);
  padding-inline: 10px;
}

.acme-chip:where(:not([data-acme-chip-tone]), [data-acme-chip-tone="solid"]) {
  background-color: var(--acme-color-brand-600);
  color: var(--acme-color-white);
}

.acme-chip:where([data-acme-chip-tone="soft"]) {
  background-color: var(--acme-color-brand-100);
  color: var(--acme-color-brand-800);
}
```

```html
<span class="acme-chip" data-acme-chip-tone="soft">New</span>
```

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens that the words read. A [child theme](child-themes.md) states only the values it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out, because it is not built in this release (try none of it yet):

- Which families a `utilities` key lists, `spacing`, `sizing`, `layout`, `colors`, `typography`, `radii`, `borders`, `shadows`, `opacity`, `motion` and `interaction`, and a key that limits one to some properties or tokens (`include`, `exclude`).
- Prefixes on a class: states, `at` for widths, `containers` for [container](containers.md) sizes, `env` for the visitor's setting, `modes`.
- `keep`, to print a class an app builds at run time, and `utilities.mixins`, to print a mixin as one class.

What builds, and is on [Components](components.md): `use`, which folds a mixin into a part, and a part's `states`, `at` and `when`, which take `apply` as well as `css`.
