# Brands
<!-- template: concept -->

A few values written on top of your theme and switched on by one attribute.

A section in another colour, a partner's logo bar, a client's white-label look: each is a brand, and everything that follows from a changed value is worked out again for it at build time, so there is no script and no second theme file.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  components: {
    button: { css: { background: ref("colors.brand"), color: ref("colors.white") } },
  },
  brands: {
    // changes the brand colour and nothing else
    ocean: { colors: { brand: "#0369a1" } },
  },
} satisfies RawThemeInput;
```

```html preview
<button class="acme-button">Violet</button>
<section data-acme-brand="ocean">
  <button class="acme-button">Blue</button>
</section>
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. The button reads the brand colour, so one rule serves every brand, and the brand is one attribute on any element.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `brands: { ocean }` | [a brand with a few values](#write-a-brand) | Start |
| `data-acme-brand="ocean"` | [a section that reads the brand's values](#switch-a-brand) | Start |
| `scope({ brand })` | [the attribute written for you, typed by your brands](#set-a-brand-from-your-app) | Team |
| a new seed in a brand | [a whole palette or scale made again](#brands-from-a-seed) | Generated |
| a pair, a table cell | [dark values, and a mode's cells, in a brand](#dark-values-and-modes-in-a-brand) | Team |
| the forms a brand accepts | [what a brand may hold](#what-a-brand-may-hold) | Advanced |
| `route: "island"` | [a brand in a file of its own](#print-a-brand-in-its-own-file) | Advanced |
| a child theme | [a look that needs a rule of its own](#write-a-rule-for-one-brand) | Advanced |
| `retheme` | [a brand no build knows](#brands-at-run-time) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

**Also works here:**

- Functions ([the list](../reference/functions.md)): any function on a token the theme has (`alpha`, `shift`, `adjust`, `contrast` on a colour; `multiply`, `add` on a number or a length), and ``tokens`…` `` ([What a brand may hold](#what-a-brand-may-hold)).
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): a plain value, a pair, `{ var }`, and `{ external }` when the theme sets an `external.prefix`; a role's `{ palette }`, to read another palette.
- Modes and widths: a pair, a cell of a mode's table, an `at` entry and a token's `when` of widths ([Dark values and modes in a brand](#dark-values-and-modes-in-a-brand)).
- Ladder options in a brand: `anchor` and `at` ([Pin a shade in a brand](#pin-a-shade-in-a-brand)); a brand may change the curve, but not add a label.
- A brand holds no mixin, part or rule: those are a [child theme](#write-a-rule-for-one-brand).
- Notes: `$description` on a brand's token, as on the theme's.

<!-- level: start personas=1 -->
## Write a brand

A brand is a name and the values it changes. Everything else is the theme's, and a path the brand does not write keeps the theme's value. The Quick start brand prints one block, and the theme prints the rest as before:

```css output
[data-acme-brand="default"] {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
}

[data-acme-brand="ocean"] {
  --acme-color-brand: oklch(0.5 0.1193 242.749);
}
```

`default` is the theme's own values; [Switch a brand](#switch-a-brand) shows how a section goes back to them.

### Change more than a colour

A brand may change any token that the theme already has: a font, a spacing, a radius.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  typography: { fontFamily: { heading: "Inter, sans-serif" } },
  layout: { spacing: { md: 16 } },
  components: {
    card: {
      css: {
        padding: ref("layout.spacing.md"),
        fontFamily: ref("typography.fontFamily.heading"),
        borderColor: ref("colors.brand"),
      },
    },
  },
  brands: {
    forest: {
      colors: { brand: "#047857" },
      typography: { fontFamily: { heading: "Georgia, serif" } },
      layout: { spacing: { md: 20 } },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the same card in the default brand and in forest"
<div style="display:flex; gap:12px; flex-wrap:wrap; padding:16px; background:#f3f4f6; font-size:13px">
  <div class="acme-card" style="background:#fff; color:#1f2937; border-width:2px; border-style:solid">Default</div>
  <div data-acme-brand="forest"><div class="acme-card" style="background:#fff; color:#1f2937; border-width:2px; border-style:solid">Forest</div></div>
</div>
```

```css output
[data-acme-brand="forest"] {
  --acme-color-brand: oklch(0.5081 0.1049 165.6121);
  --acme-font-heading: Georgia, serif;
  --acme-spacing-md: 20px;
}
```

The card reads the same three variables in every brand, so it needs no rule of its own.

<!-- level: start personas=1 -->
## Switch a brand

The brand is one attribute, on any element: everything inside it reads the brand's values, and the rest of the page keeps the theme's. A brand inside a brand wins, whichever way round; an island wins inside another island only when its theme `extends` that one's. To go back to the theme's own values inside a brand that is not an island, set the brand `default`: `data-acme-brand="default"` (`scope("default")` writes it). Nothing is recomputed in a script: switching a brand is setting an attribute, as for a [mode](modes.md).

The Quick start markup shows it: the first button is violet, and the one inside `data-acme-brand="ocean"` is blue.

<!-- diagram: brands -->

### Set a brand from your app

`scope()` writes the attribute for you and is typed by your brands, so a misspelt brand is an error in your editor. It also takes a mode when the theme has one, so one object sets both: `scope({ brand: "forest", theme: "dark" })`.

```tsx
import { scope } from "@refract-theme";

export const Page = () => (
  <html {...scope({ brand: "forest" })}>
    <body>
      <section {...scope("forest")}>Forest inside.</section>
    </body>
  </html>
);
```

> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path. [Your framework](../start/your-framework.md) has each framework's line.

To avoid a flash of the wrong brand, render the attribute on the `<html>` tag on the server, the way you would write a mode from a cookie. A dialog or menu that renders into `body` leaves the section it was opened from, so a brand set on that section does not reach it: put the brand on `<html>`, or give the portal a host that carries it (`portalHost()`).

<!-- level: generated personas=2 -->
## Brands from a seed

Write a seed, and the brand makes the rest.

### Give a brand a new seed

When the theme's colour is a [ladder](../start/glossary.md#rule-glossary-ladder), a brand writes just a new seed and the whole ladder, `brand-50` to `brand-950`, is made again around it. The text colour on the brand, `brand.on`, is picked again between white and ink, so it stays readable. The button reads steps and the pick, never a hex, so it follows. `contrast` is one of the [colour functions](../reference/functions.md#contrast).

```ts theme
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: { ladder: "#6d28d9", on: contrast("colors.brand.700", [ref("colors.white"), ref("colors.ink")]) },
    white: "#ffffff",
    ink: "#0e1117",
  },
  components: {
    button: {
      css: { background: ref("colors.brand.700"), color: ref("colors.brand.on") },
      states: { hover: { css: { background: ref("colors.brand.800") } } },
    },
  },
  brands: {
    ocean: { colors: { brand: "#0369a1" } },
  },
} satisfies RawThemeInput;
```

The brand prints the whole ladder around its seed, and `brand-on`, the text colour on the brand, re-picked.

```css output
[data-acme-brand="ocean"] {
  --acme-color-brand: oklch(0.5 0.1193 242.749);
  --acme-color-brand-50: oklch(0.975 0.0129 242.749);
  --acme-color-brand-100: oklch(0.9468 0.0277 242.749);
  --acme-color-brand-200: oklch(0.895 0.0558 242.749);
  --acme-color-brand-300: oklch(0.8292 0.093 242.749);
  --acme-color-brand-400: oklch(0.7445 0.1193 242.749);
  --acme-color-brand-500: oklch(0.6599 0.1193 242.749);
  --acme-color-brand-600: oklch(0.5752 0.1193 242.749);
  --acme-color-brand-700: oklch(0.5 0.1193 242.749);
  --acme-color-brand-800: oklch(0.41 0.0987 242.749);
  --acme-color-brand-900: oklch(0.32 0.077 242.749);
  --acme-color-brand-950: oklch(0.23 0.0554 242.749);
  --acme-color-brand-on: oklch(1 0 0);
}
```

### Give a brand a new spacing or type seed

A seed of spacing or of the type scale works the same way (a `scale` is a named ratio, a number or a map of factors: [Values](../reference/values.md#values-typography-fontSize-scale)): the brand writes the seed and every step is worked out again. `roomy` makes the spacing base 5, so `md` (four times the base) is 20px, and the type ratio larger.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: { fontSize: { base: 16, scale: "major-third" } },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    card: { css: { padding: ref("layout.spacing.md"), fontSize: ref("typography.fontSize.lg") } },
  },
  brands: {
    roomy: { layout: { spacing: { base: 5 } }, typography: { fontSize: { scale: "perfect-fourth" } } },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="roomy"] {
  --acme-text-xs: 0.5625rem;
  --acme-text-sm: 0.75rem;
  --acme-text-md: 1rem;
  --acme-text-lg: 1.3125rem;
  --acme-text-xl: 1.75rem;
  --acme-text-2xl: 2.375rem;
  --acme-spacing: 5px;
  --acme-spacing-sm: 10px;
  --acme-spacing-md: 20px;
  --acme-spacing-lg: 30px;
}
```

### A seed far from the middle

A brand's seed takes the shade the theme's seed has: the shade nearest the theme seed's own lightness (700 here, the shade nearest `#6d28d9`), or the [`anchor`](../reference/values.md#values-colors-ladder-anchor) the theme set. A reference as the brand's seed (`{ ref: "colors.sea" }`) takes that shade too. A seed far from the lightness of that shade, such as a pale yellow, squeezes the shades around it, and the build warns and names the fix: tell the ladder which shade the seed is. `{ base, ladder: { anchor: 200 } }` makes the seed `brand-200`, and the shades spread around it.

```ts theme expect=value.far-seed
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: { ladder: "#6d28d9", on: contrast("colors.brand.700", [ref("colors.white"), ref("colors.ink")]) },
    white: "#ffffff",
    ink: "#0e1117",
  },
  brands: {
    // a light yellow as a bare seed: the build warns that it is nearest 200
    sunrise: { colors: { brand: "#facc15" } },
    // the same yellow, told it is the 200 shade: no warning
    honey: { colors: { brand: { base: "#facc15", ladder: { anchor: 200 } } } },
  },
} satisfies RawThemeInput;
```

With a bare seed, `sunrise`'s 700 shade is the light yellow and the text colour on it is dark ink:

```css output
[data-acme-brand="sunrise"] {
  --acme-color-brand: oklch(0.8606 0.1731 91.9357);
  --acme-color-brand-50: oklch(0.975 0.0344 91.9357);
  --acme-color-brand-100: oklch(0.9682 0.0438 91.9357);
  --acme-color-brand-200: oklch(0.9557 0.061 91.9357);
  --acme-color-brand-300: oklch(0.9399 0.0829 91.9357);
  --acme-color-brand-400: oklch(0.9195 0.1112 91.9357);
  --acme-color-brand-500: oklch(0.8991 0.1397 91.9357);
  --acme-color-brand-600: oklch(0.8787 0.1685 91.9357);
  --acme-color-brand-700: oklch(0.8606 0.1731 91.9357);
  --acme-color-brand-800: oklch(0.6504 0.133 91.9357);
  --acme-color-brand-900: oklch(0.4402 0.09 91.9357);
  --acme-color-brand-950: oklch(0.23 0.0471 91.9357);
  --acme-color-brand-on: oklch(0.1773 0.0133 264.1497);
}
```

With the anchor, `honey`'s 700 shade is a deeper gold, so `brand-on` is white, and `brand-200` is the yellow:

```css output
[data-acme-brand="honey"] {
  --acme-color-brand: oklch(0.8606 0.1731 91.9357);
  --acme-color-brand-50: oklch(0.975 0.0344 91.9357);
  --acme-color-brand-100: oklch(0.9346 0.0866 91.9357);
  --acme-color-brand-200: oklch(0.8606 0.1731 91.9357);
  --acme-color-brand-300: oklch(0.7937 0.1623 91.9357);
  --acme-color-brand-400: oklch(0.7077 0.1448 91.9357);
  --acme-color-brand-500: oklch(0.6217 0.1272 91.9357);
  --acme-color-brand-600: oklch(0.5357 0.1096 91.9357);
  --acme-color-brand-700: oklch(0.4593 0.0939 91.9357);
  --acme-color-brand-800: oklch(0.3829 0.0783 91.9357);
  --acme-color-brand-900: oklch(0.3064 0.0627 91.9357);
  --acme-color-brand-950: oklch(0.23 0.0471 91.9357);
  --acme-color-brand-on: oklch(1 0 0);
}
```

### Pin a shade in a brand

A brand's ladder takes `anchor` and `at`, as the theme's does ([Control the steps](colors.md#control-the-steps)): the seed is kept on a step, and a shade is pinned in this brand only. A brand may also write `curve` and the ladder is stepped again; only a label the theme's ladder does not make is refused (`merge.scoped-structure`).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { base: "#6d28d9", ladder: { labels: [200, 700, 900] } } },
  brands: {
    // the pale seed is the 200 shade, and the 900 shade is pinned in this brand only
    honey: { colors: { brand: { base: "#facc15", ladder: { anchor: 200, at: { 900: { l: 30 } } } } } },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="honey"] {
  --acme-color-brand: oklch(0.8606 0.1731 91.9357);
  --acme-color-brand-200: oklch(0.8606 0.1731 91.9357);
  --acme-color-brand-700: oklch(0.4593 0.0939 91.9357);
  --acme-color-brand-900: oklch(0.3 0.0614 91.9357);
}
```

<!-- level: team personas=3,4 -->
## Dark values and modes in a brand

The brand keeps the theme's names, and states what is different for dark and for a mode.

### Write dark values in a brand

If the theme has a light and dark pair, the brand writes its own pair. The pair is `[light, dark]`, and [`themeSurface`](globals.md#the-page-colours) paints the page, so a brand section repaints its own region without a rule of its own.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: "#6d28d9",
    surface: ["#ffffff", "#0e1117"],
    ink: ["#0e1117", "#f4f4f5"],
  },
  globals: { themeSurface: { color: ref("colors.ink"), background: ref("colors.surface") } },
  components: {
    banner: { css: { background: ref("colors.surface"), color: ref("colors.ink") } },
  },
  brands: {
    ocean: {
      colors: { brand: "#0369a1", surface: ["#f0f9ff", "#082f49"], ink: ["#082f49", "#e0f2fe"] },
    },
  },
} satisfies RawThemeInput;
```

The `--acme-brand-…` and `--acme-theme-…` lines, and `var(--_,)`, are [mode switches](../adapters/css/your-css.md#the-mode-switches) that pick the right value for the brand and the mode. The brand's block holds both of its values:

```css output
[data-acme-brand="ocean"] {
  --acme-color-brand: oklch(0.5 0.1193 242.749);
  --acme-color-surface: var(--acme-theme-light, oklch(0.9771 0.0125 236.6197)) var(--acme-theme-dark, oklch(0.2935 0.0632 243.1571));
  --acme-color-ink: var(--acme-theme-light, oklch(0.2935 0.0632 243.1571)) var(--acme-theme-dark, oklch(0.9514 0.025 236.8242));
  --acme-brand-default: var(--_,);
  --acme-brand-ocean: initial;
}
```

A brand that is dark by default sets the mode's attribute beside the brand's.

### Change one cell of a mode's table

A token can have a value for each value of a [mode](modes.md) you wrote, a table. A brand writes the cells it changes and the rest stay the theme's. Here `danger` is a value of the `tone` mode, and `ocean` makes its red a little deeper.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { tone: ["neutral", "danger"] },
  colors: {
    brand: "#6d28d9",
    fill: { base: "#475569", modes: { tone: { danger: "#dc2626" } } },
  },
  components: {
    banner: { css: { background: ref("colors.fill") } },
  },
  brands: {
    ocean: { colors: { brand: "#0369a1", fill: { modes: { tone: { danger: "#be123c" } } } } },
  },
} satisfies RawThemeInput;
```

The `--acme-tone-…` and `--acme-brand-…` lines are the same kind of switches. The brand's block holds its own red for `danger` and the theme's value for `neutral`:

```css output
[data-acme-brand="ocean"] {
  --acme-color-brand: oklch(0.5 0.1193 242.749);
  --acme-color-fill: var(--acme-tone-neutral, oklch(0.4455 0.0374 257.2808)) var(--acme-tone-danger, oklch(0.5143 0.1978 16.935));
  --acme-brand-default: var(--_,);
  --acme-brand-ocean: initial;
}
```

### Avoid a bare colour over a pair

A bare colour over a token that the theme writes as a pair sets the light value only. The theme's dark value is still there, so in dark the brand shows the old colour, and the build warns and names the fix. Write the pair, as `ocean` does above.

```ts theme expect=merge.hidden-base
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { surface: ["#ffffff", "#0e1117"] },
  brands: {
    // a bare colour: the light value only
    mist: { colors: { surface: "#f0f9ff" } },
  },
} satisfies RawThemeInput;
```

The light value is the brand's, but the dark value in `mist` is still the theme's:

```css output
[data-acme-brand="mist"] {
  --acme-color-surface: var(--acme-theme-light, oklch(0.9771 0.0125 236.6197)) var(--acme-theme-dark, oklch(0.1773 0.0133 264.1497));
  --acme-brand-default: var(--_,);
  --acme-brand-mist: initial;
}
```

Write the pair, `surface: ["#f0f9ff", "#082f49"]`, and both values are the brand's. Over a palette with shades or members (a `ladder`, a `harmony`), the pair re-seeds it as one colour does: the ladder places its shades around the brand's two seeds and the members follow; the theme's dark value gives way to the pair's. A token with an `at` entry (a value from a width up) needs its entry written in the brand too: a bare value writes the base only, the theme's entry still wins from that width, and the build warns, `merge.hidden-base`, like the pair above.

<!-- level: advanced personas=5,6 -->
## What a brand may hold

A brand is values only. These are the forms the build accepts and refuses, each refusal named with its fix:

| A brand writes | Result |
| --- | --- |
| a seed, a plain value, a pair, a table cell, an `at` entry of a token the theme has | allowed |
| a token's `when` of widths (`when: [{ if: { at: "md" }, value: … }]`) | allowed; a mode is not a width: write it as a table cell |
| `{ palette: "blue" }` on a role the theme has | allowed: every key of the role reads the other palette |
| `{ var }`, ``tokens`…` ``, and `{ external }` | allowed; `{ external }` needs the theme's `external.prefix` (`value.external-no-prefix`) |
| `anchor`, `at` or `curve` in a ladder | allowed ([above](#pin-a-shade-in-a-brand)); a new label is an error (`merge.scoped-structure`) |
| `fluid: null` on a [fluid scale](typography.md#sizes-that-grow-with-the-window) | allowed, the one `null` a brand may write: the steps are plain in that brand |
| `route: "island"` | allowed: the brand prints as an island |
| a token the theme does not have, or `null` on one | error: add it to the theme first (a font family is the one exception) |
| `components`, `modes`, `states`, `utilities`, `globals` | error: a brand holds values only; make it a child theme file with no `route` |
| `breakpoints`, `containers`, `rootSize`, `queryUnit` | error: a query cannot read a variable; make it a child theme file with no `route` |
| `extends`, the name `default` | error: a brand extends its theme already, and `default` is the theme's own values |
| `presets` | error: `shape.unknown-key`, a brand holds values only |
| a brand with nothing in it, `ocean: {}` | error: `shape.empty`, write what the brand changes or remove it |
| two names that print the same, `Ocean` and `ocean` | error: `name.clash`, rename one |

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: {
    violet: { 100: "#ede9fe", 600: "#7c3aed" },
    blue: { 100: "#dbeafe", 600: "#2563eb" },
    accent: { palette: "violet", base: 600, subtle: 100 },
    edge: "#d4d4d8",
  },
  brands: {
    ocean: {
      colors: {
        // the role reads another palette: every key of it follows
        accent: { palette: "blue" },
        // a width, in the brand's own colour (a token's `when` takes widths only)
        edge: { base: "#bae6fd", when: [{ if: { at: "md" }, value: "#7dd3fc" }] },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="default"] {
  --acme-color-accent: var(--acme-color-violet-600);
  --acme-color-accent-subtle: var(--acme-color-violet-100);
  --acme-color-edge: oklch(0.8711 0.0055 286.286);
}

[data-acme-brand="ocean"] {
  --acme-color-accent: var(--acme-color-blue-600);
  --acme-color-accent-subtle: var(--acme-color-blue-100);
  --acme-color-edge: oklch(0.9014 0.0555 230.9024);
}

@media (width >= 768px) {
  [data-acme-brand="ocean"] {
    --acme-color-edge: oklch(0.8276 0.1013 230.3179);
  }
}
```

Moving from a design tool? [DTCG import and export](../adapters/dtcg/export.md#rule-dtcg-brand) carries a brand as one more modifier, so a design tool reads it.

<!-- level: advanced personas=5,6 -->
## Print a brand your way

There are three ways to print a brand: in `theme.css` (the default), as an island with a file of its own, and as a child theme with no `route` that builds a sheet of its own.

### Print a brand in its own file

Brands in `theme.css` are cheap to write and cheap to nest, but the main sheet holds every brand, so a new brand rebuilds it, and the build warns above four (`build.brand-count`). Add `route: "island"` to a brand ([Values](../reference/values.md#values-route)) and it becomes an island: it prints into a file of its own, `scopes/<name>.css`, that you load only on the pages that use it. The markup is the same attribute. An island that changes nothing (its values equal the theme's) prints no file, and the build warns `build.scope-empty`. An island's depth is one plus the islands in its `extends` chain; a deeper one prints in a later layer so it wins, and the build reports the deepest depth.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  components: {
    button: { css: { background: ref("colors.brand"), color: ref("colors.white") } },
  },
  brands: {
    ocean: { colors: { brand: "#0369a1" } },
    // its own file, scopes/lake.css, loaded when a page uses it
    lake: { route: "island", colors: { brand: "#115e59" } },
  },
} satisfies RawThemeInput;
```

`theme.css` holds `ocean` and the theme, as before:

```css output
[data-acme-brand="ocean"] {
  --acme-color-brand: oklch(0.5 0.1193 242.749);
}
```

The island's file holds `lake`:

```css
@layer refract.scopes.d1 {
  [data-acme-brand="lake"] {
    --acme-color-brand: oklch(0.437 0.0705 188.2164);
  }
}
```

To print every brand as an island, set `brands: "island"` (the other value is `"mode"`, the default) in [the config](build-config.md#brands-and-scoped-themes) ([Values](../reference/values.md#values-brands)) instead of writing `route` on each one. An island prints its values only; a brand never holds a rule.

### Write a rule for one brand

A brand holds values and never a rule. A look that needs a different rule is a child theme in a file of its own, listed under `themes` in the config with a [`route`](../reference/values.md#values-themes-route). `"island"` is the file as above, and `"mode"` prints into `theme.css` and takes a `selector`, so existing markup with `class="partner"` needs no change.

<!-- docs-check: skip a child file imports its parent theme file, which a page block has no file for -->
```ts
import type { RawThemePartialInput } from "@refractkit/core";
import theme from "./theme.ts";

export default {
  extends: theme,
  colors: { brand: "#9f1239" },
  components: { button: { css: { borderRadius: "999px" } } },
} satisfies RawThemePartialInput;
```

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  themes: [
    { name: "main", theme: "./theme.ts" },
    { name: "partner", theme: "./partner.ts", route: "mode", selector: ".partner" },
  ],
} satisfies RefractConfig;
```

The child's rules keep their order: a `soft` button still has its soft background when the partner changes the plain one, and hover still wins over both. To make that so, an island's file repeats the other rules of a property it changes.

Three things to know:

- An island inside an island it does not `extend` mixes the two: what only the outer one changes stays, and of what both change the file loaded last wins. Inside an island, `data-acme-brand="default"` keeps the island's values. When brands stand inside each other, use `route: "mode"`, where the nearest one wins and `default` brings the theme back.
- An island cannot take a declaration away. Its file is added to `theme.css`, so the parent's value would come back: write the value you want (`outline: "none"`), or use `route: "mode"`.
- With `route: "mode"`, a property the parent sets only through a shorthand or at another width needs a value in the parent first. The build stops and names it. Say the parent's button has `padding: 8` and the child adds `paddingLeft: 12`: write `paddingLeft: 8` beside the `padding` in the parent, which changes nothing there, and the child's value prints.

A child that adds a token, a component, a part, an axis, a mode or a state is refused with `merge.scoped-structure`, and so is one that writes `breakpoints`, `rootSize` or `queryUnit`. A child that must do any of these is a [theme of its own](#build-a-theme-of-its-own-per-client) instead, with no `route`.

### Build a theme of its own per client

When each client gets its own build (a white-label theme), the brand is a child theme with no `route`. It builds as a second theme with its own folder (`./refract-client/`) and its own import name (`@refract-client`), can change anything, and is one brand per page, so nothing is shared with the main sheet. [Child themes](child-themes.md) shows what a child may change, and that a child inherits the `brands` of its parent, derived again from its own values.

<!-- level: advanced personas=5,6 -->
## Brands at run time

A brand that no build knows, such as a tenant's colour from an API, is not a `brands` entry. `retheme` takes seeds, with the paths a child theme writes, and recomputes everything that follows from them in the browser, or in Node before the page is sent.

```tsx
import { retheme } from "@refract-theme/derivations";

// in the browser: the rule goes into the page's stylesheets
retheme.apply(document, { colors: { brand: "#e8590c" } });

// for the server, or one section: the same, as a rule under a selector you choose
const { css } = retheme({ colors: { brand: "#e8590c" } }, { selector: ".tenant" });
```

Only seeds move: a token that reads another, such as `accent: ref("colors.brand.700")`, is not a seed, and `retheme` throws an error that names `extends`. [What each way costs](../start/first-hour.md#what-each-way-costs) compares `brands`, `live` and `retheme`. A seed written `live: true` moves every step that reads it when a variable is set in CSS (see [live](../start/glossary.md#rule-glossary-live)).

### Change a seed inside one brand

A brand the theme does have can take a new seed too: name it in `brand`. On an element with that brand, and below it, every token reads what a build gives with the seed written in the brand. The other brands and the page around it keep their values.

```ts theme
import { alpha, contrast, ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: "#6d28d9",
    wash: alpha("colors.brand", 0.2),
    white: "#ffffff",
    paper: "#ffffff",
    // the brand colour where it can be read on the paper, else white
    link: contrast("colors.paper", [ref("colors.brand"), ref("colors.white")]),
  },
  brands: {
    ocean: { colors: { brand: "#0369a1" } },
    forest: { colors: { brand: "#047857" } },
  },
} satisfies RawThemeInput;
```

```ts
import { retheme } from "@refract-theme/derivations";

export const { css } = retheme({ colors: { brand: "#e8590c" } }, { brand: "ocean" });
```

```css
@layer refract.scopes.runtime.back, refract.scopes.runtime.page, refract.scopes.runtime.inner, refract.scopes.runtime.brand, refract.scopes.runtime.part, refract.scopes.runtime.part-brand;
@layer refract.scopes.runtime.brand {
  [data-acme-brand="ocean"] {
    --acme-color-brand: oklch(0.6442 0.1916 41.6866);
    --acme-color-wash: oklch(0.6442 0.1916 41.6866 / 0.2);
    --acme-color-link: oklch(0.6442 0.1916 41.6866);
  }
}
```

The colour and what follows from it move in `ocean`; `forest` does not. `retheme.apply(document, seeds, { brand: "ocean" })` puts the same rules in the page, and [the options](../adapters/css/helpers.md#rule-retheme-brand) say how it works with a `selector`. Calls for several brands, and one for the whole page, can be added in any order: the first line of the output fixes which wins. A call does not know the others, though: when the page has a call too, repeat its seeds in the brand's call, as the next example does.

A name that comes from a database is a `string`, and `brand` takes only the names of the theme. Check it against `data.brands`, and give a tenant that is not in the theme a `selector` of its own:

```ts
import { data, retheme } from "@refract-theme/derivations";
import type { Brand } from "@refract-theme/derivations";

const isBrand = (name: string): name is Brand => Object.hasOwn(data.brands, name);

// the seeds of the page's own call, for every tenant
const page = { colors: { paper: "#1e1b4b" } };
export const pageCss = retheme(page).css;

// `color` and `name` come from your database
export function tenantCss(name: string, color: string): string {
  // `link` follows from `paper` and `brand`: the page's seeds again, with the tenant's beside them
  const seeds = { colors: { ...page.colors, brand: color } };
  if (name === "default") return retheme(seeds).css; // the theme itself: use this in place of pageCss
  return isBrand(name) ? retheme(seeds, { brand: name }).css : retheme(seeds, { selector: ".tenant" }).css;
}
```

Merge each group of the seeds (`colors`, `layout`), as here: `{ ...page, ...tenant }` would drop the page's `colors`. Leave out of the repeat a seed the brand writes itself, because a seed in the call replaces the brand's own value. `default` is a value of the brand attribute and not a name in `data.brands`, so the example handles it first.

A tenant of the theme needs its brand attribute in the markup, `data-acme-brand="ocean"`; any other tenant needs the class `tenant` on the element that holds its page.

`brand` changes seeds of a brand in the main sheet, and that is all it does:

- A brand that prints its own file (`route: "island"`) is an error: change it in the theme and build, or use `selector`.
- A name the theme does not have is an error that lists the brands: `brand` does not make a new one, `selector` does.
- One colour over a [pair](../start/glossary.md#rule-glossary-pair) sets both values, as `retheme` does without `brand`. In the theme a bare colour [sets the light value only](#avoid-a-bare-colour-over-a-pair).

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A token the theme does not have

```ts theme fails
export default {
  colors: { brand: "#6d28d9" },
  brands: {
    ocean: { colors: { brand: "#0369a1", accent: "#f59e0b" } },
  },
};
```

```txt
theme.ts: error[merge.scoped-structure] brands.ocean.colors.accent: the brand ocean sets colors.accent, which the theme doesn't have: a brand changes tokens the theme already has (a font family is the one exception); add colors.accent to the theme first, or make a child theme in the config's themes for a brand with its own tokens
```

### A brand that holds a component

```ts theme fails
export default {
  colors: { brand: "#6d28d9" },
  brands: {
    ocean: { colors: { brand: "#0369a1" }, components: { button: { css: { background: "blue" } } } },
  },
};
```

```txt
theme.ts: error[shape.unknown-key] brands.ocean.components: a brand holds values only; make it a child file with a themes entry
```

## Next steps

- [Child themes](child-themes.md): Change more than values: a theme file that extends another and states only what differs.
- [Modes](modes.md): Switch values by an attribute you choose, such as light and dark or a density.
- [Colors](colors.md): The seeds, pairs and roles a brand re-values.
- [Build config](build-config.md): Print every brand as an island, or build one theme per client.

