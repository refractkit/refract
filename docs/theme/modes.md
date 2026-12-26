# Modes

A [mode](../start/glossary.md#rule-glossary-mode) is a switch that swaps values. The best known is `theme` (light and dark), and you can add your own, such as `density` or `tone`. A token lists its values for each mode, and a mode is switched by an attribute on any element, such as `data-acme-theme="dark"`, so the whole subtree below it changes with no script. You need this page when a value must change by the user's choice or by the place on the page. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | light and dark from a pair, and the attribute that forces one |
| [Generated](#generated) | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | a mode that changes a seed, so a whole scale follows |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | a third theme value, and a part that changes in a mode |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | combinations of modes, on and off modes, a binding to the OS, and a part that fixes a mode |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You write a light value and a dark value. Nothing else.

### A dark value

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

The variables follow the OS (the rule inside `@media`). The `--acme-theme-light` and `--acme-theme-dark` lines, and `var(--_,)`, are [mode switches](../adapters/css/your-css.md#the-mode-switches).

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

The build notes once that the `theme` mode is implied by the pair. That is expected; write a `modes.theme` entry only to change its values (see [a third theme value](#a-third-theme-value)).

### Force one

With no attribute, the page follows the OS. An attribute on any element forces a value for that element and everything inside it, and it always beats the OS.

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

```html
<html data-acme-theme="dark">
  <body>Dark, whatever the OS prefers.</body>
</html>
```

### A switch in your app

Switching a mode is setting an attribute; nothing is recomputed. "System" is the missing attribute, so a three-way switch writes `light`, `dark` or removes it. In an app, the `scope` helper writes the attribute and is typed by your modes:

```tsx
import { scope } from "@refract-theme";

export const Dark = () => <main {...scope({ theme: "dark" })}>Dark here.</main>;
export const System = () => <main {...scope({ theme: undefined })}>The OS decides.</main>;
```

> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path. [Your framework](../start/your-framework.md) has each framework's line.

To keep the choice and avoid a flash of the other colours on first paint, set the attribute from a small script in the `head`, before the page paints (app code, not theme):

```html
<script>
  const saved = localStorage.getItem("theme"); // "light", "dark", or nothing for the system
  if (saved === "light" || saved === "dark") document.documentElement.setAttribute("data-acme-theme", saved);
</script>
```

Your switch saves the choice and sets the attribute in the same way:

```html
<script>
  function choose(choice) { // "light", "dark" or "system"
    localStorage.setItem("theme", choice);
    if (choice === "system") document.documentElement.removeAttribute("data-acme-theme");
    else document.documentElement.setAttribute("data-acme-theme", choice);
  }
</script>
```

<!-- level: generated personas=2 -->
## Generated

A mode can change a seed, and every step made from it follows.

### Density from a seed

A `modes` entry on a seed gives the seed another value in a mode. Here `density` is a mode of your own, declared by that entry. Under `compact` the base is 3, so each step, a multiple of the base, is smaller.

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

Set the mode on any element; `default` returns a part of the page to the normal values:

```html
<section data-acme-density="compact">Tighter here.</section>
```

<!-- level: team personas=3,4 -->
## Team

The theme names what changes, and a part says how it reacts.

### A third theme value

Write the `theme` entry to list its values. `scheme` says whether each value is light or dark, so the browser paints its own controls to match; `dim` is neither, so the entry names it. A token with more than two values uses a `modes` entry in place of a pair.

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

The OS still decides between light and dark when no attribute is set. `dim` is reached by its attribute only.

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

```html
<section data-acme-theme="dim">A dim section.</section>
```

### A part in a mode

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

```html
<section data-acme-density="compact">
  <button class="acme-button">Save</button>
</section>
```

A mode reaches every part inside the element that carries it. A value that belongs to one component only, and must not leak into a nested one of the same kind, is that component's own axis, not a mode ([Components](components.md)).

<!-- level: advanced personas=5,6 -->
## Advanced

Several modes can hold at once, a mode can follow the OS, and a part can fix a mode for what is inside it.

### Combinations

A token may have `modes` entries on two modes. Then both can hold on one element, and no mode outranks the other, so Refract asks for the value of each combination (here dark with danger) once. A missing one is an error that names the pair.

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

Each mode's rule holds a variable with one value per mode value, chosen by the switch variables. The modes may nest in any order, on one element or many, and the nearest attribute of each mode wins:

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

```html
<div data-acme-theme="dark">
  <div data-acme-tone="danger">Dark and danger.</div>
</div>
```

### On and off modes

A table keyed by `true` is a mode that is either on or off. You write no line under `modes` for it. A part reads it with `if: { mode: { dense: true } }`.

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

The bare attribute is on, and `data-acme-dense="false"` turns it off again inside an element that turned it on:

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

```html
<div data-acme-dense>
  <div class="acme-card">Dense.</div>
</div>
```

### Follow the OS

`bind` ties a value to a media query, and an attribute always beats it. Any mode may be bound, not only `theme`. The features are a fixed list: `prefers-color-scheme`, `prefers-contrast`, `prefers-reduced-motion`, `prefers-reduced-transparency` and `forced-colors`. Another query is an error that names them.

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

### A part that fixes a mode

`sets` makes a part fix a mode for what is inside it, as if its element carried the attribute. Here the footer is dark inside a light page, and a pair token flips for everything inside it. `themeSurface` paints the footer too.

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

```html
<footer class="acme-footer">Dark, in a light page.</footer>
```

An attribute on the same element wins over the part's `sets`. Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes the mode values. A [child theme](child-themes.md) states only the values it changes. Your app's CSS can override the token variables shown here (`--acme-color-…`, `--acme-spacing-…`). A value a mode changes is set again inside that mode's rule, so a value on `:root` does not reach an element that carries the mode's attribute: set it on a selector as specific as the mode's rule. The `--acme-theme-…`, `--acme-density-…` and `--acme-_pad-…` lines are Refract's own switches and padding; leave them alone.

## More

What this page leaves out:

- A written mode as a short list, `modes: { tone: ["neutral", "danger", "warning"] }`: the first value is the default, and a table value the list does not name is an error that names the entry.
- `default` on a theme entry (`default: "dark"` for a dark page by default), and `bind: false` to stop following the OS.
- A condition that names several modes, `if: { mode: { theme: "dark", tone: "danger" } }`: every one must hold.
- A condition on a mode with a state or a width, `if: { mode: { density: "compact" }, state: "hover" }`: one more variable per property and state.
- A conditioned `sets` inside an axis value (`axes: { look: { urgent: { sets: { tone: "danger" } } } }`): the part fixes the mode only while that value is set.
- A pair for one value of a table (`more: ["#000000", "#ffffff"]`) as a light and dark combination.
- Mode prefixes on utilities, `utilities: { colors: { modes: ["dark"] } }`: `utilities` is not built in this release; the build warns and skips the key.
- Changing a colour or a ratio at run time is not a mode; it goes through [`retheme`](../start/glossary.md#rule-glossary-retheme).
