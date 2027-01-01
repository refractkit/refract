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
| `fontSize: { scale: 1.2 }` | [a ratio of your own](#a-scale-from-one-base) | Generated |
| a role: `title: ref(...)` | [sizes and fonts named for their use](#roles) | Team |
| `mixins` | [text styles a component pulls in](#text-styles-you-reuse) | Team |
| `fontSize: { scale: { steps, anchor } }` | [your own steps and anchor](#control-the-scale) | Advanced |
| `rootSize`, `unit` | [other units](#units) | Advanced |
| `modes: { density }` | [a size that changes by mode](#add-a-density-mode) | Advanced |
| `brands` | [a brand with its own type](#give-brands-their-own-type) | Advanced |

**Also works here:**

- Functions ([Functions](../reference/functions.md)): [`multiply`](../reference/functions.md#multiply) and [`round`](../reference/functions.md#round) on a size, a line height or letter spacing; [`add`](../reference/functions.md#add) takes a length (`"2px"`) on a size or letter spacing, and a plain number on a line height; [`pow`](../reference/functions.md#pow) on a line height only ([a size worked out from another](#work-out-a-size-from-another)).
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): a light and dark pair (`[14, 18]`), ``tokens`calc(…)` ``, `{ var, fallback }` and `{ literal }` on a size, a line height or letter spacing.
- Modes and widths: a [`modes` table](#add-a-density-mode) and an [`at` entry](breakpoints.md#change-a-token-at-a-width) on any token here.
- [Mixins](#text-styles-you-reuse).
- Notes: `$description` on a token, on `typography` and on `fontFaces` ([Add a note to a token](anatomy.md#add-a-note-to-a-token)).

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## A font, sizes and weights

Write a family and the sizes you use. A number is px, and a size prints in `rem`, so 16 px is `1rem` and a visitor's larger browser font still scales it. `base` is the size with no name: it prints as `--acme-text`. A weight is a number or a word (`normal`, `bold`, `lighter` or `bolder`: [Values](../reference/values.md#values-typography-fontWeight)), a line height is a number or `normal`, letter spacing is a number of `em`, and `textTransform` is a CSS word ([Values](../reference/values.md#values-typography-textTransform)). All print as written. Read them in your CSS: `font-family: var(--acme-font)`, `font-size: var(--acme-text-sm)`.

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

```html preview caption="sm, base and lg, bold and tight, and wide upper case"
<div style="padding:12px 16px; background:#fff; color:#1f2937; font-family:var(--acme-font)">
  <p style="margin:0 0 6px; font-size:var(--acme-text-sm)">sm: 0.875rem</p>
  <p style="margin:0 0 6px; font-size:var(--acme-text); line-height:var(--acme-leading)">base: 1rem, leading 1.5</p>
  <p style="margin:0 0 6px; font-size:var(--acme-text-lg); font-weight:var(--acme-font-weight-bold); line-height:var(--acme-leading-tight); letter-spacing:var(--acme-tracking-tight)">lg: bold, tight</p>
  <p style="margin:0; font-size:var(--acme-text-sm); letter-spacing:var(--acme-tracking-wide); text-transform:var(--acme-text-transform-caps)">wide, in caps</p>
</div>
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

Also:

- A line height may be a length (`"24px"`, `"1.5rem"`, `calc(…)`), and letter spacing a string in another unit (`"1px"`); both print as written ([Values](../reference/values.md#values-typography-lineHeight)). A size cannot be below 0 (`shape.out-of-range`); letter spacing can, as `tight` is here.
- A family with a word that is not a plain name, such as a digit, needs quotes inside the string: `fontFamily: "'Source Sans 3', sans-serif"` (the first mistake below shows what the build says without them).
- A number under 4 as the base of a size is nearly always a slip for rem: a number is px, so `fontSize: { base: 1.5 }` would print `0.0938rem`, and the build warns (`build.unit-small`) and asks if you meant `24`.

### Fonts you host

`fontFaces` is keyed by family name and prints the `@font-face` rules for files your app serves. The family token names the family, as it does for any font. A string is the URL of one file, and it is the weight 400 only; a variable font needs its weight range, so write the face as an object. The display is `swap` unless you say more (`display` takes `auto`, `block`, `swap`, `fallback` or `optional`: [Values](../reference/values.md#values-typography-fontFaces-display)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: "Inter, system-ui, sans-serif",
    // the URL is one your app serves: a path from the root, or a full URL
    fontFaces: { Inter: { src: "/fonts/inter-var.woff2", weight: "100 900" } },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-font: Inter, system-ui, sans-serif;
}
```

The faces are not in `theme.css`. The build writes them to `refract/fonts.css`, beside it:

```css
@font-face {
  font-family: "Inter";
  src: url("/fonts/inter-var.woff2") format("woff2");
  font-weight: 100 900;
  font-display: swap;
}
```

To load it, import the file once, beside the theme's CSS: `import "@refract-theme/fonts.css";` (`refract init` adds the line for you once the theme has faces: run it again after you add them). The build copies no font files. A font from a loader (next/font, Fontsource) or a provider (Google Fonts) needs no face here: write `fontFamily: { sans: { var: "--font-inter" } }` to read the variable it sets.

### Host static files, one per weight

A family with several files is a list of faces, one per weight or style. A face's `src` may be a list too (the formats print in order, the format taken from the extension), and a face may carry `style`, `stretch`, `unicodeRange`, `display` and `preload` (the manifest lists a preloaded face).

`fallback` adds a second face, named `"Inter Fallback"`, that sits in the stack after the family and is drawn from a font on the visitor's system (`local`), resized so the page does not jump when the real font arrives. It takes `sizeAdjust` and the three overrides `ascentOverride`, `descentOverride` and `lineGapOverride`. The build puts the new name into the family token for you.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontFaces: {
      Inter: {
        faces: [
          { src: ["/fonts/inter-400.woff2", "/fonts/inter-400.woff"] },
          { src: "/fonts/inter-700.woff2", weight: 700, unicodeRange: "U+0000-00FF" },
        ],
        fallback: { local: "Arial", sizeAdjust: "107%", ascentOverride: "90%" },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-font: Inter, "Inter Fallback", system-ui, sans-serif;
}
```

```css
@font-face {
  font-family: "Inter";
  src: url("/fonts/inter-400.woff2") format("woff2"), url("/fonts/inter-400.woff") format("woff");
  font-weight: 400;
  font-display: swap;
}

@font-face {
  font-family: "Inter";
  src: url("/fonts/inter-700.woff2") format("woff2");
  font-weight: 700;
  unicode-range: U+0000-00FF;
  font-display: swap;
}

@font-face {
  font-family: "Inter Fallback";
  src: local("Arial");
  size-adjust: 107%;
  ascent-override: 90%;
}
```

A face's path starts at the root (`/fonts/…`) or is a full URL; `fontsBase` in [the config](../reference/config.md) is put in front of a root path. A path without the leading slash is an error (`value.relative-src`). `fontFaces` is written once, at the theme root: a [brand](brands.md) or a mode changes which family a token names, never the files (`shape.face-placement`).

Two warnings guard the files. A family named in `fontFaces` that no `fontFamily` token names prints faces nothing uses (`value.face-unnamed`). A `fontWeight` of 700 on a family whose faces stop at 400 makes the browser invent a bold (`value.weight-outside-face`): give the face its range, or add the 700 file.

### More about faces

A family with no `fallback` may be written as the list itself, with no `faces` key. A face's `style` is `normal`, `italic` or `oblique` with an angle (`"oblique 10deg"`), and its `src` may be a `data:` URL for a font you embed (`data:font/woff2;base64,…`, the format read from the MIME type). `preload: true` also lists the face in the `fonts` of `refract/manifest.json`, for the `<link rel="preload">` your framework writes ([Load less: the fonts](../adapters/css/loading-less.md#rule-css-preload)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontFaces: {
      Inter: [
        { src: "/fonts/inter-400.woff2", weight: 400, preload: true },
        { src: "/fonts/inter-400-italic.woff2", weight: 400, style: "italic" },
        { src: "data:font/woff2;base64,d09GMgABAAAAAAAA", weight: 700 },
      ],
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-font: Inter, system-ui, sans-serif;
}
```

```css
@font-face {
  font-family: "Inter";
  src: url("/fonts/inter-400.woff2") format("woff2");
  font-weight: 400;
  font-display: swap;
}

@font-face {
  font-family: "Inter";
  src: url("/fonts/inter-400-italic.woff2") format("woff2");
  font-weight: 400;
  font-style: italic;
  font-display: swap;
}

@font-face {
  font-family: "Inter";
  src: url("data:font/woff2;base64,d09GMgABAAAAAAAA") format("woff2");
  font-weight: 700;
  font-display: swap;
}
```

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

- A live scale: `fontSize: { base: 16, scale: "major-third", live: true }` prints every step as an expression over `--acme-text-ratio` and `--acme-text-px`, so setting them in CSS resizes the steps with no build (see [live](../start/glossary.md#rule-glossary-live)). A live scale may not have a `modes` table on a mode a visitor can flip, and it raises the browser floor the build reports to Chrome 125 and Firefox 118 (`round()`).
- A live scale makes the tokens `--acme-text-ratio` and `--acme-text-px`, so no size of yours is named `ratio` or `px` ([the reserved words](anatomy.md#avoid-the-reserved-words) lists these and the names a scale step cannot take).

### Sizes that grow with the window

Add `fluid` beside `base` and `scale`, and every step grows with the window: `base` is the seed in a small window, `fluid.base` the seed in a large one. Up to the width `from` a step has its small size, past `to` its large one, and in between it grows evenly.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 320, md: 768, xl: 1280 },
  typography: {
    fontSize: {
      base: 16, // the seed up to 320px
      scale: "major-third",
      fluid: { from: "sm", to: "xl", base: 20 }, // the seed from 1280px
      // one size between two steps: lg in a small window, 2xl in a large one
      lead: { ref: "typography.fontSize.lg", fluid: { from: "sm", to: "xl", value: ref("typography.fontSize.2xl") } },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-text: 1rem;
  --acme-text-xs: clamp(0.625rem, 0.5625rem + 0.3125vw, 0.8125rem);
  --acme-text-sm: clamp(0.8125rem, 0.75rem + 0.3125vw, 1rem);
  --acme-text-md: clamp(1rem, 0.9167rem + 0.4167vw, 1.25rem);
  --acme-text-lg: clamp(1.25rem, 1.1458rem + 0.5208vw, 1.5625rem);
  --acme-text-xl: clamp(1.5625rem, 1.4375rem + 0.625vw, 1.9375rem);
  --acme-text-2xl: clamp(1.9375rem, 1.7708rem + 0.8333vw, 2.4375rem);
  --acme-text-lead: clamp(1.25rem, 0.8542rem + 1.9792vw, 2.4375rem);
}
```

The size with no name (`--acme-text`) stays plain; the steps grow. The keys of `fluid`:

| Key | What it is | Left out |
| --- | --- | --- |
| `from`, `to` | the two widths: a breakpoint name, a number of px or a rem text | the theme's first and last breakpoint, named in a note (`value.fluid-range`) |
| `base` | the seed at the large end | the same seed |
| `ratio` | the ratio at the large end, so headings grow more than small text | the same ratio |
| `follow` | `"viewport"` or `"container"` ([Values](../reference/values.md#values-typography-fontSize-fluid-follow)) | `"viewport"` |

Also:

- `follow: "container"` grows with the nearest container instead of the window. It needs both `from` and `to`, in px or as a size of a container (`from: "@card/sm"`).
- Zoom: text that follows the window barely grows when a reader zooms in. The build warns (`value.fluid-zoom`) when the two ends of a font size are more than 2.5 times apart, as WCAG 1.4.4 asks that text can reach 200%.
- A step whose large end is the smaller one shrinks as the window grows; a note says so (`value.fluid-shrinks`).
- A size between two others (`lead` above) starts at the first one's small size and ends at the second one's large size. Two plain numbers for one size have no form of their own: give each end a token, or write the text yourself (`"clamp(40px, 2rem + 2vw, 72px)"`).
- At runtime, [`retheme`](brands.md#brands-at-run-time) changes the small seed and works out every step again. The large seed moves only in a `live` scale; in any other, change it with a brand or a child theme.
- A mode or a brand changes one field (`fluid: { base: 22 }`) or stops the growth (`fluid: null`). A child theme that writes `fluid: null` on a growing scale stops it in its parent's modes and brands too. To keep one brand growing, write `fluid` in that brand of the child, with its `from` and `to`: the range above it is gone too. A value for a width (`at`) and a pinned step are plain sizes.
- A live scale prints both seeds as variables (`--acme-text-px`, `--acme-text-fluid-base`), so setting either in CSS moves every step.
- A `clamp()` you write yourself (`hero: "clamp(2rem, 5vw, 4rem)"`) stays as written and follows no seed.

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

The `base` may be a reference, so one token seeds the scale: `fontSize: { base: ref("typography.fontSize.root"), root: 16, scale: "major-third" }` prints `--acme-text: var(--acme-text-root)`. It must be a number or a length: a text such as `"clamp(1rem, 2vw, 2rem)"` cannot grow a scale (`build.generator-invalid`: a scale grows from a number).

A [mode](#add-a-density-mode) may change a step's value and the scale's `base` and `scale`, but never add a step the scale does not have (`build.token-mode-adds`: a mode never adds a token).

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

### Work out a size from another

A size, a line height or letter spacing may be worked out from another token, so a change to the source follows. `multiply(source, factor)` and `add(source, amount)` print a `calc()` over the source's variable. What `add` takes follows the source: a length on a size or letter spacing (`"2px"`), a plain number on a line height (`0.1`). `round` works on all three, and `pow` on a line height only (all in [Functions](../reference/functions.md)).

```ts theme
import { add, multiply } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontSize: {
      base: 16,
      scale: "major-third",
      display: multiply("typography.fontSize.2xl", 1.5), // 1.5 times the 2xl step
      snug: add("typography.fontSize.sm", "2px"), // 2px more than sm
    },
    lineHeight: { base: 1.5, loose: multiply("typography.lineHeight", 1.2) },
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
  --acme-text-display: calc(var(--acme-text-2xl) * 1.5);
  --acme-text-snug: calc(var(--acme-text-sm) + 0.125rem);
  --acme-leading: 1.5;
  --acme-leading-loose: calc(var(--acme-leading) * 1.2);
}
```

<!-- level: team personas=3,4 -->
## Text styles you reuse

A text style is a [mixin](../start/glossary.md#rule-glossary-mixin) of `typography` (`typography.mixins.body`), a named bundle of type settings. A [component](../start/glossary.md#rule-glossary-component) pulls it in with `use`, and a style may use another; its own settings win.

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

A text style may be a group of styles, a name that holds several: `typography.mixins.heading.h1` and `.h2` are two mixins, used as `use: ["typography.mixins.heading.h1"]`. A style takes what a part takes beside `css`: `at` (a width), `states` (`hover`), `pseudo` (`before`), `apply` (utility words) and `use`. A note, `$description`, goes on a style that has settings, not on a group (the group's own `$description` is refused as an unknown key).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  typography: {
    fontSize: { base: 16, scale: "major-third" },
    mixins: {
      heading: {
        h1: {
          css: { fontSize: ref("typography.fontSize.2xl"), fontWeight: 700 },
          at: { md: { css: { fontSize: ref("typography.fontSize.xl") } } },
        },
        h2: { css: { fontSize: ref("typography.fontSize.xl") } },
      },
      link: {
        css: { textDecoration: "underline" },
        states: { hover: { css: { textDecoration: "none" } } },
        pseudo: { before: { css: { content: '"→ "' } } },
      },
    },
  },
  components: {
    title: { use: ["typography.mixins.heading.h1"] },
    anchor: { use: ["typography.mixins.link"] },
  },
} satisfies RawThemeInput;
```

The widths, the hover and the pseudo-element print in the rules of the parts that use the styles:

```css output
.acme-title {
  font-size: var(--acme-text-2xl);
  font-weight: 700;
}

.acme-anchor {
  text-decoration: underline;
}

.acme-anchor::before {
  content: "→ ";
}

@media (width >= 768px) {
  .acme-title {
    font-size: var(--acme-text-xl);
  }
}

@media (hover: hover) {
  .acme-anchor:where(:hover) {
    text-decoration: none;
  }
}
```

A style used by a part may also change at a width through `when: [{ if: { at: "md" }, css: { … } }]`. A mode condition in a style (`if: { mode: … }`) is not built yet for a part or a global element: the build skips the entry and warns (`build.not-yet`), so put the mode entry on the part that uses the style. In a class that [`utilities.mixins`](utility-classes.md#a-mixin-as-a-class) prints, it works.

<!-- level: advanced personas=5,6 -->
## Units, modes and brands

Change the unit the sizes print in, re-value them under a mode, or give a brand its own type.

### Units

A number is px. `rootSize` says what `1rem` is on your page, once, at the top: a page whose `html` is 62.5% has `rootSize: 10`, and 16 prints as `1.6rem`. A px string in a size follows the slot's unit like a number: `"12px"` prints `0.75rem` (`1.2rem` at `rootSize: 10`); a `{ literal: "12px" }` prints as written, `12px`. A string in any other unit (`rem`, `em`, `%`) or a function such as `clamp()` prints as written. To print a px size, set the slot's [`unit`](../reference/values.md#values-typography-letterSpacing-unit) to `"px"`, which changes the whole slot: `"px"` or `"rem"` for a size (default `rem`), `"em"` or `"px"` for letter spacing (default `em`) ([Values](../reference/values.md#values-typography-fontSize-unit)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  rootSize: 10, // html is 62.5%: 1rem = 10px
  typography: {
    fontSize: {
      base: 16,
      scale: "major-third",
      legal: "0.6875rem", // a rem string is printed as written
    },
    letterSpacing: { unit: "px", tight: -0.5, wide: 0.6 }, // px, not em
  },
} satisfies RawThemeInput;
```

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

### Add a density mode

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

A size you write by hand takes a `modes` table too, on the size itself, with the value of each mode value. Write the size as an object with `base`, and give a mode value a number, a reference, or an object with its own `base` and its own width (`at`). Two modes on one size nest as on [Modes](modes.md#combine-two-modes). The table may change a size the theme has; a size it does not have is an error (`build.token-mode-adds`).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  typography: {
    fontSize: {
      base: 16,
      title: { base: 24, modes: { density: { compact: 20 } } },
      // under compact: 11px, and 12px from md up
      caption: { base: 12, modes: { density: { compact: { base: 11, at: { md: 12 } } } } },
    },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-density="compact"] {
  --acme-text-title: 1.25rem;
  --acme-text-caption: 0.6875rem;
  --acme-density-default: var(--_,);
  --acme-density-compact: initial;
  --acme-_pad-density-1: 0;
}

@media (width >= 768px) {
  [data-acme-density="compact"] {
    --acme-text-caption: 0.75rem;
  }
}
```

Also:

- A single size on a mode of its own: `control: { base: ref("typography.fontSize.md"), modes: { size: { sm: ref("typography.fontSize.sm"), lg: ref("typography.fontSize.lg") } } }` (the mode `size` is registered in `modes`, with `default: "md"`).

### Give brands their own type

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

### A family that needs quotes

```ts theme fails
export default {
  typography: { fontFamily: "Source Sans 3, sans-serif" },
};
```

```txt
theme.ts: error[shape.out-of-range] typography.fontFamily: the family "Source Sans 3" has "3", which is not an identifier, so it needs quotes; write "'Source Sans 3'" in quotes
```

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

### A font file with no leading slash

```ts theme fails
export default {
  typography: { fontFamily: "Inter", fontFaces: { Inter: "fonts/inter.woff2" } },
};
```

```txt
theme.ts: error[value.relative-src] typography.fontFaces.Inter: the src "fonts/inter.woff2" is relative, and a face is printed after fontsBase; write a path from the root ("/fonts/inter.woff2"), which fontsBase is put in front of, or a full URL (https://…)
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
