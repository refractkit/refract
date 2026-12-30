# Modes
<!-- template: concept -->

Switches that swap values: light and dark, a density, a tone of your own, each set by an attribute on any element.

A token lists its values for each [mode](../start/glossary.md#rule-glossary-mode), and `data-acme-theme="dark"` on any element changes the whole subtree below it, with no script and no second stylesheet. A pair gives you light and dark; the page follows the visitor's system until you say otherwise.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

A pair is `[light, dark]`. The first pair turns the `theme` mode on, so you write no line for the mode. `themeSurface` paints the page itself, so the page turns dark and not only the parts that read a colour.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    surface: ["#ffffff", "#0e1117"],
    ink: ["#0e1117", "#f4f4f5"],
  },
  // paints the page, and every element that carries the theme attribute
  globals: { themeSurface: { color: ref("colors.ink"), background: ref("colors.surface") } },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="a light and a dark value for each colour"
--acme-color-*
```

The variables follow the OS (the rule inside `@media`). The `--acme-theme-light` and `--acme-theme-dark` lines, and `var(--_,)`, are [mode switches](../adapters/css/your-css.md#the-mode-switches); you never write them.

```css output
:root {
  --acme-color-surface: oklch(1 0 0);
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-theme])) {
    --acme-color-surface: oklch(0.1773 0.0133 264.1497);
    --acme-color-ink: oklch(0.9674 0.0013 286.3752);
    --acme-theme-light: var(--_,);
    --acme-theme-dark: initial;
    color-scheme: dark;
  }
}
```

The build notes once that the `theme` mode is implied by the pair. That is expected; write a `modes.theme` entry only to change its values (see [A third theme value](#add-a-third-theme-value)).

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `[light, dark]` | [light and dark that follow the OS, an attribute that forces one, a third value](#light-and-dark) | Start |
| `scope({ theme: "dark" })` | [a switch in your app that remembers the choice](#a-switch-in-your-app) | Start |
| `modes` on a seed, `true`, two modes | [a mode of your own: a seed that changes, on and off, combinations](#modes-of-your-own) | Generated |
| `when` with `if: { mode }`, `sets` | [a part that changes in a mode, or fixes one for what is inside it](#parts-in-a-mode) | Team |
| `bind`, `default`, `pad`, `flip` | [a mode that follows the OS, or a default of your choice; every key of a mode; your own CSS and other tools](#follow-the-os-or-choose-a-default) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

**Also works here:**

- Values of a mode: a cell of a `modes` table takes the forms of the token it sits on (a colour: a [function](../reference/functions.md) such as [`shift`](../reference/functions.md#shift) or [`alpha`](../reference/functions.md#alpha), `{ var }`, `{ external }`, a `[light, dark]` pair for the other mode; a [`ref()`](anatomy.md#the-forms-of-a-value) on any token).
- Widths: a cell has its own `at` or `when` (`loud: { base: …, at: { md: … } }`, [below](#give-a-mode-value-its-own-widths)). A token's own `when` holds widths only, never a mode.
- A part reads a mode with `when` and `if: { mode }`, or fixes one with `sets` ([Parts in a mode](#parts-in-a-mode)).
- Modes values: `values`, `default`, `bind`, `scheme`, `pad` and `flip` ([Set the keys of a mode](#set-the-keys-of-a-mode)); an on/off mode with `values: [true]`.

<!-- level: start personas=1 -->
## Light and dark

### Force light or dark

With no attribute, the page follows the OS. An attribute on any element forces a value for that element and everything inside it, and it always beats the OS: `<html data-acme-theme="dark">` is dark whatever the OS prefers. Scopes nest: an attribute on a section changes everything inside it, and an attribute on a box inside that section wins again, so a light box in a dark section is light.

<!-- diagram: modes -->

```css output
[data-acme-theme="light"] {
  --acme-color-surface: oklch(1 0 0);
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

[data-acme-theme="dark"] {
  --acme-color-surface: oklch(0.1773 0.0133 264.1497);
  --acme-color-ink: oklch(0.9674 0.0013 286.3752);
  --acme-theme-light: var(--_,);
  --acme-theme-dark: initial;
  color-scheme: dark;
}
```

### Add a third theme value

Write the `theme` entry to list its values. `scheme` says whether each value is `"light"` or `"dark"`, so the browser paints its own controls to match ([Values](../reference/values.md#values-modes-scheme)); `dim` is neither, so the entry names it. A token with more than two values uses a `modes` entry in place of a pair.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: {
    theme: {
      values: ["light", "dark", "dim"],
      scheme: { light: "light", dark: "dark", dim: "dark" },
    },
  },
  colors: {
    surface: { base: "#ffffff", modes: { theme: { dark: "#0e1117", dim: "#1c2230" } } },
    ink: { base: "#0e1117", modes: { theme: { dark: "#f4f4f5", dim: "#e4e4e7" } } },
  },
  globals: { themeSurface: { color: ref("colors.ink"), background: ref("colors.surface") } },
} satisfies RawThemeInput;
```

```html preview caption="the same text in light, dark and dim, each set by one attribute"
<div style="display:flex; gap:8px; flex-wrap:wrap; padding:12px; background:#f3f4f6; font:13px system-ui">
  <div data-acme-theme="light" style="padding:12px 16px; border-radius:8px; color:var(--acme-color-ink); background:var(--acme-color-surface)">light</div>
  <div data-acme-theme="dark" style="padding:12px 16px; border-radius:8px; color:var(--acme-color-ink); background:var(--acme-color-surface)">dark</div>
  <div data-acme-theme="dim" style="padding:12px 16px; border-radius:8px; color:var(--acme-color-ink); background:var(--acme-color-surface)">dim</div>
</div>
```

The OS still decides between light and dark when no attribute is set. `dim` is reached by its attribute only (`<section data-acme-theme="dim">`).

```css output
[data-acme-theme="dim"] {
  --acme-color-surface: oklch(0.2527 0.0281 266.4476);
  --acme-color-ink: oklch(0.9197 0.004 286.3202);
  --acme-theme-light: var(--_,);
  --acme-theme-dark: var(--_,);
  --acme-theme-dim: initial;
  color-scheme: dark;
}
```

<!-- level: start personas=1 -->
## A switch in your app

### Set the mode from your code

Switching a mode is setting an attribute; nothing is recomputed. "System" is the missing attribute, so a three-way switch writes `light`, `dark` or removes it. In an app, the `scope` helper writes the attribute and is typed by your modes:

```tsx
import { scope } from "@refract-theme";

export const Dark = () => <main {...scope({ theme: "dark" })}>Dark here.</main>;
export const System = () => <main {...scope({ theme: undefined })}>The OS decides.</main>;
```

> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path. [Your framework](../start/your-framework.md) has each framework's line.

### Remember the choice without a flash

To keep the choice and avoid a flash of the other colours on first paint, the attribute has to be on the element before the page paints. `firstPaint` from `@refractkit/css/first-paint` writes the small script for the `head`, and the attribute for a server that knows the choice, for your theme's prefix and values, with a CSP nonce when you need one ([the call, its options and its output](../adapters/css/helpers.md#rule-switch-first-paint)). It reads the choice from `localStorage` under the key `acme-theme` (`<prefix>-<mode>`), so the switch writes that key.

Your switch saves the choice and sets the attribute in the same way:

```html
<script>
  function choose(choice) { // "light", "dark" or "system"
    localStorage.setItem("acme-theme", choice); // the key firstPaint reads
    if (choice === "system") document.documentElement.removeAttribute("data-acme-theme");
    else document.documentElement.setAttribute("data-acme-theme", choice);
  }
</script>
```

<!-- level: generated personas=2 -->
## Modes of your own

Add a mode such as `density` or `tone`. A mode is declared by the first `modes` entry that names it; to list the values yourself, write a short list: `modes: { tone: ["neutral", "danger", "warning"] }`. The first value is the default, and a table value the list does not name is an error that names the entry.

### Change a seed in a mode

A `modes` entry on a seed gives the seed another value in a mode, and every step made from it follows. Here `density` is a mode of your own, declared by that entry. Under `compact` the base is 3, so each step, a multiple of the base, is smaller.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    // a seed of 4, and 3 under compact
    spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 }, modes: { density: { compact: { base: 3 } } } },
  },
} satisfies RawThemeInput;
```

The `--acme-density-…` lines are [mode switches](../adapters/css/your-css.md#the-mode-switches) and `--acme-_pad-density-1` is [mode padding](../adapters/css/your-css.md#mode-padding) that Refract adds, and you never write it. The rule for `compact` holds what changes:

```css output
[data-acme-density="compact"] {
  --acme-spacing: 3px;
  --acme-spacing-sm: 6px;
  --acme-spacing-md: 12px;
  --acme-spacing-lg: 18px;
  --acme-density-default: var(--_,);
  --acme-density-compact: initial;
  --acme-_pad-density-1: 0;
}
```

Set the mode on any element (`<section data-acme-density="compact">`); `default` returns a part of the page to the normal values.

### Make a mode that is on or off

A table keyed by `true` is a mode that is either on or off. You write no line under `modes` for it unless it should follow the OS ([below](#let-an-on-or-off-mode-follow-the-os)). A part reads it with `if: { mode: { dense: true } }`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    // off by default; on, the gutter is 8
    gutters: { base: 16, modes: { dense: { true: 8 } } },
    spacing: { base: 4, scale: { sm: 2, md: 4 } },
  },
  components: {
    card: {
      css: { padding: ref("layout.spacing.md") },
      when: [{ if: { mode: { dense: true } }, css: { padding: ref("layout.spacing.sm") } }],
    },
  },
} satisfies RawThemeInput;
```

The bare attribute is on (`<div data-acme-dense>`), and `data-acme-dense="false"` turns it off again inside an element that turned it on:

```css output
[data-acme-dense="false"] {
  --acme-gutter: 16px;
  --acme-dense-on: var(--_,);
  --acme-dense-off: initial;
}

[data-acme-dense]:not(:where([data-acme-dense="false"])) {
  --acme-gutter: 8px;
  --acme-dense-on: initial;
  --acme-dense-off: var(--_,);
  --acme-_pad-dense-1: 0;
}
```

The `--acme-dense-…` lines are [mode switches](../adapters/css/your-css.md#the-mode-switches) and `--acme-_pad-dense-1` is [mode padding](../adapters/css/your-css.md#mode-padding) that Refract adds, and you never write it.

### Let an on or off mode follow the OS

Declare the mode with `values: [true]` and bind `true` to a query: the mode is on while the query holds and no attribute of the mode is set. An attribute always beats the OS, and `data-acme-contrast="false"` turns it off. Only `true` can be bound. `scheme` is an error on an on/off mode (`build.mode-on-off-key`), and so is `default: true` (`shape.wrong-form`).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  // an on/off mode in the registry: on while the OS asks for more contrast
  modes: { contrast: { values: [true], bind: { true: "(prefers-contrast: more)" } } },
  colors: { border: { base: "#d4d4d8", modes: { contrast: { true: "#000000" } } } },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-border: oklch(0.8711 0.0055 286.286);
  --acme-contrast-on: var(--_,);
  --acme-contrast-off: initial;
}

@media (prefers-contrast: more) {
  :root:not(:where([data-acme-contrast])) {
    --acme-color-border: oklch(0 0 0);
    --acme-contrast-on: initial;
    --acme-contrast-off: var(--_,);
  }
}

[data-acme-contrast="false"] {
  --acme-color-border: oklch(0.8711 0.0055 286.286);
  --acme-contrast-on: var(--_,);
  --acme-contrast-off: initial;
}

[data-acme-contrast]:not(:where([data-acme-contrast="false"])) {
  --acme-color-border: oklch(0 0 0);
  --acme-contrast-on: initial;
  --acme-contrast-off: var(--_,);
}
```

### Give a mode value its own widths

A cell of a table may be written as a token with its own `at`, so one value of a mode changes again from a width. A mode's value beats the token's own `at`: with `base: 16, at: { md: 24 }`, a `compact: 12` is 12 at every width, and `compact: { base: 12, at: { md: 18 } }` gives it a width value of its own. A token's own `when` cannot name a mode; the value for a mode goes in the `modes` table, and the width goes inside it. The build says so:

```txt
theme.ts: error[condition.place] colors.bg.when[0].if.mode: a token's when holds breakpoints only (at); mode is not one; write the value in the token's modes table (modes: { theme: { dark: … } }); a breakpoint under a mode is a when inside that mode's entry
```

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  modes: { tone: ["calm", "loud"] },
  colors: {
    banner: {
      base: "#e5e7eb",
      modes: {
        // the value for a mode may have its own widths
        tone: { loud: { base: "#fecaca", at: { md: "#fca5a5" } } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-banner: oklch(0.9276 0.0058 264.5313);
  --acme-tone-calm: initial;
  --acme-tone-loud: var(--_,);
}

[data-acme-tone="calm"] {
  --acme-color-banner: oklch(0.9276 0.0058 264.5313);
  --acme-tone-calm: initial;
  --acme-tone-loud: var(--_,);
}

[data-acme-tone="loud"] {
  --acme-color-banner: oklch(0.8845 0.0593 18.3341);
  --acme-tone-calm: var(--_,);
  --acme-tone-loud: initial;
}

@media (width >= 768px) {
  [data-acme-tone="loud"] {
    --acme-color-banner: oklch(0.8077 0.1035 19.5706);
  }
}
```

### Combine two modes

A token may have `modes` entries on two modes. Then both can hold on one element, and no mode outranks the other, so Refract asks for the value of each combination (here dark with danger) once. A missing one is an error that names the pair. A pair also works for one value of a table (`more: ["#000000", "#ffffff"]`), as a light and dark combination.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    accent: "#2563eb",
    accentSoft: "#60a5fa",
    danger: "#dc2626",
    dangerSoft: "#f87171",
    fill: {
      base: ref("colors.accent"),
      modes: {
        // `tone` is a mode of your own, `theme` the built-in one
        tone: { danger: ref("colors.danger") },
        theme: {
          dark: {
            base: ref("colors.accentSoft"),
            // dark with danger
            modes: { tone: { danger: ref("colors.dangerSoft") } },
          },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

Each mode's rule holds a variable with one value per mode value, chosen by the switch variables. The modes may nest in any order, on one element or many (`<div data-acme-theme="dark"><div data-acme-tone="danger">`), and the nearest attribute of each mode wins:

```css output
[data-acme-tone="default"] {
  --acme-color-fill: var(--acme-theme-light, var(--acme-color-accent)) var(--acme-theme-dark, var(--acme-color-accent-soft));
  --acme-tone-default: initial;
  --acme-tone-danger: var(--_,);
}

[data-acme-tone="danger"] {
  --acme-color-fill: var(--acme-theme-light, var(--acme-color-danger)) var(--acme-theme-dark, var(--acme-color-danger-soft));
  --acme-tone-default: var(--_,);
  --acme-tone-danger: initial;
}
```

<!-- level: team personas=3,4 -->
## Parts in a mode

### Change a part in a mode

A part changes with a mode through `when` and `if: { mode }`. In CSS the declaration becomes a variable that holds one term for each value of the mode, and the part reads it. Write the base on the part itself: it is the value for every mode you do not list.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117" },
  layout: {
    spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 }, modes: { density: { compact: { base: 3 } } } },
  },
  components: {
    button: {
      css: { padding: ref("layout.spacing.md"), minHeight: "2.5rem", color: ref("colors.ink") },
      // the same part, shorter under compact
      when: [{ if: { mode: { density: "compact" } }, css: { minHeight: "2rem" } }],
    },
  },
} satisfies RawThemeInput;
```

`padding` already follows density, because it reads a spacing step. `min-height` is a plain length, so it gets its own variable with a term for each value:

```css output
.acme-button {
  padding: var(--acme-spacing-md);
  --_acme-button-root-min-height: var(--acme-density-default, 2.5rem) var(--acme-density-compact, 2rem);
  min-height: var(--_acme-button-root-min-height);
  color: var(--acme-color-ink);
}
```

A mode reaches every part inside the element that carries it. A value that belongs to one component only, and must not leak into a nested one of the same kind, is that component's own axis, not a mode ([Components](components.md)). A condition may name several modes, `if: { mode: { theme: "dark", tone: "danger" } }`: every one must hold. It may add a state or a width, `if: { mode: { density: "compact" }, state: "hover" }` (a [state name](../reference/values.md#values-states-names)): one more variable per property and state.

### Fix a mode inside a part

`sets` makes a part fix a mode for what is inside it, as if its element carried the attribute. Here the footer is dark inside a light page, and a pair token flips for everything inside it. `themeSurface` paints the footer too. An attribute on the same element wins over the part's `sets`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    surface: ["#ffffff", "#0e1117"],
    ink: ["#0e1117", "#f4f4f5"],
  },
  components: {
    footer: { sets: { theme: "dark" }, css: { background: ref("colors.surface"), color: ref("colors.ink") } },
  },
  globals: { themeSurface: { color: ref("colors.ink"), background: ref("colors.surface") } },
} satisfies RawThemeInput;
```

```css output
.acme-footer {
  --acme-color-surface: oklch(0.1773 0.0133 264.1497);
  --acme-color-ink: oklch(0.9674 0.0013 286.3752);
  --acme-theme-light: var(--_,);
  --acme-theme-dark: initial;
  color-scheme: dark;
}
```

A `sets` may sit inside an axis value, `axes: { look: { urgent: { sets: { tone: "danger" } } } }`: the part fixes the mode only while that value is set.

<!-- level: advanced personas=5,6 -->
## Follow the OS or choose a default

### Bind a mode to a media query

`bind` ties a value to a media query, and an attribute always beats it. Any mode may be bound, not only `theme`. The features are a fixed list, and each takes the values shown (one feature in parentheses: `(prefers-contrast: more)`). Another query is an error that names them.

| Feature | Follows | Values |
| --- | --- | --- |
| `prefers-color-scheme` | the visitor's light or dark setting | `light`, `dark` |
| `prefers-contrast` | a request for more or less contrast | `more`, `less` |
| `prefers-reduced-motion` | a request for less motion | `reduce` |
| `prefers-reduced-transparency` | a request for less transparency | `reduce` |
| `forced-colors` | the system replaces the page's colours | `active` |

The list is also in [Values](../reference/values.md#values-modes-bind).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: {
    contrast: { values: ["normal", "more"], bind: { more: "(prefers-contrast: more)" } },
  },
  colors: {
    border: { base: "#d4d4d8", modes: { contrast: { more: "#000000" } } },
  },
} satisfies RawThemeInput;
```

The bound rule applies while no `data-acme-contrast` is set, so "follow the OS" is the missing attribute:

```css output
@media (prefers-contrast: more) {
  :root:not(:where([data-acme-contrast])) {
    --acme-color-border: oklch(0 0 0);
    --acme-contrast-normal: var(--_,);
    --acme-contrast-more: initial;
  }
}
```

A bound mode changes the tokens of the whole theme, wherever the OS asks. To change one part only, use a condition on that part instead, such as the [thicker line for high contrast](borders.md#share-a-border-between-a-card-and-a-button).

### Set the keys of a mode

A mode you declare is a list of values, `density: ["cozy", "compact"]`, or an object with these keys:

| Key | Takes | What it does |
| --- | --- | --- |
| `values` | a list of names | the values, the first being the base; a value cannot be called `default` |
| `default` | one of the values | the value the page has with no attribute (the first, unless you say) |
| `bind` | a value to a media query, or `false` | the value a setting of the visitor's system selects ([above](#bind-a-mode-to-a-media-query)); `false` stops following it; on an on/off mode, `{ true: "(query)" }` ([above](#let-an-on-or-off-mode-follow-the-os)) |
| `scheme` | a value to `"light"` or `"dark"` | what the browser should draw for a value (form controls, scrollbars); needed for a value other than `light` and `dark` of `theme`. The mode that writes it is the theme mode, under any name ([Name the theme mode yourself](#name-the-theme-mode-yourself)) |
| `pad` | `true` or `false` | `false` leaves out the `--acme-_pad-<mode>-1` padding lines; the theme mode itself is never padded, and `pad: true` on it is an error (`build.mode-pad-theme`) |
| `flip` | `false` | marks a mode only your build or a part's `sets` changes, never a visitor: it is not padded, and a [live](colors.md#a-seed-the-page-changes) seed may have a table on it |

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: {
    density: { values: ["cozy", "compact"], pad: false },
    zone: { values: ["a", "b"], flip: false },
  },
  layout: { spacing: { base: 4, modes: { density: { compact: 2 } } } },
} satisfies RawThemeInput;
```

The density rules print as in [Modes of your own](#modes-of-your-own) with no padding line.

### Choose a default and stop following the OS

`default: "dark"` on the `theme` entry, `modes: { theme: { values: ["light", "dark"], default: "dark", bind: false } }`, makes the page dark until an attribute says otherwise (with `default` alone, a system set to light still gets light), and `bind: false` stops it following the OS: the `:root` rule then holds the dark values and there is no `@media (prefers-color-scheme: dark)` rule.

Your app's CSS can override the token variables shown here (`--acme-color-…`, `--acme-spacing-…`). A value a mode changes is set again inside that mode's rule, so a value on `:root` does not reach an element that carries the mode's attribute: set it on a selector as specific as the mode's rule. The `--acme-theme-…`, `--acme-density-…` and `--acme-_pad-…` lines are Refract's own switches and padding; leave them alone. A [child theme](child-themes.md) states only the values it changes. [DTCG import and export](../adapters/dtcg/export.md) reads and writes the mode values. Changing a colour or a ratio at run time is not a mode; it goes through [`retheme`](../start/glossary.md#rule-glossary-retheme).

### Name the theme mode yourself

The mode that writes `scheme` is the theme mode, under any name. A pair on a colour (`[light, dark]`) is read by `scheme`: the first colour goes to every value whose scheme is `light`, the second to every value whose scheme is `dark`, whatever the values are called. A name other than `light` and `dark` does not follow the OS by itself, so add a `bind` for the value the OS selects; without it the first value is the page's own until an attribute says otherwise.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: {
    // the mode that declares scheme is the theme mode, whatever its name
    time: {
      values: ["day", "night"],
      scheme: { day: "light", night: "dark" },
      // follow the OS: a name other than light and dark is not bound by itself
      bind: { night: "(prefers-color-scheme: dark)" },
    },
  },
  // a pair is [light, dark]: the first colour is for day, the second for night
  colors: { surface: ["white", "black"] },
} satisfies RawThemeInput;
```

The attribute is the mode's own, `data-acme-time="night"`:

```css output
:root {
  --acme-color-surface: oklch(1 0 0);
  --acme-time-day: initial;
  --acme-time-night: var(--_,);
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-time])) {
    --acme-color-surface: oklch(0 0 0);
    --acme-time-day: var(--_,);
    --acme-time-night: initial;
    color-scheme: dark;
  }
}

[data-acme-time="day"] {
  --acme-color-surface: oklch(1 0 0);
  --acme-time-day: initial;
  --acme-time-night: var(--_,);
  color-scheme: light;
}

[data-acme-time="night"] {
  --acme-color-surface: oklch(0 0 0);
  --acme-time-day: var(--_,);
  --acme-time-night: initial;
  color-scheme: dark;
}
```

Only one mode is the theme mode. A second mode with `scheme` is an error:

```txt
theme.ts: error[build.mode-scheme-twice] modes.tone.scheme: modes "time" and "tone" both declare scheme; one mode is the theme mode: keep scheme on one and remove it from the other
```

A mode named `theme` beside it is refused too (`name.reserved`).

The [`utilities` key](utility-classes.md#switch-the-families-on) prints classes under a mode as well: `utilities: { colors: { modes: ["dark"] } }` gives `dark:bg-ink` for your markup ([what `dark:` matches](utility-classes.md#what-a-mode-or-group-prefix-matches)).

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A third theme value with no scheme

```ts theme fails
export default {
  colors: { surface: { base: "#ffffff", modes: { theme: { dark: "#0e1117", dim: "#1c2230" } } } },
};
```

```txt
theme.ts: error[build.mode-scheme-value] modes.theme: the theme mode needs scheme: "dim" has none (only light and dark are known by name); the mode is implied by a token table; write modes.theme.scheme: { dim: "light" | "dark" }
```

### Two modes with no value for both together

```ts theme fails
import { ref } from "@refractkit/core";

export default {
  colors: {
    accent: "#2563eb",
    accentSoft: "#60a5fa",
    danger: "#dc2626",
    fill: {
      base: ref("colors.accent"),
      modes: { tone: { danger: ref("colors.danger") }, theme: { dark: ref("colors.accentSoft") } },
    },
  },
};
```

```txt
theme.ts: error[build.token-combination] colors.fill: colors.fill has a value for tone danger and one for theme dark, and none for both together (tone danger and theme dark), which can hold on one element; write the combination once, nested under either entry: modes.theme.dark.modes.tone.danger, or the same with the modes in another order (also: colors.fill.modes.tone.danger, colors.fill.modes.theme.dark)
```

### A bind that is not a supported query

```ts theme fails
export default {
  modes: { motion: { values: ["full", "reduced"], bind: { reduced: "(max-width: 600px)" } } },
  colors: { ink: { base: "#111111", modes: { motion: { reduced: "#000000" } } } },
};
```

```txt
theme.ts: error[shape.pattern] modes.motion.bind.reduced: "(max-width: 600px)" is not a supported bind query; write one feature in parentheses: (prefers-color-scheme: light | dark), (prefers-contrast: more | less), (prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)
```

### A value for a child the token does not have

```ts theme fails
export default {
  layout: { spacing: { sm: 4, modes: { density: { compact: { md: 2 } } } } },
  modes: { density: { values: ["cozy", "compact"] } },
};
```

```txt
theme.ts: error[build.token-mode-adds] layout.spacing.modes.density.compact.md: "md" is written under a mode, but layout.spacing has no child "md": a mode never adds a token; write layout.spacing.md first, then: modes: { density: { compact: { sm: …, md: … } } }
```

## Next steps

- [Colors](colors.md): Give a palette its own dark seed, so a whole ladder follows the mode.
- [Components](components.md): Change a part by its own axis when a mode would leak into a nested one.
- [Brands](brands.md): Switch a few values by one attribute, for a client or a product line.
- [Animation](animation.md): Shorten durations while the OS asks for less motion.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list` lists the modes and every token with its value per mode.
- [Glossary](../start/glossary.md): Mode, pair and the other words this page uses.
