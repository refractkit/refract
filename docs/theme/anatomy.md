# Anatomy of a theme
<!-- template: concept -->

A theme is one file, `theme.ts`, of plain data: a default export of keys such as `colors`, `typography` and `layout`.

Write each value once and Refract prints it as a CSS [variable](../start/glossary.md#rule-glossary-token), a class or an attribute for your markup, and JSON or DTCG if you ask. Change it, and everything that reads it follows at the next build.

## Quick start

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the three colours"
--acme-color-*
```

```css output
:root {
  --acme-color-brand: oklch(0.5896 0.2054 268.6184);
  --acme-color-text: oklch(0.2781 0.0296 256.848);
  --acme-color-surface: oklch(1 0 0);
  --acme-font: system-ui, sans-serif;
  --acme-text: 1rem;
  --acme-spacing: 4px;
}
```

This is the file `npx @refractkit/core init` writes, in the examples' app `acme-web`: every name starts with its [prefix](../start/glossary.md#rule-glossary-prefix), `acme`, taken from the `name` in your `package.json` or from `prefix` in a [config](../start/glossary.md#rule-glossary-config). The last line, `satisfies RawThemeInput`, makes your editor check every key and suggest the ones that exist. The build prints every colour as `oklch()`, so the hex you wrote is converted. A theme may also be `theme.json`, with `"format": 2` as its first key.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `colors`, `typography`, `layout`, `breakpoints`, `components`, `brands` … | [every key, and the page that teaches it](#the-key-for-the-job) | Start |
| `ref("colors.brand")` | [one value that reads another](#one-value-reads-another), and [the name of every variable](#variable-names) | Start |
| `rootSize`, `queryUnit`, `extends`, `external`, `format` | [settings that change how the file is read](#settings) | Advanced |

<!-- level: start personas=1 -->
## The key for the job

A key is either a part of the design (what the values are) or a setting (how they are read). Six keys hold the tokens: `colors`, `typography`, `layout`, `borders`, `effects` and `animation`, one page each under Foundations in the sidebar. The others work across them: they change the tokens by width, mode or state, build components from them, or print them for many themes. A key you leave out prints nothing.

| Key | What it holds | Page |
| --- | --- | --- |
| `colors` | colours, palettes from a seed, light and dark values, roles | [Colors](colors.md) |
| `typography` | font families, sizes, weights, line heights, letter spacing, text styles | [Typography](typography.md) |
| `layout` | spacing, gutters, widths, aspect ratios, the container, columns, stacks and grids | [Layout](layout.md) |
| `borders` | radii, border widths and outlines | [Borders](borders.md) |
| `effects` | shadows, opacity and z-index | [Effects](effects.md) |
| `animation` | durations, easings, transitions, keyframes and animations | [Animation](animation.md) |
| `breakpoints` | names for widths, such as `md`, that a part can change at | [Breakpoints](breakpoints.md) |
| `containers` | container sizes a part can read | [Containers](containers.md) |
| `modes` | switches that swap values, such as `theme` (light and dark) or `density` | [Modes](modes.md) |
| `states` | extra states a part can have | [States](states.md) |
| `components` | the classes and attributes your markup uses, built from the tokens above | [Components](components.md) |
| `globals` | the reset and other rules on plain elements | [Globals](globals.md) |
| `brands` | a few values on top of the theme, set on any element | [Brands](brands.md) |
| `utilities` | utility classes (not built in this release) | [Utilities](utilities.md) |
| `presets` | a headless library's states (not built in this release) | [Presets](presets.md) |

> **Not built yet:** `utilities` and `presets` are not built in this release: the build warns and skips them; their pages say what to use today.

How the theme is printed (prefix, folder, outputs) is in the [build config](build-config.md), not the theme file.

<!-- level: start personas=1 -->
## One value reads another

A plain string or number is a literal. To read a token, write `ref("<path>")`, where the path is the token's place in the file: `colors.brand`, or `colors.brand.600` for a shade of a palette. A step is a value Refract makes (`brand.600` comes from a [ladder](../start/glossary.md#rule-glossary-ladder)), and a role or a part reads it like any other token. The build checks every path: a typo is an error that names the closest token.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#6d28d9" }, surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      css: {
        backgroundColor: ref("colors.brand.600"),
        color: ref("colors.surface"),
        paddingBlock: ref("layout.spacing.sm"),
        paddingInline: ref("layout.spacing.md"),
      },
    },
  },
} satisfies RawThemeInput;
```

The button reads four tokens, and prints them as variables, so a change to the brand reaches it (`<button class="acme-button">`):

```css output
.acme-button {
  background-color: var(--acme-color-brand-600);
  color: var(--acme-color-surface);
  padding-block: var(--acme-spacing-sm);
  padding-inline: var(--acme-spacing-md);
}
```

`ref()` is typed from the `theme.tokens.d.ts` the build writes, so your editor completes the path. A token may also read another in its own definition; each page shows its own.

<!-- level: start personas=1 -->
## Variable names

<a id="rule-variable-names"></a>
A variable's name is `--<prefix>-<kind>-<rest>`, where the kind is the one Tailwind v4 uses for the same thing (`color`, `font`, `text`, `spacing`, `radius`), not the theme key's name, and the path below it follows in kebab case. A name you can't derive from the table is in `npx refract check --list=variables` (it lists every variable the build printed, with the token it comes from). For example:

| In `theme.ts` | Prints | Rule |
| --- | --- | --- |
| `colors.brand` | `--acme-color-brand` | `colors` is `color`; a shade adds its label (`--acme-color-brand-700`) |
| `typography.fontFamily` | `--acme-font` | the family has no step |
| `typography.fontSize` (the base) | `--acme-text` | `fontSize` is `text` |
| `typography.fontSize.lg` (a step) | `--acme-text-lg` | the step name follows |
| `layout.spacing` (the base) | `--acme-spacing` | |
| `layout.spacing.md` (a step) | `--acme-spacing-md` | |
| `components.card.parts.header` | class `acme-card-header` | `<prefix>-<component>-<part>`; the `root` part is just `acme-card` |
| `components.card.axes.tone` | attribute `data-acme-card-tone` | `data-<prefix>-<component>-<axis>`, its values as written: `<article class="acme-card" data-acme-card-tone="muted">` |


<!-- level: advanced personas=5,6 -->
## Settings

Settings are keys that say how the file is read, not what the design is. `extends` and `external` are taught on [Child themes](child-themes.md); the rest are in this table:

| Key | What it does |
| --- | --- |
| `rootSize` | what `1rem` is on your page, in px (16 unless your `html` says otherwise) |
| `queryUnit` | the unit the media queries print in: `px`, `em` or `rem` |
| `extends` | the parent of a [child theme](child-themes.md), which states only what it changes |
| `format` | `2`, for a JSON theme |
| `external` | the prefix of variables another system prints outside this theme, for a value that reads one (`{ external: "colors.surface" }`) |
| `$schema` | the JSON schema your editor checks a JSON theme against |
| `$description`, `$extensions` | a note for readers, and data a tool keeps on the theme; neither changes the output |

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A key that is not a key

```ts theme fails
export default {
  color: { brand: "#4c6ef5" },
};
```

```txt
theme.ts: error[shape.unknown-key] color: unknown key in the top level; did you mean "colors"?
```

### A path with a typo

```ts theme fails
import { ref } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5" },
  components: { button: { css: { color: ref("colors.brnad") } } },
};
```

```txt
theme.ts: error[ref.unknown-token] components.button.css.color.ref: unknown token "colors.brnad"; did you mean "colors.brand"?
```

## Next steps

- [Getting started](../start/getting-started.md): Set the app up and style a button in three steps.
- [Who is Refract for?](../start/who-is-it-for.md): Which pages and levels fit you, from writing values by hand to publishing a design system.
- [Colors](colors.md): The first design key: one seed colour for a palette, and light and dark values.
- [Build config](build-config.md): How the theme is printed: the prefix, the output folder, which outputs.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=variables` lists every variable the build printed, with the token it comes from.
- [Glossary](../start/glossary.md): Prefix, token, ladder and the other words this page uses.
