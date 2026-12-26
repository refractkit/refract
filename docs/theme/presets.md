# Presets

A preset is a ready-made description of a headless UI library, such as Radix or React Aria: the attributes the library puts on its elements (`data-state="open"`, `data-disabled`), told to your theme as states, so a part styles `open` and it works on that library's elements. **The `presets` key is not built in this release.** A theme that has it still builds, with a warning, and the preset's states are not applied. This page shows what a preset would add, written by hand under `states`, which is built.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | a library's attributes added to the states you already use |
| Generated | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | none: a library has no seed to make values from |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | a name for what the library calls a state, an exit that plays before the element goes, a part tied to a library component |
| Advanced | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | none yet: two libraries side by side need presets |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

## Not built in this release

This is the form that is not built. A preset is an object with a name, a version, the range of the library it was written for, and the states it adds. The build accepts it, skips it, warns with `build.not-yet`, and prints the rest of your theme as usual.

```ts theme expect=build.not-yet
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9" },
  presets: {
    radix: {
      name: "radix",
      version: "1.0.0",
      library: { "radix-ui": "^1.4.0" },
      states: { open: [{ data: { state: "open" } }] },
    },
  },
} satisfies RawThemeInput;
```

A state of your own may also carry `guard` and `native`, the keys a preset uses to keep one library's attributes on that library's elements. They are not built either: the build warns with `build.not-yet` at `states.hover.guard` and `states.hover.native` (an error under `--strict`), and the members apply to every element, unguarded, until presets are built.

```ts theme expect=build.not-yet
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9" },
  states: {
    hover: { guard: { data: "rac" }, native: "outside", members: [{ data: "hovered" }] },
  },
  components: { button: { element: "button", states: { hover: { css: { color: "#ffffff" } } } } },
} satisfies RawThemeInput;
```

```css output
@media (hover: hover) {
  .acme-button:where(:hover, [data-hovered]) {
    color: #ffffff;
  }
}
```

A preset only adds members to states. It sets no token, no mixin and no declaration, so everything a preset would give you, you can write yourself under `states`, as the steps below do. The part of a preset that is missing today is the packaging: one line for a library, and a guard that keeps two libraries' attributes on their own elements. Until then, name the attributes of the library you use.

<!-- level: start personas=1 -->
## Start

You write the library's attributes as members of the states you already use.

### A library's attributes in a state

A state is a name with the selectors that mean it. A theme's `states` key adds members to one: here `open` also holds Radix's `data-state="open"` and `data-state="delayed-open"`, and `disabled` holds `data-disabled`. The state keeps the selectors it already had, so `open` still matches `[open]` and `:popover-open`. A part then uses the state by its name, as it uses `hover`, and the same part works on the library's elements and on plain ones.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#6d28d9" }, neutral: { ladder: "#64748b" }, white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 } } },
  effects: { opacity: { disabled: 0.45 } },
  states: {
    open: [{ data: { state: "open" } }, { data: { state: "delayed-open" } }],
    disabled: [{ data: "disabled" }],
  },
  components: {
    menu: {
      parts: {
        trigger: {
          element: "button",
          css: { background: ref("colors.brand.600"), color: ref("colors.white") },
          states: { open: { css: { background: ref("colors.brand.800") } } },
        },
        item: {
          css: { paddingBlock: ref("layout.spacing.xs"), color: ref("colors.neutral.900") },
          states: { disabled: { css: { opacity: ref("effects.opacity.disabled") } } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

The open trigger prints with the selected states, and the disabled item with the strongest [band](states.md#make-a-stronger-state-win):

```css output
.acme-menu-trigger:where([open], :popover-open, [data-state="open"], [data-state="delayed-open"]) {
  background: var(--acme-color-brand-800);
}
```

```css output
.acme-menu-item:where(:disabled, [disabled], [aria-disabled="true"], [data-disabled]) {
  opacity: var(--acme-opacity-disabled);
}
```

```html
<button class="acme-menu-trigger" data-state="open">Menu</button>
<div class="acme-menu-item" data-disabled>Not available</div>
```

<!-- level: team personas=3,4 -->
## Team

The theme names what the library calls a state, and what plays when an element leaves.

### A name of the library's own

A library may mark a state that has no core name, such as `data-highlighted` on the item under the keyboard. Give it an alias: `as` places it with a core state, so it takes that state's band and position ([a state in a core state's place](states.md#rank-a-state-like-a-core-one)). `highlighted` sits with `focusVisible`, in the interactive band.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#6d28d9" }, neutral: { ladder: "#64748b" } },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 } } },
  states: {
    highlighted: { as: "focusVisible", members: [{ data: "highlighted" }] },
  },
  components: {
    menu: {
      parts: {
        item: {
          css: { paddingBlock: ref("layout.spacing.xs"), color: ref("colors.neutral.900") },
          states: {
            hover: { css: { background: ref("colors.neutral.100") } },
            highlighted: { css: { background: ref("colors.brand.100") } },
          },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-menu-item:where([data-highlighted]) {
  background: var(--acme-color-brand-100);
}
```

### An exit that plays

Some libraries, Radix for one, keep a closing element in the page only while a CSS animation runs, and remove it at once if none does. So the exit is an [animation](animation.md) on a `closed` alias. `as: "open"` puts `closed` with `open` in the selected band, so it sits beside the open rules and not under a `hover`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { white: "#ffffff" },
  animation: {
    duration: { base: 150 },
    keyframes: {
      "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
      "fade-out": { from: { opacity: 1 }, to: { opacity: 0 } },
    },
    animations: { "fade-in": { keyframes: "fade-in" }, "fade-out": { keyframes: "fade-out" } },
  },
  states: {
    closed: { as: "open", members: [{ data: { state: "closed" } }] },
  },
  components: {
    dialog: {
      parts: {
        content: {
          css: { background: ref("colors.white"), animation: ref("animation.animations.fade-in") },
          states: { closed: { css: { animation: ref("animation.animations.fade-out") } } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-dialog-content {
  background: var(--acme-color-white);
  animation: var(--acme-animate-fade-in);
}
```

```css output
.acme-dialog-content:where([data-state="closed"]) {
  animation: var(--acme-animate-fade-out);
}
```

```html
<div class="acme-dialog-content" data-state="closed">Closing.</div>
```

### A part tied to a library component

A part's `element` names the HTML tag, `"button"`, or a library component: `{ import, export, component }`. The class works on the library component either way, since you spread it on the component yourself. The hint is for tools: the manifest lists the library element and the attribute values the part's states read.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  states: {
    closed: { as: "open", members: [{ data: { state: "closed" } }] },
  },
  components: {
    dialog: {
      parts: {
        content: {
          element: { import: "radix-ui", export: "Content", component: "Dialog.Content" },
          css: { background: ref("colors.white") },
          states: { closed: { css: { opacity: 0 } } },
        },
        close: { element: "button", css: { color: ref("colors.brand") } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-dialog-content {
  background: var(--acme-color-white);
}

.acme-dialog-close {
  color: var(--acme-color-brand);
}
```

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens. A [child theme](child-themes.md) states only the values it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- What a preset package will hold when `presets` is built: a name, a version, the library's range, the states, and the list of values each attribute takes, so a linter can read them. Not built in this release.
- Two libraries in one theme, each with an attribute that marks its own elements, so a `hover` of one never reaches the other: that is the guard above, and it needs presets. Until then, write one library's attributes.
- A state of your own that is no library's, such as `busy`, and a state that more than one attribute can mean: [States](states.md).
