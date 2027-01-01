# Components
<!-- template: concept -->
<!-- docs-check: values-ok state names in a within read, listed on the states page -->

Your own pieces of interface, a badge, a button, a card, written once from your tokens and printed as classes for your markup.

Describe a [component](../start/glossary.md#rule-glossary-component) from the tokens above it, and Refract prints a class for it (`acme-badge`), a class for each of its parts (`acme-card-header`) and an attribute for each [axis](../start/glossary.md#rule-glossary-axis) it offers (`data-acme-badge-tone="danger"`). Change a token and every component that reads it follows.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

A component reads your tokens with `ref()` and holds no values of its own. A component with a `css` group is one part. Every value is a number, a string, or a `ref()` to a token, so a change to the token reaches the component at the next build.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { "brand-soft": "#ede9fe", "brand-ink": "#4c1d95" },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 } } },
  borders: { radius: { full: 9999 } },
  components: {
    badge: {
      css: {
        display: "inline-block",
        paddingBlock: ref("layout.spacing.xs"),
        paddingInline: ref("layout.spacing.sm"),
        borderRadius: ref("borders.radius.full"),
        background: ref("colors.brand-soft"),
        color: ref("colors.brand-ink"),
        fontSize: "0.75rem",
        fontWeight: 600,
      },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the badge, one class"
<div style="padding:16px"><span class="acme-badge">New</span></div>
```

```css output
.acme-badge {
  display: inline-block;
  padding-block: var(--acme-spacing-xs);
  padding-inline: var(--acme-spacing-sm);
  border-radius: var(--acme-radius-full);
  background: var(--acme-color-brand-soft);
  color: var(--acme-color-brand-ink);
  font-size: 0.75rem;
  font-weight: 600;
}
```

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `css`, `parts`, `pseudo` | [a class for a part, for each of several parts, with a `::before` or `::after`](#parts) | Start |
| `states`, `if: { mode }`, `at`, `has`, `within`, `nests` | [a part that reacts to a state, a mode, a width or a part near it; a component inside itself](#a-part-that-reacts) | Start |
| `axes`, `$default`, `$responsive`, `$part` | [an axis the markup sets with an attribute, per width, on several parts; two axes together; on and off](#choices) | Team |
| `use`, `vars`, `components.mixins` | [rules and variables shared with a foundation, between parts and between components](#shared-rules) | Team |
| `instance` | [another component used as a part](#make-a-part-out-of-another-component) | Start |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

**Also works here:**

- Functions: none in a declaration. A colour or number made from another is written as a token, and `css` reads that token with `ref()` (a function written in a declaration is `value.derivation-place`; [Functions](../reference/functions.md)). [`tokens`](../reference/functions.md#tokens) and [`local`](../reference/functions.md#local) work.
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): `ref()`, `tokens`, `local()`, `{ var }`, `{ external }` and `{ literal }` in `css`.
- Modes and widths: `if: { mode }` and `at` on a part, an axis value or a state ([Modes](modes.md), [Breakpoints](breakpoints.md)); `if: { env }` and states ([States](states.md)).
- [Mixins](anatomy.md#mixins-how-a-foundation-reaches-a-component) of a foundation with `use`, and `components.mixins`.
- Notes: `$description` and `$extensions` on the component and on a part ([Add a note to a token](anatomy.md#add-a-note-to-a-token)).

<!-- level: start personas=1 -->
## Parts

### Write a component with css and ref()

<a id="rule-css-and-ref"></a>
`css` is the form for a property no utility word covers, and `ref("…")` is how it reads a token. A component can also be written with `apply`, utility words that read your tokens ([Utility words](utilities.md) explains them), as in `apply: "inline-flex px-md hover:bg-brand-700"`; the two forms print the same rules. This is the button of [Getting started](../start/getting-started.md#2-add-a-button), written in `css`:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      css: { paddingBlock: ref("layout.spacing.sm"), paddingInline: ref("layout.spacing.md"), borderStyle: "none" },
      axes: {
        kind: {
          solid: { css: { backgroundColor: ref("colors.brand"), color: ref("colors.surface") } },
          soft: { css: { backgroundColor: ref("colors.surface"), color: ref("colors.brand") } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the button: solid by default, soft with its attribute"
<div style="display:flex; gap:12px; padding:16px; background:#f3f4f6">
  <button class="acme-button">Save</button>
  <button class="acme-button" data-acme-button-kind="soft">Cancel</button>
</div>
```

### Write the value of a declaration

A value in `css` takes every form a token value takes ([Anatomy](anatomy.md#the-forms-of-a-value)): `ref()`, `tokens`, `{ var }`, `{ external }`. Three are specific to a declaration:

| You write | It prints |
| --- | --- |
| `padding: 4` | `padding: 4px`: a number is px |
| `gap: local("gap")` | `var(--acme-card-gap)`: a variable of the component, set in `vars` |
| `content: { literal: '"x"' }` | the text as written |

A property takes one string, or a list for the properties that repeat (`boxShadow`, `textShadow`, `backgroundImage`, `transition`, `animation`): `transition: ["color 1s", "opacity 2s"]` prints `transition: color 1s, opacity 2s`. The key is camelCase (`paddingTop`, and `WebkitLineClamp` for a vendor prefix), and `"padding-top"` is an error that says so (`name.kebab-property`). A custom property is not a `css` key: declare it under the part's `vars` and read it with `local()` (`name.custom-property`).

A misspelled property stops the build: `colr` is `name.misspelled-property`, "did you mean "color"?". So do `size`, `marks` and `pageOrientation`, which are for `@page` and do nothing on an element; in `globals.elements["@page"]` they print as written, and so does what any other at-rule there holds. A name close to no property the build knows prints as written, with a warning (`name.unknown-property`). When the browser has a new property before Refract does, list it in the config, `cssProperties: ["itemFlow"]`, and neither message appears ([Use a new CSS property](../reference/config.md#rule-config-css-properties)).

A variable that holds a bare number and is read by a length needs its unit, `gap: "4px"` (`value.unitless-var`).

### Write a component of several parts

A component of several elements lists them under `parts`; each part may name its `element`, the tag the markup uses. The CSS is the same with or without it: `element` is a hint that goes to `manifest.json`, for tools. It takes a tag, or `{ import, export, component }` for a library's component ([Presets](presets.md#a-part-tied-to-a-library-component)). The `root` part is the component's own element, and a component with a `css` group, as above, is a root with nothing else. A part other than the root gets the component's name, a dash and its own: `acme-card-header`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: "#e2e8f0", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  borders: { radius: { md: 8 }, width: { base: 1 } },
  components: {
    card: {
      parts: {
        root: {
          element: "article",
          css: {
            background: ref("colors.white"),
            borderRadius: ref("borders.radius.md"),
            borderWidth: ref("borders.width"),
            borderStyle: "solid",
            borderColor: ref("colors.line"),
          },
        },
        header: {
          element: "header",
          css: { paddingBlock: ref("layout.spacing.sm"), paddingInline: ref("layout.spacing.md"), fontWeight: 600 },
        },
        body: { css: { padding: ref("layout.spacing.md") } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-card {
  background: var(--acme-color-white);
  border-radius: var(--acme-radius-md);
  border-width: var(--acme-border-width);
  border-style: solid;
  border-color: var(--acme-color-line);
}

.acme-card-header {
  padding-block: var(--acme-spacing-sm);
  padding-inline: var(--acme-spacing-md);
  font-weight: 600;
}

.acme-card-body {
  padding: var(--acme-spacing-md);
}
```

### Make a part out of another component

`instance` makes a part out of another component. The rail restyles the button it holds, and the button does not know. The element carries both classes, and the rail's rules come in a later layer, so they win. The component must be in the theme: a [child theme](child-themes.md) that removes `button` while the rail holds one gets `build.part-unknown`, so remove the part too.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", "brand-dark": "#4c1d95", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 } } },
  components: {
    button: {
      element: "button",
      css: { paddingBlock: ref("layout.spacing.xs"), paddingInline: ref("layout.spacing.md"), background: ref("colors.brand"), color: ref("colors.white") },
      states: { hover: { css: { background: ref("colors.brand-dark") } } },
    },
    rail: {
      axes: { collapsed: [true] },
      parts: {
        root: { element: "nav", css: { display: "flex", flexDirection: "column", gap: ref("layout.spacing.sm") } },
        // a button as a part of the rail: the rail restyles it, the button does not know
        action: { instance: "button", css: { marginBlockStart: "auto" } },
        hidden: { instance: "button", when: [{ if: { axis: { collapsed: true } }, css: { display: "none" } }] },
      },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the button darkens on hover (try it here)"
<div style="padding:16px; background:#f3f4f6">
  <button class="acme-button" style="color:#fff; border:0">Hover me</button>
</div>
```

```css output
.acme-rail-action {
  margin-block-start: auto;
}

:where(.acme-rail[data-acme-rail-collapsed]:not([data-acme-rail-collapsed="false"])) .acme-rail-hidden {
  display: none;
}
```

### Add a pseudo-element

A pseudo-element block, `pseudo: { before: { css: { … } } }`, styles `::before` or `::after` of a part, and the other names of [the list](../reference/values.md#pseudo-element-names) (`placeholder`, `selection`, `marker`, `backdrop` and more). A block takes `css`, `apply` and `when`. A `before` or `after` that sets no `content` draws nothing, so the build stops on it: write `content: '""'` for a decorative box.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9" },
  layout: { spacing: { sm: 8 } },
  components: {
    card: {
      parts: {
        root: {
          css: { position: "relative", padding: ref("layout.spacing.sm") },
          // a bar down the left edge, drawn by the pseudo-element
          pseudo: {
            before: {
              css: { content: '""', position: "absolute", insetBlockStart: 0, insetInlineStart: 0, inlineSize: "4px", blockSize: "100%", background: ref("colors.brand") },
            },
          },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-card {
  position: relative;
  padding: var(--acme-spacing-sm);
}

.acme-card::before {
  content: "";
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: 0;
  inline-size: 4px;
  block-size: 100%;
  background: var(--acme-color-brand);
}
```

<!-- level: start personas=1 -->
## A part that reacts

### Style a state or a width

A part's `states` give it hover, focus and disabled, and `at` changes it from a width up. Both print in their own rule, after the part's own.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: { brand: "#6d28d9", "brand-dark": "#4c1d95" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    button: {
      element: "button",
      css: { paddingInline: ref("layout.spacing.md"), background: ref("colors.brand") },
      states: { hover: { css: { background: ref("colors.brand-dark") } } },
      at: { md: { css: { paddingInline: ref("layout.spacing.lg") } } },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-button {
  padding-inline: var(--acme-spacing-md);
  background: var(--acme-color-brand);
}

@media (width >= 768px) {
  .acme-button {
    padding-inline: var(--acme-spacing-lg);
  }
}
```

Every state, with the states of your own, is in [States](states.md); widths are in [Breakpoints](breakpoints.md), and a size of a container, `at: { "@card/md": … }`, is in [Containers](containers.md).

### Style a mode

Change a part in a mode with `if: { mode: { density: "compact" } }`, or fix a mode for what is inside it with `sets` ([Modes](modes.md)). `sets` goes on a part, in an axis value or in a `when` entry that reads a part above (`within`) with no state in it. It is refused under a state, because the mode would change on every pointer move: `states.hover.sets` is `shape.unknown-key`.

### Style for the visitor's setting or print

`if: { env }` holds for a setting of the visitor or of the output. Each name is a media query:

| `env` | Holds when | Prints |
| --- | --- | --- |
| `"reduced-motion"` | the visitor asks for less motion | `@media (prefers-reduced-motion: reduce)` |
| `"motion-safe"` | the visitor has not asked for less motion | `@media (prefers-reduced-motion: no-preference)` |
| `"forced-colors"` | the system replaces the page's colours | `@media (forced-colors: active)` |
| `"more-contrast"` | the visitor asks for more contrast | `@media (prefers-contrast: more)` |
| `"print"` | the page is printed | `@media print` |
| `{ dir: "rtl" }`, `{ dir: "ltr" }` | the text runs right to left, or left to right ([Values](../reference/values.md#values-colors-mixins-when-if-env-dir)) | `:dir(rtl)`, `:dir(ltr)` |

The same entries are in [Values](../reference/values.md#values-colors-mixins-when-if-env).

### Read a part inside or above

`has` reads a state of a part inside and `within` a part above, in this component or in another one (`part: "card.root"`; [States](states.md#react-to-a-state-inside-or-above) has every key and an example). Conditions can also be written with the helpers `state`, `mode`, `at`, `axis`, `env`, `aria`, `has`, `within` and `and`, imported from `@refractkit/core`: `if: state("hover")` and `if: and(state("hover"), at("md"))` give the same data, and [Functions](../reference/functions.md#condition-helpers) gives each helper's form. `has` and `within` take the part first: `has("icon", { state: "hover" })`.

### Nest a component in itself

A menu holds a submenu, and the submenu is a menu. Mark the component `nests: true`, and a `within` read follows only the nearest menu: `within: { part: "root", state: "hover", depth: 1 }` is the hover of the menu this item is directly in, not of an outer one (`depth` counts levels up, is 2 when you leave it out, and is allowed only in a `nests` component, else `condition.nests-only`). `has: { part: "icon", state: "hover" }` reads a part inside; in a nesting component it also matches through an inner menu, and the build says so (`cascade.has-nesting`) and suggests putting the state on the part itself.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", ink: "#111111" },
  components: {
    menu: {
      nests: true,
      parts: {
        root: { css: { color: ref("colors.ink") } },
        icon: {},
        item: {
          css: { color: ref("colors.ink") },
          when: [
            // the hover of the menu this item is directly in
            { if: { within: { part: "root", state: "hover", depth: 1 } }, css: { color: ref("colors.brand") } },
            { if: { has: { part: "icon", state: "hover" } }, css: { fontWeight: 700 } },
          ],
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (hover: hover) {
  .acme-menu-item:where(:has(.acme-menu-icon:hover)) {
    font-weight: 700;
  }
}

@media (hover: hover) {
  :where(.acme-menu:hover) > .acme-menu-item,
  :where(.acme-menu:hover) .acme-menu-item:where(:not(.acme-menu > .acme-menu-item)) {
    color: var(--acme-color-brand);
  }
}
```

> **Good to know:** A `has` read lifts the browser floor the build reports to Firefox 121 (Chrome and Safari already read `:has()`).

A brand that restyles a component does it through the tokens the component reads ([Colors](colors.md#put-brands-on-one-page)). A [child theme](child-themes.md) states only the tokens it changes, and the components that read them follow. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it. [DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens a component reads.

<!-- level: team personas=3,4 -->
## Choices

A component says which axes it offers (its choices), and a new person reads them in the theme and sets them in the markup.

### Offer a choice with an axis

A choice a component offers is an [axis](../start/glossary.md#rule-glossary-axis) (the docs call it an axis from here on), and each value of it is a block of the declarations that value changes. The markup sets the axis with an attribute. The first value is the default: a badge with no `tone` is neutral. The theme names the axis and its values; the markup sets one attribute; the build prints a rule for each value.

<!-- diagram: components -->

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    neutral: "#f1f5f9", "neutral-ink": "#1e293b",
    brand: "#ede9fe", "brand-ink": "#4c1d95",
    danger: "#fee2e2", "danger-ink": "#991b1b",
  },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 } } },
  components: {
    badge: {
      axes: {
        tone: {
          neutral: { css: { background: ref("colors.neutral"), color: ref("colors.neutral-ink") } },
          brand: { css: { background: ref("colors.brand"), color: ref("colors.brand-ink") } },
          danger: { css: { background: ref("colors.danger"), color: ref("colors.danger-ink") } },
        },
      },
      css: {
        display: "inline-block",
        paddingBlock: ref("layout.spacing.xs"),
        paddingInline: ref("layout.spacing.sm"),
        fontWeight: 600,
      },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the three tones of one badge, each a value of one attribute"
<div style="display:flex; gap:12px; padding:16px; background:#f3f4f6; font:13px system-ui">
  <span class="acme-badge" data-acme-badge-tone="neutral">neutral</span>
  <span class="acme-badge" data-acme-badge-tone="brand">brand</span>
  <span class="acme-badge" data-acme-badge-tone="danger">danger</span>
</div>
```

The default value matches an element with no attribute, as well as its own:

```css output
.acme-badge:where(:not([data-acme-badge-tone]), [data-acme-badge-tone="neutral"]) {
  background: var(--acme-color-neutral);
  color: var(--acme-color-neutral-ink);
}

.acme-badge:where([data-acme-badge-tone="brand"]) {
  background: var(--acme-color-brand);
  color: var(--acme-color-brand-ink);
}

.acme-badge:where([data-acme-badge-tone="danger"]) {
  background: var(--acme-color-danger);
  color: var(--acme-color-danger-ink);
}
```

### Offer two choices

An axis name is not one of the [reserved words](anatomy.md#avoid-the-reserved-words) (`theme`, `as`, `className`, `style`, `children`, `ref`, `key`, `overrides`, `instance`, `forwardedAs`, `css`, `unlayered`). A component may have several axes, and a value may carry its own states. `$default` picks the default value of an axis when it is not the first. Where two axes set the same property, the later axis wins, and the build notes it (`cascade.axis-tie`) with the way out: name the pair, as in [Style two choices together](#style-two-choices-together), or reorder `axes`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", "brand-dark": "#4c1d95", white: "#ffffff", soft: "#ede9fe", "soft-dark": "#ddd6fe", ink: "#4c1d95" },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 } } },
  components: {
    button: {
      element: "button",
      axes: {
        kind: {
          solid: {
            css: { background: ref("colors.brand"), color: ref("colors.white") },
            states: { hover: { css: { background: ref("colors.brand-dark") } } },
          },
          soft: {
            css: { background: ref("colors.soft"), color: ref("colors.ink") },
            states: { hover: { css: { background: ref("colors.soft-dark") } } },
          },
        },
        size: {
          // used when the markup sets no size
          $default: "md",
          sm: { css: { paddingBlock: ref("layout.spacing.xs"), fontSize: "0.875rem" } },
          md: { css: { paddingBlock: ref("layout.spacing.sm"), fontSize: "1rem" } },
        },
      },
      css: { paddingInline: ref("layout.spacing.md"), borderWidth: 0, cursor: "pointer" },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-button:where(:not([data-acme-button-kind]), [data-acme-button-kind="solid"]) {
  background: var(--acme-color-brand);
  color: var(--acme-color-white);
}

.acme-button:where([data-acme-button-kind="soft"]) {
  background: var(--acme-color-soft);
  color: var(--acme-color-ink);
}

.acme-button:where([data-acme-button-size="sm"]) {
  padding-block: var(--acme-spacing-xs);
  font-size: 0.875rem;
}

.acme-button:where(:not([data-acme-button-size]), [data-acme-button-size="md"]) {
  padding-block: var(--acme-spacing-sm);
  font-size: 1rem;
}
```

### Style two choices together

A rule that holds only for one combination of axis values is a `when` entry with `if: { axis: { kind: "solid", size: "lg" } }`; adding a `state` to the same `if` makes it hold for the combination in that state. This is the way out of a tie, and the way to write a "large solid" button. `axis` reads the attribute of the part the entry is on (and `within` or `has` the attribute of the part they name), so a part that does not carry the axis never matches, and the build warns (`build.axis-not-carried`). Read the axis through `within: { part: "root", axis }` on the carrier, or make that part the carrier with `$part` (or `part` in the long form), which moves the attribute to it in markup.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", soft: "#ede9fe" },
  layout: { spacing: { sm: 8, lg: 24 } },
  components: {
    button: {
      element: "button",
      axes: {
        kind: {
          solid: { css: { background: ref("colors.brand") } },
          soft: { css: { background: ref("colors.soft") } },
        },
        size: {
          sm: { css: { padding: ref("layout.spacing.sm") } },
          lg: { css: { padding: ref("layout.spacing.lg") } },
        },
      },
      when: [{ if: { axis: { kind: "solid", size: "lg" } }, css: { fontWeight: 700 } }],
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-button:where(:is(:not([data-acme-button-kind]), [data-acme-button-kind="solid"])[data-acme-button-size="lg"]) {
  font-weight: 700;
}
```

### Choose the form of an axis

An axis is written in the form that fits what it does:

| Form | You write | Use it for |
| --- | --- | --- |
| a value map | `tone: { neutral: { css }, brand: { css } }` | an axis whose values each carry rules; the first is the default, `$default` picks another |
| a list | `tone: ["neutral", "danger"]` | an axis with no rules of its own, which only a mixin or a `when` reads |
| on and off | `raised: { true: { css } }` or `dense: [true]` | a yes or no: the attribute is present or absent, `="false"` counts as off, and there is no `false` key (the off look is the part's own declaration) |
| the long form | `tone: { values: [...], default, part, responsive }` | a list with a default, a carrier part and widths in one object |
| numbers | `level: [1, 2, 3]` | values that are numbers |

Two keys of the value map have a long form too. `$responsive` is `true` (an attribute for every [breakpoint](breakpoints.md)) or a list of the breakpoints that get one, `$responsive: ["md"]`. `$part` (or `part` in the long form) names the part that carries the attribute, when it is not the root: a field's `invalid` choice sits on the `input`, not on the wrapper. A list of parts, `$part: ["title", "body"]`, puts the attribute on each, and each value then holds only `parts`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#111111", danger: "#b91c1c" },
  breakpoints: { md: 768 },
  components: {
    card: {
      parts: {
        root: { css: { color: ref("colors.ink") } },
        title: {
          css: { fontWeight: 600 },
          when: [{ if: { axis: { tone: "danger" } }, css: { color: ref("colors.danger") } }],
        },
      },
      // the attribute sits on the title, and only md gets a per-width one
      axes: { tone: { values: ["plain", "danger"], part: "title", responsive: ["md"] } },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-card-title:where([data-acme-card-tone="danger"]) {
  color: var(--acme-color-danger);
}

@media (width >= 768px) {
  .acme-card-title:where([data-acme-card-tone-md="plain"]) {
    color: revert-layer;
  }

  .acme-card-title:where([data-acme-card-tone-md="danger"]) {
    color: var(--acme-color-danger);
  }
}
```

A component with no `root` part has to say which part carries each axis: `$part: "input"` in the value map, or `part: "input"` in the long form. Without it the build stops:

```ts theme fails
export default {
  components: {
    field: {
      axes: { tone: { plain: { parts: { input: { css: { color: "red" } } } } } },
      parts: { wrap: { css: { color: "red" } }, input: { element: "input", css: { color: "red" } } },
    },
  },
};
```

```txt
theme.ts: error[shape.wrong-form] components.field.axes.tone: this component has no root part, so the axis tone has no carrier (parts: wrap, input); name the carrier: tone: { $part: "wrap", … }; or add a root part
```

### Use numbers as the values of an axis

An axis whose values are whole numbers written as the keys of a value map needs `$default: "2"`, because object keys have no first value. A list (`level: [1, 2, 3]`) and the long form (`{ values: [1, 2, 3] }`) take the first value as the default, and `default: 2` picks another. The attribute is `data-acme-heading-level="1"`, and a `when` entry reads a value as `axis: { level: 1 }`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: { fontSize: { base: 16, scale: { lg: 1.25, xl: 1.5 } } },
  components: {
    heading: {
      // one attribute, three whole-number values; 2 when the markup sets none
      axes: { level: { values: [1, 2, 3], default: 2 } },
      css: { fontWeight: 600 },
      when: [
        { if: { axis: { level: 1 } }, css: { fontSize: ref("typography.fontSize.xl") } },
        { if: { axis: { level: 2 } }, css: { fontSize: ref("typography.fontSize.lg") } },
      ],
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-heading {
  font-weight: 600;
}

.acme-heading:where([data-acme-heading-level="1"]) {
  font-size: var(--acme-text-xl);
}

.acme-heading:where(:not([data-acme-heading-level]), [data-acme-heading-level="2"]) {
  font-size: var(--acme-text-lg);
}
```

Leave the default out and the build stops:

```ts theme fails
export default {
  components: { heading: { css: { fontWeight: 600 }, axes: { level: { 1: { css: { fontSize: 32 } }, 2: { css: { fontSize: 24 } } } } } },
};
```

```txt
theme.ts: error[shape.wrong-form] components.heading.axes.level: an axis with whole-number values (1) has no $default; write $default: "1"
```

### Let the markup choose per width

`$responsive: true` on an axis lets the markup set it for each [breakpoint](breakpoints.md), with an attribute that ends in the width: `data-acme-actions-direction-md="row"`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  components: {
    actions: {
      axes: {
        direction: {
          $responsive: true,
          column: { css: { flexDirection: "column" } },
          row: { css: { flexDirection: "row" } },
        },
      },
      css: { display: "flex", gap: ref("layout.spacing.md") },
    },
  },
} satisfies RawThemeInput;
```

The base rules come first. Each width then prints the same pair of rules for its own attribute (`-sm`, `-md`, `-lg`), inside its media query:

```css output
.acme-actions {
  display: flex;
  gap: var(--acme-spacing-md);
}

.acme-actions:where(:not([data-acme-actions-direction]), [data-acme-actions-direction="column"]) {
  flex-direction: column;
}

.acme-actions:where([data-acme-actions-direction="row"]) {
  flex-direction: row;
}
```

### Style several parts from one choice

Under an axis value, `parts` styles each part from one value. The root carries the attribute and the other parts read it from the root, unless the axis names another carrier with `$part` ([the forms of an axis](#choose-the-form-of-an-axis)).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { soft: "#ede9fe", "soft-ink": "#4c1d95", brand: "#6d28d9", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 } } },
  borders: { radius: { full: 9999 } },
  components: {
    badge: {
      axes: {
        // one value styles several parts; only the root carries the attribute
        kind: {
          soft: { parts: { root: { css: { background: ref("colors.soft"), color: ref("colors.soft-ink") } }, dot: { css: { background: ref("colors.brand") } } } },
          solid: { parts: { root: { css: { background: ref("colors.brand"), color: ref("colors.white") } }, dot: { css: { background: ref("colors.white") } } } },
        },
      },
      parts: {
        root: { css: { display: "inline-flex", alignItems: "center", gap: ref("layout.spacing.xs"), borderRadius: ref("borders.radius.full") } },
        dot: { element: "i", css: { display: "inline-block", width: "0.5rem", height: "0.5rem", borderRadius: ref("borders.radius.full") } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-badge:where(:not([data-acme-badge-kind]), [data-acme-badge-kind="soft"]) {
  background: var(--acme-color-soft);
  color: var(--acme-color-soft-ink);
}

.acme-badge:where([data-acme-badge-kind="solid"]) {
  background: var(--acme-color-brand);
  color: var(--acme-color-white);
}

:where(.acme-badge:is(:not([data-acme-badge-kind]), [data-acme-badge-kind="soft"])) .acme-badge-dot {
  background: var(--acme-color-brand);
}

:where(.acme-badge[data-acme-badge-kind="solid"]) .acme-badge-dot {
  background: var(--acme-color-white);
}
```

<!-- level: team personas=3,4 -->
## Shared rules

<a id="share-rules-from-the-foundation"></a>
### Share rules from a foundation

`use` pulls in a mixin another part of the theme defines: here two border mixins. It works on a part, on an axis value and under a state. The mixin's declarations print in the part's rule, so one change to the mixin reaches every part that uses it. With several mixins the later one wins over the earlier, and the part's own `css` wins over both, with no message (unlike `apply` beside `css`, which stops on a property both set). A mixin may hold `states`, `at`, `when`, `pseudo` and `use` of its own (a ring of mixins is `build.mixin-cycle`), and mixins nest in groups (`colors.mixins.surface.paper`). A foundation mixin has no `vars` and no axis condition; those belong to a [component mixin](#share-a-mixin-between-components).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: "#e2e8f0", brand: "#a78bfa" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  borders: {
    width: { base: 1 },
    style: "solid",
    mixins: {
      hairline: { css: { borderColor: ref("colors.line"), borderWidth: ref("borders.width"), borderStyle: ref("borders.style") } },
      ring: { css: { outlineWidth: ref("borders.width"), outlineStyle: ref("borders.style"), outlineColor: ref("colors.brand") } },
    },
  },
  components: {
    card: {
      use: ["borders.mixins.hairline"],
      css: { padding: ref("layout.spacing.md") },
    },
    button: {
      element: "button",
      use: ["borders.mixins.hairline"],
      css: { padding: ref("layout.spacing.sm") },
      states: { focusVisible: { use: ["borders.mixins.ring"] } },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-card {
  border-color: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: var(--acme-border-style);
  padding: var(--acme-spacing-md);
}

.acme-button {
  border-color: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: var(--acme-border-style);
  padding: var(--acme-spacing-sm);
}
```

The ring prints under `focus-visible`, in the part's state rule:

```css output
.acme-button:where(:focus-visible) {
  outline-width: var(--acme-border-width);
  outline-style: var(--acme-border-style);
  outline-color: var(--acme-color-brand);
}
```

`use` sits on a part, in an axis value (or a `when` entry whose condition reads only axis values), and under a state. It is refused in a `when` entry that reads a width (`at`), a mode (`if: { mode }`) or the environment (`if: { env }`), and directly in a breakpoint's block. Put it under a state inside the block, or on the part.

```ts theme fails
export default {
  breakpoints: { md: 768 },
  borders: { mixins: { rule: { css: { borderStyle: "solid" } } } },
  components: { card: { css: { color: "red" }, at: { md: { use: ["borders.mixins.rule"] } } } },
};
```

```txt
theme.ts: error[shape.unknown-key] components.card.at.md.use: use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } })
```

### Share a variable between the parts of a component

`vars` on a part makes a variable that the other parts of the component read with `{ local: "name" }`. An axis value can set it again, so one change moves every part that reads it. The variable is named for the component: `--acme-card-pad`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { white: "#ffffff", line: "#e2e8f0" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  components: {
    card: {
      // the dense axis (set with an attribute) changes the local variable
      axes: { dense: { true: { vars: { pad: ref("layout.spacing.sm") } } } },
      parts: {
        root: {
          vars: { pad: ref("layout.spacing.md") },
          css: { background: ref("colors.white"), borderColor: ref("colors.line") },
        },
        header: { css: { paddingBlock: ref("layout.spacing.sm"), paddingInline: { local: "pad" } } },
        body: { css: { padding: { local: "pad" } } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-card {
  --acme-card-pad: var(--acme-spacing-md);
  background: var(--acme-color-white);
  border-color: var(--acme-color-line);
}

.acme-card-header {
  padding-block: var(--acme-spacing-sm);
  padding-inline: var(--acme-card-pad);
}

.acme-card-body {
  padding: var(--acme-card-pad);
}

.acme-card:where([data-acme-card-dense]:not([data-acme-card-dense="false"])) {
  --acme-card-pad: var(--acme-spacing-sm);
}
```

### Share a mixin between components

`components.mixins` holds a mixin that reads the axes and variables of the component that uses it. Each component sets the mixin's variable by its full path; a component that does not set it takes the mixin's own value.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: "#cbd5e1", "line-danger": "#dc2626", "line-brand": "#a78bfa" },
  borders: { width: { base: 1 } },
  components: {
    mixins: {
      "control-box": {
        vars: { line: ref("colors.line") },
        css: {
          borderWidth: ref("borders.width"),
          borderStyle: "solid",
          borderColor: { local: "line" },
        },
        when: [{ if: { axis: { tone: "danger" } }, vars: { line: ref("colors.line-danger") } }],
      },
    },
    field: {
      element: "input",
      axes: { tone: ["neutral", "danger"] },
      use: ["components.mixins.control-box"],
      // this part sets the mixin's variable by its full path
      vars: { "components.mixins.control-box.line": ref("colors.line-brand") },
    },
    select: {
      element: "select",
      axes: { tone: ["neutral", "danger"] },
      use: ["components.mixins.control-box"],
    },
  },
} satisfies RawThemeInput;
```

Each component that uses the mixin gets the declarations, and its own `tone` axis reaches the mixin's rule:

```css output
.acme-field {
  --acme-components-mixins-control-box-line: var(--acme-color-line-brand);
  border-width: var(--acme-border-width);
  border-style: solid;
  border-color: var(--acme-components-mixins-control-box-line);
}

.acme-select {
  --acme-components-mixins-control-box-line: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: solid;
  border-color: var(--acme-components-mixins-control-box-line);
}

.acme-field:where([data-acme-field-tone="danger"]) {
  --acme-components-mixins-control-box-line: var(--acme-color-line-danger);
}

.acme-select:where([data-acme-select-tone="danger"]) {
  --acme-components-mixins-control-box-line: var(--acme-color-line-danger);
}
```

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A token that does not exist

```ts theme fails
import { ref } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9" },
  components: { badge: { css: { background: ref("colors.brnad") } } },
};
```

```txt
theme.ts: error[ref.unknown-token] components.badge.css.background.ref: unknown token "colors.brnad"; did you mean "colors.brand"?
```

### A default that is not one of the values

```ts theme fails
export default {
  components: {
    button: {
      axes: { size: { $default: "lg", sm: { css: { fontSize: "0.875rem" } }, md: { css: { fontSize: "1rem" } } } },
    },
  },
};
```

```txt
theme.ts: error[shape.wrong-form] components.button.axes.size["$default"]: $default "lg" is not one of the values; write one of: sm, md
```

### A local variable that no part sets

```ts theme fails
export default {
  components: { card: { css: { padding: { local: "pad" } } } },
};
```

```txt
theme.ts: error[ref.local-unset] components.card.css.padding.local: components.card reads the variable "pad", which none of its parts set; set it in a part's vars (vars: { pad: … }); components.card sets no variables
```

### A pseudo-element with no content

```ts theme fails
export default {
  components: { card: { parts: { root: { css: { color: "red" }, pseudo: { before: { css: { color: "red" } } } } } } },
};
```

```txt
theme.ts: error[build.pseudo-content] components.card.parts.root.pseudo.before: the before pseudo-element of card.root sets no content outside a condition, so it renders only where a conditioned entry sets one; set content in pseudo.before.css (content: '""' for a decorative box), or in a mixin it uses
```

## Next steps

- [States](states.md): Style hover, focus, disabled and states of your own on a part.
- [Modes](modes.md): Change a part by light and dark, a density or a tone.
- [Breakpoints](breakpoints.md): Change a part from a width up.
- [Utility words](utilities.md): Write the same component with utility words.

### Reference

- [Utility classes](utility-classes.md#override-one-part-from-markup): Change one property of a part from markup.
- [Glossary](../start/glossary.md): Component, axis, mixin and the other words this page uses.
