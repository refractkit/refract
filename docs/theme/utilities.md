# Utility words
<!-- template: concept -->

Write short words such as `p-md` for padding or `bg-brand-600` for a background, each named by a token, and the build checks every word against your tokens.

You write the words on a part with `apply`, and they give the rules `css` would. For the same words as classes in your markup, see [Utility classes](utility-classes.md).

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

`apply` is a string of utility words, separated by spaces. The build reads each word against your tokens: `px-md` is `padding-inline` with the `md` step of `layout.spacing`, `rounded-md` is the `md` radius, `bg-brand-600` is a background from the `600` shade of `brand`, and `text-surface` is a text colour.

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

```html preview
<button class="acme-button">Save</button>
```

```css output
.acme-button {
  padding-inline: var(--acme-spacing-md);
  padding-block: var(--acme-spacing-sm);
  border-radius: var(--acme-radius-md);
  background-color: var(--acme-color-brand-600);
  color: var(--acme-color-surface);
}
```

```css output
@media (hover: hover) {
  .acme-button:where(:hover) {
    background-color: var(--acme-color-brand-700);
  }
}
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. The words do not reach your markup: they are theme data, printed as the part's rule.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it. Your app's CSS can set any `--acme-…` variable to change a value.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `apply: "px-md bg-brand-600"` | [the rules `css` would print, from words](#utility-words-on-a-part) | Start |
| `flex`, `px-[10px]` | [words that need no token](#words-with-no-token) | Start |
| `hover:`, `md:`, `disabled:` | [a word that holds under a state or a width](#write-a-word-under-a-state-or-a-width) | Team |
| `max-md:`, `print:`, `@card/md:`, `density=compact:` | [a word under another condition](#write-a-word-under-another-condition) | Team |
| `dark:` | [a word that holds in one mode](#write-a-word-for-dark) | Team |
| `border-2`, `opacity-50` | [a bare number](#write-a-bare-number) | Team |
| `apply` beside `css`, in an axis | [words next to the rest of a part](#words-beside-css-and-in-a-choice) | Advanced |
| a word that means two things | [which one it is](#a-word-that-means-two-things) | Advanced |
| `class="acme-p-md"` in markup | [classes, on their own page](#classes-in-your-markup) | Start |

<!-- level: start personas=1 -->
## Utility words on a part

A word is a property and a token: a name from your theme. A word that names nothing is an error that says so, so a typo is found at the build. The words that read a token start with the property: `p`, `m` and `gap` for spacing, `bg` and `text` for colours, `text` and `font` for type, `rounded` and `border` for borders, `shadow` and `opacity` for effects, `duration` and `ease` for motion. Every word, with the property it sets and what it reads, is in [the `apply` words](../reference/values.md#the-apply-words). That list is written from the library, so it is the list the build checks against.

The names follow Tailwind's where one exists. A word you know from another framework may not exist here: `p-4` and `w-12` are errors, because a size is a name of your theme (`p-md`) or a value in brackets (`w-[3rem]`). `w-1-2` is a fraction, which the word list has built in.

### Words with no token

Some words need no token: a keyword (`flex`, `w-full`), a name from a size you declared (`max-w-page` reads `layout.sizes.page`), and a value of your own in square brackets (`px-[10px]`). A minus in front makes a negative margin, `-mt-xs`. The `alpha` in the example is one of the [functions](../reference/functions.md#alpha).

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

```html preview caption="the card the words describe"
<div style="padding:16px; background:#f3f4f6">
  <div class="acme-card">Padding, size, radius and shadow, all from words</div>
</div>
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
## Words under a condition

A word can hold only under a condition, and a theme names the conditions once.

### Write a word under a state or a width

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

The width and the disabled word print where those conditions print. A `hover:` word becomes a rule of its own under `@media (hover: hover)`, and it skips a disabled button, because the part styles `disabled` ([States](states.md)).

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

### Write a word under another condition

More prefixes work the same way, each printing the condition it names:

| Prefix | Holds | Prints |
| --- | --- | --- |
| `md:` | from the breakpoint up | `@media (width >= 768px)` |
| `max-md:` | below it | `@media (width < 768px)` |
| `md:max-lg:` | in a band | `@media (768px <= width < 1024px)` |
| `min-[700px]:`, `max-[700px]:` | from or below a width of your own | `@media (width >= 700px)` |
| `@card/md:` | when the container `card` is as wide as its `md` size | `@container acme-card (width >= 400px)` ([Containers](containers.md)) |
| `print:`, `reduced-motion:`, `forced-colors:`, `more-contrast:` | the visitor's setting or a print | `@media print`, `@media (prefers-reduced-motion: reduce)` … ([Components](components.md#style-for-the-visitors-setting-or-print)) |
| `density=compact:` | a value of a mode of your own | the mode's toggle variables ([Modes](modes.md)) |
| `dense:` | an on/off mode, on | the mode's toggle variables |
| `focus-visible:` | a state; its prefix is kebab-case, while the state's key in `states` is camelCase (`focusVisible`) | `:where(:focus-visible)` ([States](states.md)) |

A value with its kind in brackets says what it is when the word could be two things: `text-[color:red]` is a text colour, `text-[length:13px]` a size, and `p-[var(--x)]` reads a variable.

A few habits from other frameworks are refused, each with the way to write it here: `!p-sm` (an `apply` entry takes the part's layer like `css`), `bg-brand/50` (write the colour with its alpha, or `bg-[oklch(60%_0.1_250_/_50%)]`), `group-hover:` and `peer-hover:` (a `when` entry with a `within` read, [States](states.md#react-to-a-state-inside-or-above)), `aria-busy:` and `data-open:` (a state of your own, or a `when` entry with `aria` or `data`) and `before:` (a `pseudo` block, [Components](components.md#add-a-pseudo-element)).

### Write a word for dark

The value of a [mode](modes.md), here `dark:`, holds the word only in that mode. The build prints the two values as a variable that the mode switches (`--acme-theme-light` and `--acme-theme-dark` are [mode switches](../adapters/css/your-css.md#the-mode-switches)), and the property reads it. The build notes that the declaration varies by mode. So `dark:` in `apply` follows the nearest element that sets the mode.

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

### Write a bare number

Some words take a bare number:

| After | The number is | Example |
| --- | --- | --- |
| `border`, its sides and block ends (`border-t`, `border-x`, `border-s`, `border-bs` and the rest), `outline`, `outline-offset` | a length in px | `border-2` is `2px` |
| `underline-offset` (also takes `auto`), `decoration` (the thickness; `decoration-ink` is the colour) | a length in px | `decoration-2` |
| `opacity` | a percentage, 0 to 100 | `opacity-50` is `0.5` |
| `font` | the number as it is, a whole number from 1 to 1000 | `font-600` is `font-weight: 600` |
| `z`, `order` (also `first` and `last`) | the number as it is | `z-10`, `order-3` |

A bare `0` is a zero length after every short that reads a length (`p-0`, `inset-0`). Any other number (`p-4`) takes a token or a value in brackets, and a number outside the range is an error that names it. A minus goes before the word (`-z-10`, not `z--10`). A token of that name in the property's own domain wins (`effects.opacity.50`); a token of that name that another property reads (a colour `2` beside `border-2`) is an error that shows how to write each.

These numbers are for `apply` only. A class or an override takes a token or a keyword, so there `order` takes `first` or `last` and `textUnderlineOffset` takes `auto` or a token. No class of a token is named with a bare number.

In `apply`, a border or outline width word (`border-2`, `border-thin`, `border-t-2`, `outline-2`) also sets the style of those sides to `solid`, so the line shows whatever the [reset](globals.md#the-reset). A style the part sets anywhere, such as `border-dashed`, is kept.

<!-- level: advanced personas=5,6 -->
## Words beside css, and in a choice

`apply` sits wherever `css` sits. A part may hold `apply` and `css` together: the words print first, so a `css` longhand wins over a shorthand word (here `paddingInline` over `p-sm`). A property that both set under the same condition is an error (the second mistake below). An axis value takes `apply` too, so a choice of the part, such as its tone, is a line of words. In one `apply`, of two words for the same side or corner, the written order decides.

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

`use`, which folds a [mixin](components.md#share-rules-from-a-foundation) into a part, and a part's `states`, `at` and `when` take `apply` as well as `css`. A [child theme](child-themes.md) states only the values it changes, and [DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens that the words read.

<!-- level: advanced personas=5,6 -->
## A word that means two things

With a radius `s` and a base radius in one theme, `rounded-s` could be the radius `s` on every corner, or the base radius on the start side. The token keeps the word. The build warns (`value.two-meanings`) and gives a full-path word for the other one, here `rounded-s-borders-radius`. So a token `s` that you add later does not change a part unseen. The [table of such names](../reference/utility-names.md#names-a-theme-already-uses) lists the other cases.

<!-- level: start personas=1 -->
## Classes in your markup

<a id="the-utilities-key"></a><a id="only-what-you-use-is-printed"></a><a id="override-one-part-from-markup"></a><a id="what-an-override-replaces"></a><a id="a-component-with-its-own-defaults"></a><a id="a-mixin-as-a-class"></a><a id="what-a-mode-or-group-prefix-matches"></a><a id="where-a-class-sits-in-the-cascade"></a><a id="a-token-a-property-cant-print"></a><a id="the-catalogue-is-the-contract"></a><a id="how-a-class-is-named"></a><a id="how-the-prefixes-are-named"></a><a id="a-mode-value-that-no-mode-has"></a><a id="two-classes-with-one-name"></a>

The `utilities` key of a theme prints these words as classes, such as `acme-p-md`, for your own markup. [Utility classes](utility-classes.md) covers [the key](utility-classes.md#switch-the-families-on), [writing a class](utility-classes.md#write-a-class), [overrides of a component's part](utility-classes.md#override-one-part-from-markup), [a mixin as a class](utility-classes.md#a-mixin-as-a-class), [what is printed](utility-classes.md#what-is-printed) and [what it costs](utility-classes.md#what-it-costs). How class names and prefixes are made is in [Utility names](../reference/utility-names.md).

Moved from this page: [what an override replaces and a component's own defaults](../adapters/css/helpers.md#override-a-parts-properties), [what a mode or group prefix matches](utility-classes.md#what-a-mode-or-group-prefix-matches), [the cascade](../reference/utility-names.md#where-a-class-sits-in-the-cascade), [tokens a property can't print](../reference/utility-names.md#a-token-a-property-cant-print), [class and prefix names](../reference/utility-names.md#how-a-class-is-named) and [the catalogue](../adapters/custom/contract.md#the-utility-catalogue).

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each block shows the message the build prints, without the theme's name.

### A word that names nothing

```ts theme fails
export default {
  layout: { spacing: { sm: 8, md: 16 } },
  components: { button: { apply: "px-huge py-sm" } },
};
```

```txt
theme.ts: error[value.unknown-utility] components.button.apply: px-huge: "px-huge" is not a utility of this theme; px reads layout.spacing: sm, md
```

### A property set by a word and by css

```ts theme fails
export default {
  layout: { spacing: { sm: 8, md: 16 } },
  components: { button: { apply: "p-sm", css: { padding: 4 } } },
};
```

```txt
theme.ts: error[condition.duplicate] components.button.apply: p-sm sets padding, which css sets too; keep one: drop p-sm from apply, or padding from css
```

## Next steps

- [Utility classes](utility-classes.md): The same words as classes in your markup.
- [Components](components.md): The parts, axes and mixins that take `css` or `apply`.
- [States](states.md): The states a `hover:` or `disabled:` word is printed under.
- [Layout](layout.md): The spacing and size steps that the `p-`, `m-` and `gap-` words read.

### Reference

- [The `apply` words](../reference/values.md#the-apply-words): Every word `apply` takes, written from the library.
- [Utility names](../reference/utility-names.md): How class names are made, and the catalogue.
