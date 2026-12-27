# Globals
<!-- template: concept -->

The rules of your theme that sit on plain elements: a reset, the page colours, the look of links and headings, a focus ring on everything.

Each one prints as an ordinary CSS rule on a tag or a selector (`body`, `a`, `h1`) and reads your tokens, so a page with no classes at all still follows the theme, and a plain `<h1>` is sized from your type scale instead of by hand.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontSize: { base: 16, scale: "major-third" },
  },
  colors: { text: "#111827", surface: "#ffffff" },
  globals: {
    // box model, margins, images that fit; headings from the scale
    reset: true,

    // the page's text and background
    themeSurface: { color: ref("colors.text"), background: ref("colors.surface") },
  },
} satisfies RawThemeInput;
```

```html preview
<h1>A page with no classes</h1>
<h2>Sized from the scale</h2>
<p>Headings sized from your scale, text and background from the theme.</p>
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. The `scale` of the type is a ratio, here 1.25; the named ratios are in [Values](../reference/values.md#values-typography-fontSize-scale).

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `reset: true` | [a reset, and headings sized from your scale](#the-reset) | Start |
| `fontSize` without a `scale` | [headings sized by mixins you write](#size-the-headings-yourself) | Start |
| `reducedMotion: true` | [one rule for visitors who ask for less motion](#less-motion-for-visitors-who-ask) | Start |
| `themeSurface` | [the page's text and background colour](#the-page-colours) | Start |
| `elements: { body }` | [a rule on any tag or selector](#rules-on-plain-elements) | Start |
| `apply`, `at` on an element | [utility words and a group of widths on an element](#write-an-element-as-utility-words) | Start |
| `"*"`, `"article p"` | [rules on any selector](#match-any-selector) | Start |
| `a: { states }` | [hover and focus on a link](#style-a-link-with-its-states) | Team |
| `h1: { use }` | [text styles on headings](#use-text-styles-on-headings) | Team |
| `themeSurface` and a pair | [a dark page, and a dark panel inside a light one](#make-a-dark-page-and-a-dark-panel) | Team |
| `a: { axes }` | [an element with choices](#give-an-element-choices) | Advanced |
| `when` on an element | [a rule from a width up, or for print](#change-an-element-from-a-width-or-for-print) | Advanced |
| `"::selection"`, `pseudo` | [a pseudo-element](#style-a-pseudo-element) | Advanced |
| `themeSurface` and a brand | [a brand that repaints the page](#repaint-the-page-in-a-brand) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

**Also works here:**

- Mixins: `use: ["typography.mixins.heading"]` on an element, and on a state of one ([Use text styles on headings](#use-text-styles-on-headings)).
- Words: `apply` on an element, with `hover:` and width prefixes ([Write an element as utility words](#write-an-element-as-utility-words)).
- Conditions: `when` with `at`, `env`, `mode`, `state`, `has`, `container` and, for an element with `axes`, `axis`; `at` as a group of widths.
- Notes: `$description` and `$extensions` on an element.

<!-- level: start personas=1 -->
## The reset

`reset` takes one of three sets, or `false` for none; `true` is `"reset"`. Their rules are written with `:where()`, so their specificity is zero and any CSS of yours wins over them.

| `reset` | What it prints |
| --- | --- |
| `"reset"` | a classic reset: a box model that includes the border; margin, padding, border and font reset on every element; lists without markers; images as blocks that fit their box |
| `"normalize"` | a light touch: the same box model, no margin on `body`, headings at weight 700, images that fit their box |
| `"preflight"` | a fuller reset: a solid zero-width border on every element, no margins on the text blocks, headings at the text size, links and form controls that inherit colour and font, lists without markers, images as blocks |
| `false` | nothing |

All three are in [Values](../reference/values.md#values-globals-reset).

### Size the headings from your scale

The reset also sets your headings, from the top of your type scale: `h1` is the largest step, and `h4` to `h6` are the base step, so none is ever smaller than body text. All of them are bold. The Quick start does this; its `h3` rule is `font-size: var(--acme-text-lg)`.

Headings need a generated scale. A theme with a hand-set `fontSize` and no `scale`, such as the one `init` writes, gets the reset with no heading sizes and a `build.reset-headings` warning. Give it a `scale`, or size the headings yourself, as below.

### Size the headings yourself

A theme written from a design file often has hand-set sizes and no `scale`. The reset then has no steps to give the headings, so each heading takes its size from a mixin you write. The warning stays until all six headings have a size; here `h4` to `h6` have none, so it is kept. The reset still sets every heading to bold, from your `bold` weight if you have one.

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

<!-- level: start personas=1 -->
## The page colours

`themeSurface` paints the page: the text colour and the background, from two colour tokens, as in the Quick start. It is opt-in, so a theme that does not want a page colour sets none. The rule prints on `:root`.

### Make a dark page and a dark panel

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

### Repaint the page in a brand

A [brand](brands.md) sets values only. The surface rule also prints on every brand's scope element, so a brand that re-values the colours repaints its own section, text and background, with no rule of its own: the brand writes its values and nothing else, and this is the only rule that paints them. A link reads its colours by `ref()`, so it follows the brand too.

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
:root,
[data-acme-brand] {
  color: var(--acme-color-text);
  background-color: var(--acme-color-surface);
}
```

```html
<section data-acme-brand="ocean">Ocean text on an ocean background, and an ocean link.</section>
```

<!-- level: start personas=1 -->
## Less motion for visitors who ask

`globals: { reducedMotion: true }` prints one rule that takes every animation in Refract's layers to almost nothing for visitors whose system asks for less motion; your own unlayered CSS is not touched ([Animation](animation.md#less-motion-for-everyone-who-asks)). `"scoped"` prints it inside the theme's root only, for a theme added to an existing app, and needs the `root` option of the config set to that root (`root: ".app"`): with the default `:root` it reaches the whole page, and the build notes it (`build.scoped-root`) ([Values](../reference/values.md#values-globals-reducedMotion)).

<!-- level: start personas=1 -->
## Rules on plain elements

`elements` maps a selector to the rules of that element. Its `css` is camelCase properties, and a value reads a token with `ref()`. A [child theme](child-themes.md) states only the values it changes, such as one declaration of one element, and everything else of the element stays.

### Style one element

This one sets the page's font and line height from your typography.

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

```html preview caption="plain paragraphs in the theme's font and line height"
<p style="margin:0; padding:12px 16px; background:#fff; color:#1f2937">A paragraph with no class: the <code>body</code> rule gives it the font and the line height of the theme, so a long paragraph keeps the same rhythm as the rest of the page and wraps onto a second line here.</p>
```

```css output
body {
  font-family: var(--acme-font);
  line-height: var(--acme-leading);
}
```

### Style a link with its states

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

### Use text styles on headings

An element takes a [mixin](../start/glossary.md#rule-glossary-mixin) with `use`, so headings and body text read the text styles you named in [Typography](typography.md#text-styles-you-reuse). The element's `use` wins over the reset's size for the same property, and the element's own `css` wins over its mixins: `h2` asks for the regular weight where the heading style is semibold. A property the mixin does not set keeps the reset's value, as `h3` would keep its size.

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

### Match any selector

The key of an element is any CSS selector list: tags, `*`, `:root`, attribute selectors, descendants. A state key on `*` gives every element a focus ring, and the ring is a mixin, so a component can use the same one. Write the state as a key, never as `a:hover` in the selector: the build warns (`shape.selector-state`) and names the state key to write.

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

### Change an element from a width or for print

An element takes `when` entries like a part: `at` holds from a [breakpoint](breakpoints.md) up, and `env` is a condition of the visitor's setting or output, such as `print` (the values are in [Components](components.md#style-for-the-visitors-setting-or-print) and [Values](../reference/values.md#values-colors-mixins-when-if-env)). The first sets a larger size from `md`, and the second hides the navigation on paper. `env: "reduced-motion"` beats the floor on that element, and `forced-colors` is the other one. A `mode` condition works the same way, such as a dimmer image in dark; prefer a token pair where a token can hold the difference, because a condition prints a variable and the build notes it.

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

### Write an element as utility words

An element takes `apply` as well as `css`: a line of [utility words](utilities.md) that print the rules `css` would. A word under `hover:` or a width, such as `md:p-md`, prints under that state or width, like it does on a part. `at` is the other way to change an element from a width: a group of widths, each with its own `css` (or `apply`).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: { spacing: { sm: 8, md: 16 } },
  colors: { link: "#2563eb", muted: "#6b7280" },
  globals: {
    elements: {
      a: { apply: "text-link hover:text-muted md:p-md", css: { textDecoration: "underline" } },
      p: {
        css: { marginBlockEnd: ref("layout.spacing.sm") },
        at: { md: { css: { marginBlockEnd: ref("layout.spacing.md") } } },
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

@media (width >= 768px) {
  a {
    padding: var(--acme-spacing-md);
  }
}

@media (hover: hover) {
  a:where(:hover) {
    color: var(--acme-color-muted);
  }
}

p {
  margin-block-end: var(--acme-spacing-sm);
}

@media (width >= 768px) {
  p {
    margin-block-end: var(--acme-spacing-md);
  }
}
```

An element takes `name`, `css`, `apply`, `use`, `when`, `pseudo`, `states`, `at`, and `axes` with a `name`. What a component has and an element has not:

- Works: a `container` condition in `when`, `has`, `env`, `mode`, `at` and `state` conditions.
- Refused: `sets`, `vars` and `container` as keys of an element (`shape.unknown-key`), and `within` in a `when` (`condition.place`: "within reads a part of a component; a global element has no part").

### Give an element choices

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

An element with `axes` may also read them in `when`. With a second axis, `size`, this entry holds when both attributes are set: `when: [{ if: { axis: { kind: "subtle", size: "lg" } }, css: { textDecoration: "none" } }]` prints `a:where([data-acme-link-kind="subtle"][data-acme-link-size="lg"])`. An element without `axes` has none to read: `axis` there is `condition.place` ("an element's axis needs its name and axes"). Its other conditions (`state`, `at`, `env`, `mode`, `container`, `has`) work as on a part; `within` does not.

### Style a pseudo-element

A bare `"::selection"` key styles the selection, and a `pseudo` block on an element styles its pseudo-elements, any of [the names](../reference/values.md#pseudo-element-names): `input: { pseudo: { placeholder: { css: … } } }`. A `before` or `after` block must set `content` (`content: '""'` for a decorative box), as on [Components](components.md#add-a-pseudo-element), and a key that already ends in a pseudo-element cannot also carry a `pseudo` block (`build.pseudo-key`).

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A reset that is not one

```ts theme fails
export default {
  globals: { reset: "tailwind" },
};
```

```txt
theme.ts: error[shape.wrong-form] globals.reset: reset "tailwind" is not a reset; write "reset", "normalize" or "preflight" (true is the starter's "reset"), or false for none
```

### A token path written as a string

```ts theme fails
export default {
  colors: { text: "#111827" },
  globals: { elements: { body: { css: { color: "colors.text" } } } },
};
```

```txt
theme.ts: error[ref.literal-path] globals.elements.body.css.color: "colors.text" is a token path written as a string, and a string is a literal; write ref("colors.text") to read the token; for the text itself write { literal: "colors.text" }
```

## Next steps

- [Typography](typography.md): The type scale the reset sizes your headings from, and the text styles an element can use.
- [Brands](brands.md): Repaint a section of the page with a few values and one attribute.
- [Components](components.md): Parts with classes, for the things that are more than a plain element.
- [Colors](colors.md): The light and dark pairs and roles that the page colours read.

### Reference

- [Animation](animation.md#less-motion-for-everyone-who-asks): The reduced-motion floor, and how a part refines it.
- [States](states.md): The state names an element's `states` group takes.
- [DTCG import and export](../adapters/dtcg/export.md): Moving from a design tool or another system: it reads and writes the tokens that globals read.
