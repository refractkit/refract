# Anatomy of a theme

A theme is one file, `theme.ts`, that holds plain data: a default export of keys such as `colors`, `typography` and `layout`. Refract reads it and prints CSS variables, classes and attributes (and JSON or DTCG, if you ask for them). This page shows the file from the outside: its shape, its keys, how one key reads another, and where to go next. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

## The smallest theme

A file like the one `npx @refractkit/core init` writes holds values only: a colour, a font, a size and a spacing. The last line, `satisfies RawThemeInput`, makes your editor check every key and suggest the ones that exist. A theme may also be `theme.json`, with `"format": 2` as its first key.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.5896 0.2054 268.6184);
  --acme-font: system-ui, sans-serif;
  --acme-text: 1rem;
  --acme-spacing: 4px;
}
```

Each value became a CSS [variable](../start/glossary.md#rule-glossary-token). The build prints every colour as `oklch()`, so the hex you wrote is converted. The prefix `acme` starts every name; it comes from the `name` in your `package.json` (`acme-web`), or from `prefix` in a [config](../start/glossary.md#rule-glossary-config).

## The keys

A key is either a part of the design (what the values are) or a setting (how they are read). Six subsystems hold the tokens: `colors`, `typography`, `layout`, `borders`, `effects` and `animation`, one page each under Foundations in the sidebar. The rest of the theme file works across them: it changes them by width, mode or state, builds components from them, or prints them for many themes. Each key has its own page, from the smallest form that works to the most complete.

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

The settings. `extends` and `external` are taught on [Child themes](child-themes.md), and the rest are described in this table:

| Key | What it does |
| --- | --- |
| `rootSize` | what `1rem` is on your page, in px (16 unless your `html` says otherwise) |
| `queryUnit` | the unit the media queries print in: `px`, `em` or `rem` |
| `extends` | the parent of a [child theme](child-themes.md), which states only what it changes |
| `format` | `2`, for a JSON theme |
| `external` | the prefix of variables another system prints outside this theme, for a value that reads one (`{ external: "colors.surface" }`) |
| `$schema` | the JSON schema your editor checks a JSON theme against |
| `$description`, `$extensions` | a note for readers, and data a tool keeps on the theme; neither changes the output |

A key is read at the next build, and one you leave out prints nothing. How the theme is printed (the prefix, the output folder, which outputs, which themes) is not in the theme file: it is the [build config](build-config.md). The `utilities` and `presets` keys are accepted but not built in this release: the build warns and skips them, and their pages say what to use today.

## How a key reads another

A value that is a plain string or number is a literal. To read a token, write `ref("<path>")`, where the path is the token's place in the file: `colors.brand`, or `colors.brand.600` for a shade of a palette. A step is a value Refract makes (`brand.600` comes from a [ladder](../start/glossary.md#rule-glossary-ladder)), and a role or a part reads it like any other token. The build checks every path, so a typo is an error that names the closest token.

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

The button reads four tokens, and prints them as variables, so a change to the brand reaches it:

```css output
.acme-button {
  background-color: var(--acme-color-brand-600);
  color: var(--acme-color-surface);
  padding-block: var(--acme-spacing-sm);
  padding-inline: var(--acme-spacing-md);
}
```

```html
<button class="acme-button">Save</button>
```

`ref()` is typed from the `theme.tokens.d.ts` the build writes, so your editor completes the path. A token may also read another in its own definition (a role over a palette, a gutter over a spacing step); each page shows its own.

## Variable names

<a id="rule-variable-names"></a>
A variable's name is `--<prefix>-<kind>-<rest>`, where the kind is the one Tailwind v4 uses for the same thing (`color`,
`font`, `text`, `spacing`, `radius`), not the theme key's name, and the path below it follows in kebab case. A name you
can't derive from the table is in `npx refract check --list=variables`. For this theme:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: { base: 16, sm: 14, lg: 20 } },
  layout: { spacing: { base: 4, sm: 8, md: 16 } },
  components: {
    card: {
      parts: { root: { css: { padding: "1rem" } }, header: { css: { fontWeight: 600 } } },
      axes: { tone: { plain: { css: { opacity: 1 } }, muted: { css: { opacity: 0.7 } } } },
    },
  },
} satisfies RawThemeInput;
```

the tokens print as:

```css output
:root {
  --acme-color-brand: oklch(0.5896 0.2054 268.6184);
  --acme-font: system-ui, sans-serif;
  --acme-text: 1rem;
  --acme-text-sm: 0.875rem;
  --acme-text-lg: 1.25rem;
  --acme-spacing: 4px;
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 16px;
}
```

| In `theme.ts` | Prints | Rule |
| --- | --- | --- |
| `colors.brand` | `--acme-color-brand` | `colors` is `color`; a shade adds its label (`--acme-color-brand-700`) |
| `typography.fontFamily` | `--acme-font` | the family has no step |
| `typography.fontSize` (the base) | `--acme-text` | `fontSize` is `text` |
| `typography.fontSize.lg` (a step) | `--acme-text-lg` | the step name follows |
| `layout.spacing` (the base) | `--acme-spacing` | |
| `layout.spacing.md` (a step) | `--acme-spacing-md` | |
| `components.card.parts.header` | class `acme-card-header` | `<prefix>-<component>-<part>`; the `root` part is just `acme-card` |
| `components.card.axes.tone` | attribute `data-acme-card-tone` | `data-<prefix>-<component>-<axis>`, its values as written |

```html
<article class="acme-card" data-acme-card-tone="muted">
  <header class="acme-card-header">Title</header>
</article>
```

## Where to start

Write the smallest theme, build it, and add keys when you need them. [Who is Refract for?](../start/who-is-it-for.md) names the pages and levels that fit you, from a solo developer writing values by hand to a team that publishes a design system.

- New here: [Getting started](../start/getting-started.md) sets the app up and styles a button in three steps.
- Every page is cut into [levels](README.md#levels), so you read down to the one that fits and stop there.
- The words are in the [glossary](../start/glossary.md).
