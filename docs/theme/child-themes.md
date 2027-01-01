# Child themes
<!-- template: concept -->

A theme file with `extends`: it names its parent and writes only what is different.

Everything that follows from a changed value is worked out again, so a child that changes one colour gets a whole new palette and a button that follows it, and it builds as a theme of its own with its own output. Use it for a client's look, an app over a published design system, or an admin app beside the main one.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

To keep each step in one file, the parent sits at the top of the block as `parent` (or `system`). In a project it is an import: another file of yours, or a published system's raw theme (`import system from "@acme/ds/raw"`). The child is the default export, and the build prints the child, merged over its parent.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  components: {
    button: { css: { background: ref("colors.brand"), color: ref("colors.white") } },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  // the one colour the child changes: the button follows
  colors: { brand: "#166534" },
} satisfies RawThemePartialInput;
```

```html preview caption="the parent's button, in the child's colour"
<button class="acme-button">Save</button>
```

Put each example in your `theme.ts`; the CSS under it is what the build prints.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `extends` and one value | [a theme that changes one value of another](#change-a-value-of-another-theme) | Start |
| `extends: "./parent.json"`, `extends: "@acme/ds/raw"` | [a parent named by a path or a package](#name-the-parent-by-path-or-package), the only form a JSON theme has | Start |
| a new colour, a new component | [something of your own on top of the parent](#add-something-of-your-own) | Start |
| `$new: true` | [an addition marked on purpose](#say-what-is-new) | Start |
| `null` on a token, a declaration or a state | [something taken away](#take-something-away) | Start |
| `remove: true` on a `when` entry | [one rule taken away](#remove-one-when-entry) | Start |
| `null` on a component, part, axis or axis value | [a whole node taken away, and the rules that read it](#remove-a-component-part-axis-or-value) | Start |
| `$replace: true` | [a node replaced whole](#replace-a-part-whole) | Start |
| a bare seed | [a palette or a scale made again](#new-seeds-in-a-child) | Generated |
| `harmony: "triadic"`, `ladder: null` | [a harmony changed, a ladder taken away](#change-a-ladder-or-a-harmony) | Generated |
| `extends` a system's `./raw` | [an app over a published system](#an-app-over-a-published-system) | Team |
| the merge rules | [what merges, what is replaced, what a child hides](#what-the-merge-does) | Advanced |
| a `route` in the config | [what a scoped child may change](#what-a-scoped-child-may-change) | Advanced |
| `external` | [another system's variables](#read-another-systems-variables) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## Change a value of another theme

`extends` names the parent, and the child writes the one colour it changes. The button, which reads the brand colour, follows. Nothing else is written: the built theme has the child's colour, and the parent's white and button.

<!-- diagram: child-themes -->

The Quick start prints the child's value and the parent's rule as it was:

```css output
:root {
  --acme-color-brand: oklch(0.4479 0.1083 151.3277);
  --acme-color-white: oklch(1 0 0);
}
```

```css output
.acme-button {
  background: var(--acme-color-brand);
  color: var(--acme-color-white);
}
```

### Keep the parent in its own file

In a project the parent is a file of its own, and the child imports it. The examples keep the parent beside the child so a page can build them; here they are as they sit in a project.

`src/theme.ts` is the parent:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default { colors: { brand: "#6d28d9" } } satisfies RawThemeInput;
```

`src/theme.acme.ts` is the child:

<!-- docs-check: skip a child file imports its parent theme file, which a page block has no file for -->
```ts
import type { RawThemePartialInput } from "@refractkit/core";
import parent from "./theme.ts";

export default { extends: parent, colors: { brand: "#166534" } } satisfies RawThemePartialInput;
```

Point the build at the child with a `themes` entry in `refract.config.ts` (`themes: [{ name: "acme", theme: "./src/theme.acme.ts" }]`). The output is the child over its parent, in one `./refract/` folder. A project of several themes lists each child with its `out` and `alias` ([Build config](build-config.md#more-than-one-theme)).

### Name the parent by path or package

`extends` takes the parent as an import, as above, or as a string: a path, or the name of an installed package. A JSON theme cannot import, so the string is its only form.

<!-- docs-check: skip a JSON child names a parent file that a page block has no file for -->
```json
{ "format": 2, "extends": "./parent.json", "colors": { "brand": "#166534" } }
```

A path is read from the folder of the theme file that writes it: `"./parent.json"` is read as JSON, any other file (`"./theme.ts"`) as a module with a default export. A package name is the package's export that holds the raw theme, `"@acme/ds/raw"`. The child prints over the parent exactly as with an import. A parent that cannot be read stops the build (`merge.extends-unresolved`), a chain of themes that extends itself too (`merge.extends-cycle`), and a child may not change the `external` or `format` its parent sets (`merge.external-changed`, `merge.format-changed`).

<!-- level: start personas=1 -->
## Add, remove and replace

The `utilities` key has a merge rule of its own: an object adds to the parent's classes ([Utility classes](utility-classes.md#change-the-set-of-a-parent-theme)).

A child can add to its parent, take something away, or replace a node whole, and the build says which it did.

### Add something of your own

A child may add to its parent: a colour, a component. Here `badge` is new, and it reads a new colour.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  components: {
    button: { css: { background: ref("colors.brand"), color: ref("colors.white") } },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  colors: { accent: "#f59e0b" },
  components: { badge: { css: { background: ref("colors.accent") } } },
} satisfies RawThemePartialInput;
```

```css output
.acme-badge {
  background: var(--acme-color-accent);
}
```

The build lists what a child adds as a note, so you see it: "adds 2 paths over its parent (colors.accent, components.badge)". It is not a fault; [Say what is new](#say-what-is-new) shows how to mark an addition you mean.

### Say what is new

A token, component, part, axis value, mode, state or container the parent does not have is an addition, and the build says so in one note that counts them (a breakpoint is not counted). A typo is an addition too: `barnd` is a new colour as far as the build can tell, so it lists it and names the likely name. In TypeScript a path the parent lacks is not a type error; the build checks it.

```txt
note[merge.addition] colors.barnd: adds colors.barnd; the parent has colors.brand; fix the name (did you mean colors.brand?), or mark it $new: true
```

Mark an addition you mean with `$new: true` on its node, and the note goes. To turn the notes into errors for a whole theme, see [`additions`](build-config.md#more-than-one-theme). A mode, a state or a container cannot carry `$new`, so `additions: "error"` refuses a new one: write it in the parent, or set `additions: "note"` on that theme's entry. A new value of a mode, a new container size and a new brand are not counted as additions in this release. ([Values](../reference/values.md#values-additions))

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  components: {
    button: { css: { background: ref("colors.brand"), color: ref("colors.white") } },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  colors: { accent: { base: "#f59e0b", $new: true } },
  components: { badge: { $new: true, css: { background: ref("colors.accent") } } },
} satisfies RawThemePartialInput;
```

```css output
.acme-badge {
  background: var(--acme-color-accent);
}
```

### Take something away

`null` removes a token, a declaration or a [state of your own](states.md#states-of-your-own), and `remove: true` removes one member of a state that has several. Here the child drops a colour, the button's `textTransform`, and the `data-loading` way of being busy. `aria-busy` stays.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", white: "#ffffff", promo: "#f59e0b" },
  states: { busy: [{ aria: "busy" }, { data: "loading" }] },
  components: {
    button: {
      css: { background: ref("colors.brand"), color: ref("colors.white"), textTransform: "uppercase" },
      states: { busy: { css: { cursor: "progress" } } },
    },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  colors: { promo: null },
  states: { busy: [{ data: "loading", remove: true }] },
  components: { button: { css: { textTransform: null } } },
} satisfies RawThemePartialInput;
```

```css output
.acme-button {
  background: var(--acme-color-brand);
  color: var(--acme-color-white);
}

.acme-button:where([aria-busy="true"]) {
  cursor: progress;
}
```

Removing a token that another rule still reads is an error that names the reader, because the reader would have nothing to print. The child must change or remove the reader too ([the first mistake below](#removing-a-token-another-rule-reads)).

### Remove one `when` entry

A `when` entry is found by its condition: `{ if, remove: true }` removes the entry with that `if` and leaves the others (the state names are in [Values](../reference/values.md#values-states-as)). Here the rule for a busy button that is also hovered goes, and the entry for busy or hovered stays.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  states: { busy: [{ aria: "busy" }] },
  components: {
    button: {
      css: { background: ref("colors.brand"), color: ref("colors.white") },
      states: { hover: { css: { opacity: 0.9 } } },
      when: [
        { if: { state: ["busy", "hover"] }, css: { cursor: "wait" } },
        { if: { state: { any: ["busy", "hover"] } }, css: { fontWeight: 600 } },
      ],
    },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  components: { button: { when: [{ if: { state: ["busy", "hover"] }, remove: true }] } },
} satisfies RawThemePartialInput;
```

The `cursor: wait` rule is gone, and the one for busy or hovered prints:

```css output
@media (hover: hover) {
  .acme-button:where(:hover) {
    opacity: 0.9;
  }
}

@media (hover: hover) {
  .acme-button:where(:hover) {
    font-weight: 600;
  }
}

.acme-button:where([aria-busy="true"]) {
  font-weight: 600;
}
```

### Remove a component, part, axis or value

`null` also removes whole nodes of a component: the component, a part (the root too), an axis, an axis value, and a breakpoint's block in `at` (`at: { md: null }`). Here the badge goes, and the button loses its `icon` part, its `tone` axis and its large size. The rules that read what was removed are dropped with a note, not an error: the `busy` block of the button's root and its `when` entry that read the `tone` axis. The build names each one.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  states: { busy: [{ aria: "busy" }] },
  components: {
    badge: { css: { background: ref("colors.brand") } },
    button: {
      axes: {
        tone: { plain: { css: { background: ref("colors.white") } }, brand: { css: { background: ref("colors.brand") } } },
        size: { sm: { css: { fontSize: 12 } }, lg: { css: { fontSize: 18 } } },
      },
      parts: {
        root: {
          css: { color: ref("colors.white") },
          states: { busy: { css: { cursor: "progress" } } },
          when: [{ if: { axis: { tone: "brand" } }, css: { fontWeight: 600 } }],
        },
        icon: { css: { marginInlineEnd: 4 } },
      },
    },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  // the busy state goes with the badge, the tone axis, the large size and the icon
  states: { busy: null },
  components: { badge: null, button: { axes: { tone: null, size: { lg: null } }, parts: { icon: null } } },
} satisfies RawThemePartialInput;
```

```txt
note[merge.removed-condition] components.button.parts.root.states.busy: this state block read the state "busy", which the child removes, so it is dropped; keep the state in the child, or write the block again for another state
note[merge.removed-condition] components.button.parts.root.when[0]: this entry read the axis tone, which the child removes, so it is dropped; keep the axis value in the child, or write the entry again for another axis value
```

The button keeps its root and the small size, which is now the default:

```css output
.acme-button {
  color: var(--acme-color-white);
}

.acme-button:where(:not([data-acme-button-size]), [data-acme-button-size="sm"]) {
  font-size: 0.75rem;
}
```

What `null` does not remove is a block that groups or styles one thing: the `states`, `pseudo` and `at` groups of a part, a state's block and a pseudo-element's block. `states: null`, `states: { hover: null }`, `pseudo: { before: null }` and `at: null` are `shape.wrong-form`. Write the declarations to change, or replace the node whole (the next section). A rule in another component that reads a part you removed (`has: { part: "button.icon" }`) stops the build with `build.part-unknown`: change that rule in the child too.

### Replace a part whole

A child merges into its parent's component, so it can change the button and, with `null` above, drop a part or an axis. `$replace: true` on a node replaces the parent's node instead: write the whole node again and nothing of the parent's stays. The child's button below has one part, `root`: the parent's `icon` part and `tone` axis are gone, so no rule and no attribute is printed for them.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", white: "#ffffff" },
  components: {
    button: {
      axes: { tone: { plain: { css: { background: ref("colors.white") } }, brand: { css: { background: ref("colors.brand") } } } },
      parts: {
        root: { css: { background: ref("colors.brand"), color: ref("colors.white"), borderRadius: 6 } },
        icon: { css: { marginInlineEnd: 4 } },
      },
    },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  components: {
    button: {
      $replace: true,
      parts: { root: { css: { background: ref("colors.brand"), color: ref("colors.white"), borderRadius: 999 } } },
    },
  },
} satisfies RawThemePartialInput;
```

```css output
.acme-button {
  background: var(--acme-color-brand);
  color: var(--acme-color-white);
  border-radius: 999px;
}
```

<!-- level: generated personas=2 -->
## New seeds in a child

A child writes a seed, and the parent's grammar makes the rest.

### Give a child a new seed

A bare colour on a [ladder](../start/glossary.md#rule-glossary-ladder) is a new seed. The parent's ladder settings stay, the whole ladder is made again around the seed, and `brand.on`, the readable text colour, is picked again. The button reads the steps and the pick, so it follows. `contrast` is one of the [colour functions](../reference/functions.md#contrast).

```ts theme
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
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
} satisfies RawThemeInput;

export default {
  extends: parent,
  colors: { brand: "#166534" },
} satisfies RawThemePartialInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4479 0.1083 151.3277);
  --acme-color-brand-50: oklch(0.975 0.0325 151.3277);
  --acme-color-brand-100: oklch(0.9437 0.0542 151.3277);
  --acme-color-brand-200: oklch(0.8863 0.0812 151.3277);
  --acme-color-brand-300: oklch(0.8132 0.1083 151.3277);
  --acme-color-brand-400: oklch(0.7193 0.1083 151.3277);
  --acme-color-brand-500: oklch(0.6254 0.1083 151.3277);
  --acme-color-brand-600: oklch(0.5314 0.1083 151.3277);
  --acme-color-brand-700: oklch(0.4479 0.1083 151.3277);
  --acme-color-brand-800: oklch(0.3753 0.1002 151.3277);
  --acme-color-brand-900: oklch(0.3026 0.0808 151.3277);
  --acme-color-brand-950: oklch(0.23 0.0614 151.3277);
  --acme-color-brand-on: oklch(1 0 0);
  --acme-color-white: oklch(1 0 0);
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
}
```

### Change the spacing base in a child

A spacing base works the same way. The child writes the base, 5, and every step is the base times its factor, so `md` is 20px.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    card: { css: { padding: ref("layout.spacing.md") } },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  layout: { spacing: { base: 5 } },
} satisfies RawThemePartialInput;
```

```css output
:root {
  --acme-spacing: 5px;
  --acme-spacing-sm: 10px;
  --acme-spacing-md: 20px;
  --acme-spacing-lg: 30px;
}
```

### Change a ladder or a harmony

A child may change what a colour makes beside its seed. `harmony` written again with another scheme (`harmony: "triadic"`) or with names (`harmony: { triadic: ["plum", "gold"] }`) replaces the parent's: the palettes of the old scheme are gone and the new ones are made from the same colour. `harmony: null` takes the related palettes away and keeps the colour. `ladder: null` takes the ladder away. The schemes ([Values](../reference/values.md#values-colors-harmony)) and the names are the ones on [Colors](colors.md#related-hues).

```ts theme
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: { base: "#0d9488", harmony: "complement" } },
} satisfies RawThemeInput;

export default {
  extends: parent,
  // three colours, named by the child, instead of one complement
  colors: { brand: { harmony: { triadic: ["plum", "gold"] } } },
} satisfies RawThemePartialInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.6002 0.1038 184.704);
  --acme-color-brand-plum: oklch(0.6002 0.1038 304.704);
  --acme-color-brand-gold: oklch(0.6002 0.1038 64.704);
}
```

Take care with `ladder: null`. What is left depends on what the parent wrote:

- A parent that wrote the seed as the ladder, `teal: { ladder: "#0d9488" }`, has no other value, so `ladder: null` removes the whole colour, with no message. A rule that reads `colors.teal` stops the build (`merge.removed-read`).
- A parent that wrote a `base` and `ladder: true`, `sand: { base: "#d6c7a1", ladder: true }`, keeps its base: `ladder: null` drops the eleven steps and `colors.sand` stays.
- A colour that has `harmony` and no `base` of its own cannot lose its ladder alone: `ladder: null` leaves a `harmony` with nothing to turn, which is `build.token-base-missing`. Write `harmony: null` with it, which removes the colour too.

Here `teal` goes, `sand` keeps its one colour, and `sky` loses its complement:

```ts theme
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: {
    ink: "#0e1117",
    teal: { ladder: "#0d9488" },
    sand: { base: "#d6c7a1", ladder: true },
    sky: { base: "#38bdf8", harmony: "complement" },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  colors: { teal: { ladder: null }, sand: { ladder: null }, sky: { harmony: null } },
} satisfies RawThemePartialInput;
```

```css output
:root {
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-color-sand: oklch(0.8324 0.0534 89.0409);
  --acme-color-sky: oklch(0.7535 0.139 232.6615);
}
```

<!-- level: team personas=3,4 -->
## An app over a published system

A design system ships its raw theme as `./raw`, and an app extends it. The app below writes two things: a colour, and one declaration of one part of the system's button. The button keeps the rest. The prefix is not part of a raw theme: set the system's own in the app's config (`prefix: "acme"`), or the build takes one from the app's name and prints `.shop-button` where the system's markup says `acme-button`. A theme your consumers extend is a published package: its `./raw` export is the parent they write `extends` against ([A child theme](https://github.com/refractkit/refract/blob/main/MIGRATING.md#a-child-theme) shows one coming from 0.1).

```ts theme
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

// in an app: import system from "@acme/ds/raw"
const system = {
  colors: {
    brand: { ladder: "#6d28d9", on: contrast("colors.brand.700", [ref("colors.white"), ref("colors.ink")]) },
    white: "#ffffff",
    ink: "#0e1117",
  },
  borders: { radius: { md: 6, pill: 999 } },
  components: {
    button: { css: { background: ref("colors.brand.700"), color: ref("colors.brand.on"), borderRadius: ref("borders.radius.md") } },
  },
} satisfies RawThemeInput;

export default {
  extends: system,
  colors: { brand: "#166534" },
  components: { button: { css: { borderRadius: ref("borders.radius.pill") } } },
} satisfies RawThemePartialInput;
```

```css output
.acme-button {
  background: var(--acme-color-brand-700);
  color: var(--acme-color-brand-on);
  border-radius: var(--acme-radius-pill);
}
```

<!-- level: advanced personas=5,6 -->
## What the merge does

A child merges into its parent by path, replaces some values whole, and can hide a value the parent has.

### What merges and what is replaced

Most of a theme merges by path: tokens, parts, declarations and axes. A condition on a part (`when`) matches by its condition and merges per property, and the members of a state add to the parent's. A child entry with the parent's condition changes that entry's properties, and two entries with the same condition in one file are merged into one, with no message. A value, or a list with no identity, is replaced whole: a shadow's layers, a scale's `steps`. Here the parent's `md` shadow has two layers and the child's has one, so the child's one layer is the shadow, not three layers. A child also merges its parent's `presets` by name and removes one with `null`; presets are not built in this release ([Presets](presets.md)).

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { ink: "#0e1117" },
  effects: {
    shadow: {
      md: [
        { offsetY: 2, blur: 4, color: alpha("colors.ink", 0.1) },
        { offsetY: 4, blur: 12, color: alpha("colors.ink", 0.1) },
      ],
    },
  },
  components: { card: { css: { boxShadow: ref("effects.shadow.md") } } },
} satisfies RawThemeInput;

export default {
  extends: parent,
  effects: { shadow: { md: [{ offsetY: 6, blur: 16, color: alpha("colors.ink", 0.12) }] } },
} satisfies RawThemePartialInput;
```

```css output
:root {
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-shadow-md: 0 6px 16px oklch(0.1773 0.0133 264.1497 / 0.12);
}
```

```css output
.acme-card {
  box-shadow: var(--acme-shadow-md);
}
```

### Find the values a child hides

A child that writes a bare value over a token with more than one value sets the base only. The parent's other values stay, and hide the new one where they apply, so the build warns and names the one to write. Write the pair `[light, dark]` instead and both values are the child's; over a palette with a `ladder` or a `harmony` the pair re-seeds it and keeps those settings, as one colour does. Three cases: a light and dark pair (the dark value stays), a token with an entry from a width up (the entry stays), and a token with a literal child such as `danger.hover` (the child stays, and anything that reads it keeps the old colour).

```ts theme expect=merge.hidden-base
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: {
    surface: ["#ffffff", "#0e1117"],
    danger: { base: "#dc2626", hover: "#b91c1c" },
  },
  layout: { gutters: { base: 16, at: { md: 24 } } },
  breakpoints: { md: 768 },
  components: {
    panel: { css: { background: ref("colors.surface"), padding: ref("layout.gutters"), outlineColor: ref("colors.danger.hover") } },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  colors: { surface: "#f8fafc", danger: "#be123c" },
  layout: { gutters: { base: 12 } },
} satisfies RawThemePartialInput;
```

The three warnings:

```txt
warning[merge.hidden-base] colors.surface: colors.surface writes a base the parent hides at theme.dark; write the pair [light, dark] in the child
warning[merge.hidden-base] colors.danger: colors.danger writes a base and keeps the parent's hover, a literal the new base does not move; write hover in the child as well
warning[merge.hidden-base] layout.gutters: layout.gutters writes a base the parent hides at md; write the entry in the child too, or move the steps the token reads
```

Write what each warning names, and nothing is hidden:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: {
    surface: ["#ffffff", "#0e1117"],
    danger: { base: "#dc2626", hover: "#b91c1c" },
  },
  layout: { gutters: { base: 16, at: { md: 24 } } },
  breakpoints: { md: 768 },
  components: {
    panel: { css: { background: ref("colors.surface"), padding: ref("layout.gutters"), outlineColor: ref("colors.danger.hover") } },
  },
} satisfies RawThemeInput;

export default {
  extends: parent,
  colors: {
    surface: ["#f8fafc", "#0b1220"],
    danger: { base: "#be123c", hover: "#9f1239" },
  },
  layout: { gutters: { base: 12, at: { md: 20 } } },
} satisfies RawThemePartialInput;
```

The `--acme-theme-…` lines are [mode switches](../adapters/css/your-css.md#the-mode-switches) for light and dark. The light value, the 12px gutter and `danger-hover` are the child's (the dark value and the 20px entry from `md` up are the child's too, in the rules that follow in the build):

```css output
:root {
  --acme-color-surface: oklch(0.9842 0.0034 247.8575);
  --acme-color-danger: oklch(0.5143 0.1978 16.935);
  --acme-color-danger-hover: oklch(0.4546 0.1713 13.6968);
  --acme-gutter: 12px;
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}
```

### Merge a chain of children

A child of a child merges one layer at a time. The app below changes the spacing seed of the system, and the store changes the brand seed of the app, so the store gets both.

```ts theme
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const system = {
  colors: {
    brand: { ladder: "#6d28d9", on: contrast("colors.brand.700", [ref("colors.white"), ref("colors.ink")]) },
    white: "#ffffff",
    ink: "#0e1117",
  },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    button: { css: { background: ref("colors.brand.700"), color: ref("colors.brand.on"), paddingInline: ref("layout.spacing.md") } },
  },
} satisfies RawThemeInput;

const app = {
  extends: system,
  layout: { spacing: { base: 5 } },
} satisfies RawThemePartialInput;

export default {
  extends: app,
  colors: { brand: "#9f1239" },
} satisfies RawThemePartialInput;
```

The CSS tab shows the rose `--acme-color-brand-700` and `--acme-spacing-md: 20px`: the store has both seeds.

<!-- level: advanced personas=5,6 -->
## What a scoped child may change

A child in the config with a `route` (`"island"` or `"mode"`: [Values](../reference/values.md#values-themes-route); an island or a `mode` child, see [Brands](brands.md#write-a-rule-for-one-brand)) is scoped: it changes values and rules, and nothing structural, because the markup and the manifest must be the same inside every scope. The build refuses what is structural, each at its own path. A child with no `route` is a theme of its own and may change anything. A child over a theme with [brands](brands.md) inherits them, derived again from its own values.

| A child writes | Scoped (`route`) | A theme of its own |
| --- | --- | --- |
| a token's value it already has | printed | allowed |
| a component's declaration, a mixin's or a global element's | printed | allowed |
| removing a declaration (`null`) | `"mode"`: printed, or an error where the parent's other rules give it different values; `"island"`: error, write the value you want | allowed |
| a `when` entry for a condition the part doesn't have | error | allowed |
| an accessibility entry (`env`), `utilities`, `presets`, a mixin that is also a utility class | the parent's stays, with a warning | allowed |
| a new token, mode or state | error | allowed |
| a new component, part, axis or axis value | error | allowed |
| removing a component, part, axis or axis value (`null`, or `$replace` without it) | error | allowed |
| `breakpoints`, `rootSize`, `queryUnit` | error | allowed |
| a container, or a container size | error | allowed |
| `brands` | error | allowed: it inherits its parent's, and `name: null` removes one |

[Several themes in one config](build-config.md#more-than-one-theme) shows where each child is listed and where its output goes.

<!-- level: advanced personas=5,6 -->
## Read another system's variables

When another system's stylesheet is on the page and owns the variables, this theme does not extend it. It reads the variables: `external.prefix` is that system's prefix, `{ external: "colors.brand" }` names one of its tokens, and `{ var: "--name", fallback }` names any other variable. The build cannot know either value, so a colour derived from one is printed as relative-colour CSS over the variable, and a `contrast` pick over one is an error. Extending a system builds a theme of your own over its raw theme, and this builds none of its variables.

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  external: { prefix: "ds" },
  colors: {
    brand: { external: "colors.brand" },
    surface: { var: "--mat-sys-surface", fallback: "#ffffff" },
    wash: alpha("colors.brand", 0.12),
    ink: "#0e1117",
  },
  components: {
    chip: { css: { background: ref("colors.wash"), color: ref("colors.ink"), borderColor: ref("colors.brand") } },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: var(--ds-color-brand);
  --acme-color-surface: var(--mat-sys-surface, #ffffff);
  --acme-color-wash: oklch(from var(--acme-color-brand) l c h / 0.12);
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
}
```

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### Removing a token another rule reads

```ts theme fails
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", promo: "#f59e0b" },
  components: { button: { css: { background: ref("colors.brand"), borderColor: ref("colors.promo") } } },
} satisfies RawThemeInput;

export default { extends: parent, colors: { promo: null } } satisfies RawThemePartialInput;
```

```txt
theme.ts: error[merge.removed-read] colors.promo: the token colors.promo is removed, but components.button.css.borderColor.ref (reads colors.promo) still reads it, so it would have nothing to print; keep colors.promo, or change or remove the reader in the child (also: components.button.css.borderColor.ref)
```

### A key the theme does not have

```ts theme fails
export default {
  extends: { colors: { brand: "#6d28d9" } },
  color: { brand: "#166534" },
};
```

```txt
theme.ts: error[shape.unknown-key] color: unknown key in the top level; did you mean "colors"?
```

### A parent that is not there

```ts theme fails
export default {
  extends: "./nope.json",
  colors: { brand: "#166534" },
};
```

```txt
theme.ts: error[merge.extends-unresolved] extends: extends "./nope.json" could not be read: ./nope.json does not exist; check the path or the package name
```

## Next steps

- [Brands](brands.md): Change only values, switched by an attribute, when a look does not need a build of its own.
- [Build config](build-config.md): List each child in `themes`, with its own folder and import name.
- [Colors](colors.md): The seeds and ladders a child re-seeds.
- [Components](components.md): The parts and axes a child merges into or replaces.

### Reference

- [Globals](globals.md): A child states one declaration of one element, and the rest of the element stays.
- [DTCG import and export](../adapters/dtcg/export.md#rule-dtcg-brand): Exports a child merged, so any tool reads it whole, and records its parent so an import restores the child.
