# Child themes

A child theme is a theme file with `extends`: it names its parent and writes only what is different. Everything that follows from a changed value is worked out again, so a child that changes one colour gets a whole new palette and a button that follows it. A child builds as a theme of its own, with its own output. You need this page when one theme is a variant of another: a client's look, an app over a published design system, an admin app beside the main one. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | a theme that changes one value of another, and one that adds a part |
| [Generated](#generated) | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | one new seed, and a palette or a scale made again from it |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | an app over a published system, additions you mean, and what a child takes away |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | what merges and what is replaced, the values a child hides, replacing a part, another system's variables, a chain |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

To keep each step in one file, the parent sits at the top of the block as `parent` (or `system`). In a project it is an import: another file of yours, or a published system's raw theme (`import system from "@acme/ds/raw"`). The child is the default export, and the build prints the child, merged over its parent.

<!-- level: start personas=1 -->
## Start

You copy a theme and change a line.

### One changed value

`extends` names the parent, and the child writes the one colour it changes. The button, which reads the brand colour, follows. Nothing else is written.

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
  colors: { brand: "#166534" },
} satisfies RawThemePartialInput;
```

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

### Something of your own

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

The build lists what a child adds as a note, so you see it: "adds 2 paths over its parent (colors.accent, components.badge)". It is not a fault.

### The same child in two files

In a project the parent is a file of its own, and the child imports it. Both examples above keep the parent beside the child so a page can build them; here they are as they sit in a project.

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

Point the build at the child with a `themes` entry in `refract.config.ts` (`themes: [{ name: "acme", theme: "./src/theme.acme.ts" }]`; [Build config](build-config.md#more-than-one-theme)). The output is the child over its parent, in one `./refract/` folder.

<!-- level: generated personas=2 -->
## Generated

A child writes a seed, and the parent's grammar makes the rest.

### A new seed makes a new palette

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

<!-- level: team personas=3,4 -->
## Team

A child states the difference between two things that have names, so a new person reads what is the app's own.

### An app over a published system

A design system ships its raw theme as `./raw`, and an app extends it. The app below writes two things: a colour, and one declaration of one part of the system's button. The button keeps the rest, and no `refract.config.ts` is needed.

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

### Say what is new

A token, component, part, axis value, mode, state or container the parent does not have is an addition, and the build says so in one note that counts them (a breakpoint is not counted). A typo is an addition too: `barnd` is a new colour as far as the build can tell, so it lists it and names the likely name.

```txt
note[merge.addition] colors.barnd: adds colors.barnd; the parent has colors.brand; fix the name (did you mean colors.brand?), or mark it $new: true
```

Mark an addition you mean with `$new: true` on its node, and the note goes. To turn the notes into errors for a whole theme, see [`additions`](build-config.md#more-than-one-theme). A mode, a state or a container cannot carry `$new`, so `additions: "error"` refuses a new one: write it in the parent, or set `additions: "note"` on that theme's entry. A new value of a mode, a new container size and a new brand are not counted as additions in this release.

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

`null` removes a token or one declaration, and `remove: true` removes one member of a [state](states.md) that has several. Here the child drops a colour, the button's `textTransform`, and the `data-loading` way of being busy. `aria-busy` stays.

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

Removing something that another rule still reads is an error that names the reader, because the reader would have nothing to print. The child must change or remove the reader too.

```ts
import { ref } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  colors: { brand: "#6d28d9", promo: "#f59e0b" },
  components: { button: { css: { background: ref("colors.brand"), borderColor: ref("colors.promo") } } },
} satisfies RawThemeInput;

// error: colors.promo is removed, but components.button.css.borderColor still reads it
export const child = { extends: parent, colors: { promo: null } } satisfies RawThemePartialInput;
```

<!-- level: advanced personas=5,6 -->
## Advanced

You decide what a child may touch, and know what the merge does with it.

### What merges and what is replaced

Most of a theme merges by path: tokens, parts, declarations and axes. A condition on a part (`when`) matches by its condition and merges per property, and the members of a state add to the parent's. A value, or a list with no identity, is replaced whole: a shadow's layers, a scale's `steps`. Here the parent's `md` shadow has two layers and the child's has one, so the child's one layer is the shadow, not three layers.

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

### Values a child hides

A child that writes a bare value over a token with more than one value sets the base only. The parent's other values stay, and hide the new one where they apply, so the build warns and names the one to write. Three cases: a light and dark pair (the dark value stays), a token with an entry from a width up (the entry stays), and a token with a literal child such as `danger.hover` (the child stays, and anything that reads it keeps the old colour).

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

### Replace a part whole

A child merges into its parent's component, so it can change the button but not drop a part or an axis. `$replace: true` on a node replaces the parent's node instead. The child's button below has one part, `root`: the parent's `icon` part and `tone` axis are gone, so no rule and no attribute is printed for them.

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

### What a scoped child may change

A child in the config with a `route` (an island or a `mode` child, see [Brands](brands.md#a-brand-that-needs-a-rule-of-its-own)) is scoped: it changes values and nothing structural, because the markup and the manifest must be the same inside every scope. The build refuses what is structural, each at its own path. A child with no `route` is a theme of its own and may change anything.

| A child writes | Scoped (`route`) | A theme of its own |
| --- | --- | --- |
| a token's value it already has | printed | allowed |
| a component's declaration or a global | accepted, **not printed yet**: `warning[build.not-yet]` names the paths, and `check --strict` fails on it | allowed |
| a new token, mode or state | error | allowed |
| a new component, part, axis or axis value | error | allowed |
| removing a component, part, axis or axis value (`null`, or `$replace` without it) | error | allowed |
| `breakpoints`, `rootSize`, `queryUnit` | error | allowed |
| a container, or a container size | error | allowed |
| `brands` | error | allowed: it inherits its parent's, and `name: null` removes one |

[Several themes in one config](build-config.md#more-than-one-theme) shows where each child is listed and where its output goes.

### Another system's variables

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

```css output
:root {
  --acme-color-brand: oklch(0.4546 0.1713 13.6968);
  --acme-color-brand-50: oklch(0.975 0.0123 13.6968);
  --acme-color-brand-100: oklch(0.9441 0.0282 13.6968);
  --acme-color-brand-200: oklch(0.8874 0.0599 13.6968);
  --acme-color-brand-300: oklch(0.8153 0.1055 13.6968);
  --acme-color-brand-400: oklch(0.7225 0.1713 13.6968);
  --acme-color-brand-500: oklch(0.6298 0.1713 13.6968);
  --acme-color-brand-600: oklch(0.537 0.1713 13.6968);
  --acme-color-brand-700: oklch(0.4546 0.1713 13.6968);
  --acme-color-brand-800: oklch(0.3797 0.1518 13.6968);
  --acme-color-brand-900: oklch(0.3049 0.1218 13.6968);
  --acme-color-brand-950: oklch(0.23 0.0919 13.6968);
  --acme-color-brand-on: oklch(1 0 0);
  --acme-color-white: oklch(1 0 0);
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-spacing: 5px;
  --acme-spacing-sm: 10px;
  --acme-spacing-md: 20px;
  --acme-spacing-lg: 30px;
}
```

```css output
.acme-button {
  background: var(--acme-color-brand-700);
  color: var(--acme-color-brand-on);
  padding-inline: var(--acme-spacing-md);
}
```

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md#rule-dtcg-brand) exports a child merged, so any tool reads it whole, and records its parent so an import restores the child. A theme your consumers extend is a published package: its `./raw` export is the parent they write `extends` against ([A child theme](../guides/migrate-from-0.1.md#a-child-theme) shows one coming from 0.1). Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- A child file in a project of several themes: the config lists each child, with its `out` and `alias` ([build config](build-config.md#more-than-one-theme)).
- A child over a theme with [brands](brands.md): the brands are inherited and derived again from the child's values.
- `presets` in a chain: a child merges its parent's presets by name and removes one with `null`. Presets are not built in this release ([Presets](presets.md)).
- `when` entries, state members and axis values in a child: they merge by identity: a child entry with the parent's condition changes that entry's properties, and two entries with the same condition in one file are merged into one, with no message.
- Components with `extends` in TypeScript: a path the parent lacks is not a type error; the build checks it.
