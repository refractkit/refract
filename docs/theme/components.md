# Components
<!-- template: concept -->

Your own pieces of interface, a badge, a button, a card, written once from your tokens and printed as classes for your markup.

Describe a [component](../start/glossary.md#rule-glossary-component) from the tokens above it, and Refract prints a class for it (`acme-badge`), a class for each of its parts (`acme-card-header`) and an attribute for each choice it offers (`data-acme-badge-tone="danger"`). Change a token and every component that reads it follows.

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
| `axes`, `$default`, `$responsive` | [a choice the markup sets with an attribute, per width, on several parts](#choices) | Team |
| `use`, `vars`, `components.mixins` | [rules and variables shared with the foundation, between parts and between components](#shared-rules) | Team |
| `states`, `if: { mode }`, `at`, `has`, `within` | [a part that reacts to a state, a mode, a width or a part near it](#a-part-that-reacts) | Start |
| `instance` | [another component used as a part](#make-a-part-out-of-another-component) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## Parts

### Write a component with css and ref()

<a id="rule-css-and-ref"></a>
`css` is the form for a property no utility word covers, and `ref("…")` is how it reads a token. A component can also be written with `apply`, utility words that read your tokens ([Utilities](utilities.md) lists them), as in `apply: "inline-flex px-md hover:bg-brand-700"`; the two forms print the same rules. This is the button of [Getting started](../start/getting-started.md#2-add-a-button), written in `css`:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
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

### Write a component of several parts

A component of several elements lists them under `parts`; each part may name its `element`. The `root` part is the component's own element, and a component with a `css` group, as above, is a root with nothing else. A part other than the root gets the component's name, a dash and its own: `acme-card-header`.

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

`instance` makes a part out of another component. The rail restyles the button it holds, and the button does not know. The element carries both classes, and the rail's rules come in a later layer, so they win.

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

```css output
.acme-rail-action {
  margin-block-start: auto;
}

:where(.acme-rail[data-acme-rail-collapsed]:not([data-acme-rail-collapsed="false"])) .acme-rail-hidden {
  display: none;
}
```

### Add a pseudo-element

A pseudo-element block, `pseudo: { before: { css: { … } } }`, styles `::before` or `::after` of a part.

<!-- level: team personas=3,4 -->
## Choices

A component says which choices it offers, and a new person reads them in the theme and sets them in the markup.

### Offer a choice with an axis

A choice a component offers is an [axis](../start/glossary.md#rule-glossary-axis), and each value of it is a block of the declarations that value changes. The markup sets the axis with an attribute. The first value is the default: a badge with no `tone` is neutral.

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

A component may have several axes, and a value may carry its own states. `$default` picks the default value of an axis when it is not the first. Where two axes set the same property, the later axis wins.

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

Under an axis value, `parts` styles each part from one value. Only the root carries the attribute; the other parts read it from the root.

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

### Share rules from the foundation

`use` pulls in a mixin another part of the theme defines: here two border mixins. It works on a part, on an axis value and under a state. The mixin's declarations print in the part's rule, so one change to the mixin reaches every part that uses it.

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

Change a part in a mode with `if: { mode: { density: "compact" } }`, or fix a mode for what is inside it with `sets` ([Modes](modes.md)).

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

`has` reads a state of a part inside and `within` a part above ([States](states.md#react-to-a-state-inside-or-above)); `nests: true` lets a component hold itself, as a menu holds a submenu. Conditions can also be written with the helpers `state`, `mode`, `at`, `axis`, `env`, `aria`, `has`, `within` and `and`, imported from `@refractkit/core`: `if: state("hover")` and `if: and(state("hover"), at("md"))` give the same data.

A brand that restyles a component does it through the tokens the component reads ([Colors](colors.md#put-brands-on-one-page)). A [child theme](child-themes.md) states only the tokens it changes, and the components that read them follow. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it. [DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens a component reads.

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

## Next steps

- [States](states.md): Style hover, focus, disabled and states of your own on a part.
- [Modes](modes.md): Change a part by light and dark, a density or a tone.
- [Breakpoints](breakpoints.md): Change a part from a width up.
- [Utilities](utilities.md): Write the same component with utility words.

### Reference

- [Glossary](../start/glossary.md): Component, axis, mixin and the other words this page uses.
