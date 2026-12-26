# Brands

A brand is a few values written on top of your theme and switched on by one attribute. A section of the page in another colour, a partner's logo bar, a client's white-label look: each is a brand. Everything that follows from a changed value is worked out again for it at build time, so there is no script and no second theme file. You need this page when one app shows more than one look. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | a brand with a few values, and the attribute that turns it on |
| [Generated](#generated) | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | one new seed that makes a whole palette, and scales that follow a seed |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | dark values in a brand, a table cell, the mistake to avoid, and the helper that sets a brand |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | a seed far from the middle, the three routes, what a brand may hold, brands at run time |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You name a brand and write the values it changes. Everything else is the theme's.

### A brand with one value

A brand is a name and the values it changes. `ocean` changes the brand colour and nothing else, so the button, which reads `colors.brand`, follows.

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
  },
} satisfies RawThemeInput;
```

The brand prints one block, and the theme prints the rest as before. `default` is the theme's own values, so a section can go back to them.

```css output
[data-acme-brand="default"] {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
}

[data-acme-brand="ocean"] {
  --acme-color-brand: oklch(0.5 0.1193 242.749);
}
```

The button reads the variable, so one rule serves every brand:

```css output
.acme-button {
  background: var(--acme-color-brand);
  color: var(--acme-color-white);
}
```

The brand is one attribute, on any element: everything inside it reads the brand's values, and the rest of the page keeps the theme's. A brand inside a brand wins, whichever way round. To go back to the theme's own values inside a brand, set the brand `default`: `data-acme-brand="default"` (write the attribute by hand: `scope()` below does not take `default`).

```html
<button class="acme-button">Violet</button>
<section data-acme-brand="ocean">
  <button class="acme-button">Blue</button>
</section>
```

Nothing is recomputed in a script: switching a brand is setting an attribute, as for a [mode](modes.md).

### More than a colour

A brand may change any token that the theme already has: a font, a spacing, a radius. A path the brand does not write keeps the theme's value.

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

```css output
[data-acme-brand="forest"] {
  --acme-color-brand: oklch(0.5081 0.1049 165.6121);
  --acme-font-heading: Georgia, serif;
  --acme-spacing-md: 20px;
}
```

The card reads the same three variables in every brand, so it needs no rule of its own.

<!-- level: generated personas=2 -->
## Generated

Write a seed, and the brand makes the rest.

### A new seed makes a whole palette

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

A seed of spacing or of the type scale works the same way: the brand writes the seed and every step is worked out again. `roomy` makes the spacing base 5, so `md` (four times the base) is 20px, and the type ratio larger.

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

<!-- level: team personas=3,4 -->
## Team

The brand keeps the theme's names, and states what is different for dark, for a mode, and for a team's own pages.

### Dark values in a brand

If the theme has a light and dark pair, the brand writes its own pair. The pair is `[light, dark]`, and `themeSurface` paints the page, so a brand section repaints its own region without a rule of its own.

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

### The common mistake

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

Write the pair, `surface: ["#f0f9ff", "#082f49"]`, and both values are the brand's.

### Set a brand from your app

`scope()` writes the attribute for you and is typed by your brands, so a misspelt brand is an error in your editor. It also takes a mode, so one object sets both.

```tsx
import { scope } from "@refract-theme";

export const Page = () => (
  <html {...scope({ brand: "mist", theme: "dark" })}>
    <body>
      <section {...scope("mist")}>Mist inside.</section>
    </body>
  </html>
);
```

> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path. [Your framework](../start/your-framework.md) has each framework's line.

To avoid a flash of the wrong brand, render the attribute on the `<html>` tag on the server, the way you would write a mode from a cookie. A dialog or menu that renders into `body` leaves the section it was opened from, so a brand set on that section does not reach it: put the brand on `<html>`, or give the portal a host that carries it (`portalHost()`).

<!-- level: advanced personas=5,6 -->
## Advanced

You control the generated parts, and choose how a brand is printed. There are three ways: a brand in `theme.css` (the default), an island with a file of its own, and a child theme with no `route` that builds a sheet of its own. The sections from [Brands that take their own file](#brands-that-take-their-own-file) take the last two.

### A seed far from the middle

A ladder is anchored on its 700 shade, so a brand's seed is read as that shade. A seed far from it, such as a pale yellow, squeezes the shades around it, and the build warns and names the fix: tell the ladder which shade the seed is. `{ base, ladder: { anchor: 200 } }` makes the seed `brand-200`, and the shades spread around it.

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

### Brands that take their own file

Brands in `theme.css` are cheap to write and cheap to nest, but the main sheet holds every brand, so a new brand rebuilds it, and the build warns above four. Add `route: "island"` to a brand and it becomes an island: it prints into a file of its own, `scopes/<name>.css`, that you load only on the pages that use it. The markup is the same attribute.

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

To print every brand as an island, set `brands: "island"` in [the config](build-config.md#brands-and-scoped-themes) instead of writing `route` on each one. An island prints its values only; a brand never holds a rule.

### A brand that needs a rule of its own

A brand holds values and never a rule. A look that needs a different rule is a child theme in a file of its own, listed under `themes` in the config with a `route`. `"island"` is the file as above, and `"mode"` prints into `theme.css` and takes a `selector`, so existing markup with `class="partner"` needs no change.

<!-- docs-check: skip a child file imports its parent theme file, which a page block has no file for -->
```ts
import type { RawThemePartialInput } from "@refractkit/core";
import theme from "./theme.ts";

export default {
  extends: theme,
  colors: { brand: "#9f1239" },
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

In this release the build prints such a child's token values only. A rule the child changes (a component's declaration or a global) is accepted but printed nowhere yet: the build gives a `warning[build.not-yet]` that names the paths, `refract check --strict` fails on it, and the parent's rule applies inside the child. A child that adds a token, a component, a part, an axis, a mode or a state is refused with `merge.scoped-structure`, and so is one that writes `breakpoints`, `rootSize` or `queryUnit`. A child that must do any of these is a [theme of its own](#a-theme-of-its-own-per-client) instead, with no `route`.

### A theme of its own per client

When each client gets its own build (a white-label theme), the brand is a child theme with no `route`. It builds as a second theme with its own folder (`./refract-client/`) and its own import name (`@refract-client`), can change anything, and is one brand per page, so nothing is shared with the main sheet. [Child themes](child-themes.md) shows what a child may change.

### What a brand may hold

A brand is values only. These are the forms the build accepts and refuses, each refusal named with its fix:

| A brand writes | Result |
| --- | --- |
| a seed, a plain value, a pair, a table cell, an `at` entry of a token the theme has | allowed |
| `route: "island"` | allowed: the brand prints as an island |
| a token the theme does not have, or `null` on one | error: add it to the theme first |
| `components`, `modes`, `states`, `utilities`, `globals` | error: a brand holds values only; make it a child theme file with no `route` |
| `breakpoints`, `containers`, `rootSize`, `queryUnit` | error: a query cannot read a variable; make it a child theme file with no `route` |
| `extends`, the name `default` | error: a brand extends its theme already, and `default` is the theme's own values |

A token with an `at` entry (a value from a width up) needs its entry written in the brand too: a bare value writes the base only, the theme's entry still wins from that width, and the build warns, `merge.hidden-base`, like the pair above.

### Brands at run time

A brand that no build knows, such as a tenant's colour from an API, is not a `brands` entry. `retheme` takes seeds, with the paths a child theme writes, and recomputes everything that follows from them in the browser, or in Node before the page is sent.

```tsx
import { retheme } from "@refract-theme/derivations";

// in the browser: the rule goes into the page's stylesheets
retheme.apply(document, { colors: { brand: "#e8590c" } });

// for the server, or one section: the same, as a rule under a selector you choose
const { css } = retheme({ colors: { brand: "#e8590c" } }, { selector: ".tenant" });
```

Only seeds move: a token that reads another, such as `accent: ref("colors.brand.700")`, is not a seed, and `retheme` throws an error that names `extends`. [What each way costs](../start/first-hour.md#what-each-way-costs) compares `brands`, `live` and `retheme`.

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md#rule-dtcg-brand) carries a brand as one more modifier, so a design tool reads it. A [child theme](child-themes.md) states only the values it changes, and inherits the `brands` of its parent, derived again from its own values. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- Islands inside islands: an island's depth is one plus the islands in its `extends` chain, a deeper one prints in a later layer so it wins, and the build reports the deepest depth.
- `live: true` on a seed, so a variable set in CSS moves every step that reads it (see [live](../start/glossary.md#rule-glossary-live)).
- The brand count, `default`, and a brand that is dark by default: set the mode's attribute beside the brand's.
- A brand in each [mode](modes.md) and in a [component](components.md): a part reads the brand's values like any other.
