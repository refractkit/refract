# Anatomy of a theme
<!-- template: concept -->

One file, `theme.ts`, holds your whole look as plain data: a default export of keys such as `colors`, `typography` and `layout`.

Write each value once and Refract prints it as a CSS [variable](../start/glossary.md#rule-glossary-token), a class or an attribute for your markup, and JSON or DTCG if you ask. Change it, and everything that reads it follows at the next build.

## Quick start

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

```txt preview=swatches caption="the three colours"
--acme-color-*
```

```css output
:root {
  --acme-color-brand: oklch(0.5256 0.1988 268.0378);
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
| `ladder`, `scale`, `mixins` … | [the six foundations, what you write in each and what the build generates](#foundations) | Start |
| `mixins`, `use` | [how a foundation's mixin reaches a component](#mixins-how-a-foundation-reaches-a-component) | Start |
| `ref("colors.brand")` | [one value that reads another](#one-value-reads-another), and [the name of every variable](#variable-names) | Start |
| `brandHover`, `"a-b"`, `default` | [the rules for a name](#names): characters, kebab-case, reserved words | Start |
| `ref()`, `tokens`, `{ var }`, `[light, dark]` | [every form a value takes](#the-forms-of-a-value), in TypeScript and in JSON | Start |
| `theme.json`, `"{colors.brand}"` | [what changes in a JSON theme](#a-theme-in-json) | Team |
| `rootSize`, `queryUnit`, `extends`, `external`, `format`, `$schema`, `$description` | [settings that change how the file is read](#settings) | Advanced |

<!-- level: start personas=1 -->
## The key for the job

A key is either a part of the design (what the values are) or a setting (how they are read). Six keys hold the tokens: `colors`, `typography`, `layout`, `borders`, `effects` and `animation`, one page each under Foundations in the sidebar, described under [Foundations](#foundations) below. The others work across them: they change the tokens by width, mode or state, build components from them, or print them for many themes. A key you leave out prints nothing.

| Key | What it holds | Page |
| --- | --- | --- |
| `colors`, `typography`, `layout`, `borders`, `effects`, `animation` | the six foundations: the tokens of the design, one page each | [Foundations](#foundations) |
| `breakpoints` | names for widths, such as `md`, that a part can change at | [Breakpoints](breakpoints.md) |
| `containers` | container sizes a part can read | [Containers](containers.md) |
| `modes` | switches that swap values, such as `theme` (light and dark) or `density` | [Modes](modes.md) |
| `states` | extra states a part can have | [States](states.md) |
| `components` | the classes and attributes your markup uses, built from the tokens above | [Components](components.md) |
| `globals` | the reset and other rules on plain elements | [Globals](globals.md) |
| `brands` | a few values on top of the theme, set on any element | [Brands](brands.md) |
| `utilities` | utility classes | [Utility classes](utility-classes.md) |
| `presets` | a headless library's states (not built yet) | [Presets](presets.md) |

> **Not built yet:** `presets`: the build warns and skips it; its page says what to use today.

How the theme is printed (prefix, folder, outputs) is in the [build config](build-config.md), not the theme file.

<!-- level: start personas=1 -->
## Foundations

<a id="rule-anatomy-foundations"></a>
Each of the six keys that hold tokens is a foundation: the part of the theme you write values into. Refract handles each one with a [subsystem](../start/glossary.md#rule-glossary-subsystem), the way [What is Refract?](../start/what-is-refract.md#rule-what-subsystems) describes. All six work the same way: a foundation holds tokens, makes the values you ask it to make, holds mixins, and prints its own CSS variables.

| Foundation | Tokens you write | What the build generates | Page |
| --- | --- | --- | --- |
| `colors` | colours, light and dark values, roles | a ladder of eleven shades from a seed, related hues, colours made from colours (tints, shifts, alpha) | [Colors](colors.md) |
| `typography` | font families, font faces (hosted fonts), sizes, weights, line heights, letter spacing | a scale of sizes from a base and a ratio | [Typography](typography.md) |
| `layout` | spacing, gutters, widths, aspect ratios, the container, stacks and grids | a spacing scale from a base, a column grid from a count | [Layout](layout.md) |
| `borders` | radii, line widths, a style, an outline offset | a radius scale and widths from a base | [Borders](borders.md) |
| `effects` | shadows, gradients, opacity, z-index, blur | scales of opacity, stacking and blur | [Effects](effects.md) |
| `animation` | durations, delays, easings, transitions, keyframes, animations | duration and delay steps from a base and a scale | [Animation](animation.md) |

Every foundation accepts `mixins`, the next section's subject. 0.2 has no way to add a seventh foundation: [the contract](../adapters/custom/contract.md#rule-contract-no-subsystems) says what an adapter may add.

<!-- level: start personas=1 -->
## Mixins: how a foundation reaches a component

<a id="rule-anatomy-mixins"></a>
A mixin is a named bundle of declarations under `<foundation>.mixins`. A part, an axis value or a state pulls it in with `use: ["borders.mixins.hairline"]`, and the bundle's declarations print in the rule of whatever pulled it in (the part, an axis value or a state), so one change to the mixin reaches every part that uses it. The part's own `css` wins over a mixin. `components.mixins` shares rules between components. 0.1 called mixins recipes ([Migrate from 0.1](../reference/migrate.md)).

<!-- diagram: mixins -->

In the example the button uses a border mixin and a text style, which is a mixin of `typography`:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { line: "#cbd5e1" },
  typography: {
    fontSize: { base: 16, scale: { sm: 0.875 } },
    mixins: { label: { css: { fontSize: ref("typography.fontSize.sm"), fontWeight: 600 } } },
  },
  borders: {
    width: 1,
    style: "solid",
    mixins: { hairline: { css: { borderColor: ref("colors.line"), borderWidth: ref("borders.width"), borderStyle: ref("borders.style") } } },
  },
  components: {
    button: { use: ["borders.mixins.hairline", "typography.mixins.label"] },
  },
} satisfies RawThemeInput;
```

The button's rule holds the declarations of both:

```css output
.acme-button {
  border-color: var(--acme-color-line);
  border-width: var(--acme-border-width);
  border-style: var(--acme-border-style);
  font-size: var(--acme-text-sm);
  font-weight: 600;
}
```

Each page shows its own mixins: [Colors](colors.md#share-a-surface-and-its-text-colour), [Typography](typography.md#text-styles-you-reuse), [Layout](layout.md#share-padding-and-a-stack-between-parts), [Borders](borders.md#share-a-border-between-a-card-and-a-button), [Effects](effects.md#mixins) and [Animation](animation.md#ease-a-hover-with-a-mixin); [Components](components.md#share-rules-from-the-foundation) covers the rest of `use`.

<!-- level: start personas=1 -->
## One value reads another

A plain string or number is a literal. To read a token, write `ref("<path>")`, where the path is the token's place in the file: `colors.brand`, or `colors.brand.600` for a shade of a palette. A step is a value Refract makes (`brand.600` comes from a [ladder](../start/glossary.md#rule-glossary-ladder)), and a role or a part reads it like any other token. The build checks every path: a typo is an error that names the closest token. In the example below the button reads four tokens: `colors.brand.600`, `colors.surface`, `layout.spacing.sm` and `layout.spacing.md`.

<!-- diagram: anatomy -->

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

```html preview caption="the button that reads four tokens"
<div style="padding:16px; background:#f3f4f6">
  <button class="acme-button">Save</button>
</div>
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
A variable's name is `--<prefix>-<kind>-<rest>`, where the kind is the one Tailwind v4 uses for the same thing (`color`, `font`, `text`, `spacing`, `radius`), not the theme key's name, and the path below it follows in kebab case. The table has the keys a beginner meets.

| In `theme.ts` | Prints | Rule |
| --- | --- | --- |
| `colors.brand` | `--acme-color-brand` | `colors` is `color`; a shade adds its label (`--acme-color-brand-700`) |
| `typography.fontFamily` | `--acme-font` | the family has no step |
| `typography.fontSize` (the base) | `--acme-text` | `fontSize` is `text`; a step follows (`--acme-text-lg`) |
| `typography.lineHeight.tight` | `--acme-leading-tight` | `lineHeight` is `leading`, `letterSpacing` is `tracking` |
| `layout.spacing` (the base) | `--acme-spacing` | a step follows (`--acme-spacing-md`) |
| `borders.radius.sm` | `--acme-radius-sm` | `borders.offset` is `outline-offset`, `effects.zIndex` is `z` |
| `animation.easing.out` | `--acme-ease-out` | `easing` is `ease`, `animations` is `animate` |
| `components.card.parts.header` | class `acme-card-header` | `<prefix>-<component>-<part>`; the `root` part is just `acme-card` |
| `components.card.axes.tone` | attribute `data-acme-card-tone` | `data-<prefix>-<component>-<axis>`, its values as written: `<article class="acme-card" data-acme-card-tone="muted">` |

The other keys follow the same pattern, a kind and the path in kebab case. `npx refract check --list=variables` lists every name a build printed, with the token each comes from.

<!-- level: start personas=1 -->
## Names

A name you choose (a colour, a step, a component, an axis, a mode) is letters, digits, `-` and `_`, starting with a letter or a digit, with no dot. It prints in kebab case, so the TypeScript spelling `brandHover` becomes `brand-hover`. A path inside a string is the only place a dot belongs: `"colors.brand"`.

### Keep two names apart

<a id="rule-names-clash"></a>
Two names that print the same are a clash: `colors.brandHover` and the child `colors.brand.hover` both print `--acme-color-brand-hover`, and the build stops on the second. A name with a dot is refused (`name.invalid`), and so is a breakpoint named like a width (`"700px"`). A component that prints the class of a layout structure the theme has is a clash too: `row` and `col` with `layout.columns`, `container` with `layout.columns` or `layout.container`, and `stack-<name>` or `grid-<name>` for a stack or grid it has (`name.clash`, [Layout](layout.md#build-stacks-and-grids)). A part prints `<component>-<part>`: where that is also the class of another component, of its part or of a structure (`card` with the part `title`, and `card-title`), the build warns (`name.class-twice`).

Attributes are compared by the printed name too. A mode prints `data-<prefix>-<mode>`, an axis `data-<prefix>-<component>-<axis>` (a global element's `name` in place of the component; `-<breakpoint>` after a responsive one), the columns `data-<prefix>-col-span` and `col-offset`, the container's variants `data-<prefix>-container-variant`. Two names that print one attribute are one switch for both: rename one. The build stops where two modes are alike, and where a mode and an axis, two axes, or a component's own axis and its responsive one are written with the same letters (`name.clash`). Every other such pair, such as a mode `buttonSize` beside the axis `size` of `button`, is a warning (`name.attribute-twice`) that becomes an error in 0.3; so is a mode named `retheme` (`retheme.apply` marks elements with `data-<prefix>-retheme`).

### Avoid the reserved words

<a id="rule-names-reserved"></a>
Some words are keys of the grammar, so they cannot be names where a key could be read as one:

| Where | Examples |
| --- | --- |
| a token or a child in any domain | `base`, `default`, `modes`, `when`, `at`, `scale`, and the value keys `ref`, `join`, `var`, `local`, `literal` |
| a colour token | `palette`, `step`, `harmony`; a child named `on` is the text colour |
| a size, spacing, gutter or width token (`fontSize`, `spacing`, `gutters`, `sizes`) | `ratio` and `px`, which a live scale makes ([Typography](typography.md#a-scale-from-one-base), [Layout](layout.md#generate-a-scale-from-one-seed)) |
| a step of a scale | `curve`, `ratio`, `factors`, `steps`, `anchor`, `precision`, `at`, `px`, `fluid` |
| an axis of a component | `theme`, `as`, `className`, `style`, `children`, `ref`, `key`, `overrides`, `instance`, `forwardedAs`, `css` (props of a component's helper; `forwardedAs` and `css` are styled-components props), and `unlayered` (the argument of the SCSS part mixins); refused in every build |
| a token whose variable name (the printed name without the prefix) would be one of the SCSS module's variables | `tokens`, `tokens-static`, `scopes-static`, `breakpoints`, `queries`, `containers`, `modes`, `states`, `keyframes`, `typography` (Sass reads `_` as `-`); refused in every build |
| a component, or a part whose mixin name (`<component>` for the root, `<component>-<part>`) would be one of the SCSS module's | `media-up`, `media-down`, `media-between`, `media-only`, `container-up`, `container-down`, `establish`, `mode`, `state`, `typography`: a component named `mode`, or `media` with a part `up`; refused in every build. The module's functions (`token`, `value`, `alpha`, `mix`, `keyframe`) are free: Sass keeps functions and mixins apart |
| a component or part whose styled-components export would be one of the module's | the exports are `<Name>` (root) or `<Name><Part>` and `<name>Styles`, written in that case, so a name is refused only when one of those spellings is an export of the module: `GlobalStyle` (`global-style`), `globalStyles` (`global`), `LAYERS`, `Theme` (`theme`) and `Vars` (`vars`). The module's other names (`scope`, `media`, `mixins`, ...) start with a lower-case letter and are never a component's export; refused in every build |
| a mode | `brand` (the generated brand mode) and `group` (its attribute, `data-<prefix>-group`, marks an element for the `group-` [utility prefixes](utility-classes.md#what-a-mode-or-group-prefix-matches)); refused in every build |
| a state of your own | a name that prints as `group-`, `max-`, `only-`, `data-`, `aria-` or `not-` followed by more (`groupOpen`, `dataOpen`, `notBusy`), which would read as a utility prefix |
| a mixin or a group of mixins | `css`, `apply`, `use`, `when`, `vars`, `pseudo`, `states`, `at` |
| a component | `g` (a global element's mode variable uses it) |

`name.reserved` lists every word the place keeps and says what to write instead (`colors.text`, `layout.spacing.md`).

<!-- level: start personas=1 -->
## The forms of a value

A value is one of these. The same value is a different string in a JSON theme (next section).

| Form | You write | It prints |
| --- | --- | --- |
| a literal | `"#166534"`, `16`, `"0.5rem"` | the value; a number gets its unit |
| a reference | `ref("colors.brand")` | `var(--acme-color-brand)` |
| a function over a reference | `alpha("colors.brand", 0.1)` | a value the build works out ([Functions](../reference/functions.md)) |
| text with references | ``tokens`calc(-1 * ${ref("layout.spacing.sm")})` `` | `calc(-1 * var(--acme-spacing-sm))` |
| another system's variable | `{ var: "--os-accent", fallback: "#00f" }` | `var(--os-accent, #00f)` |
| a variable the parent theme prints | `{ external: "colors.brand" }` | `var(--host-color-brand)` ([Child themes](child-themes.md#read-another-systems-variables)) |
| text printed as written | `{ literal: "1px solid" }` | `1px solid` |
| light and dark | `["#fff", "#111"]` | one value per mode ([Modes](modes.md)) |
| a component's own variable | `local("gap")` | `var(--acme-card-gap)` ([Components](components.md#share-a-variable-between-the-parts-of-a-component)) |

A literal prints as written, so it cannot hold a token. A string with `var(` in it is an error, `ref.literal-var`, because it would not follow the theme: write the variable as `{ var: "--name" }` inside a `tokens` text, or `ref()` for a token of this theme.

<!-- level: team personas=3,4 -->
## A theme in JSON

A theme may be `theme.json`. It holds the same keys with four differences:

| In TypeScript | In JSON |
| --- | --- |
| `format` may be left out | `"format": 2` is required |
| `ref("colors.brand")` | the string `"{colors.brand}"`; the same string in TypeScript is an error (`ref.alias-in-ts`) |
| `alpha(…)`, ``tokens`…` ``, `local(…)`, the condition helpers | their data: `{ "ref": "colors.brand", "modifiers": [{ "alpha": 0.1 }] }`, `{ "join": [ … ] }`, `{ "local": "gap" }`, `{ "state": "hover" }` |
| `extends: parent` (an import) | `"extends": "./parent.json"`, a path or a package ([Child themes](child-themes.md#name-the-parent-by-path-or-package)) |

```json theme
{
  "format": 2,
  "colors": {
    "brand": "#166534",
    "wash": { "ref": "colors.brand", "modifiers": [{ "alpha": 0.1 }] }
  },
  "components": {
    "card": {
      "css": {
        "color": "{colors.brand}",
        "border": { "join": ["1px solid ", { "ref": "colors.brand" }] }
      }
    }
  }
}
```

```css output
.acme-card {
  color: var(--acme-color-brand);
  border: 1px solid var(--acme-color-brand);
}
```

Without `format` the build stops with `shape.missing-key` and `--fix` adds it. The site shows every example in TS, JS and JSON tabs, and [Functions](../reference/functions.md) gives each function's JSON form. A JSON theme is checked as you type through its `$schema` (see [Settings](#settings)).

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
| `$schema` | in a JSON theme, the path of the schema your editor checks the theme against, `"$schema": "./node_modules/@refractkit/core/schema/theme.schema.json"`, completing keys and flagging a wrong one before the build does. |
| `$description`, `$extensions` | notes on the theme, kept in the build's files (below); neither changes the CSS |

### Add a note to a token

`$description` goes on the theme, a domain, a token written as an object, a child, a brand, a component, a part of a component, a mixin and a container. On a token it is the editor's hover text in `css-data.json` and is kept in the manifest and the raw theme. `$extensions` holds a tool's own data under a key with a dot (`"com.figma": { … }`) and is kept the same way. Which file keeps a note depends on where it sits:

| On | Kept in |
| --- | --- |
| a token | `css-data.json`, `manifest.json`, `raw.js`, the DTCG file |
| a component or a part | `manifest.json`, `raw.js` |
| a domain | `raw.js`, the DTCG file |
| the theme, a mixin, a child, a brand, a container | `raw.js` only |

`raw.js` is written when the config's [`raw`](../reference/config.md) option is on (it is on for a package or a linked build).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { base: "#166534", $description: "the brand colour", $extensions: { "com.figma": { id: 1 } } } },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4479 0.1083 151.3277);
}
```

The note is not in `theme.css`. It is in `css-data.json`, as the hover text of `--acme-color-brand`:

```json
{ "name": "--acme-color-brand", "description": { "kind": "markdown", "value": "the brand colour\n\n`colors.brand`\n\ndefault: `oklch(0.4479 0.1083 151.3277)`" } }
```

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A key that is not a key

```ts theme fails
export default {
  color: { brand: "#3b5bdb" },
};
```

```txt
theme.ts: error[shape.unknown-key] color: unknown key in the top level; did you mean "colors"?
```

### A path with a typo

```ts theme fails
import { ref } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb" },
  components: { button: { css: { color: ref("colors.brnad") } } },
};
```

```txt
theme.ts: error[ref.unknown-token] components.button.css.color.ref: unknown token "colors.brnad"; did you mean "colors.brand"?
```

### A name that prints twice

```ts theme fails
export default {
  colors: { brandHover: "#111111", brand: { base: "#222222", hover: "#333333" } },
};
```

```txt
theme.ts: error[name.clash] colors.brand.hover: colors.brandHover (--acme-color-brand-hover) and colors.brand.hover (--acme-color-brand-hover) print the same name; rename one of them: CSS names are kebab-case, so `brandDark` prints as `brand-dark`
```

### A `var()` in a string

```ts theme fails
import { ref } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb" },
  components: { card: { css: { border: "1px solid var(--other)", color: ref("colors.brand") } } },
};
```

```txt
theme.ts: error[ref.literal-var] components.card.css.border: "1px solid var(--other)" is a literal with var(: a literal prints as written, so it would not follow the theme; write the variable as { var: "--name" } inside a join of the text and the parts; a theme token is ref("colors.brand"), a parent theme's is { external: "colors.brand" }
```

## Next steps

- [Getting started](../start/getting-started.md): Set the app up and style a button in three steps.
- [Colors](colors.md): The first design key: one seed colour for a palette, and light and dark values.
- [Child themes](child-themes.md): Extend a theme by name or path, in TypeScript or JSON.
- [Build config](build-config.md): How the theme is printed: the prefix, the output folder, which outputs.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=variables` lists every variable the build printed, with the token it comes from.
- [Glossary](../start/glossary.md): Prefix, token, ladder and the other words this page uses.
- [Who is Refract for?](../start/who-is-it-for.md): Which pages and sections fit you.
- [Messages](../reference/messages.md): Every code a build prints, with when it appears and the fix.
