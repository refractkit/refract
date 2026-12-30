# States
<!-- template: concept -->

Names for the conditions a part can be in, so it looks different while something is true of it.

A part lists the [states](../start/glossary.md#rule-glossary-state) it styles, and each prints a rule with the right selector: no `:hover:not(:disabled)` to write, no stuck hover on a touch screen, and a disabled button stays disabled under the pointer.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

A part's `states` group lists the states it styles. The names are camelCase: `focusVisible`, not `focus-visible`. A state is the name of what is true of the element, and Refract prints its CSS pseudo-class, and the matching ARIA attribute where there is one.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", "brand-dark": "#4c1d95", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { xs: 1, md: 4 } } },
  effects: { opacity: { disabled: 0.45 } },
  components: {
    button: {
      element: "button",
      css: {
        paddingBlock: ref("layout.spacing.xs"),
        paddingInline: ref("layout.spacing.md"),
        background: ref("colors.brand"),
        color: ref("colors.white"),
      },
      states: {
        hover: { css: { background: ref("colors.brand-dark") } },
        focusVisible: { css: { outlineStyle: "solid", outlineWidth: 2, outlineOffset: 2 } },
        disabled: { css: { opacity: ref("effects.opacity.disabled"), cursor: "not-allowed" } },
      },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="a button and a disabled button"
<div style="display:flex; gap:12px; padding:16px">
  <button class="acme-button">Save</button>
  <button class="acme-button" disabled>Saving</button>
</div>
```

```css output
.acme-button {
  padding-block: var(--acme-spacing-xs);
  padding-inline: var(--acme-spacing-md);
  background: var(--acme-color-brand);
  color: var(--acme-color-white);
}
```

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `states: { hover: … }` on a part | [rules for the states Refract knows: hover, focus, disabled, a form field, a place in a list](#core-states) | Start |
| `states: { busy: [{ aria: "busy" }] }` | [a state of your own that an attribute or a class turns on](#states-of-your-own) | Team |
| `if: { state: [...] }`, `at`, `has`, `within` | [states together, from a width up, inside and above](#combining-states) | Team |
| `as`, a core name | [a state that ranks like a core one, a core state with more ways](#rank-and-extend-core-states) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

**Also works here:**

- Functions: none in a state's `css`; a colour or number made from another is a token that `css` reads with `ref()` ([Functions](../reference/functions.md)).
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): `ref()`, `tokens` and `{ var }` in a state's `css`.
- Modes and widths: a state is read in `when` entries with `if` and in `at` blocks, so a rule can hold from a width up ([Breakpoints](breakpoints.md)).
- [Mixins](anatomy.md#mixins-how-a-foundation-reaches-a-component): `use` under a state.
- Notes: `$description` and `$extensions` on the component and a part that hold the state ([Add a note to a token](anatomy.md#add-a-note-to-a-token)).

<!-- level: start personas=1 -->
## Core states

You use the states Refract already has. There is nothing to declare. Every core state is used exactly as `hover` is; this is what each one matches ([all of them in Values](../reference/values.md#values-states-names)):

<!-- values-docs: states -->
| State | Matches |
| --- | --- |
| `first` | `:first-child` |
| `last` | `:last-child` |
| `only` | `:only-child` |
| `odd` | `:nth-child(odd)` |
| `even` | `:nth-child(even)` |
| `empty` | `:empty` |
| `link` | `:any-link` |
| `visited` | `:visited` |
| `target` | `:target` |
| `placeholderShown` | `:placeholder-shown` |
| `required` | `:required` or `[aria-required="true"]` |
| `optional` | `:optional` |
| `autofill` | `:autofill` |
| `hover` | `:hover` |
| `focus` | `:focus` |
| `focusVisible` | `:focus-visible` |
| `focusWithin` | `:focus-within` |
| `active` | `:active` |
| `current` | `[aria-current]:not([aria-current="false"])` |
| `checked` | `:checked` or `[aria-checked="true"]` |
| `indeterminate` | `:indeterminate` or `[aria-checked="mixed"]` |
| `selected` | `[aria-selected="true"]` or `option:checked` |
| `expanded` | `[aria-expanded="true"]` |
| `open` | `[open]` or `:popover-open` |
| `pressed` | `[aria-pressed="true"]` |
| `invalid` | `:invalid` or `[aria-invalid]:not([aria-invalid="false"])` |
| `userInvalid` | `:user-invalid` |
| `readOnly` | `[readonly]` or `[aria-readonly="true"]` |
| `disabled` | `:disabled` or `[disabled]` or `[aria-disabled="true"]` |
<!-- /values-docs -->

### Make a stronger state win

In the Quick start the hover rule skips a disabled button, because the part styles `disabled`. The states sit in four bands, from the weakest to the strongest: plain conditions of the element, interactive (hover, focus, active), selected (checked, open, pressed) and invalid or disabled. A stronger band beats a weaker one whatever order you write the keys in, so a disabled button stays disabled under the pointer.

The CSS tab of the Quick start shows the button with no state. Hover and focus come next. Hover sits inside `@media (hover: hover)`, so a touch screen, which cannot hover, never gets a stuck hover colour. Every state selector is wrapped in `:where()`, which adds no weight, so your own CSS is never beaten by it.

```css output
@media (hover: hover) {
  .acme-button:where(:hover:not(:disabled, [disabled], [aria-disabled="true"])) {
    background: var(--acme-color-brand-dark);
  }
}

.acme-button:where(:focus-visible) {
  outline-style: solid;
  outline-width: 2px;
  outline-offset: 2px;
}
```

Disabled comes last, in the strongest band:

```css output
.acme-button:where(:disabled, [disabled], [aria-disabled="true"]) {
  opacity: var(--acme-opacity-disabled);
  cursor: not-allowed;
}
```

### Style a form field

The same group works on an input and on the box around it. `focusWithin` is true while something inside is focused, so the box can show it.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: "#cbd5e1", hint: "#94a3b8", soft: "#f1f5f9", danger: "#dc2626", brand: "#6d28d9", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2 } } },
  components: {
    input: {
      element: "input",
      css: { paddingInline: ref("layout.spacing.sm"), background: ref("colors.white"), borderColor: ref("colors.line") },
      states: {
        placeholderShown: { css: { color: ref("colors.hint") } },
        invalid: { css: { borderColor: ref("colors.danger") } },
        readOnly: { css: { background: ref("colors.soft") } },
      },
    },
    field: {
      css: { borderColor: ref("colors.line") },
      states: { focusWithin: { css: { borderColor: ref("colors.brand") } } },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="an empty field, a value that is not an email, and a read-only field"
<div style="display:flex; gap:12px; flex-wrap:wrap; padding:16px; background:#f3f4f6; color-scheme:light">
  <input class="acme-input" type="email" placeholder="you@example.com">
  <input class="acme-input" type="email" value="not an email">
  <input class="acme-input" value="read only" readonly>
</div>
```

`invalid` matches `:invalid` and `aria-invalid`, and `readOnly` matches `readonly` and `aria-readonly`, so a state written by script works as well as the browser's own.

```css output
.acme-input:where(:placeholder-shown) {
  color: var(--acme-color-hint);
}
```

```css output
.acme-field:where(:focus-within) {
  border-color: var(--acme-color-brand);
}
```

```css output
.acme-input:where(:invalid, [aria-invalid]:not([aria-invalid="false"])) {
  border-color: var(--acme-color-danger);
}

.acme-input:where([readonly], [aria-readonly="true"]) {
  background: var(--acme-color-soft);
}
```

### Style a place in a list

`first`, `last`, `only`, `odd`, `even` and `empty` are the element's place among its siblings, and `target` is the element a link points at. They are core states too, with no selector to write.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { stripe: "#f8fafc", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 } } },
  components: {
    "table-row": {
      css: { background: ref("colors.white") },
      states: {
        odd: { css: { background: ref("colors.stripe") } },
        first: { css: { paddingBlockStart: ref("layout.spacing.sm") } },
        last: { css: { paddingBlockEnd: ref("layout.spacing.sm") } },
      },
    },
    "table-cell": {
      css: { paddingInline: ref("layout.spacing.xs") },
      states: { empty: { css: { paddingInline: 0 } } },
    },
  },
} satisfies RawThemeInput;
```

A first row can also be an odd row. Two states of one place that set the same property to different values are an error that names both, because neither would win; here `first` and `odd` set different properties.

```css output
.acme-table-row:where(:first-child) {
  padding-block-start: var(--acme-spacing-sm);
}

.acme-table-row:where(:last-child) {
  padding-block-end: var(--acme-spacing-sm);
}

.acme-table-row:where(:nth-child(odd)) {
  background: var(--acme-color-stripe);
}

.acme-table-cell:where(:empty) {
  padding-inline: 0;
}
```

`only` and `even` work as `odd` does.

### Style a plain element

`globals.elements.a.states` takes `hover`, `busy` and the rest, and prints a rule on the tag.

<!-- level: team personas=3,4 -->
## States of your own

You give a state a name your app uses, and say which attribute makes it true.

### Declare a state from an attribute

A top-level `states` key declares a state by the attribute that turns it on. `aria: "busy"` reads `aria-busy="true"`. Then any part lists it like a core state.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", "brand-dark": "#4c1d95", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { xs: 1, md: 4 } } },
  states: {
    busy: [{ aria: "busy" }],
  },
  components: {
    button: {
      element: "button",
      css: {
        paddingBlock: ref("layout.spacing.xs"),
        paddingInline: ref("layout.spacing.md"),
        background: ref("colors.brand"),
        color: ref("colors.white"),
      },
      states: {
        hover: { css: { background: ref("colors.brand-dark") } },
        busy: { css: { cursor: "progress" } },
      },
    },
  },
} satisfies RawThemeInput;
```

A state of your own sits in the first band, below `hover`, so a hovered busy button still takes the hover colour. To rank it higher, see [Rank a state like a core one](#rank-a-state-like-a-core-one).

```css output
.acme-button:where([aria-busy="true"]) {
  cursor: progress;
}
```

### Write a state as an attribute, an ARIA value or a class

A state is a list of ways to be true, and any of them turns it on. A way is an `aria` attribute, a `data` attribute, a `class`, or another state, `{ state: "hover" }`, so a name can stand for "hover or keyboard focus". An `aria` object gives a value (`{ sort: "ascending" }` reads `aria-sort="ascending"`), and a `data` name reads a `data-` attribute that is present.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { soft: "#f1f5f9", accent: "#ede9fe", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2 } } },
  effects: { opacity: { stale: 0.6 } },
  states: {
    // busy is true with aria-busy or with a data-loading attribute
    busy: [{ aria: "busy" }, { data: "loading" }],
    ascending: [{ aria: { sort: "ascending" } }],
    stale: [{ class: "is-stale" }],
  },
  components: {
    "sort-header": {
      css: { paddingInline: ref("layout.spacing.sm"), background: ref("colors.soft") },
      states: { ascending: { css: { background: ref("colors.accent") } } },
    },
    card: {
      css: { paddingBlock: ref("layout.spacing.sm"), background: ref("colors.white") },
      states: {
        busy: { css: { cursor: "progress" } },
        stale: { css: { opacity: ref("effects.opacity.stale") } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-sort-header:where([aria-sort="ascending"]) {
  background: var(--acme-color-accent);
}

.acme-card:where([aria-busy="true"], [data-loading]) {
  cursor: progress;
}

.acme-card:where(.is-stale) {
  opacity: var(--acme-opacity-stale);
}
```

A way may hold several attributes at once, and then all of them must hold: `{ data: { state: "open", side: "top" } }` is `[data-state="open"][data-side="top"]` (a pair a headless library sets), and `{ aria: ["busy", "live"] }` is `[aria-busy="true"][aria-live="true"]`. Separate members of the list are alternatives: any one turns the state on.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#111111", brand: "#6d28d9" },
  states: {
    // hover or keyboard focus, named once
    reached: [{ state: "hover" }, { state: "focusVisible" }],
    // both attributes of a popover from a headless library
    shown: [{ data: { state: "open", side: "top" } }],
  },
  components: {
    tip: {
      css: { color: ref("colors.ink") },
      states: {
        reached: { css: { color: ref("colors.brand") } },
        shown: { css: { fontWeight: 700 } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (hover: hover) {
  .acme-tip:where(:hover) {
    color: var(--acme-color-brand);
  }
}

.acme-tip:where(:focus-visible) {
  color: var(--acme-color-brand);
}
```

```css output
.acme-tip:where([data-state="open"][data-side="top"]) {
  font-weight: 700;
}
```

A [child theme](child-themes.md#take-something-away) can add a way to a state, `busy: [{ data: "working" }]`, or remove one, `busy: [{ data: "loading", remove: true }]`. A condition may also read an attribute with no state declared, as the next part shows.

[DTCG import and export](../adapters/dtcg/export.md) keeps a declared state in the profile, with the rest of the registry (the adapter written as `{ use: "dtcg", profile: true }`). A state prints a selector and no variable, so there is nothing of it for your app's CSS to override: a state is changed in the theme, or by a [child theme](child-themes.md). ([Values](../reference/values.md#values-adapters-use))

> **Not built yet:** `guard` and `native` on a state, the keys a preset uses to keep one library's attributes on that library's elements. They are accepted, and the build warns with `build.not-yet`; the members apply to every element until presets are built ([Presets](presets.md#the-presets-key)).

The [`utilities` key](utility-classes.md#switch-the-families-on) prints classes under a state as well: with the `busy` state declared under `states`, as above, `utilities: { colors: { states: ["hover", "busy"] } }` gives `hover:bg-ink` and `busy:bg-ink` for your markup.

### Read an attribute with no state

`if: { aria }` and `if: { data }` read an attribute straight, with no state declared. Each takes a name, an object with a value, or a list. A list needs every one of its attributes to hold.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#111111", brand: "#6d28d9", soft: "#ede9fe", line: "#cbd5e1" },
  components: {
    tab: {
      css: { color: ref("colors.ink") },
      when: [
        // aria-current="page"
        { if: { aria: { current: "page" } }, css: { color: ref("colors.brand") } },
        // aria-busy and aria-live, both
        { if: { aria: ["busy", "live"] }, css: { color: ref("colors.line") } },
        // data-state="open"
        { if: { data: { state: "open" } }, css: { background: ref("colors.soft") } },
        // data-pinned and data-ready, both
        { if: { data: ["pinned", "ready"] }, css: { fontWeight: 700 } },
      ],
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-tab:where([data-state="open"]) {
  background: var(--acme-color-soft);
}

.acme-tab:where([aria-busy="true"][aria-live="true"]) {
  color: var(--acme-color-line);
}

.acme-tab:where([data-pinned][data-ready]) {
  font-weight: 700;
}
```

The `aria-current` rule prints in the selected layer, after the others, so it is its own block:

```css output
.acme-tab:where([aria-current="page"]) {
  color: var(--acme-color-brand);
}
```

An `aria` attribute that a core state already matches is refused, so there is one spelling: `if: { aria: "disabled" }` is `condition.one-spelling`, and the message says to write `state: "disabled"`.

<!-- level: team personas=3,4 -->
## Combining states

### Style two states together

A `when` entry with `if: { state: [...] }` is true when all the states hold: a busy button that is also hovered. Write `{ any: [...] }` for a rule that is true when one of them holds.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", "brand-dark": "#4c1d95", white: "#ffffff" },
  states: {
    busy: [{ aria: "busy" }, { data: "loading" }],
  },
  components: {
    button: {
      element: "button",
      css: { background: ref("colors.brand"), color: ref("colors.white") },
      states: {
        hover: { css: { background: ref("colors.brand-dark") } },
        busy: { css: { cursor: "progress" } },
      },
      when: [
        // busy and hovered
        { if: { state: ["busy", "hover"] }, css: { cursor: "wait" } },
        // busy or hovered
        { if: { state: { any: ["busy", "hover"] } }, css: { fontWeight: 600 } },
      ],
    },
  },
} satisfies RawThemeInput;
```

Both rules print in the interactive band, because one of the states is `hover`. First the one that needs both:

```css output
@media (hover: hover) {
  .acme-button:where(:is([aria-busy="true"], [data-loading]):hover) {
    cursor: wait;
  }
}
```

Then the one that needs either, as one rule for each state:

```css output
@media (hover: hover) {
  .acme-button:where(:hover) {
    font-weight: 600;
  }
}

.acme-button:where([aria-busy="true"], [data-loading]) {
  font-weight: 600;
}
```

### Style a state from a width up

Add `at` to the condition and the rule prints inside the media query of that [breakpoint](breakpoints.md).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: { brand: "#6d28d9", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { md: 4, lg: 6 } } },
  states: {
    busy: [{ aria: "busy" }, { data: "loading" }],
  },
  components: {
    button: {
      element: "button",
      css: { paddingInline: ref("layout.spacing.md"), background: ref("colors.brand"), color: ref("colors.white") },
      // busy, from md up
      when: [{ if: { state: "busy", at: "md" }, css: { paddingInline: ref("layout.spacing.lg") } }],
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (width >= 768px) {
  .acme-button:where([aria-busy="true"], [data-loading]) {
    padding-inline: var(--acme-spacing-lg);
  }
}
```

### Keep a disabled part looking disabled

A disabled control should not keep a look that says it works. When `checked` sets a property that `disabled` does not, a disabled checked control still shows the checked paint, and the build warns where that happens:

```ts theme expect=cascade.disabled-paint
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", grey: "#cccccc", white: "#ffffff" },
  components: {
    check: {
      element: "input",
      css: { background: ref("colors.white") },
      states: {
        checked: { css: { background: ref("colors.brand") } },
        disabled: { css: { color: ref("colors.grey") } },
      },
    },
  },
} satisfies RawThemeInput;
```

```txt
theme.ts: warning[cascade.disabled-paint] components.check.states.checked: disabled sets color, and checked sets background, which disabled doesn't: a disabled check in checked still shows checked's background; add background to disabled, or the entry checked:disabled setting background
```

Two warnings of the same kind follow the same fix. `cascade.value-state-paint`: an axis value sets a property outside a state, and the part's state sets it with no entry for that value, so on that state the value shows the part's paint. `cascade.hover-loses`: an entry in the base band sets a property that hover also sets, so hover wins and the entry never shows under hover. Each message names the entry to add.

### Nest a state in a state

Groups nest to any depth. A state may hold `states` and `at` of its own, so "hover, from `md` up" and "hover and keyboard-focused" are written inside the hover state instead of as a `when` entry: `states: { hover: { at: { md: { css } }, states: { focusVisible: { css } } } }` prints `:where(:focus-visible:hover)` and, from `md` up, a rule under both queries. The same condition written two ways (this nested form and a `when` entry, or `at.md.states.hover`) is an error that names the place to merge into (`condition.duplicate`).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: { ink: "#111111" },
  layout: { spacing: { sm: 8 } },
  components: {
    tip: {
      css: { color: ref("colors.ink") },
      states: {
        hover: {
          at: { md: { css: { padding: ref("layout.spacing.sm") } } },
          states: { focusVisible: { css: { outlineWidth: 2 } } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (hover: hover) {
  @media (width >= 768px) {
    .acme-tip:where(:hover) {
      padding: var(--acme-spacing-sm);
    }
  }
}

@media (hover: hover) {
  .acme-tip:where(:focus-visible:hover) {
    outline-width: 2px;
  }
}
```

### React to a state inside or above

`has` reads a state of a part inside this one, and `within` reads a state of a part this one sits in. The form dims while something in it is busy, and the card's footer dims while the card is.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { md: 4 } } },
  effects: { opacity: { dim: 0.7 } },
  states: {
    busy: [{ aria: "busy" }, { data: "loading" }],
  },
  components: {
    // a form with a busy part inside it
    form: {
      css: { background: ref("colors.white") },
      when: [{ if: { has: { state: "busy" } }, css: { opacity: ref("effects.opacity.dim") } }],
    },
    // a footer inside a busy card
    card: {
      parts: {
        root: { states: { busy: { css: { cursor: "progress" } } } },
        footer: {
          css: { paddingBlock: ref("layout.spacing.md") },
          when: [{ if: { within: { part: "root", state: "busy" } }, css: { opacity: ref("effects.opacity.dim") } }],
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-form:where(:has(:is([aria-busy="true"], [data-loading]))) {
  opacity: var(--acme-opacity-dim);
}

:where(.acme-card:is([aria-busy="true"], [data-loading])) .acme-card-footer {
  opacity: var(--acme-opacity-dim);
}
```

The keys of the two reads:

| Read | Key | Takes |
| --- | --- | --- |
| `has` | `part` | the part inside (left out: any descendant); a part of another component is written `"card.root"` |
| `has` | `state`, `aria`, `axis` | the state, attribute or axis value the part inside holds |
| `within` | `part` | the part above, required; a part of another component is written `"card.root"` |
| `within` | `state`, `aria`, `axis`, `has` | the state, attribute, axis value or inner read the part above holds |
| `within` | `depth` | levels up (2 when left out), in a [component that nests](components.md#nest-a-component-in-itself) only |
| `within` | `disabled` | `true` keeps the read on a disabled element; by default a disabled one is left out |

Neither read takes `data`: declare a state of your own from the attribute and read that.

A part of another component is read with one dot, `"card.root"`: the badge below changes while a card holds the pointer, and the list changes while a card inside it does.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", white: "#ffffff", soft: "#ede9fe" },
  components: {
    card: { css: { background: ref("colors.white") } },
    badge: {
      css: { background: ref("colors.soft") },
      // a badge inside a hovered card
      when: [{ if: { within: { part: "card.root", state: "hover" } }, css: { background: ref("colors.brand") } }],
    },
    list: {
      css: { background: ref("colors.white") },
      // a list with a hovered card inside it
      when: [{ if: { has: { part: "card.root", state: "hover" } }, css: { background: ref("colors.soft") } }],
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (hover: hover) {
  .acme-list:where(:has(.acme-card:hover)) {
    background: var(--acme-color-soft);
  }
}

@media (hover: hover) {
  :where(.acme-card:hover) .acme-badge {
    background: var(--acme-color-brand);
  }
}
```

<!-- level: advanced personas=5,6 -->
## Rank and extend core states

You decide how a state ranks, and what a core state matches.

### Rank a state like a core one

`as` makes a state of your own take the place of a core one: it names one of the core states in the table under [Core states](#core-states) ([Values](../reference/values.md#values-states-names)), or another state of your own, which then ranks as the one that one is named after. Its rule sits in that state's band, so it ranks as that state does. A library's own attribute for the item the keyboard is on, or the one that is picked, can then rank like `focusVisible` and `selected`, not like a state with no place.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { soft: "#f1f5f9", accent: "#ede9fe", brand: "#6d28d9", white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 } } },
  states: {
    highlighted: { as: "focusVisible", members: [{ data: "highlighted" }] },
    picked: { as: "selected", members: [{ data: "picked" }] },
  },
  components: {
    option: {
      css: { paddingBlock: ref("layout.spacing.xs"), paddingInline: ref("layout.spacing.sm") },
      states: {
        hover: { css: { background: ref("colors.soft") } },
        highlighted: { css: { background: ref("colors.accent") } },
        picked: { css: { background: ref("colors.brand"), color: ref("colors.white") } },
      },
    },
  },
} satisfies RawThemeInput;
```

`highlighted` is in the interactive band and beats `hover`; `picked` is in the selected band and beats both.

```css output
@media (hover: hover) {
  .acme-option:where(:hover) {
    background: var(--acme-color-soft);
  }
}

.acme-option:where([data-highlighted]) {
  background: var(--acme-color-accent);
}
```

```css output
.acme-option:where([data-picked]) {
  background: var(--acme-color-brand);
  color: var(--acme-color-white);
}
```

### Add a way to a core state

Declaring a core state's name adds your way to what it already matches. `open` matches `[open]` and `:popover-open`; here it also matches a `data-state` attribute, so a library that writes `data-state="open"` works with no part of yours changing.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  states: {
    open: [{ data: { state: "open" } }],
  },
  components: {
    panel: {
      css: { display: "none" },
      states: { open: { css: { display: "block" } } },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-panel:where([open], :popover-open, [data-state="open"]) {
  display: block;
}
```

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A state name with a dash

```ts theme fails
export default {
  components: { button: { element: "button", states: { "focus-visible": { css: { outlineWidth: 2 } } } } },
};
```

```txt
theme.ts: error[condition.one-spelling] components.button.states.focus-visible: state names are camelCase: "focus-visible"; write "focusVisible"
```

### Two states of one place that set one property

```ts theme fails
export default {
  components: { row: { css: { padding: 0 }, states: { first: { css: { padding: 4 } }, odd: { css: { padding: 8 } } } } },
};
```

```txt
theme.ts: error[cascade.overlap] components.row.states.odd: odd and first (components.row.states.first) both set padding on row.root to different values, and neither sorts after the other; add the entry state: ["first", "odd"] setting padding, or set padding in only one of them (also: components.row.states.first)
```

### A state that is not declared

```ts theme fails
export default {
  components: { button: { element: "button", states: { busy: { css: { cursor: "progress" } } } } },
};
```

```txt
theme.ts: error[ref.unknown-state] components.button.states.busy: unknown state "busy"; this theme's aliases: none; core states: "first", "last", "only", "odd", "even", "empty", "link", "visited", "target", "placeholderShown", "required", "optional", "autofill", "hover", "focus", "focusVisible", "focusWithin", "active", "current", "checked", "indeterminate", "selected", "expanded", "open", "pressed", "invalid", "userInvalid", "readOnly", "disabled"
```

## Next steps

- [Components](components.md): Put states beside axes and parts in one component.
- [Presets](presets.md): Give a library's own state, such as an open menu item, a name and a rank.
- [Breakpoints](breakpoints.md): Change a state's rule from a width up.
- [Modes](modes.md): Switch a whole set of values, where a state changes one part.

### Reference

- [Glossary](../start/glossary.md): State and the other words this page uses.
