# Presets
<!-- template: concept -->

Style the elements of a headless UI library, such as Radix or React Aria, by the attributes it puts on them (`data-state="open"`, `data-disabled`).

A preset is a ready-made description of one such library, told to your theme as states. What builds today is the same thing written by hand under `states`: a part styles `open`, and it works on that library's elements and on plain ones.

> **Not built yet:** the `presets` key, a library in one line.

**Read first:** [States](states.md) (a state is a name with the selectors that mean it) and [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

A theme's `states` key adds members to a state: here `open` also holds Radix's `data-state="open"` and `data-state="delayed-open"`, and `disabled` holds `data-disabled`. The state keeps the selectors it already had, so `open` still matches `[open]` and `:popover-open`. A part then uses the state by its name, as it uses `hover`.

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
          css: { paddingBlock: ref("layout.spacing.xs"), color: ref("colors.neutral.500") },
          states: { disabled: { css: { opacity: ref("effects.opacity.disabled") } } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```html preview
<button class="acme-menu-trigger" data-state="open">Menu</button>
<div class="acme-menu-item" data-disabled>Not available</div>
```

Put each example in your `theme.ts`; the CSS under it is what the build prints.

> **Not built yet:** The `presets` key. A theme that has it builds, with a warning, and the preset's states are not applied. The key is still checked, so a preset with a missing part stops the build ([an example](#a-preset-with-no-states)). [The last section](#the-presets-key) says what it will add.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `states: { open: [{ data: … }] }` | [a library's attributes in a state you already use](#a-librarys-attributes-in-a-state) | Start |
| `states: { highlighted: { as } }` | [a name for what the library calls a state](#a-state-the-library-names-itself) | Team |
| a `closed` state and an animation | [an exit that plays before the element goes](#an-exit-that-plays) | Team |
| `element: { import, … }` | [a part tied to a library component](#a-part-tied-to-a-library-component) | Team |
| `presets: { … }` | [a library in one line, not built yet](#the-presets-key) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## A library's attributes in a state

You write the library's attributes as members of the states you already use. The Quick start's open trigger prints in the selected band, and its disabled item in the strongest [band](states.md#make-a-stronger-state-win):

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

<!-- level: team personas=3,4 -->
## A state the library names itself

A library may mark a state that has no core name, such as `data-highlighted` on the item under the keyboard. Give it an alias: `as` places it with a core state ([the names](../reference/values.md#values-states-names)), so it takes that state's band and position ([a state in a core state's place](states.md#rank-a-state-like-a-core-one)). `highlighted` sits with `focusVisible`, in the interactive band.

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

<!-- level: team personas=3,4 -->
## An exit that plays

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

<!-- level: team personas=3,4 -->
## A part tied to a library component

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

<!-- level: advanced personas=5,6 -->
## The presets key

> **Not built yet:** The `presets` key. A theme that has it builds, with a warning, and the preset's states are not applied. The key is still checked, so a preset with a missing part stops the build ([an example](#a-preset-with-no-states)).

A `presets` entry has a `name`, a `version`, the `library` ranges it was written for (package → range, `{ "radix-ui": "^1" }`), and the `states` it adds, and may list the values each attribute takes in `attributes` (`attributes: { "data-state": ["open", "closed"] }`), so a linter can read them. The build accepts it, skips it, warns with `build.not-yet`, and prints the rest of your theme as usual.

A state of your own may also carry `guard` and `native`, the keys a preset uses to keep one library's attributes on that library's elements. They are not built either: the build warns with `build.not-yet` at `states.hover.guard` and `states.hover.native` (an error under `--strict`), and the members apply to every element, unguarded (`.acme-button:where(:hover, [data-hovered])`), until presets are built.

A preset only adds members to states: it sets no token, no mixin and no declaration. What is missing today is the packaging, so:

- Everything a preset would give you, you can write yourself under `states`, as the sections above do.
- Two libraries in one theme, each with an attribute that marks its own elements, so a `hover` of one never reaches the other, needs presets; until then, name one library's attributes.
- A state of your own that is no library's, such as `busy`, and a state that more than one attribute can mean, are on [States](states.md). A [child theme](child-themes.md) merges its parent's presets by name, and [DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens the states style.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A state the theme does not declare

```ts theme fails
export default {
  components: {
    menu: { parts: { item: { css: { color: "red" }, states: { glowing: { css: { color: "blue" } } } } } },
  },
};
```

```txt
theme.ts: error[ref.unknown-state] components.menu.parts.item.states.glowing: unknown state "glowing"; this theme's aliases: none; core states: "first", "last", "only", "odd", "even", "empty", "link", "visited", "target", "placeholderShown", "required", "optional", "autofill", "hover", "focus", "focusVisible", "focusWithin", "active", "current", "checked", "indeterminate", "selected", "expanded", "open", "pressed", "invalid", "userInvalid", "readOnly", "disabled"
```

### A preset with no states

```ts theme fails
export default {
  presets: { radix: { name: "@refractkit/preset-radix", version: "1.0.0", library: { "radix-ui": "^1" } } },
};
```

```txt
theme.ts: error[shape.missing-key] presets.radix.states: missing; write the states the library sets (states: { open: [{ data: { state: "open" } }] })
```

### An alias that sits after nothing

```ts theme fails
export default {
  states: { highlighted: { as: "glow", members: [{ data: "highlighted" }] } },
};
```

```txt
theme.ts: error[build.state-as] states.highlighted.as: as "glow" is neither a core state nor an alias: as names the state this alias sorts directly after; write a core state (first, last, only, odd, even, empty, …) or an alias declared in states
```

## Next steps

- [States](states.md): The core states, how aliases are placed, and states of your own.
- [Components](components.md): The parts that style a state by its name.
- [Animation](animation.md): Keyframes and durations for an exit that plays.
- [Utilities](utilities.md): utility words on a part with `apply`; its own `utilities` key is not built yet either.

