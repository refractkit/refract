# Globals

Globals are the rules of your theme that sit on plain elements, not on parts: a reset, the page colour, the look of links and headings, a focus ring on everything. Each one prints as an ordinary CSS rule on a tag or a selector (`body`, `a`, `h1`), so a page with no classes at all still looks right. You need this page when plain HTML should follow the theme, which is nearly always. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | solo, by hand ([persona 1](your-path.md#solo-by-hand-persona-1)) | a reset, one element, and the page colours |
| Generated | solo with seeds ([persona 2](your-path.md#solo-with-seeds-persona-2)) | none: the reset already reads your type scale |
| [Team](#team) | small and product teams ([personas 3–4](your-path.md#small-team-persona-3)) | a dark page, states on a link, text styles on headings, any selector |
| [Advanced](#advanced) | design-system and UI-library teams ([personas 5–6](your-path.md#design-system-team-persona-5)) | headings from hand-set sizes, an element with choices, widths and print, a brand |

Read down to the level that fits and stop there; [Your path](your-path.md#the-four-levels) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You turn on what you want and write the rest by hand.

### The reset

`reset: true` prints a small reset: borders, margins and padding at zero, a box model that includes the border, images that fit their box. It also sets your headings. They take their sizes from your type scale, from the top: `h1` is the largest step, and `h4` to `h6` are the base step, so none is ever smaller than body text. All of them are bold. The other values are `"normalize"` and `"preflight"`, which are the other two familiar sets, and `false`. Headings need a generated scale, as below: a theme with a hand-set `fontSize` and no `scale`, such as the one `init` writes, gets the reset with no heading sizes and a `build.reset-headings` warning. Give it a `scale`, or size the headings yourself ([Advanced](#headings-without-generated-sizes)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontSize: { base: 16, scale: "major-third" },
  },
  globals: { reset: true },
} satisfies RawThemeInput;
```

The reset's rules are written with `:where()`, so their specificity is zero and any CSS of yours wins over them.

```css output
:where(h1, h2, h3, h4, h5, h6) {
  font-size: inherit;
  font-weight: 700;
}

:where(ul, ol) {
  list-style: none;
}

:where(img, picture, video, canvas, svg) {
  display: block;
  max-width: 100%;
}

:where(h1) {
  font-size: var(--acme-text-2xl);
}

:where(h2) {
  font-size: var(--acme-text-xl);
}

:where(h3) {
  font-size: var(--acme-text-lg);
}
```

### One element

`elements` maps a selector to the rules of that element. Its `css` is camelCase properties, and a value reads a token with `ref()`. This one sets the page's font and line height from your typography.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: { base: "Inter, ui-sans-serif, system-ui, sans-serif" },
    lineHeight: { base: 1.5 },
  },
  globals: {
    elements: {
      body: {
        css: {
          fontFamily: ref("typography.fontFamily"),
          lineHeight: ref("typography.lineHeight"),
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
body {
  font-family: var(--acme-font);
  line-height: var(--acme-leading);
}
```

### The page colours

`themeSurface` paints the page: the text colour and the background, from two colour tokens. It is opt-in, so a theme that does not want a page colour sets none.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { text: "#111827", surface: "#ffffff" },
  globals: {
    themeSurface: { color: ref("colors.text"), background: ref("colors.surface") },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  color: var(--acme-color-text);
  background-color: var(--acme-color-surface);
}
```

<!-- level: team personas=3,4 -->
## Team

The theme says how plain elements look in each condition: dark, hovered, focused, a heading, a link.

### A dark page, and a dark panel

Give the two colours a light value and a dark one, as a [pair](../start/glossary.md#rule-glossary-pair), and the page follows the visitor's theme. The surface rule prints on the root, on every element that carries the theme attribute, and on every part that fixes the theme with `sets`, so a dark panel inside a light page paints itself dark.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { text: ["#111827", "#f3f4f6"], surface: ["#ffffff", "#0b1020"] },
  globals: {
    themeSurface: { color: ref("colors.text"), background: ref("colors.surface") },
  },
  components: {
    panel: { sets: { theme: "dark" }, css: { padding: 16 } },
  },
} satisfies RawThemeInput;
```

```css output
:root,
[data-acme-theme],
.acme-panel {
  color: var(--acme-color-text);
  background-color: var(--acme-color-surface);
}
```

```html
<div class="acme-panel">Dark, inside a light page.</div>
```

### States on a link

An element has the same `states` group as a part: `hover`, `focusVisible` and the rest, in camelCase. The build prints the selector, and puts the hover rule under `@media (hover: hover)`, so a tap leaves no hover behind.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { accent: "#6d28d9", link: { base: "#2563eb", hover: "#1d4ed8" } },
  globals: {
    elements: {
      a: {
        css: { color: ref("colors.link"), textDecoration: "underline" },
        states: {
          hover: { css: { color: ref("colors.link.hover") } },
          focusVisible: { css: { outlineStyle: "solid", outlineWidth: 2, outlineColor: ref("colors.accent"), outlineOffset: 2 } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
a {
  color: var(--acme-color-link);
  text-decoration: underline;
}

@media (hover: hover) {
  a:where(:hover) {
    color: var(--acme-color-link-hover);
  }
}

a:where(:focus-visible) {
  outline-style: solid;
  outline-width: 2px;
  outline-color: var(--acme-color-accent);
  outline-offset: 2px;
}
```

### Text styles on headings

An element takes a [mixin](../start/glossary.md#rule-glossary-mixin) with `use`, so headings and body text read the text styles you named in [Typography](typography.md#team). The element's `use` wins over the reset's size for the same property, and the element's own `css` wins over its mixins: `h2` asks for the regular weight where the heading style is semibold. A property the mixin does not set keeps the reset's value, as `h3` would keep its size.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontFamily: { base: "Inter, ui-sans-serif, system-ui, sans-serif", display: "'Fraunces', Georgia, serif" },
    fontSize: { base: 16, scale: "major-third" },
    fontWeight: { base: 400, semibold: 600 },
    lineHeight: { base: 1.5, tight: 1.15 },
    mixins: {
      heading: {
        css: {
          fontFamily: ref("typography.fontFamily.display"),
          fontWeight: ref("typography.fontWeight.semibold"),
          lineHeight: ref("typography.lineHeight.tight"),
        },
      },
      h1: { use: ["typography.mixins.heading"], css: { fontSize: ref("typography.fontSize.2xl") } },
      body: { css: { fontFamily: ref("typography.fontFamily"), lineHeight: ref("typography.lineHeight") } },
    },
  },
  globals: {
    reset: true,
    elements: {
      h1: { use: ["typography.mixins.h1"] },
      h2: { use: ["typography.mixins.heading"], css: { fontWeight: ref("typography.fontWeight") } },
      p: { use: ["typography.mixins.body"] },
    },
  },
} satisfies RawThemeInput;
```

```css output
h1 {
  font-family: var(--acme-font-display);
  font-weight: var(--acme-font-weight-semibold);
  line-height: var(--acme-leading-tight);
  font-size: var(--acme-text-2xl);
}

h2 {
  font-family: var(--acme-font-display);
  line-height: var(--acme-leading-tight);
  font-weight: var(--acme-font-weight);
}

p {
  font-family: var(--acme-font);
  line-height: var(--acme-leading);
}
```

### Any selector

The key of an element is any CSS selector list: tags, `*`, `:root`, attribute selectors, descendants. A state key on `*` gives every element a focus ring, and the ring is a mixin, so a component can use the same one. Write the state as a key, never as `a:hover` in the selector.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { accent: "#6d28d9" },
  borders: {
    width: { base: 1, thick: 2 },
    mixins: {
      "focus-ring": { css: { outlineStyle: "solid", outlineWidth: ref("borders.width.thick"), outlineColor: ref("colors.accent"), outlineOffset: 2 } },
    },
  },
  globals: {
    elements: {
      "h1, h2, h3": { css: { textWrap: "balance" } },
      "article p": { css: { marginBlockEnd: 16 } },
      'input[type="checkbox"]': { css: { accentColor: ref("colors.accent") } },
      "*": { states: { focusVisible: { use: ["borders.mixins.focus-ring"] } } },
    },
  },
} satisfies RawThemeInput;
```

```css output
h1, h2, h3 {
  text-wrap: balance;
}

article p {
  margin-block-end: 16px;
}

input[type="checkbox"] {
  accent-color: var(--acme-color-accent);
}

*:where(:focus-visible) {
  outline-style: solid;
  outline-width: var(--acme-border-width-thick);
  outline-color: var(--acme-color-accent);
  outline-offset: 2px;
}
```

<!-- level: advanced personas=5,6 -->
## Advanced

Headings can come from sizes you set by hand, an element can offer choices, a rule can follow the width or the printed page, and a brand can repaint the page.

### Headings without generated sizes

A theme written from a design file often has hand-set sizes and no `scale`. The reset then has no steps to give the headings, so it sets none: the build warns of it (`build.reset-headings`), and each heading takes its size from a mixin you write. The warning stays until all six headings have a size; here `h4` to `h6` have none, so it is kept. The reset still sets every heading to bold, from your `bold` weight if you have one.

```ts theme expect=build.reset-headings
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontSize: { sm: 14, md: 16, lg: 20, xl: 28, "2xl": 36 },
    fontWeight: { base: 400, bold: 700 },
    mixins: {
      h1: { css: { fontSize: ref("typography.fontSize.2xl") } },
      h2: { css: { fontSize: ref("typography.fontSize.xl") } },
      h3: { css: { fontSize: ref("typography.fontSize.lg") } },
    },
  },
  globals: {
    reset: true,
    elements: {
      h1: { use: ["typography.mixins.h1"] },
      h2: { use: ["typography.mixins.h2"] },
      h3: { use: ["typography.mixins.h3"] },
    },
  },
} satisfies RawThemeInput;
```

```css output
h1 {
  font-size: var(--acme-text-2xl);
}

h2 {
  font-size: var(--acme-text-xl);
}

h3 {
  font-size: var(--acme-text-lg);
}
```

### An element with choices

`name` and `axes` give an element alternatives that markup picks with an attribute, as a component has. The attribute is `data-<prefix>-<name>-<axis>`. The first value of an axis is the default, in force when the attribute is missing; the others hold their own `css` and `states`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { link: { base: "#2563eb", hover: "#1d4ed8" }, muted: "#6b7280" },
  globals: {
    elements: {
      a: {
        name: "link",
        axes: {
          kind: {
            default: {},
            subtle: {
              css: { color: ref("colors.muted"), textDecoration: "none" },
              states: { hover: { css: { color: ref("colors.muted"), textDecoration: "underline" } } },
            },
          },
        },
        css: { color: ref("colors.link"), textDecoration: "underline" },
        states: { hover: { css: { color: ref("colors.link.hover") } } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
a {
  color: var(--acme-color-link);
  text-decoration: underline;
}

a:where([data-acme-link-kind="subtle"]) {
  color: var(--acme-color-muted);
  text-decoration: none;
}
```

```html
<a href="/docs" data-acme-link-kind="subtle">Docs</a>
```

### A width, and the printed page

An element takes `when` entries like a part: `at` holds from a [breakpoint](breakpoints.md) up, and `env` is a condition of the visitor's setting or output, such as `print`. The first sets a larger size from `md`, and the second hides the navigation on paper.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  typography: { fontSize: { base: 16, scale: "major-third" } },
  globals: {
    elements: {
      p: {
        css: { fontSize: ref("typography.fontSize.md") },
        when: [{ if: { at: "md" }, css: { fontSize: ref("typography.fontSize.lg") } }],
      },
      nav: { when: [{ if: { env: "print" }, css: { display: "none" } }] },
    },
  },
} satisfies RawThemeInput;
```

```css output
p {
  font-size: var(--acme-text-md);
}

@media (width >= 768px) {
  p {
    font-size: var(--acme-text-lg);
  }
}

@media print {
  nav {
    display: none;
  }
}
```

### A brand that repaints the page

A [brand](../start/first-hour.md#a-brand-on-a-section) sets values only. The surface rule also prints on every brand's scope element, so a brand that re-values the colours repaints its own section, text and background, with no rule of its own. The link reads its colours by `ref()`, so it follows the brand too.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { text: "#111827", surface: "#ffffff", link: { base: "#2563eb", hover: "#1d4ed8" } },
  globals: {
    themeSurface: { color: ref("colors.text"), background: ref("colors.surface") },
    elements: {
      a: { css: { color: ref("colors.link"), textDecoration: "underline" }, states: { hover: { css: { color: ref("colors.link.hover") } } } },
    },
  },
  brands: {
    ocean: { colors: { text: "#0c4a6e", surface: "#e0f2fe", link: { base: "#0369a1", hover: "#075985" } } },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="ocean"] {
  --acme-color-text: oklch(0.3912 0.0845 240.8759);
  --acme-color-surface: oklch(0.9514 0.025 236.8242);
  --acme-color-link: oklch(0.5 0.1193 242.749);
  --acme-color-link-hover: oklch(0.4434 0.1 240.7897);
}
```

```css output
:root,
[data-acme-brand] {
  color: var(--acme-color-text);
  background-color: var(--acme-color-surface);
}
```

```html
<section data-acme-brand="ocean">Ocean text on an ocean background, and an ocean link.</section>
```

Moving from a design tool or another system? [DTCG import and export](../reference/dtcg-and-migrate.md) reads and writes the tokens that globals read. A [child theme](../start/glossary.md#rule-glossary-child-theme) states only the values it changes, such as one declaration of one element, and everything else of the element stays. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- `reducedMotion: true`, one rule that takes every animation in Refract's layers to almost nothing for visitors who ask (your own unlayered CSS is not touched) ([Animation](animation.md#less-motion-for-everyone-who-asks)), and `"scoped"`, which prints it inside the theme's root only, for a theme added to an existing app.
- A `mode` condition on an element, such as a dimmer image in dark. Prefer a token pair where a token can hold the difference; a condition prints a variable and the build notes it.
- Pseudo-elements: a bare `"::selection"` key, and a `pseudo` block per element (`input: { pseudo: { placeholder: { css: … } } }`).
- Other conditions on an element: `env: "reduced-motion"`, which beats the floor on that element, and `forced-colors`.
