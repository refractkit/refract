# SCSS: Reference
<!-- template: reference -->

Every variable, map, function and mixin of the SCSS module, the files it writes and the options of the adapter.

The examples use one theme, for an app named `acme-web`: a mode [bound](../../reference/values.md#values-modes-bind) to the OS setting, a [state](../../reference/values.md#values-states-as) and a [brand island](../../reference/values.md#values-brands-route) among its keys. [Add it to your app](start.md) is the place to start if you have not loaded the theme yet.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } } },
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  containers: { $sizes: { sm: 280, md: 440 }, card: {} },
  colors: {
    brand: { ladder: "#3b5bdb" },
    text: { base: "#1f2937", modes: { theme: { dark: "#f3f4f6" } } },
    surface: { base: "#ffffff", modes: { theme: { dark: "#111827" } } },
  },
  typography: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 16,
    fontFaces: { Inter: { src: "/fonts/inter-var.woff2", weight: "100 900" } },
    mixins: { heading: { css: { fontWeight: 700, lineHeight: 1.2 } } },
  },
  layout: { spacing: { sm: 8, md: 16 } },
  animation: { duration: { fast: 150 }, keyframes: { spin: { to: { transform: "rotate(360deg)" } } } },
  components: {
    button: {
      axes: {
        kind: {
          solid: { css: { background: ref("colors.brand.600"), color: ref("colors.surface") } },
          soft: { css: { background: ref("colors.brand.100"), color: ref("colors.brand.800") } },
        },
      },
      parts: {
        root: { apply: "py-sm px-md border-none", states: { hover: { css: { textDecoration: "underline" } } } },
        icon: {
          css: { display: "inline-block", width: "1em" },
          when: [{ if: { within: { part: "root", state: "hover" } }, css: { transform: "translateX(2px)" } }],
        },
      },
    },
  },
  brands: { promo: { route: "island", colors: { brand: { ladder: "#c2255c" } } } },
} satisfies RawThemeInput;
```

```scss
@use "refract/scss/api" as acme;

.hero {
  color: acme.$color-text;
  @include acme.media-up(md) { padding: acme.$spacing-md; }
}
```

## Find it by task

| Task | Use | Entry |
| --- | --- | --- |
| Load the theme | `scss/theme` | [Files](#files) |
| Read a token | `acme.$color-brand-600` | [Variables](#variables) |
| Build a token name in a loop | `token()`, `$tokens` | [Functions](#functions), [Maps](#maps) |
| Do maths on a value while compiling | `value()`, `$tokens-static` | [Functions](#functions), [Maps](#maps) |
| A lighter or mixed colour at run time | `alpha()`, `mix()` | [Functions](#functions) |
| A rule from a width up | `media-up()` | [Media and containers](#media-and-containers) |
| A rule by the size of a container | `container-up()` | [Media and containers](#media-and-containers) |
| A rule in dark mode, or on hover | `mode()`, `state()` | [Modes and states](#modes-and-states) |
| A component on your own selector | `button`, `button-icon` | [Part mixins](#part-mixins) |
| A text style on your own selector | `typography()` | [Typography](#typography) |
| A brand for one part of a page | `scss/scopes/<name>` | [Brand islands](#brand-islands) |
| Load the fonts | `scss/fonts` | [Fonts](#fonts) |
| Load only some components | `files: "components"` | [A file per component](#a-file-per-component) |

## Members

The API loads one namespace, here `acme`. Variables, functions and mixins have no prefix of their own.

| Member | Kind | What it gives |
| --- | --- | --- |
| `$color-brand-600`, `$spacing-md`, ... | variable | the token as `var(--acme-…)` |
| `$tokens`, `$tokens-static`, `$scopes-static` | map | the tokens by path |
| `$breakpoints`, `$queries`, `$containers`, `$modes`, `$states`, `$keyframes`, `$typography` | map | the theme's names, to loop over |
| `token($name)` | function | the variable of a token |
| `value($name, $scope: null)` | function | the literal value of a token |
| `alpha($color, $a)`, `mix($a, $b, $pct: 50%)` | function | a colour computed by the browser |
| `keyframe($name)` | function | the printed name of an animation's keyframes |
| `media-up($bp)`, `media-down($bp)`, `media-only($bp)`, `media-between($from, $to)` | mixin | a media query |
| `container-up($name, $size)`, `container-down($name, $size)`, `establish($name)` | mixin | a container query, and the container |
| `mode($mode, $value)`, `state($name)` | mixin | a mode or a state condition |
| `<component>`, `<component>-<part>` | mixin | a part's rules on your selector |
| `typography($name, $unlayered: false)` | mixin | a text preset |

A wrong name stops the compile and lists the names there are.

`@use "refract/scss/api" as *;` drops the namespace. Then `alpha` and `mix` hide Sass's own functions of the same names.

## Files

| Path under `refract/scss/` | What it holds | Load it |
| --- | --- | --- |
| `_theme.scss` | the CSS of the theme | once, in the root stylesheet |
| `_api.scss` | variables, maps, functions, mixins; prints nothing | wherever you need them |
| `_layers.scss` | the order of the cascade layers, alone | first in a sheet that loads before the theme |
| `_fonts.scss` | the `@font-face` rules; written when the theme has font faces | beside the theme |
| `scopes/_<name>.scss` | one brand island | on the pages that use it |
| `components/_<name>.scss` | one component's rules | yourself only with `files: "components"` |

Every other file in `scss/` is loaded by these; do not load it yourself. The `scss/theme` sheet compiles to the CSS that the [CSS adapter](../css/start.md) prints, in the same layers, with the same class names.

## Variables

One variable per token, named like the CSS variable without the prefix: `--acme-color-brand-600` is `acme.$color-brand-600`. It holds `var(--…)`, so it follows modes, brands and [`retheme`](../css/helpers.md#change-a-seed-at-run-time-retheme). Use these first.

```scss
@use "refract/scss/api" as acme;

.note { color: acme.$color-text; padding: acme.$spacing-sm; }
```

```css compiled
.note {
  color: var(--acme-color-text);
  padding: var(--acme-spacing-sm);
}
```

## Maps

`$tokens` is the variables as a nested map, by the path in the theme. Keys are quoted strings, and a token that is also a group keeps its own value under `"base"`.

```scss
@use "sass:map";
@use "refract/scss/api" as acme;

@each $step, $color in map.get(acme.$tokens, "colors", "brand") {
  .swatch-#{$step} { background: $color; }
}
```

`$tokens-static` has the same shape with literal values at the default modes (`#3b5bdb`, `8px`), for Sass's colour and number functions. It does not follow modes, brands or `retheme`. `$scopes-static` holds only what each brand island changes: `map.get(acme.$scopes-static, "promo", "colors", "brand", "600")` is `#c2255c`. A value the build can't know, such as `currentColor`, is left out ([`scss.unknown-value`](../../reference/messages.md#scss.unknown-value)).

The other maps hold the theme's names, so a loop or a mixin of yours can use them:

| Map | Key to value |
| --- | --- |
| `$breakpoints` | name to width (`"md": 768px`) |
| `$queries` | `"up"`, `"down"`, `"only"` to name to media query |
| `$containers` | name to `name`, `anchor` (the class the theme puts the container on, `acme-cq-card`), `type`, `sizes` |
| `$modes` | mode to `attribute`, `default`, `values`, `selectors` (one per value), `unset`, and `media` for a bound value |
| `$states` | state to a list of `selector` and `media` entries |
| `$keyframes` | name to printed name |
| `$typography` | preset to its declarations |

```scss
@use "sass:map";
@use "refract/scss/api" as acme;

@each $name, $width in acme.$breakpoints {
  .upto-#{$name} { max-width: $width; }
}
```

```css compiled
.upto-sm {
  max-width: 640px;
}
.upto-md {
  max-width: 768px;
}
.upto-lg {
  max-width: 1024px;
}
```

## Functions

`token($name)` gives the variable, for a name built while compiling. It takes the path (`"colors.brand.600"`) or the variable's name (`"color-brand-600"`). A group with a value of its own gives that value.

`value($name, $scope: null)` gives the literal value at the default modes, for maths while compiling. `$scope` reads a brand island's value. Use it only where a variable can't do.

`alpha($color, $a)` replaces the colour's alpha; `$a` is a number or a percentage. `mix($a, $b, $pct: 50%)` mixes `$pct` of `$a` into `$b`; `$pct` is a percentage. Both are worked out by the browser, so they follow modes. `alpha` needs Chrome 131, Safari 18, Firefox 133; `mix` needs Chrome 111, Safari 16.2, Firefox 113.

`keyframe($name)` gives the printed name of the theme's `@keyframes`.

```scss
@use "refract/scss/api" as acme;

.demo {
  color: acme.token("colors.brand.600");
  border-color: acme.token("color-brand");
  margin: acme.value("layout.spacing.md") * 2;
  fill: acme.value("colors.brand.600", promo);
  background: acme.alpha(acme.$color-brand, 0.2);
  outline-color: acme.mix(acme.$color-brand, acme.$color-surface, 30%);
  animation: acme.keyframe(spin) acme.$duration-fast;
}
```

```css compiled
.demo {
  color: var(--acme-color-brand-600);
  border-color: var(--acme-color-brand);
  margin: 32px;
  fill: #c2255c;
  background: oklch(from var(--acme-color-brand) l c h / 0.2);
  outline-color: color-mix(in oklch, var(--acme-color-brand) 30%, var(--acme-color-surface));
  animation: acme-spin var(--acme-duration-fast);
}
```

```scss fails
@use "refract/scss/api" as acme;

.demo { color: acme.token("colors.brand.650"); }
```

```txt
token(): unknown token "colors.brand.650": "colors.brand" has "base", "50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950".
```

```scss fails
@use "refract/scss/api" as acme;

.demo { color: acme.alpha(acme.$color-brand, 2px); }
```

```txt
alpha(): the alpha 2px is no number or percentage; write 0.2 or 20%.
```

## Media and containers

`media-up($bp)`, `media-down($bp)`, `media-only($bp)` and `media-between($from, $to)` print the queries of the theme's own rules. `media-only` ends at the next breakpoint; the last one has no upper end.

```scss
@use "refract/scss/api" as acme;

.a {
  @include acme.media-up(md) { gap: 1px; }
  @include acme.media-down(md) { gap: 2px; }
  @include acme.media-only(md) { gap: 3px; }
  @include acme.media-between(sm, lg) { gap: 4px; }
}
```

```css compiled
@media (width >= 768px) {
  .a {
    gap: 1px;
  }
}
@media (width < 768px) {
  .a {
    gap: 2px;
  }
}
@media (768px <= width < 1024px) {
  .a {
    gap: 3px;
  }
}
@media (640px <= width < 1024px) {
  .a {
    gap: 4px;
  }
}
```

`establish($name)` makes an element the container; `container-up($name, $size)` and `container-down($name, $size)` query it.

```scss
@use "refract/scss/api" as acme;

.side { @include acme.establish(card); }
.side-title { @include acme.container-up(card, md) { font-size: 2rem; } }
```

```css compiled
.side {
  container: acme-card / inline-size;
}
@container acme-card (width >= 440px) {
  .side-title {
    font-size: 2rem;
  }
}
```

```scss fails
@use "refract/scss/api" as acme;

.a { @include acme.media-between(lg, sm) { gap: 0; } }
```

```txt
media-between(): "lg" (1024px) is not below "sm" (640px); write the lower breakpoint first.
```

## Modes and states

`mode($mode, $value)` applies where the mode has the value: the element or an ancestor sets it, the nearest one winning, up to three switches inside one another. A value bound to a media query also applies in that query where nothing sets the mode. Write the value as it appears in the attribute (`high-contrast`).

`state($name)` applies in a state: `hover` only where the device can hover and, since your rule is outside the theme's layers, not on a disabled element. The names are in [`$states`](#maps), written as printed (`focus-visible`).

```scss
@use "refract/scss/api" as acme;

.a { @include acme.state(focus-visible) { outline-width: 2px; } }
```

```css compiled
.a:where(:focus-visible) {
  outline-width: 2px;
}
```

Include both inside a rule. At the top level of a stylesheet, `mode()` prints a block of its own for your custom properties, and it beats an earlier `:root` rule:

```scss
@use "refract/scss/api" as acme;

@include acme.mode(theme, dark) { --logo-ink: white; }
```

```css compiled
[data-acme-theme=dark] {
  --logo-ink: white;
}
@media (prefers-color-scheme: dark) {
  :root:not(:where([data-acme-theme])) {
    --logo-ink: white;
  }
}
```

A pseudo-element can't take a condition. Include on the element and write the pseudo-element inside:

```scss fails
@use "refract/scss/api" as acme;

.a::before { @include acme.mode(theme, dark) { color: red; } }
```

```txt
mode(): ".a::before" ends in a pseudo-element, and no condition can follow one. Include mode() on the element and write the pseudo-element inside it: &::before { … }
```

## Part mixins

Each component part has a mixin: the root is named after the component (`button`), another part `<component>-<part>` (`button-icon`). It writes the part's rules, states and all, on your selector, in the theme's layers.

```scss
@use "refract/scss/api" as acme;

.save { @include acme.button($kind: soft); }
.link { @include acme.button; }
.arrow { @include acme.button-icon; }
```

An argument for each axis fixes that value; left out, the attribute decides, as on the class. An on/off axis takes `true`, `false` or nothing. The comment above each mixin in `scss/mixins/` says what it takes, which classes of other parts it looks for, and which parts look for its class.

`$unlayered: true` prints the rules outside the layers, so they beat every layered rule, the theme's disabled and forced-colors ones too. Pass it inside a `@layer` of your own: the rules are then in that layer, and beat the theme only if it is declared after the theme's. [Things that surprise](start.md#things-that-surprise) has the rest.

```scss fails
@use "refract/scss/api" as acme;

.a { @include acme.button($kind: ghost); }
```

```txt
button(): unknown value "ghost": "kind" has "solid", "soft".
```

```scss fails
@use "refract/scss/api" as acme;

@include acme.button;
```

```txt
button(): there is no element at the top level; include it inside a rule: .a { @include acme.button; }
```

## Typography

`typography($name)` writes a text preset (a `mixins` entry under `typography`) on your selector, in the parts' base layer, so your declarations and the theme's states win over it. What the preset has under a state, a mode or a width is not included. `$unlayered: true` works as on a part mixin.

```scss
@use "refract/scss/api" as acme;

.title { @include acme.typography(heading); }
```

```css compiled
@layer refract.base.parts {
  .title {
    font-weight: 700;
    line-height: 1.2;
  }
}
```

## Brand islands

A brand with `route: "island"` is a file of its own ([Brands](../../theme/brands.md#print-a-brand-in-its-own-file)). Load it after the theme, on the pages that use it; its name is in kebab case:

```scss
@use "refract/scss/theme";
@use "refract/scss/scopes/promo" as *;
```

```html
<div data-acme-brand="promo"><button class="acme-button">Buy</button></div>
```

`as *` keeps Sass from taking a namespace from the file name, which would clash with a stylesheet or component of the same name.

A brand that is not an island is part of the theme and needs no extra line.

## Fonts

A theme with `fontFaces` writes `scss/_fonts.scss`, the Sass counterpart of the CSS adapter's `fonts.css`. Load it beside the theme:

```scss
@use "refract/scss/theme";
@use "refract/scss/fonts";
```

Add the line yourself, or run `init` again after the theme has font faces: it adds it after the theme's line. A font address that starts at the root has `fontsBase` in front of it ([Typography](../../theme/typography.md#fonts-you-host)).

## A file per component

Each component's rules are in a file of their own, `scss/components/_<name>.scss`, which the theme entry loads. With `files: "components"` the theme entry leaves them out:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "scss", files: "components" }],
} satisfies RefractConfig;
```

[`files`](../../reference/values.md#values-adapters-files) takes `"components"`. Load the ones the app uses, after the theme:

```scss
@use "refract/scss/theme";
@use "refract/scss/components/button" as *;
```

`as *` is there for the same reason as on an island. `scss/_theme.scss` lists the line of every file it does not load.

## Options

The adapter is the package `@refractkit/scss`. Write it as an object to set an option ([the values `use` takes](../../reference/values.md#values-adapters-use)); the keys every adapter takes are in the [config reference](../../reference/config.md#keys-of-every-adapter). `compressed` and the other output styles are Sass's own settings, so `minify` changes nothing.

<!-- config-docs: adapter:scss -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `files` | `"components"` | not set | `components`: the theme entry leaves the components out; load each one's file yourself. |
| `values` | `"baked"`, `{ baked: { <mode>: string } }` | not set | `baked`: print literal values resolved at the defaults, or { baked: { &lt;mode&gt;: &lt;value&gt; } } for one combination. **Not built yet:** `"baked"` and its object form (arrives in a later 0.2 release); the instance prints nothing (`adapter.not-yet`). |
| `sourceMap` | `boolean` | `false` | Write a source map back to the raw theme's paths. **Not built yet:** the option (arrives in a later 0.2 release); skipped with a warning, an error with `--strict`. |
| `forcedColors` | `boolean` | `false` | Print the forced-colors fix derived from each part's rules. |
| `readable` | `boolean` | `false` (on in `refract dev`, `refract build --watch` and the dev server of the Vite and Next plugins, for a css, scss or styled-components instance that does not set it) | Print a comment with the resolved value after each expression (a toggle, a calc, a live step). Never printed with minify. |
| `derivations` | `boolean` | `true` | css, scss: print derivations.js (the theme's derivation data and functions, for retheme) from the first instance of the two. Default: true; false turns it off. |
<!-- /config-docs -->

- `forcedColors: true` adds the forced-colors rules to the theme and to the part mixins.
- `readable: true` adds comments that show what an expression resolves to in the theme's partials, not in your includes.
- `derivations` writes `derivations.js` for `retheme` ([Helpers](../css/helpers.md#change-a-seed-at-run-time-retheme)); with `css` listed first, the CSS adapter writes it.

Every token prints: the trim of unread variables is the CSS adapter's ([`tokens`](../../reference/values.md#values-adapters-tokens)).

## When Sass would change a value

Sass reads some CSS values as its own: it divides, rounds or drops them. The theme writes such a value inside `#{"…"}` so the compiled CSS is exactly what the theme says:

```txt
margin: #{"10px/2"};
transition: #{"opacity 0.20s"};
```

Load the theme and you see none of this in the output. The literal maps (`$tokens-static`) use the same form for text such as a font stack.

## Sass versions

Dart Sass 1.50.0 or later (`sass` or `sass-embedded`). An older one stops at the first file:

```txt
Refract's SCSS needs Dart Sass 1.50.0 or later, and this one is older. Update the one your project uses: npm i -D sass@latest, or npm i -D sass-embedded@latest
```

Before Sass 1.92, a declaration of yours after an include moves above the included rules (1.77 to 1.91 also warn, `mixed-decls`). It only matters with `$unlayered: true`; wrap the declaration in `& { … }`.

Load with `@use`; `@import` works on Sass 1 with Sass's deprecation warning and is gone in Sass 3.

## Limits

- **An attribute value the mode doesn't have turns the OS setting off.** `data-acme-theme="system"` counts as "the mode is set", so the dark query no longer applies. To follow the OS, leave the attribute off.
- **`@extend` can't stand inside `mode()`.** A value bound to a media query prints the content twice, once inside the query, and Sass stops with `You may not @extend selectors across media queries.` Write the declarations out, or use a mixin of your own.
- **Sass reads some words as numbers.** An axis value such as `"010"` or `"1e3"` must be quoted: `$pad: "010"`. Unquoted, `010` is the number 10, and the mixin stops and lists the values there are.
- **Two names that Sass reads alike stop the build.** Sass treats `_` and `-` as the same, so components named `tag_new` and `tag-new` would be one mixin. The build prints [`name.clash`](../../reference/messages.md#name.clash); rename one.
- **Loading the API takes compile time on a very large theme.** It grows with the number of tokens and parts, in every stylesheet that loads it. A stylesheet that only needs a variable can write `var(--acme-color-brand)` and load nothing.

## Messages

The build's own messages, each with what to do, are in [Messages](../../reference/messages.md#scss-the-scss-adapter): [`scss.no-form`](../../reference/messages.md#scss.no-form), [`scss.brand-selector`](../../reference/messages.md#scss.brand-selector), [`scss.fonts-base-doubled`](../../reference/messages.md#scss.fonts-base-doubled) and [`scss.unknown-value`](../../reference/messages.md#scss.unknown-value).

## Next steps

- [Add it to your app](start.md): Load the theme and style a first component.
- [Components](../../theme/components.md): Declare parts and axes; the mixins follow them.
- [Config](../../reference/config.md): Every key of `refract.config.ts`.
