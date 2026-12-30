# Utilities
<!-- template: concept -->

Write short words such as `p-md` for padding or `bg-brand-600` for a background, each named by a token, and the build checks every word against your tokens.

Utility classes are small classes that do one thing, one per such word. You can write the words on a part with `apply`: a line of words gives the rules `css` would, and a word that names nothing is an error, so a typo is found at the build; the [`utilities` key](#the-utilities-key) prints the same words as classes for your own markup.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

`apply` is a string of utility words, separated by spaces. The build reads each word against your tokens at build time and prints the rule that `css` would have: `px-md` is `padding-inline` with the `md` step of `layout.spacing`, `rounded-md` is the `md` radius, `bg-brand-600` is a background from the `600` shade of `brand`, and `text-surface` is a text colour.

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

Put each example in your `theme.ts`; the CSS under it is what the build prints. Nothing of this reaches your markup: it is theme data, printed as the part's rule.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `apply: "px-md bg-brand-600"` | [the rules `css` would print, from words](#utility-words-on-a-part) | Start |
| `flex`, `px-[10px]` | [words that need no token](#words-with-no-token) | Start |
| `hover:`, `md:`, `disabled:` | [a word that holds under a state or a width](#write-a-word-under-a-state-or-a-width) | Team |
| `max-md:`, `print:`, `@card/md:`, `density=compact:` | [a word under a width below, a print, a container or a mode](#write-a-word-under-another-condition) | Team |
| `dark:` | [a word that holds in one mode](#write-a-word-for-dark) | Team |
| `apply` beside `css`, in an axis | [words next to the rest of a part](#words-beside-css-and-in-a-choice) | Advanced |
| `utilities: { … }` | [a class per token for your markup](#the-utilities-key) | Advanced |
| `button({}, { padding: "lg" })` | [a class on one part, typed, from a component's helper](#override-one-part-from-markup) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## Utility words on a part

A word is a property and a token: a name from your theme. A word that names nothing is an error that says so (the first mistake below). The words that read a token start with the property: `p`, `m` and `gap` for spacing, `bg` and `text` for colours, `text` and `font` for type, `rounded` and `border` for borders, `shadow` and `opacity` for effects, `duration` and `ease` for motion. Every word that exists, with the property it sets and what it reads, is in [the words](../reference/values.md#the-apply-words); it is written from the library, so it is always the list the build checks against. Utility names follow Tailwind's where one exists, so markup and habits carry over in both directions. A word you know from another framework may not exist here: `p-4` and `w-12` are errors, because a size is a name of your theme (`p-md`) or a value in brackets (`w-[3rem]`); `w-1-2` is a fraction, which the word list has built in. A few words do take a [bare number](#write-a-word-under-another-condition), such as `border-2` and `opacity-50`.

In the Quick start, the `hover:` word became a rule of its own, in the layer of the interactive states, under `@media (hover: hover)`; the CSS tab shows it.

### Words with no token

Some words need no token: a keyword (`flex`, `w-full`), a name from a size you declared (`max-w-page` reads `layout.sizes.page`), and a value of your own in square brackets (`px-[10px]`). A minus in front makes a negative margin, `-mt-xs`. The `alpha` in the example below is one of the [functions](../reference/functions.md#alpha).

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

The width and the disabled word print where those conditions print. The hover rule skips a disabled button, because the part styles `disabled`, as in [States](states.md).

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

A value with its kind in brackets names what it is when the word is ambiguous: `text-[color:red]` is a text colour, `text-[length:13px]` a size, and `p-[var(--x)]` reads a variable. In `apply`, a bare number after some shorts reads as the catalogue says: a length in px after `border`, its sides and block ends (`border-t`, `border-x`, `border-s`, `border-bs` and the rest), `outline` and `outline-offset` (`border-2` is `2px`), a percentage after `opacity` (`opacity-50` is `0.5`, 0 to 100), the number as it is after `font`, `z` and `order` (`font-600` is `font-weight: 600`, a whole number from 1 to 1000; `z-10`, `order-3`; `order` also takes `first` and `last`), and a length in px after `underline-offset` (which also takes `auto`) and `decoration` (`decoration-2` is the thickness, `decoration-ink` the colour). These numbers are for `apply`: a class or an override takes a token or a keyword, so `order` takes `first` or `last` there and `textUnderlineOffset` takes `auto` or a token. A bare `0` is a zero length after every short that reads a length (`p-0`, `inset-0`). Any other number (`p-4`) takes a token or an arbitrary value, and a number outside the range is an error naming it. A minus goes before the word (`-z-10`, not `z--10`). A token of that name in the property's own domain wins (`effects.opacity.50`); a token of that name that another property reads (a colour `2` beside `border-2`) is an error that shows how to write each. No class of a token is named with a bare number.

In `apply`, a border or outline width word (`border-2`, `border-thin`, `border-t-2`, `outline-2`) also sets the style of those sides to `solid`, so the line shows whatever the [reset](globals.md#the-reset). A style the part sets anywhere, such as `border-dashed`, is kept.

A few habits from other frameworks are refused, each with the way to write it here: `!p-sm` (an `apply` entry takes the part's layer like `css`), `bg-brand/50` (write the colour with its alpha, or `bg-[oklch(60%_0.1_250_/_50%)]`), `group-hover:` and `peer-hover:` (a `when` entry with a `within` read, [States](states.md#react-to-a-state-inside-or-above)), `aria-busy:` and `data-open:` (a state of your own, or a `when` entry with `aria` or `data`) and `before:` (a `pseudo` block, [Components](components.md#add-a-pseudo-element)).

### Write a word for dark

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
## Words beside css, and in a choice

`apply` sits wherever `css` sits. A part may hold `apply` and `css` together: the words print first, so a `css` longhand wins over a shorthand word (here `paddingInline` over `p-sm`). A property that both set under the same condition is an error (the second mistake below). An axis value takes `apply` too, so a choice of the part, such as its tone, is a line of words.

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

What builds, and is on [Components](components.md): `use`, which folds a mixin into a part, and a part's `states`, `at` and `when`, which take `apply` as well as `css`. A [child theme](child-themes.md) states only the values it changes, and [DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens that the words read.

<!-- level: advanced personas=5,6 -->
## The utilities key

The key prints a class per token for your markup, such as `p-md` in a template, in place of a part's own class. It lists the families you want classes for, each with the prefixes you want.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", surface: "#ffffff" },
  layout: { spacing: { md: 16, lg: 24 } },
  utilities: { spacing: true, colors: { states: ["hover"] } },
} satisfies RawThemeInput;
```

`p-md` is a class of the sheet, in the utilities layer of the base rules:

```css output
.acme-p-md {
  padding: var(--acme-spacing-md);
}
```

`hover:bg-ink`, a class under a [state](../reference/values.md#values-states-as), is in the utilities layer of the interactive states, under the hover media query:

```css output
@media (hover: hover) {
  .acme-hover\:bg-ink:where(:hover) {
    background-color: var(--acme-color-ink);
  }
}
```

In your markup: `class="acme-p-md acme-hover:bg-ink"`.

The `refract` build of an app prints only the classes your project uses ([below](#only-what-you-use-is-printed)); a published theme prints every class the key lists, so there list only the families and prefixes its users write. For scale: the [starter theme](../start/first-hour.md#5-with-the-starter) sets `utilities: true`, 893 classes, and with all of them its minified `theme.css` grows from 10.5 kB (1.7 kB gzipped) to 71.7 kB (7.6 kB gzipped). After a build, the summary says what they cost and which family to cut first, as in `css utilities: 893 classes, 74.9 kB, 6.0 kB gzip, largest family colors (52.8 kB, 396 of 594 classes prefixed)` for the starter theme, and [`diagnostics.json`](../adapters/every-build.md#rule-file-diagnostics) has the figures per family. The classes are always in `theme.css`, with [`files: "components"`](../reference/values.md#values-adapters-files) too, because they belong to no component. An instance with `skip: ["utilities"]` prints none, with a note. The key is checked, so a mistake in it can fail the build: a mode value that no mode has is `build.mode-value-unknown`, two classes with one name are `name.clash`, a bare mode value that is also another name of the prefixes is `name.clash`, a breakpoint, container size or mode name that reads as a prefix is `name.reserved`, and a `data-` or `aria-` prefix that a state holds, or `aria-x` beside `aria-x=true`, is `condition.one-spelling`.

The [JSON adapter](../adapters/json.md) lists the classes too. An adapter of your own reads them from the model ([the contract](../adapters/custom/contract.md)): each has `owner.kind` `"utility"`, the class in `owner.name` and as a selector in `owner.selector`. An adapter whose capabilities say `utilities: false` gets none of them, with a warning.

What the key holds:

- Which families it lists: `spacing`, `sizing`, `layout`, `colors`, `typography`, `radii`, `borders`, `shadows`, `filters`, `opacity`, `motion`, `interaction`, `scroll` (the `scroll-m…` and `scroll-p…` words) and `borderColors` (the colour of one side of a border). A family is `true`, or an object that limits it: `include` (a list of token paths, or `{ properties, tokens }`) and `exclude` (a list of token paths). `include.properties` takes CSS properties in camelCase, or a short with no dash: `borderBottomColor` for `border-b-…`, `columnGap` for `gap-x-…`, `bg` or `backgroundColor`. A name there that is neither is an error. `include.tokens` and `exclude` narrow tokens, never keywords: `bg-current` prints with `tokens: ["brand"]`. A `tokens` map keyed by a domain (`sizes`) or a slot name (`fontSize`) lists tokens of that domain only.
- Prefixes on a class: `states` (a state such as `hover`, or a library's attribute written `data-open`, `data-state=open` or `aria-busy`, and `group-` before any of them, which reads an element you mark with the attribute `data-acme-group`, not with a class `group`), `at` for widths, `containers` for [container](containers.md) sizes written `"card/md"`, `env` for the visitor's setting (`reduced-motion`, `forced-colors`, `more-contrast`, `print`, `rtl` or `ltr`: [Values](../reference/values.md#values-utilities-spacing-env)), and `modes`, a list of mode values (`dark`, or `theme=dark` when the value is also a breakpoint's name). A mode value that no mode has is an error.
- `keep`, a list of classes to print though no file has them ([below](#only-what-you-use-is-printed)), and `mixins`, a list of mixins to [print as one class each](#a-mixin-as-a-class).
- `utilities: true` is the starter set: the `spacing` family, and the background, text and border colours (`bg-`, `text-`, `border-`) with `hover` and `focusVisible`. The other colour shorts (`fill-`, `outline-`, `accent-` and more) come by listing the `colors` family.
- **In a [child theme](child-themes.md)** an object adds to the parent's `utilities`, also when the parent says `true`, as the starter does: name only what you add or change. A family you name keeps the parent's settings that you don't write, but a list you write (`states`, `include.properties`) replaces the parent's list (`include: ["ink"]` is a list of tokens, so the parent's `properties` stay); `keep` and `mixins` add to it. A family of `null` goes, and `utilities: null` removes every class. `true` starts over: `colors: true` is the whole family with no prefixes, and `utilities: true` is the starter set and nothing else.
- **A class has one owner.** A component or a part whose class is also a utility class or a mixin's is the error `name.clash`: a component `text-muted` in a theme with the colour `muted`, or a component `p` with a part `md`. Rename it, or leave the token out: `utilities: { colors: { exclude: ["muted"] } }`.
- **A spacing class names its step:** `p-md`, `mt-sm`. The base spacing value has no class (no `p`, `m` or `gap`), because a word that short stands in any text. In `apply` the bare words work.

```ts theme
import type { RawThemeInput } from "@refractkit/core";
import starter from "@refractkit/starter";

export default {
  format: 2,
  extends: starter,
  utilities: {
    radii: true, // one family more
    colors: { states: ["hover", "focusVisible", "active"] }, // the starter's two states, and one more
    keep: ["p-lg"],
  },
} satisfies RawThemeInput;
```

### Only what you use is printed

The build of an app reads your project's files and prints the utility classes it finds. It finds:

- **A class**, written whole with the theme's prefix: `acme-p-lg`. It counts in any file and any text, such as a `class`, a string or `@apply`.
- **An override** in a component call: `button({}, { padding: "lg" })` prints `acme-p-lg`. The build looks for the words `padding` and `lg`, and they may be in two files. So it also prints some classes you don't use. A property written only with a value it doesn't take (`padding: 8`, `padding: "8px 12px"`) doesn't count, and neither does a `.json` file.
- **Several prefixes** on one class: `acme-md:hover:bg-ink`. The family must list each prefix, and the order is fixed: `md:hover:`, not `hover:md:`.

The build line counts them: `utility classes: 16 of 893 printed`; with none used there is no such line. Until a file has a class of the theme (a component's counts: `acme-button`), a variable or an import of it, every class prints, and the build line says why. That is so in a new project. If it stays so in your app, the build looks in the wrong folder: name the app's files in [`content`](build-config.md). A theme you publish (`package` or `link`) always prints them all, and so do the manifest and the types.

The variables are apart from this: the build leaves out unused ones only once a file reads a variable by its whole name ([build config](build-config.md)).

**A class is missing?** Try these in order:

1. Write the name out whole. `"acme-p-" + size` is not found; `size === "lg" ? "acme-p-lg" : "acme-p-sm"` is.
2. Name it in `keep`, without the prefix: `utilities: { spacing: true, keep: ["p-lg"] }`. This is for a name from a database or a CMS, and for one built from parts. An override whose property or value is built from parts (`` [`padding${side}`] ``) needs it too: `keep: ["pt-lg", "pb-lg"]`. So does one whose value comes from an API, and one written in a file that your theme imports.
3. Add the file to [`content`](build-config.md) in `refract.config.ts`: `content: ["../ui/src", "node_modules/@acme/ui/dist"]`. The build does not read a sibling package, `node_modules`, a file git ignores or one over 1 MB by itself.
4. Print them all: set [`tokens: "all"`](../reference/values.md#values-adapters-tokens) on the CSS adapter, or `content: []`.

The build also warns about a class that starts as a utility of the theme does and is none (`value.utility-class-unknown`): a typo, `acme-hover:md:p-lg` in the wrong order, `acme-p` with no size, or `"acme-p-" + size`, once a file. A class of a family the theme does not list, such as `acme-w-full` with the starter, gets one warning for the family, with the line to add: `utilities: { sizing: true }`. A single word (`acme-flex`) may be a class of your own, so it gets none. The build reads only where a class stands: a `class` or `className`, a call such as `cn()` or `classList.add()`, and `@apply`. With `prefix: ""` it reports only a typo of a token's name of four letters or more, and a prefix on a mixin's class. It stays silent when in doubt, so it does not catch every mistake.

- A class your own stylesheet defines is never reported.
- A name from a library is reported by mistake? Add the library's CSS to [`content`](build-config.md).
- Turn it off or make it an error with `messages: { "value.utility-class-unknown": "off" }` or `"error"` in the config. `--strict` leaves it a warning.

`refract check --list=utilities` lists the classes the theme makes and which your files use.

`keep` only adds classes, and a [child theme](child-themes.md)'s list adds to its parent's. A name in it that is no class is the warning `value.utility-keep-unknown`.

### A mixin as a class

`mixins` prints a [mixin](anatomy.md#mixins-how-a-foundation-reaches-a-component) as one class, for a look you want on elements of your own markup. List a mixin when the look is a set of rules and nothing more. Write a [component](components.md) when it has parts, choices such as a size or a tone, or a helper that sets its attributes.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: {
    ink: "#0e1117",
    surface: "#ffffff",
    brand: "#6d28d9",
    mixins: {
      control: {
        css: { color: ref("colors.ink"), backgroundColor: ref("colors.surface") },
        states: { hover: { css: { backgroundColor: ref("colors.brand") } } },
        at: { md: { css: { padding: "12px" } } },
      },
    },
  },
  utilities: { mixins: ["colors.mixins.control"] },
} satisfies RawThemeInput;
```

```css output
.acme-colors-control {
  color: var(--acme-color-ink);
  background-color: var(--acme-color-surface);
}

@media (width >= 768px) {
  .acme-colors-control {
    padding: 12px;
  }
}
```

```css output
@media (hover: hover) {
  .acme-colors-control:where(:hover) {
    background-color: var(--acme-color-brand);
  }
}
```

In your markup: `class="acme-colors-control"`.

In a child theme, `utilities: { mixins: [...] }` is enough: it adds to what the parent has, also to the starter's `utilities: true`. A theme that says `true` itself needs the object form, because `true` holds no list: write the families beside `mixins`, with `spacing: true` and `colors: { include: { properties: ["bg", "text", "border"] }, states: ["hover", "focusVisible"] }` for the starter set.

- **The name** is the mixin's path without `mixins`: `typography.mixins.text.label` is `typography-text-label`, and `components.mixins.control-box` is `components-control-box`.
- **A group lists every mixin below it:** `typography.mixins.text`, not a whole `typography.mixins`. A path that names no mixin is an error with the nearest name.
- **It costs CSS:** the mixin's rules print again for the class, beside those of each component that uses it. An app prints only the classes it uses; a published theme prints all of them, so there a group prints every mixin below it.
- **A [child theme](child-themes.md)'s list adds to its parent's.** `mixins: null` in the child removes them all. A mixin the child removes from the theme leaves the list, with the note `merge.removed-condition`.
- **The whole mixin prints:** its `css`, `states`, `at`, `when`, pseudo-elements, variables and the mixins it uses. Each rule goes with its state, so the class beats a part under the same state and loses to a later one, as [every class does](#where-a-class-sits-in-the-cascade).
- **A property class beside it wins:** `class="acme-colors-control acme-bg-ink"` has the `ink` background, but the hover above still shows. Of two mixin classes, the later one wins in this order: `colors`, `typography`, `layout`, `borders`, `effects`, `animation`, then `components`. Inside one of these, it is the order you write the mixins in, a child theme's new ones last. The order of the theme's keys, of the list and of the names in `class` changes nothing.
- **It takes no prefix:** there is no `md:colors-control`. Put the condition in the mixin.
- **A mode in it** (`if: { mode: { theme: "dark" } }`) matches as [the prefix `dark:` does](#what-a-mode-or-group-prefix-matches): any element around the class with that attribute counts, not the nearest. A token with a value per mode follows the nearest.
- **A mixin made for one component can't be a class:** one that reads an axis or a part by its short name is an error, because a class belongs to no component. Name the component too: `within: { part: "card.root" }`.
- **Two classes with one name** are the error `name.clash`, for example a mixin `colors.mixins.control` and a component `colors` with a part `control`.
- **An app prints the ones it uses,** and `keep` takes their names, as for [every class](#only-what-you-use-is-printed): whole class names without the theme prefix (`colors-control`), not a group or a path. A [component's helper](#override-one-part-from-markup) takes properties only, no mixins.

### Override one part from markup

A component's helper takes utility classes as a second argument, written as CSS properties. With this theme:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { md: 16, lg: 24 } },
  utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"] } },
  components: {
    button: {
      css: { padding: ref("layout.spacing.md") },
      axes: { kind: { solid: { css: { color: ref("colors.surface") } }, soft: { css: { color: ref("colors.brand") } } } },
    },
  },
} satisfies RawThemeInput;
```

```tsx
import button from "@refract-theme/components/button";

export const Save = () => (
  <button {...button({ kind: "soft" }, { padding: "lg", color: { base: "ink", hover: "brand-600" } })}>Save</button>
);
```

```txt
{"className":"acme-button acme-p-lg acme-text-ink acme-hover:text-brand-600","data-acme-button-kind":"soft"}
```

Each property adds its class after the part's own, in the order you write them; which one wins is [the cascade's](#where-a-class-sits-in-the-cascade) to decide, not the order. The editor offers the values, and one the theme has no class for is a type error, as is a property of a family that `utilities` does not list. In development the helper also warns, with the right spelling or the values, and names the family to list. A value that can be no class name (an empty string, one with a space, a boolean, an array) writes nothing.

One rule spells values and conditions: **write what stands in the class**, the condition before its colon and the value after the property.

| You write | The class |
| --- | --- |
| `padding: "lg"` | `p-lg` |
| `marginTop: "-md"` | `-mt-md` |
| `color: { base: "ink", "focus-visible": "brand-600" }` | `text-ink focus-visible:text-brand-600` |
| `width: { base: "full", "@card/md": "layout.spacing.md" }` | `w-full @card/md:w-layout-spacing-md` |

- **`base` is no condition.** A mode value, a breakpoint or a state that is itself named `base` says what it is: `"size=base"`, `"at=base"`, `"state=base"`.
- **A full path, with its dots,** is for a token outside the domain that the property reads first (`width` reads `layout.sizes`), and for that domain's own root token (`borderRadius: "borders.radius"` is `rounded`; the base spacing has no class, so no override). A token inside the domain has the one spelling above: `"brand.600"` is refused, and the message says `"brand-600"`.
- **A keyword that is a whole class** drops the start that the property's keywords share: `alignItems: "center"` is `items-center`, `display: "hidden"` is `hidden`.
- **`filter` takes a full path** (`"effects.blur.md"`, `"effects.shadow.md"`), because `blur-` and `drop-shadow-` both set it.
- **One property each:** a class that sets two (`size-md`, `rounded-t-md`) has no override. Write both properties: `{ width: "md", height: "md" }`.
- **One value, one class:** a token named like a keyword of its property with another value (`borders.style.dashed` that is `solid`) is the error `name.clash`.
- **What it costs:** in an app, nothing until the build finds the words of an override in your files, such as `padding` and `lg`. Then the component modules import the code for overrides and the table of that family: about 0.5 kB gzipped once, and a little more for each other family you override. It finds them as it finds [the class](#only-what-you-use-is-printed), so ordinary code such as `<Stack gap="md">` can load it too; `refract check --list=utilities` says which families are loaded, and one place that caused each. For an override it can't see, the helper says so in development: name its class in `keep`, or its file in `content`. `createHelpers` reads the families from the manifest, which has all of them, so it adds the class where a component module adds none. A theme you publish, and a build that prints every class, carries every family the theme lists: about 0.5 kB with `utilities: true`, and about 1.3 kB with all of them.
- **The classes must be printed.** The types follow the theme's `utilities`; a CSS instance with `skip: ["utilities"]` prints no rule for them.
- **styled-components:** the generated components will take no such argument; pass the classes, or extend the component.

#### What an override replaces

`color: "ink"` is one value for the whole part, so it also takes the place of the values that the part has under other conditions. In development the helper says so, once for each part, property and set of values it replaces. The button above changes its colour by `kind`, so `button({}, { color: "ink" })` logs:

```txt
[refract] button.root: color "ink" now shows for every kind; to use it again, add a value to kind in the theme
```

`button({ kind: "soft" }, { color: "ink" })` names the kind, so it is meant and logs nothing. Another condition is named with what keeps it:

```txt
[refract] button.root: backgroundColor "surface" also replaces the part's own at data-state=open; to keep it, write backgroundColor: { "base": "surface", "data-state=open": ... }
```

| The part sets the property | An override with no condition |
| --- | --- |
| under `hover`, `active`, `pressed`, `disabled` and the other later [states](states.md) | keeps it, with no message |
| under a `data-` or `aria-` attribute, or a state such as `first` or `required` | replaces it |
| from a breakpoint or a container size, in a mode, in print or one direction | replaces it |
| by an axis | replaces it for every value of the axis |
| from a variable (`vars`) that any state, width or axis sets, `hover` included | replaces it: the variable is no longer read |

An override under a condition replaces the part's values while its condition holds, and logs nothing. A part that has one value for the property loses nothing, so padding, size, radius and type are quiet in most parts. The message is about the part you call: for an [instance part](components.md#make-a-part-out-of-another-component) it does not look at the component that the part sits on. Helpers from `createHelpers` do not give it, since the manifest does not hold what a part loses.

#### A component with its own defaults

Give your defaults first and the caller's overrides after them. Only the part's own props go into the helper; an `onClick` or a `ref` goes on the element:

```tsx
import button, { type ButtonOverrides, type ButtonRootProps } from "@refract-theme/components/button";

const defaults = { padding: "lg" } satisfies ButtonOverrides;

export const SaveButton = ({ overrides, onClick, ...props }: ButtonRootProps & { overrides?: ButtonOverrides; onClick?: () => void }) => (
  <button onClick={onClick} {...button(props, { ...defaults, ...overrides })}>Save</button>
);
```

- **A caller's property replaces your default whole.** `{ padding: { md: "md" } }` has no `base`, so `lg` is gone at every width. To keep it, the caller writes `{ padding: { base: "lg", md: "md" } }`.
- **A shorthand and a longhand are both written, and the longhand wins its sides,** whoever wrote it. A caller's `paddingInline` beats your `padding`; your `paddingInline` also beats a caller's `padding`. So give a default as the shorthand.
- **`padding: undefined` drops the default too.** To keep it, write `{ ...overrides, padding: overrides?.padding ?? defaults.padding }`.
- **Your default can log [the message above](#what-an-override-replaces).** On a button that sets padding by `size`, `{ padding: "lg" }` does. Where you mean it, name the axis in the call: `button({ size: "md", ...props }, …)`.
- **A class by hand does what the override does,** with no message: `className="acme-p-lg"` shows the same as `{ padding: "lg" }`. Don't use both for one property: the later name in the sheet wins, so `acme-p-md` beats `{ padding: "lg" }`, and `acme-p-lg` loses to `{ padding: "md" }`. A caller changes a default through `overrides`.

### Where a class sits in the cascade

A class sits with the state of its prefix: `bg-ink` with the base rules, `hover:bg-ink` with the hover rules, after the parts of the same state. So a class beats the part in its own [band of states](states.md) and loses to the part in a later band: `bg-ink` on a button replaces its background and keeps its hover, and `hover:bg-ink` replaces its hover. A width, a container, `print` or a direction keeps the class with the base rules (`md:p-md`); a state comes later, so `hover:` beats `md:`, where Tailwind has `md:` beat `hover:`. The visitor's settings (`reduced-motion:`, `forced-colors:`, `more-contrast:`) come after every state.

**A `hover:` class also holds on a disabled element.** In `apply`, `hover:` on a part that styles `disabled` skips a disabled button; the class `hover:bg-ink` does not. A disabled button keeps its disabled look only for the properties its disabled rule sets, since that rule is later: where it sets no background, `hover:bg-ink` still changes it on hover. The way out is a `disabled:` class on the same property, such as `disabled:bg-surface`, which comes after `hover:`.

Two classes under the same condition (or none) go shorthand first, then by name: in `class="p-md px-lg"`, `px-lg` keeps its inline padding whatever order you write them in, as in Tailwind.

The class of [a mixin](#a-mixin-as-a-class) comes before all property classes of the same state or setting, with its rules for a width, a container or a mode too: `p-md` beats a padding that the mixin sets from `md` up.

Under different conditions, the condition decides, whatever the properties: all classes of one condition come before all classes of the next, so `rtl:p-md` beats `lg:p-lg` and `rtl:px-md` beats `lg:px-lg` alike. A later line of this list wins; the order you write the classes, the families and their lists in changes nothing:

1. no prefix;
2. breakpoints (a wider one later: `md:p-sm lg:p-lg` gives `p-lg` from `lg` up), then `print:`, then `rtl:` and `ltr:`;
3. containers (a wider size later; of two containers, the one declared later);
4. modes (in the order the theme declares them and their values);
5. `data-` attributes, then `aria-` attributes;
6. states, in the [order of states](states.md);
7. the visitor's settings: `reduced-motion:`, then `forced-colors:`, then `more-contrast:`.

A `group-` class with a state sits just after the classes with that state on the element itself: `group-hover:` beats `hover:` and loses to `active:`. A `group-data-` or `group-aria-` class comes after everything up to line 5 and before the states, so `group-data-state=open:` beats `aria-busy:` and loses to `hover:`.

### What a mode or group prefix matches

These two prefixes read an element around the class, for markup you write by hand. `acme` is the theme prefix.

| Prefix | The class holds |
| --- | --- |
| `dark:` | on or below an element with `data-acme-theme="dark"`, and on or below a part whose [`sets`](modes.md) fixes that value (a `sets` under a condition only while its condition holds) |
| `dark:`, a mode bound to the visitor's setting | also under that setting's media query, while the root element has no `data-acme-theme`. An attribute on the root switches this off; one lower down does not, so on a page that is dark by the setting `dark:` holds inside a `light` section too |
| `size=md:`, a mode with no binding | under the attribute and `sets` only |
| `group-hover:`, `group-busy:` | below an element you mark with `data-acme-group`, while that element is in the state. `group-hover:` prints in the hover media query, as `hover:` does |
| `group-data-state=open:`, `group-aria-sort=ascending:` | below a marked element that has the attribute |

- **Any element around the class counts, not the nearest.** Inside a `light` section of a `dark` page both `dark:` and `light:` hold, and so for two marked groups, one in the other.
- **In `apply`, `dark:` follows the nearest mode.** There it is a [switched value](#write-a-word-for-dark), not a selector: in a `light` section of a `dark` page a button with `apply: "dark:bg-brand-500"` is light, and an element with the class `acme-dark:bg-brand-500` is still dark. For a look that follows the section, use `apply`, or a token that has both values.
- **A mode's default value needs the attribute.** `light:` holds where `data-acme-theme="light"` is written, not on a page with no attribute. Write the plain class for the default and `dark:` for the change.
- **A colour written as a pair needs no `dark:`.** With `surface: ["#ffffff", "#0b1020"]`, `bg-surface` is already light and dark. `dark:` is for a value the token does not change by itself, such as `dark:bg-brand-900`.
- **A group's own element does not match**, only what is below it. The mark is an attribute with no value, `<a data-acme-group>`; it is not a component's part, so a part named `group` is something else, and no mode can be named `group`.
- **Not there:** named groups, a `peer-` prefix, a prefix for an on/off mode that is off, and a prefix for a [brand](brands.md) (change a token in the brand). Several prefixes on one class, such as `dark:hover:`, print where [a file or `keep` has them](#only-what-you-use-is-printed).

### A token a property can't print

A family makes no class where the property can't print the token's value, in any mode or brand: a shadow of several layers has no `drop-shadow-` class (`filter` takes one `drop-shadow()`), and a shadow with a spread or `inset: true` has neither a `drop-shadow-` nor a `text-shadow-` class. Its `shadow-` class stays. The build says it once per family, in the note `value.utility-unprintable`. To drop the note, name the properties you want, such as `shadows: { include: { properties: ["shadow"] } }`.

The numbers a live scale makes beside its steps (`ratio`, `px`) get no class either: you did not write them.

### The catalogue is the contract

Every name above comes from one table, the catalogue: for each CSS property its short name (`p`, `bg`, `rounded`), its keywords (`flex`, `w-full`), the token domains it reads in order (the first is the one whose tokens need no path: `p-md` reads `layout.spacing.md`) and its family. The package publishes it as data, [`@refractkit/core/catalogue.json`](https://unpkg.com/@refractkit/core/schema/catalogue.v1.json) (put `@<version>` after `core` in the link for the version you installed; `import catalogue from "@refractkit/core/catalogue.json" with { type: "json" }`, typed by `CatalogueData` of `@refractkit/core/query`, with no cast). It is the contract: with it and your theme, any tool derives the same utility names the build does. The exceptions: the build makes no class for the base token of the `spacing` family (no bare `p` or `gap`), for [a token the property can't print](#a-token-a-property-cant-print), or for a live scale's own `ratio` and `px`.

The file stays `catalogue.v1.json` while its JSON shape holds; it becomes `v2` only when the shape changes. An optional key added to the file is not a shape change: `starter` (the families `utilities: true` prints) and a short's `root` (the property that owns a shared short's bare name) were added in 0.2, `since` in 0.2.3. A change that renames a utility (a short added to a property that had none, so `scroll-margin-md` becomes `scroll-m-md`) is a listed change: the changeset names it as a rename, and the old class is what `migrate` and `check` are to report.

Reading the file:

- Each key of `properties` is a CSS property in camelCase. An entry has its own `keywords`, `domains` and `family`, which serve `css` values and overrides; each of its `shorts` has its own copies, and those drive the names (`filter` has `family: null` and no domains at the entry, and `blur` and `drop-shadow` each their own). `kind` is the model's token kind of the value (`color`, `length`, `time`), or `null` when only keywords fit.
- When `shorts` is empty a keyword is a whole class name (`flex-col`), and a token's utility uses the CSS name; otherwise a keyword is the word after the short (`w` and `full` give `w-full`). A short that sets several properties (`size`, `rounded-t`) sits under one property only, so to list every short, flatten every entry's `shorts`.
- To derive a name: `paddingInline` has the short `px` and the domain `layout.spacing`, so the token `layout.spacing.md` is the class `px-md` (the short, a dash, the token's path inside the first domain). `margin` has `negative: true`, so the same token also gives `-m-md`; `outlineWidth` has `bare: "px"`, so `outline-2` is `2px`; `bare` is `"px"`, `"percent"` (`opacity-50` is `0.5`) or `"number"` (`font-600`), and an optional `bareRange` (`min`, `max`, `int`) bounds it. A bare `0` needs no flag: it is read wherever `kind` is `length`.
- When two things make one name, `since` says which has it: the release a property's names came with (`"0.2.3"`), or a short's own; without it, 0.2.0. The earlier release wins. Of two of one later release, the short's owner (`root`) wins, then a keyword over a token. Two of 0.2.0 are an error.

Filter functions with no token kind (`brightness`, `contrast`, `grayscale`, `saturate`) and `truncate` have no row yet; `filters` lists `blur`, `backdrop-blur` and `drop-shadow` only. Short names follow Tailwind v4's, logical ones included (`mbs`, `inset-bs`, `rounded-ss`, `max-inline`). Two differ: `start` and `end` keep their names where Tailwind now writes `inset-s` and `inset-e`, and `inlineSize` and `blockSize` have no short, because `inline` and `block` are classes of `display`.

Two families are not in the starter set and no other family prints them: `scroll` and `borderColors`. List them to get the classes and the overrides; `include` and `exclude` narrow them like any family. A side colour is mostly wanted in a few colours, so list those tokens:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  format: 2,
  colors: { ink: "#0e1117", brand: "#6d28d9" },
  utilities: {
    scroll: true,
    borderColors: { include: ["brand"] }, // border-t-brand, border-s-brand and the other sides
  },
} satisfies RawThemeInput;
```

**A name the theme already uses keeps its meaning.** `scroll`, `borderColors`, the block start and end words, the logical sides and corners, `order`, `basis`, `indent`, `underline-offset`, the thickness in `decoration` and the logical sizes came after 0.2.2. Where one of them meets a token, a keyword or a component's class that a theme already had, the older one keeps the name:

| The theme has | The name | Is | For the other one, in `apply` |
|---|---|---|---|
| a radius `s` and a base radius | `rounded-s` | the radius `s`, on every corner | `rounded-s-borders-radius`, the base radius on the start side |
| a border width and a colour `strong` | `border-t-strong`, `border-s-strong` and every other side | the width | `border-t-colors-strong` |
| a colour `2` | `decoration-2` | the colour | `css: { textDecorationThickness: "2px" }` |
| a size `full` | `basis-full` | the keyword, `100%` | `basis-layout-sizes-full` |

The build warns once for the classes it leaves out (`name.class-not-made`), and `apply` warns when a word means two things (`value.two-meanings`), with a full-path word for each. So a token `s` you add later doesn't change a part unseen. To have both classes, rename the token. If one is enough, turn the message off in the config:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  messages: { "name.class-not-made": "off" },
} satisfies RefractConfig;
```

For two classes on one element, the one for a side or a corner wins over the one for the whole (`border-s-thick` over `border-thin`, `rounded-ss-lg` over `rounded-s-md`). A logical and a physical class for one side are settled by the alphabet, not by which is logical: the later name wins, so `ps-md` beats `pl-md` but `border-r-thin` beats `border-e-thick`. In one `apply` the written order decides.

### How a class is named

A class is `<property>-<value>`: the property's short (`p`, `bg`, `text`), or its CSS name when it has none (`text-transform-heading` for the token `typography.textTransform.heading`). The value is the first of three forms that applies:

1. **A keyword:** the catalogue gives the whole name, `flex` for `display: flex`, `hidden` for `display: none`, `w-full` for `width: 100%`.
2. **A token in the short's domain** (the first domain the catalogue lists for it): the token's path inside that domain, segments joined by `-`, each in kebab case (`layout.spacing.md` is `p-md`, `colors.brand.600` is `bg-brand-600`, `colors.surface.raisedHigh` is `bg-surface-raised-high`, and a full path such as `typography.fontSize.sm` is `typography-font-size-sm`). A token at the domain's root has no value part (`rounded`); in the `spacing` family it has no class. When several properties share the short, the catalogue marks the one that owns it, and only its root token prints the bare short: `border` is the width's (`border`, as Tailwind 4.1), `font` the weight's, `text` the font size's and `outline` the width's; the others' roots print their CSS name (`border-color`, `font-family`), since no value is there to pick one. Adding a property to a short renames nothing: the owner keeps the bare short.
3. **Any other token:** its full path. `width` reads `layout.sizes` first, so the spacing token `md` is `w-layout-spacing-md`.

A short that several properties share is picked by the token's domain: `text-ink` is a colour, `text-sm` a font size, `font-bold` a weight, `border-thin` a width. A token named like a keyword of its short is an error naming both, unless the token's value is the keyword's: a radius token `full` of `9999px` and the keyword `rounded-full` (`9999px`) are one class, `rounded-full`, and it reads the token. A radius `full` of `12px` is the error, and so is a token named like a keyword of another property (`text-left` is `text-align`'s, so a colour `left` clashes with it). A negative starts with `-` where the property takes one (`-m-md`). The prefix comes first on the printed class (`acme-p-md`), and so on a negative: `acme--m-md`.

Adding a token never renames a class: each name comes from its own token's path, so a new token only adds classes. Two classes that would print one name are an error that names both tokens, and nothing is renamed for you ([the mistake below](#two-classes-with-one-name)).

### How the prefixes are named

A class under a condition starts with its prefixes, each followed by `:` (`md:hover:p-md`), after the theme prefix (`acme-md:p-md`). The prefixes always come in this order, so one set of conditions has one name however you list them; several of one kind are in alphabetical order:

| Kind | Prefixes |
|---|---|
| width | `md` (from `md` up), `max-md` (below `md`), `only-md` (from `md` to the next breakpoint), `md-to-lg` |
| container | `@card/md`, `@card/max-md`, `@card/only-md`, `@card/sm-to-md` |
| `data` attribute | `data-state=open`; a name alone means the attribute is present: `data-loading` |
| `aria` attribute | `aria-sort=ascending`; a name alone means `="true"`: `aria-busy`. A form a state holds is written by the state's name: `pressed`, not `aria-pressed` |
| mode | `dark`, `compact`: the value alone. `size=sm` (the mode, `=`, the value) is needed when the value is also a breakpoint, a container size, a core state, an env value, `print`, `rtl`, `ltr` or another mode's value. Written where the bare value would clash with nothing, `size=sm` is accepted and prints the bare class (`sm:`): one condition has one name. An on/off mode prints its name (`dense:`), or `dense=on:` when that name clashes |
| group | `group-` before a state, an alias, a `data-` or an `aria-` form: `group-hover`, `group-busy`, `group-data-state=open`. Inside it the order is `data-`, then `aria-`, then states in state order (`group-data-side=top:group-aria-sort=ascending:group-hover:group-disabled`). Never before an env value or `print` |
| state or alias | `hover`, `focus-visible`, `disabled`: the state's name in kebab case. Several states come in state order (`hover:disabled`) |
| print and direction | `print`, `rtl`, `ltr`, with `print` first: `print:rtl` |
| env | `reduced-motion`, `forced-colors`, `more-contrast` |

So a class with every kind is `md:@card/md:data-side=top:aria-sort=ascending:dark:group-focus:hover:disabled:print:rtl:reduced-motion:p-md`. In markup you write the name as it is (`class="md:p-md"`); the stylesheet escapes it in its selector (`.md\:p-md`), as `CSS.escape` does.

Breakpoint, container, alias, state, env and mode-value names share these prefixes, so one name can't mean two things. A mode value that is also another name is written `name=value` (the class prints `tone-kind=sm:` for a mode `toneKind`, and the entry you write is `toneKind=sm`). A `data-` or `aria-` prefix that a state holds is written by the state's name: with `open` holding `data-state="open"`, write `open`, not `data-state=open`; `aria-busy` and `aria-busy=true` are one condition, write `aria-busy`. A value can't hold a colon. A breakpoint, container size, mode name or mode value can't start with `max-`, `only-`, `group-`, `data-` or `aria-`, or hold `-to-` (`max-md` the breakpoint would print like `max-md` the range), and the build says which condition it would be taken for. The Tailwind spellings `motion-reduce` and `contrast-more` are `reduced-motion` and `more-contrast` here.

Here `sm` is a value of the mode `size` and one of the standard breakpoints, so `sm:` would read two ways:

```ts theme fails
export default {
  colors: { surface: { base: "#ffffff", modes: { size: { sm: "#f4f4f5" } } } },
  utilities: { colors: { modes: ["sm"] } },
};
```

```txt
theme.ts: error[name.clash] utilities.colors.modes[0]: the mode value "sm" of size is also the breakpoint "sm", and they share one namespace; write "size=sm"
```

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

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

### A mode value that no mode has

```ts theme fails
export default {
  colors: { brand: "#6d28d9" },
  utilities: { colors: { modes: ["dark"] } },
};
```

```txt
theme.ts: error[build.mode-value-unknown] utilities.colors.modes[0]: "dark" is not a value of any mode; declare the value in a token's modes table, or list it in a modes entry
```

### Two classes with one name

`text` is the short of both the colour and the font size, so a colour `sm` and a font size `sm` would both print `text-sm`.

```ts theme fails
export default {
  colors: { ink: "#0e1117", sm: "#6b7280" },
  typography: { fontSize: { sm: 14, md: 16 } },
  utilities: { colors: true, typography: true },
};
```

```txt
theme.ts: error[name.clash] utilities.typography: the utility class "acme-text-sm" would be printed for two tokens, colors.sm (color) and typography.fontSize.sm (font-size); rename one of the two tokens, or leave one out of its family with exclude
```

## Next steps

- [Components](components.md): The parts, axes and mixins that build today, with `css` or `apply`.
- [States](states.md): The states a `hover:` or `disabled:` word is printed under.
- [Layout](layout.md): The spacing and size steps that the `p-`, `m-` and `gap-` words read.
- [Colors](colors.md): The shades that `bg-` and `text-` words read.

### Reference

- [The `apply` words](../reference/values.md#the-apply-words): Every word `apply` takes, written from the library.
