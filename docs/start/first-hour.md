# The first hour

[Getting started](getting-started.md) left you with `theme.ts`, a build and a styled button. This page grows the
theme: shades, a dark value, scales, roles, then the config and changing colours at runtime. Everything here is in
`theme.ts` unless it says otherwise, and every form is opt-in: use it when you need it. Each example is a whole theme
that builds on its own; to try one, merge its keys into your `theme.ts` (keep the tokens your button reads).

## Foundations

### Change the brand colour

<a id="rule-seed"></a>
A token whose value is a literal is a seed. Edit it and rebuild; everything that reads it follows.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#e8590c", text: "#1f2937", surface: "#ffffff" },
} satisfies RawThemeInput;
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

### Give a token a dark value

<a id="rule-dark-pair"></a>
A `[light, dark]` pair gives a token a dark value. The first pair turns the `theme` mode on, bound to the OS's
colour scheme; you don't declare it.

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

<a id="rule-theme-attribute"></a>
With no attribute the page follows the OS. `data-acme-theme="dark"` on an element forces dark inside it, and
`data-acme-theme="light"` forces light; an attribute always beats the OS. `globals.themeSurface` paints the page
background and text from the two tokens, so the page itself turns dark; without it the variables switch and your own
CSS paints the page.

### Scales for type and spacing

<a id="rule-scales"></a>
A scale makes named steps from a base. Type steps follow a ratio; spacing steps are multiples of the base. Each step
prints a plain value.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: { fontSize: { base: 16, scale: "major-third" } },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8 } } },
} satisfies RawThemeInput;
```

Here `typography.fontSize.md` is 16px (printed as `1rem`) and `lg` 20px; `layout.spacing.md` is 16px. Change the
base or the ratio and every step follows. The steps print as `--acme-text-lg` and `--acme-spacing-md`.

### A second mode: density

<a id="rule-mode-table"></a>
A token's `modes` table gives its values per mode, and declares the mode the first time it is used. Under
`compact` the spacing base is 3, and the steps follow:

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

A brand or a child theme moves the role with one line: `accent: { palette: "blue" }`.

### Refer to a token

<a id="rule-ref"></a>
`ref("colors.accent.hover")` refers to a token. The build writes `theme.tokens.d.ts` beside `theme.ts`, so the
paths are typed and the editor completes them; a typo is a type error. A token you add is typed after the next
build, which `refract dev` runs on every save.

## Your first component, a little further

The button from getting started, with hover, a disabled look and its paint per value:

```ts theme
import { ref, shift } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#4c6ef5" }, brandHover: shift("colors.brand", -8), surface: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  borders: { radius: { md: 8 } },
  components: {
    button: {
      css: { paddingBlock: ref("layout.spacing.sm"), paddingInline: ref("layout.spacing.md"), borderRadius: ref("borders.radius.md"), border: "none" },
      axes: {
        kind: {
          solid: {
            css: { background: ref("colors.brand"), color: ref("colors.surface") },
            states: { hover: { css: { background: ref("colors.brandHover") } } },
          },
          soft: {
            css: { background: ref("colors.brand.50"), color: ref("colors.brand.700") },
            states: { hover: { css: { background: ref("colors.brand.100") } } },
          },
        },
      },
      states: { disabled: { css: { opacity: 0.5 } } },
    },
  },
} satisfies RawThemeInput;
```

<a id="rule-hover-relative"></a>
The solid hover reads `brandHover`, the brand `shift`ed 8 lightness points darker (a negative number darkens), not a
fixed ladder step. The seed lands on whichever shade is nearest its own lightness, so with another seed the fixed step
`brand.700` can be the seed itself, and the hover would look the same as the rest. A `shift` is relative to the seed, so
the hover differs for any brand colour, and in every [brand](#a-brand-on-a-section) it re-derives with the seed. A
derivation is a token of its own: write it under `colors` and read it with `ref()`, not inside a declaration.

<a id="rule-states-order"></a>
`states` hold what changes on `hover`, `active`, `focusVisible` and the other states; they apply in a fixed order
(`hover`, then `active`, then `disabled`).

<a id="rule-disabled"></a>
`disabled` covers both the native `disabled` attribute and `aria-disabled="true"`.

<a id="rule-paint-per-value"></a>
Each axis value holds its own paint, its states included.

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
  layout: { spacing: { base: 4, scale: { md: 4, lg: 8 } } },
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

## The config

<a id="rule-config-optional"></a>
With one theme printed to CSS, you need no config: every setting has a default. Add `refract.config.ts` when a
choice needs it:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  prefix: "acme",
  adapters: ["css", "json"],
} satisfies RefractConfig;
```

The JSON adapter is its own package: `npm install -D @refractkit/json`.

<a id="rule-config-rows"></a>
The keys a first project meets (every one has a default):

| Key | Default | What it sets |
| --- | --- | --- |
| `prefix` | from the name in the `package.json` beside the config (`acme-web` → `acme`; `rf` with none) | the start of every class, attribute and variable |
| `adapters` | `["css"]` | the outputs: `"css"`, `"json"`, `"dtcg"`, or `{ use, name?, …options }` for an instance with options |
| `themes` | one entry, `./theme.ts` | several themes and child themes; each entry is `{ name?, theme, include?, … }` |
| `out` | `"refract"` | the output folder |
| `alias` | `"@refract-theme"` | the import name the app uses for the output |
| `themes[].include` | `["src/**/*.theme.ts"]` on the first theme | partial files merged into that theme, so a component's theme file can sit beside it |
| `content` | the whole project (git's list of files) | the files the build scans for variable names; tokens nothing reads are left out once the app reads one; `content: []` turns the scan off |
| `forcedColors` (on a CSS adapter instance: `adapters: [{ use: "css", forcedColors: true }]`) | `false` | print the forced-colors fix derived from each part's rules |
| `messages` | none | change a message's level (`{ "<code>": "off" }`); an error can't be lowered |

<a id="rule-theme-file-probe"></a>
With no config, the theme is the first of `theme.ts`, `theme.js`, `theme.json` in the project folder (two present is an
error naming both). The config is TypeScript that Node runs without a build step, so it uses erasable syntax only (no
enums, no namespaces; relative imports keep their `.ts`).

<a id="rule-not-yet-keys"></a>
Some theme keys are accepted but not built in 0.2.0 (`utilities`, `presets`, `fluid`, shadow roots): each is skipped
with a warning that says so, and `refract check --strict` makes that warning an error.

<a id="rule-not-yet-adapters"></a>
An adapter instance that isn't built in 0.2.0 (SCSS, styled-components, React Native, and every class-based instance under
`strategy: "atomic"`) writes nothing and fails alone with an error naming it; the other instances still print.

## Brands and changing colours

### A brand on a section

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
      css: { border: "none", background: ref("colors.brand"), color: ref("colors.surface") },
      states: { hover: { css: { background: ref("colors.brandHover") } } },
    },
  },
} satisfies RawThemeInput;
```

<a id="rule-brand-attribute"></a>
The markup is one attribute, `data-<prefix>-brand`, on the section (or any element): everything inside reads the blue
variables, and the rest of the page keeps the default brand.

```html
<button class="acme-button">Violet</button>
<section data-acme-brand="blue">
  <button class="acme-button">Blue</button>
</section>
```

<a id="rule-brands-values-only"></a>
A brand holds values only (seeds and tokens). A brand that changes a rule is a child theme: see `themes` in
[the config](#the-config).

### What each way costs

<a id="rule-runtime-colours"></a>
Four ways to change a colour, from the cheapest:

| Way | Where it runs | Script | Which colours | Cost |
| --- | --- | --- | --- | --- |
| Edit the theme and rebuild | build time | none | any | a rebuild; every shade and derived colour is recomputed |
| `brands` | build time | none, one attribute (`data-acme-brand`) | the brands you list | one block per brand in `theme.css`; the build says "a brand change rebuilds the main sheet" |
| `live: true` and a variable set in CSS | in the browser | none | any value, in plain CSS | the shades print as relative colour over the seed's variable; a build warning (`value.live-drift`) when a shade falls outside sRGB and the browser's clipped colour drifts from the build's by more than 2.0 ΔE |
| `retheme` | in the browser | yes: your own module and `derivations.js` | any seed, known only at runtime | about 20 kB of `derivations.js` (about 8 kB gzip) and a script; the page paints unthemed until it runs |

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

`retheme(seeds, { selector: ".tenant" })` returns `{ css, vars }` instead: `css` is the complete rule for that selector
(print it in the page head for server rendering). A published theme package ships the same `./derivations`, so its
consumers can call `retheme` without Refract installed. On a page with no bundler, import it from `/refract/derivations.js`
(see [a plain page](getting-started.md#a-plain-page-without-a-bundler)).

<a id="rule-live-seed"></a>
**`live: true`** on a seed prints its shades as relative colour over its variable, so setting the variable in CSS moves
them with no script: `brand: { ladder: "#6d28d9", live: true }`, then `.blue { --acme-color-brand: #2563eb }`.

<a id="rule-hand-set-seed"></a>
Without `live`, setting a seed's variable by hand in CSS or devtools changes that variable only: none of its shades
or derived colours move.

## The output

<a id="rule-output-artifact"></a>
`./refract/` is a build artifact: regenerated on every build, gitignored, never edited. A fresh clone builds it in
`prepare`, `prebuild` and `refract dev`. To publish the output as a versioned package for other projects, set
`package: "@acme/theme"` in the config: the build writes a publishable package under `theme/out/manifest/`, and
warns until you set its version. The check of each change against semver over its public names (classes,
attributes, variables) comes later, with `refract diff`.
