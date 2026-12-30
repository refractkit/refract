# The first hour
<!-- chapters: folded -->

Start from the `theme.ts` and the button of [Getting started](getting-started.md) and, in about an hour, grow it into a
real theme: a brand with eleven shades from one colour, a dark value, type and spacing steps, a hover and a disabled
look, a config, a second brand on one section of a page. Each step is a short edit that builds on its own, so you stop
where the theme does what you need. Everything is in `theme.ts` unless it says otherwise, and every form is opt-in. To
try an example, merge its keys into your `theme.ts` (keep the tokens your button reads).

**The chapters**

1. [Foundations](#1-foundations): colours, steps, modes and roles, from a seed to a dark value.
2. [Your first component, a little further](#2-your-first-component-a-little-further): hover, disabled, any brand, a width.
3. [The config](#3-the-config): the file you only need for a setting.
4. [Brands and changing colours](#4-brands-and-changing-colours): a section in another colour, and colours at run time.
5. [With the starter](#5-with-the-starter): a ready system you move by its seeds.
6. [The output](#6-the-output): what the build writes and publishes.
7. [The second hour](#7-the-second-hour): focus rings, two axes, a parent's state, widths.

<a id="1-subsystems"></a>
## 1. Foundations

This chapter works in the colors, typography and layout foundations (the parts of the theme you write; Refract handles each with a [subsystem](what-is-refract.md#rule-what-subsystems)): colours, steps, modes and roles.

**Goal:** a theme that reads from a few seeds, in light and dark, with steps and roles you can name.

### Change the brand colour

<a id="rule-seed"></a>
A token whose value is a literal is a seed. Edit it and rebuild; everything that reads it follows.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#e8590c", text: "#1f2937", surface: "#ffffff" },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the brand, text and surface colours"
--acme-color-*
```

### Add a colour with shades

<a id="rule-ladder"></a>
`ladder` takes the seed and generates eleven shades, `50` to `950`. The seed lands on the shade nearest its own
lightness. A colour has no shades until you ask for them: a reference to a missing shade is an error that tells you
to add the ladder. Each shade is a variable: `--acme-color-brand-700`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: { ladder: "#6d28d9" },
    text: ref("colors.brand.900"),
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the eleven shades of the brand, 50 to 950"
--acme-color-brand-*
```

### Give a token a dark value

<a id="rule-dark-pair"></a>
A `[light, dark]` pair gives a token a dark value. The first pair turns the `theme` mode on, bound to the OS's
colour scheme; you do not declare it.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    surface: ["#ffffff", "#0e1117"],
    text: ["#1f2937", "#f4f4f5"],
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="surface and text, in light and in dark"
--acme-color-*
```

<a id="rule-theme-attribute"></a>
With no attribute the page follows the OS. `data-acme-theme="dark"` on an element forces dark inside it, and
`data-acme-theme="light"` forces light; an attribute always beats the OS. The variables switch; your own CSS paints
the page from them.

<a id="rule-theme-surface"></a>
To paint the page from the tokens, with no CSS of your own, add `globals.themeSurface`: it sets the page's text colour
and background from two tokens, so the page itself turns dark.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    surface: ["#ffffff", "#0e1117"],
    text: ["#1f2937", "#f4f4f5"],
  },
  globals: { themeSurface: { color: ref("colors.text"), background: ref("colors.surface") } },
} satisfies RawThemeInput;
```

### Type and spacing steps

<a id="rule-named-steps"></a>
A step is a name and a value you write. Type steps are font sizes, spacing steps are lengths (a number is px); each
prints a plain value and a variable of its own.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: { fontSize: { sm: 14, md: 16, lg: 20, xl: 24 } },
  layout: { spacing: { sm: 8, md: 16, lg: 24 } },
} satisfies RawThemeInput;
```

The font sizes print as `--acme-text-sm` (`0.875rem`), `--acme-text-md` (`1rem`), `--acme-text-lg` (`1.25rem`) and
`--acme-text-xl` (`1.5rem`); the spacing steps print as `--acme-spacing-sm` (`8px`), `--acme-spacing-md` (`16px`) and
`--acme-spacing-lg` (`24px`). Add a step by adding a line.

<a id="rule-scales"></a>
**A scale** is the opt-in for steps that should follow a base: you write the base and the ratio, and the steps are
made from them. Type steps follow a ratio (a name such as `"major-third"`, 1.25, or a number; the eight names are in
[Values](../reference/values.md#values-typography-fontSize-scale)); spacing steps are multiples of the base. Change the
base or the ratio and every step follows.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: { fontSize: { base: 16, scale: "major-third" } },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8 } } },
} satisfies RawThemeInput;
```

Here `typography.fontSize.md` is 16px (printed as `1rem`) and `lg` 20px; `layout.spacing.md` is 16px. The steps print as
`--acme-text-lg` and `--acme-spacing-md`, the same names as the plain steps.

### Add a second mode: density

<a id="rule-mode-table"></a>
A token's `modes` table gives its values per mode, and declares the mode the first time it is used. This example
keeps the base and the scale, because the steps have to follow a base that a mode changes: under `compact` the
spacing base is 3, and the steps follow:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 }, modes: { density: { compact: { base: 3 } } } } },
} satisfies RawThemeInput;
```

Set it on a subtree with `data-acme-density="compact"`.

<a id="rule-modes-axes"></a>
Two nouns to keep apart: **modes** are theme-wide and swap variables (`theme`, `density`); **axes** belong to one
component and select its rules (`kind` on the button).

### Roles over a palette

<a id="rule-roles"></a>
A role names what a colour is for. `palette` picks the ladder, and each field is one of its shades (or a pair):

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    violet: { ladder: "#7c3aed" },
    white: "#ffffff",
    accent: { palette: "violet", base: ref("colors.violet"), hover: 700, subtle: 100, on: ref("colors.white") },
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the accent role: base, hover, subtle and on"
--acme-color-accent*
```

A brand or a child theme moves the role with one line: `accent: { palette: "blue" }`.

### Refer to a token

<a id="rule-ref"></a>
`ref("colors.accent.hover")` refers to a token. The build writes `theme.tokens.d.ts` beside `theme.ts`, so the
paths are typed and the editor completes them; a typo is a type error. A token you add is typed after the next
build, which your running `dev` does on every save.

**Result:** the forms for a seed, shades, a dark value, steps, a second mode and roles, each one edit that builds on its own.

## 2. Your first component, a little further

**Goal:** the button with a hover and a disabled look, a hover for any brand colour, and a rule that changes at a width.

The button from getting started, with a hover on both kinds and a disabled look, in `apply`: `hover:` and `disabled:`
put a word under that state. The disabled look is two light shades of the ladder. The solid hover reads the ladder's
`800`; the seed lands on the shade nearest its own lightness, often `700`, so `800` is darker than a mid brand. With a
very dark brand `800` can be the seed itself and the hover would not show: then read `900`, or follow the seed with
[a shift](#add-a-hover-for-any-brand-colour).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      apply: "py-sm px-md border-none disabled:bg-brand-100 disabled:text-brand-400",
      axes: {
        kind: {
          solid: { apply: "bg-brand text-surface hover:bg-brand-800" },
          soft: { apply: "bg-brand-50 text-brand-700 hover:bg-brand-100" },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="solid, soft and disabled, with the brand shades"
<button class="acme-button">Solid</button>
<button class="acme-button" data-acme-button-kind="soft">Soft</button>
<button class="acme-button" disabled>Disabled</button>
```

For a faded look instead, write `disabled:opacity-[0.5]`: square brackets hold a literal the theme has no token for.
Add `effects: { opacity: { disabled: 0.5 } }` to the theme and write `disabled:opacity-disabled` to name it instead.

For rounded corners, add `borders: { radius: { md: 8 } }` to the theme and `rounded-md` to the button's `apply`.

### Write the same in `css`

The long form writes each rule in `css` and `states`, and reads tokens with `ref()`:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      css: { paddingBlock: ref("layout.spacing.sm"), paddingInline: ref("layout.spacing.md"), border: "none" },
      axes: {
        kind: {
          solid: {
            css: { background: ref("colors.brand"), color: ref("colors.surface") },
            states: { hover: { css: { background: ref("colors.brand.800") } } },
          },
          soft: {
            css: { background: ref("colors.brand.50"), color: ref("colors.brand.700") },
            states: { hover: { css: { background: ref("colors.brand.100") } } },
          },
        },
      },
      states: { disabled: { css: { background: ref("colors.brand.100"), color: ref("colors.brand.400") } } },
    },
  },
} satisfies RawThemeInput;
```

<a id="rule-states-order"></a>
`states` hold what changes on `hover`, `active`, `focusVisible` and the other states; they apply in a fixed order
(`hover`, then `active`, then `disabled`). A `hover:` or `disabled:` word in `apply` has the same order.

<a id="rule-disabled"></a>
`disabled` covers both the native `disabled` attribute and `aria-disabled="true"`.

<a id="rule-paint-per-value"></a>
Each axis value holds its own paint, its states included.

### Add a hover for any brand colour

The solid hover above reads a fixed ladder step. A `shift` makes it follow the seed instead (`shift` is one of the [functions](../reference/functions.md#shift)), and `apply` reads it as a word:

```ts theme
import { shift } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, brandHover: shift("colors.brand", -8), surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      apply: "py-sm px-md border-none",
      axes: {
        kind: {
          solid: { apply: "bg-brand text-surface hover:bg-brand-hover" },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

<a id="rule-hover-relative"></a>
The solid hover reads `brandHover`, the brand `shift`ed 8 lightness points darker (a negative number darkens), not a
fixed ladder step. The word is the token's name in kebab case: `brandHover` is `bg-brand-hover`. The seed lands on
whichever shade is nearest its own lightness, so with another seed the fixed step `brand.700` can be the seed itself,
and the hover would look the same as the rest. A `shift` is relative to the seed, so the hover differs for any brand
colour, and in every [brand](#put-a-brand-on-a-section) it re-derives with the seed. A derivation is a token of its own:
write it under `colors` and read it with a word, or with `ref("colors.brandHover")` in `css`, not inside a declaration.

<a id="rule-parts-later"></a>
A component with more than one element names its parts (`parts: { root, icon }`); start with one part and add
`parts` when a component needs a second.

### Change a rule at a width

<a id="rule-at-literal"></a>
`at` groups what changes from a width up. A key is a breakpoint name or a literal width: `"700px"` is `min-width:
700px`, and `"max-[700px]"` is a maximum below 700px. The two meet with no gap at 700px, and neither needs a declared
breakpoint (`rem` and `em` widths convert at 16px):

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: { spacing: { md: 16, lg: 32 } },
  components: {
    panel: {
      css: { padding: ref("layout.spacing.md") },
      at: {
        "700px": { css: { padding: ref("layout.spacing.lg") } },
        "max-[700px]": { css: { borderRadius: 0 } },
      },
    },
  },
} satisfies RawThemeInput;
```

```html
<section class="acme-panel">…</section>
```

**Result:** a button with a hover and a disabled look in any brand, and a panel that changes at a width.

## 3. The config

**Goal:** know what the config holds, and add one when a choice needs it.

<a id="rule-config-optional"></a>
`init` writes a small `refract.config.ts` that lists your theme and adapters, so there is a file to find and edit. A config is optional: with one theme printed to CSS every setting has a default, and a project with no config builds. Add a setting to `refract.config.ts` when a choice needs it:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  prefix: "acme",
  adapters: ["css", "json"],
} satisfies RefractConfig;
```

The JSON adapter (`json`, one of the [adapter names](../reference/values.md#values-adapters-use)) is its own package: `npm install -D @refractkit/json` ([JSON](../adapters/json.md) says what the file holds).

<a id="rule-config-rows"></a>
The keys a first project meets (every one has a default; [Config](../reference/config.md) lists them all):

| Key | Default | What it sets |
| --- | --- | --- |
| `prefix` | from the name in the `package.json` beside the config (`acme-web` → `acme`; `rf` with none) | the start of every class, attribute and variable |
| `adapters` | `["css"]` | the outputs: `"css"`, `"json"`, `"dtcg"`, or `{ use, name?, …options }` for an instance with options |
| `themes` | one entry, `./theme.ts` | several themes and child themes; each entry is `{ name?, theme, include?, … }` |
| `out` | `"refract"` (`"theme/out"` with `package` or `link`) | the output folder |
| `alias` | `"@refract-theme"` | the import name the app uses for the output |
| `themes[].include` | `["src/**/*.theme.ts"]` on the first theme | partial files merged into that theme, so a component's theme file can sit beside it |
| `content` | the whole project (git's list of files) | the files the build scans for variable names; tokens nothing reads are left out once the app reads one; `content: []` turns the scan off |
| `forcedColors` (on a CSS adapter instance: `adapters: [{ use: "css", forcedColors: true }]`) | `false` | print the forced-colors fix derived from each part's rules |
| `messages` | none | change a message's level (`{ "<code>": "off" }`); an error cannot be lowered |

<a id="rule-theme-file-probe"></a>
With no config, the theme is the first of `theme.ts`, `theme.js`, `theme.json` in the project folder (two present is an
error naming both). The config is TypeScript that Node runs without a build step, so it uses erasable syntax only (no
enums, no namespaces; relative imports keep their `.ts`).

<a id="rule-not-yet-keys"></a>
Some theme keys are accepted but not built yet (`presets`, `fluid`, shadow roots): each is skipped
with a warning that says so, and `refract check --strict` makes that warning an error.

<a id="rule-not-yet-adapters"></a>
An adapter instance that is not built yet (SCSS, styled-components, React Native, and every class-based instance under
`strategy: "atomic"`, one of the two [strategies](../reference/values.md#values-strategy)) writes nothing and fails alone with an error naming it; the other instances still print.

**Result:** you know when a config is needed, and which keys it takes.

## 4. Brands and changing colours

**Goal:** one section of a page in another brand colour, and colours that change in the browser.

### Put a brand on a section

<a id="rule-brands-key"></a>
A section of the page in another brand colour is one `brands` entry: a name and the seeds it changes. Everything that
follows from the seed (the shades, the hover) is derived again for it, at build time, with no script:

```ts theme
import { ref, shift } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#6d28d9" }, brandHover: shift("colors.brand", -8), surface: "#ffffff" },
  brands: { blue: { colors: { brand: "#2563eb" } } },
  components: {
    button: {
      css: { border: "none", padding: "0.5rem 1rem", background: ref("colors.brand"), color: ref("colors.surface") },
      states: { hover: { css: { background: ref("colors.brandHover") } } },
    },
  },
} satisfies RawThemeInput;
```

<a id="rule-brand-attribute"></a>
The markup is one attribute, `data-<prefix>-brand`, on the section (or any element): everything inside reads the blue
variables, and the rest of the page keeps the default brand.

```html preview caption="the same button, in the default brand and in blue"
<button class="acme-button">Violet</button>
<section data-acme-brand="blue">
  <button class="acme-button">Blue</button>
</section>
```

<a id="rule-brands-values-only"></a>
A brand holds values only (seeds and tokens). A brand that changes a rule is a child theme: see `themes` in
[the config](#3-the-config).

### What each way costs

<a id="rule-runtime-colours"></a>
Four ways to change a colour, from the cheapest:

| Way | Where it runs | Script | Which colours | Cost |
| --- | --- | --- | --- | --- |
| Edit the theme and rebuild | build time | none | any | a rebuild; every shade and derived colour is recomputed |
| `brands` | build time | none, one attribute (`data-acme-brand`) | the brands you list | one block per brand in `theme.css`; the build says "a brand change rebuilds the main sheet" |
| `live: true` and a variable set in CSS | in the browser | none | any value, in plain CSS | the shades print as relative colour over the seed's variable; a build warning (`value.live-drift`) when a shade falls outside sRGB and the browser's clipped colour drifts from the build's by more than 2.0 ΔE |
| `retheme` | in the browser | yes: your own module and `derivations.js` | any seed, known only at runtime | about 17 kB of `derivations.js` (about 7 kB gzip) and a script; the page paints unthemed until it runs |

Pick `brands` when the colours are known when you build (a few brands, a section of a page). Pick `live` when a few
colours change from CSS or an inline style and you want no script. Pick `retheme` when a colour arrives only at runtime
(a tenant's brand from an API).

<a id="rule-retheme-use"></a>
**`retheme`** takes seeds, with the paths a child theme uses, and recomputes everything that follows from them, with no
compiler. The build writes it into `@refract-theme/derivations` once the theme derives something (a ladder, a scale, a
role), as the button above does:

```ts
import { retheme } from "@refract-theme/derivations";

const remove = retheme.apply(document, { colors: { brand: "#e8590c" } });
```

> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path. [Your framework](your-framework.md) has each framework's line.

`retheme(seeds, { selector: ".tenant" })` returns `{ css, vars }` instead: `css` is the complete rule for that selector
(print it in the page head for server rendering). A published theme package ships the same `./derivations`, so its
consumers can call `retheme` without Refract installed. On a page with no bundler, import it from `/refract/derivations.js`
(see [a plain page](../adapters/css/loading-less.md#use-a-page-with-no-bundler)).

<a id="rule-live-seed"></a>
**`live: true`** on a seed prints its shades as relative colour over its variable, so setting the variable in CSS moves
them with no script: `brand: { ladder: "#6d28d9", live: true }`, then `.blue { --acme-color-brand: #2563eb }`.

<a id="rule-hand-set-seed"></a>
Without `live`, setting a seed's variable by hand in CSS or devtools changes that variable only: none of its shades
or derived colours move.

**Result:** a brand on a section by one attribute, and a way to change a seed at run time, with its cost known.

## 5. With the starter

**Goal:** start from a system that is already built, and move it by its seeds.

`npx @refractkit/core init --starter` writes a theme that extends the starter, a system you
move by its seeds, and five components to edit.

### What `init --starter` writes

With `--theme-format json`, `theme.json` says `"extends": "@refractkit/starter"`; `init --help` lists the formats.

<a id="rule-starter-files"></a>
`theme.ts` extends the starter and sets one seed, the brand colour:

```ts theme
import type { RawThemeInput } from "@refractkit/core";
import starter from "@refractkit/starter";

export default {
  format: 2,
  extends: starter,
  colors: {
    brand: "#3b5bdb",
    // a dark value is the second of a pair: surface: ["#ffffff", "#0b0b0f"],
  },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the accent role the starter makes from the brand seed, light and dark"
--acme-color-accent
--acme-color-accent-hover
--acme-color-accent-subtle
--acme-color-accent-on
```

The starter fills the six foundations ([what it holds](#what-the-starter-holds)): colours from the brand seed, with a dark
value for each role, type and spacing steps, radii, shadows, two modes, the page's `globals` and [utility classes](#this-one-button-wider). It holds no component.
`npx refract check --list` prints its seeds and modes.

`format: 2` says the file is a 0.2 theme, not a 0.1 one; `refract check --fix` adds it where it is missing.

<a id="rule-starter-scales"></a>
The starter's type and spacing are scales: steps made from a base. A step you write by hand over one, such as
`layout: { spacing: { sm: 8 } }`, is an error (`name.clash`: the name is made twice). Change the scale's `base` or
`scale` instead, and the spacing's `compact` base for the compact density ([change the base](#density-and-the-spacing-base)).

<a id="rule-starter-components"></a>
Five components go into `src/components/` as `button.theme.ts`, `field.theme.ts`, `card.theme.ts`, `dialog.theme.ts` and
`menu.theme.ts`. They are yours: edit them. The config needs nothing for them, because `themes[].include` already
reads `src/**/*.theme.ts` and merges each file into the theme ([the config](#3-the-config)).

### Read a component file: `apply`, `use`, `element`

The button, as `init --starter` writes it:

<!-- docs-check: skip an include file (RawThemeInclude) over the starter's roles; the starter package is built by its own tests -->
```ts
import type { RawThemeInclude } from "@refractkit/core";

export default {
  components: {
    button: {
      element: "button",
      use: ["borders.mixins.hairline", "borders.mixins.focus-ring"],
      apply: "inline-flex items-center justify-center gap-sm py-sm px-md rounded-md border-transparent font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-disabled",
      axes: {
        kind: {
          solid: { apply: "bg-accent text-accent-on hover:bg-accent-hover active:bg-accent-pressed" },
          soft: { apply: "bg-accent-subtle text-accent-text hover:bg-accent-subtle-hover active:bg-accent-subtle-pressed" },
        },
      },
    },
  },
} satisfies RawThemeInclude;
```

It is the button of [getting started](getting-started.md#2-add-a-button), over the starter's tokens, with the same
markup, `<button class="acme-button" data-acme-button-kind="soft">`:

<a id="rule-starter-apply"></a>
- **`apply`** is a string of utility words, read against the starter's tokens: `px-md` is the `md` spacing step as
  inline padding, `bg-accent` the accent role's colour. A
  `hover:` or `disabled:` prefix puts the word under that state. It builds
  the rules `css` and `ref()` would; an unknown word is an error that names the nearest. `css` stays the form
  for anything a word lacks.
- **`use`** lists mixins, named bundles of rules. `borders.mixins.hairline` and `borders.mixins.focus-ring` come with the
  starter: the border, and the focus outline (with its forced-colours form).
- **`element`** says which tag the part renders, for an adapter that renders elements (styled-components); the CSS
  output ignores it.

<a id="rule-starter-forced-colors"></a>
The five templates carry their own forced-colors rules (Windows high-contrast mode). For the components you add, set
`forcedColors: true`: it derives a fix from each part's rules.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", forcedColors: true }],
} satisfies RefractConfig;
```

On a theme with no such rules of its own it raises the Safari floor to 16.4; the starter with its templates already needs
Chrome 119 and Safari 16.5, for the field's `:user-invalid` ([Browser support](../adapters/css/start.md#browser-support)).

### This one button wider

<a id="rule-starter-wider"></a>
The starter has utility classes: spacing (`acme-px-lg`, `acme-mt-sm`) and background, text and border colours, the
colours also under `hover:` and `focus-visible:` (`refract check --list=utilities` lists them). For one button, write the
class (`class="acme-button acme-px-lg"`) or give the helper an override, a CSS property and a step:

<!-- docs-check: skip the button is in an include file -->
```tsx
import button from "@refract-theme/components/button"; // with no bundler: "./refract/components/button.js"

export const Save = () => <button {...button({ kind: "soft" }, { paddingInline: "lg" })}>Save</button>;
```

```txt
{"className":"acme-button acme-px-lg","data-acme-button-kind":"soft"}
```

It wins over the padding of the button. Once a file loads `theme.css`, a line `init --starter` adds to
your app, the CSS holds only the classes your files use (about 20 kB, 3 kB gzipped; all of them are 94 kB, 9 kB
gzipped). The helper loads the code for overrides (0.5 kB gzipped) only once the words of one are in your files.
`utilities: { radii: true }` in your theme adds a family, `utilities: null` leaves all out ([Utility classes](../theme/utility-classes.md)).

### Change a seed

<a id="rule-starter-seed"></a>
Set the brand and the roles follow: the accent and its hover, pressed and subtle shades, the neutral tint, the borders.

```ts theme
import type { RawThemeInput } from "@refractkit/core";
import starter from "@refractkit/starter";

export default {
  format: 2,
  extends: starter,
  colors: { brand: "#e8590c" },
} satisfies RawThemeInput;
```

To give one role its own colour, write it in `theme.ts` (`text: ["#1f2937", "#f9fafb"]`): your value replaces the
starter's for that role only.

### Change or replace a component

<a id="rule-starter-replace"></a>
To change the button, edit `src/components/button.theme.ts`. To write your own, delete that file and write the component
anywhere else: under `components` in `theme.ts`, or in a file of your own. The same name in
two files is an error, and the build exits 1 naming both:

```txt
src/components/button.theme.ts: error[config.include-duplicate] components.button: the component components.button is written in theme.ts and in src/components/button.theme.ts; keep it in one file: remove it from src/components/button.theme.ts or from theme.ts
```

<a id="rule-starter-add"></a>
A component of your own can be a new `*.theme.ts` file beside the five, shaped like the button file:

<!-- docs-check: skip an include file (RawThemeInclude) over the starter's roles; the starter package is built by its own tests -->
```ts
import type { RawThemeInclude } from "@refractkit/core";

export default {
  components: {
    badge: {
      element: "span",
      use: ["borders.mixins.hairline"],
      apply: "inline-flex px-sm py-xs rounded-sm text-sm",
      axes: {
        tone: {
          accent: { apply: "bg-accent-subtle text-accent-text hover:bg-accent-subtle-hover" },
          danger: { apply: "bg-danger-subtle text-danger-text" },
        },
      },
    },
  },
} satisfies RawThemeInclude;
```

### Density and the spacing base

<a id="rule-starter-density"></a>
The starter declares the `density` mode (`comfortable`, the default, and `compact`): the spacing base is 4px, and 3px
under `compact`. A new `base` alone leaves `compact` at 3px, and the build warns (`merge.hidden-base`: "layout.spacing writes a base
the parent hides at density.compact"). Write both:

```ts theme
import type { RawThemeInput } from "@refractkit/core";
import starter from "@refractkit/starter";

export default {
  format: 2,
  extends: starter,
  colors: { brand: "#3b5bdb" },
  layout: { spacing: { base: 8, modes: { density: { compact: { base: 6 } } } } },
} satisfies RawThemeInput;
```

The steps follow the base in each mode: `--acme-spacing-md` is 24px, and 18px under
`data-acme-density="compact"`.

### What the starter holds

<a id="rule-starter-tokens"></a>
The names you can write in `apply` and `ref()` over the starter (`refract check --list=tokens` prints each with its value):

| Group | Names |
| --- | --- |
| Colours | the seed `brand`; ladders `neutral` and `red` (`50` to `950`), `white`, `black`; roles `text`, `muted`, `surface`, `raised`, `border` and `border.strong`, `scrim`; role families `accent` and `danger`, each with `hover`, `pressed`, `on`, `text`, `subtle`, `subtle-hover` and `subtle-pressed`; `shadow.soft` and `shadow.medium`. Almost every role has a light and a dark value |
| Type | `typography.fontFamily`, font sizes `xs` `sm` `md` `lg` `xl` `2xl`, weights `medium` and `semibold`, line height `snug` |
| Spacing | `xs` `sm` `md` `lg` `xl` `2xl` `3xl` `4xl`, each with a `compact` value under the `density` mode |
| Borders | radii `sm` `md` `lg` `full`; width, `width.focus`, `style`, `offset`; the mixins `hairline` and `focus-ring` |
| Effects | shadows `sm` and `md` (a darker one in dark), `opacity.disabled` |
| Modes | `theme` (`light` and `dark`) and `density` (`comfortable` and `compact`) |
| Utility classes | spacing, and `bg-`, `text-` and `border-` colours ([the `utilities` key](../theme/utility-classes.md#switch-the-families-on)) |

<a id="rule-starter-templates"></a>
`@refractkit/starter/templates` exports the five files' names (`templates`) and the folder that holds them (`templatesDir`), which is how `init --starter` copies them. The other four, over the same tokens and with the markup they expect (`<prefix>` is yours: `acme` here):

| File | Markup | Parts |
| --- | --- | --- |
| `card.theme.ts` | `<article class="acme-card"><header class="acme-card-header">…</header><div class="acme-card-body">…</div><footer class="acme-card-footer">…</footer></article>` | root, header, body, footer |
| `field.theme.ts` | `<div class="acme-field"><label class="acme-field-label" for="x">…</label><input class="acme-field-input" id="x" aria-describedby="x-hint x-error" /><p class="acme-field-hint" id="x-hint">…</p><p class="acme-field-error" id="x-error">…</p></div>` | root, label, input (with a `userInvalid` ring), hint, error |
| `dialog.theme.ts` | `<dialog class="acme-dialog"><h2 class="acme-dialog-title">…</h2><div class="acme-dialog-body">…</div><div class="acme-dialog-actions">…</div></dialog>` | root (the scrim is its `::backdrop`), title, body, actions |
| `menu.theme.ts` | `<ul class="acme-menu" role="menu"><li class="acme-menu-item" role="menuitem" tabindex="-1">…</li></ul>` | root, item (a checked item is semibold and takes the forced-colours highlight) |

A part's class is the component name, then `-` and the part's name; the root has the component's name alone. `refract check --list=variables` and the manifest list every printed name.

**Result:** a theme extending the starter, with five components to edit and a seed to move.

## 6. The output

**Goal:** know what the build leaves in `./refract/` and how to publish it.

<a id="rule-output-artifact"></a>
`./refract/` is a build artifact: regenerated on every build, gitignored, never edited. A fresh clone builds it in
`prepare`, `prebuild` and your `dev` script. The files in it, and which of them your app loads, are in [How adapters work](../adapters/how-adapters-work.md) and [CSS › Add it to your app](../adapters/css/start.md#the-files-it-writes). To publish the output as a versioned package for other projects, set
`package: "@acme/theme"` in the config: the build writes a publishable package under `theme/out/manifest/`, and
warns until you set its version ([Ship the output as a package](../adapters/ship-a-package.md)). To commit the output, deploy two files, or print into another folder, see [Outputs](../adapters/how-adapters-work.md#outputs). The check of each change against semver over its public names (classes,
attributes, variables) comes later, with `refract diff`.

**Result:** a `./refract/` you never edit, and a package when you want to publish it.

## 7. The second hour

**Goal:** the forms a second component, a second mode and a second width need.

Each section is one example that builds on its own; merge its keys into your `theme.ts` as before.

### Add a focus ring

<a id="rule-focus-ring"></a>
`outline-<n>` is a width in px, `outline-offset-<n>` an offset in px, and `outline-solid`, `outline-dashed`, `outline-dotted`, `outline-double` and `outline-none` are the styles. A width word also sets `outline-style: solid`, so the ring is three words under `focus-visible:`:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      apply: "py-sm px-md border-none bg-brand text-surface focus-visible:outline-2 focus-visible:outline-brand-500 focus-visible:outline-offset-2",
    },
  },
} satisfies RawThemeInput;
```

<a id="rule-outline-style"></a>
The implied `solid` is added only when the part sets no outline style anywhere: write `outline-dashed` (or `outlineStyle` in `css`) and that wins, in any order. The `outline` shorthand in `css` does not count as a style: write `outlineStyle`.

### Two axes together

<a id="rule-when-compound"></a>
`when` is a list of rules, each with an `if` and the paint to add when it holds. An `if` with two axes holds when both values are chosen, and `axis` can sit beside `state` ([the state names](../reference/values.md#values-states-as)) in the same `if`:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16, lg: 24 } },
  components: {
    button: {
      apply: "py-sm px-md border-none",
      axes: {
        kind: { solid: { apply: "bg-brand text-surface" }, soft: { apply: "bg-brand-50 text-brand-700" } },
        size: { md: { apply: "px-md" }, lg: { apply: "px-lg" } },
      },
      when: [
        { if: { axis: { kind: "solid", size: "lg" } }, apply: "py-md" },
        { if: { axis: { kind: "solid" }, state: "hover" }, apply: "bg-brand-800" },
      ],
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="solid and soft, medium and large: the solid large one has more padding"
<div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; padding:16px; background:#f3f4f6">
  <button class="acme-button" data-acme-button-kind="solid" data-acme-button-size="md">Solid md</button>
  <button class="acme-button" data-acme-button-kind="solid" data-acme-button-size="lg">Solid lg</button>
  <button class="acme-button" data-acme-button-kind="soft" data-acme-button-size="md">Soft md</button>
</div>
```

### Style a part by its parent's state

<a id="rule-within"></a>
A part reads the state of another part of the same component with `within`: `part` names the other part and `state` its state. The card's title turns brand coloured while the card has the pointer over it or focus inside it:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    card: {
      parts: {
        root: { apply: "p-md bg-surface" },
        title: {
          apply: "mb-sm",
          when: [{ if: { within: { part: "root", state: { any: ["hover", "focusWithin"] } } }, apply: "text-brand-700" }],
        },
      },
    },
  },
} satisfies RawThemeInput;
```

<a id="rule-state-list"></a>
A list of states in one key means all of them at once: `state: ["hover", "focusWithin"]` is "hover and focus inside at the same time", and the build warns (`check.state-list-both`). For either, write `state: { any: [...] }` as above. If both at once is what you mean, turn the message off with `messages: { "check.state-list-both": "off" }` in the config.

### `apply` in parts, states, widths and rules

<a id="rule-apply-everywhere"></a>
`apply` works in every place `css` does: in a part, in a `states` entry, in an `at` entry and in a `when` rule.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16, lg: 32 } },
  components: {
    card: {
      parts: {
        root: {
          apply: "p-md bg-surface",
          states: { hover: { apply: "bg-brand-50" } },
          at: { "700px": { apply: "p-lg" } },
        },
        title: { apply: "mb-sm" },
      },
    },
  },
} satisfies RawThemeInput;
```

### Steps that change in a mode

<a id="rule-group-mode-table"></a>
A group of named steps takes one `modes` table for all of them; each key under a mode value is a step of the group:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: { spacing: { xs: 4, sm: 8, md: 16, modes: { density: { compact: { xs: 2, sm: 4, md: 8 } } } } },
} satisfies RawThemeInput;
```

It is the same as a `modes` table on each step. A cell written in both places is an error (`build.token-cell-twice`). A group table entry holds a value for each step and nothing else: `at`, `when` and nested `modes` go in the step's own table. Flat colours at the root of `colors` cannot use a group table.

<a id="rule-scale-shorter"></a>
When the steps are one base and a ratio, the [base and scale](#add-a-second-mode-density) is the shorter way: one `base` in the mode, and the steps follow. Use the group table when the steps are your own numbers.

### Widths: the standard set and `md:`

<a id="rule-standard-breakpoints"></a>
A theme with no `breakpoints` has the standard set: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536 (px, from that width up). The `at` key and the `md:` prefix in `apply` read it the same way:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: { fontSize: { lg: 20, xl: 24 } },
  components: {
    heading: {
      apply: "text-lg md:text-xl",
      at: { lg: { css: { letterSpacing: "0.02em" } } },
    },
  },
} satisfies RawThemeInput;
```

With no declared breakpoints `md:` is that breakpoint, so when a mode has a value named `md` (a mode `size` with `sm`, `md`, `lg`), the prefix in `apply` that means the mode is written `size=md:` and a bare `md:` is the width.

<a id="rule-media-no-var"></a>
A media query in a CSS file cannot read a variable: write the width there (`md` is 768px), or put the rule in the theme with `at` or `md:`, which share one value.

**Result:** a theme with a focus ring, two axes read together, a parent's state on a child part and a standard set of widths.

## Next steps

- [CSS › Add it to your app](../adapters/css/start.md): Load the build's files in your app, and see what each one is for.
- [Writing a theme](../theme/README.md): Read every key of the theme file, one page each, with a badge on every section.
- [Helpers and switching themes](../adapters/css/helpers.md): Use the typed helpers, `scope()`, brands and `retheme` in your code.

### Reference

- [CLI](../reference/cli.md): Every command and flag.
- [Config](../reference/config.md): Every key of `refract.config.ts`.
