# @refractkit/scss

The SCSS adapter for [refract](https://www.npmjs.com/package/@refractkit/core). It prints a Sass module with two entries:

- `scss/_theme.scss` emits the theme; load it once, from the app's root stylesheet: `@use "refract/scss/theme";`.
- `scss/_api.scss` emits nothing; every other stylesheet loads it for the variables, functions and mixins: `@use "refract/scss/api" as df;` (`df` is your theme's prefix).

**Not released yet.** Put the project's root on Sass's load paths (`loadPaths: ["."]`), so both lines work from any folder.

`_theme.scss` compiles to the CSS of `@refractkit/css` with a file per component, rule for rule, from partials under `scss/`. A component's partial can be loaded on its own, beside `root`, which holds the token values it reads. A theme with font faces also gets `scss/_fonts.scss`: add `@use "refract/scss/fonts";` beside the theme. Each brand island (`route: "island"`) is a file of its own: add `@use "refract/scss/scopes/<name>" as *;` to the stylesheet of the pages that use it, with the name in kebab case (`promo-banner`). With `files: "components"` so is each component: `@use "refract/scss/components/button" as *;`. `_theme.scss` lists the line of every file it doesn't load.

`_api.scss` gives, under `df.`:

- **the tokens**: a variable for each (`df.$color-brand-600`); the maps `$tokens`, `$tokens-static` (the default values, for Sass's own maths; they don't follow modes) and `$scopes-static` (what an island or a brand changes);
- **the theme's names, to loop over**: `$breakpoints`, `$queries`, `$containers`, `$modes`, `$states`, `$keyframes`, `$typography`;
- **functions**: `token()`, `value()`, `alpha()`, `mix()`, `keyframe()`;
- **conditions**: `media-up()`, `media-down()`, `media-only()`, `media-between()`, `container-up()`, `container-down()`, `establish()`, `mode()`, `state()`;
- **a mixin for each component part**, which writes the part's rules on your own selector:

```scss
@use "refract/scss/api" as df;

.save { @include df.button($kind: soft); } // this kind, with no attribute in the markup
.link { @include df.button; }              // every kind, by the attribute, as .df-button does
```

Three things to know about these mixins:

- **Load the theme first.** Where a page can load your stylesheet before it, start yours with `@use "refract/scss/layers";`, which fixes the order of the layers.
- **Inside a `@layer` of your own**, pass `$unlayered: true`, or the rules' own layers end up nested in yours, in another order.
- **Parts find each other by class.** An icon that changes when its button is hovered looks for `.df-button`: keep the class on the button there. The comment over each mixin says when this matters.

`df.typography(heading)` does the same with a typography preset of the theme.

An unknown name stops the compile and lists the names there are.

The options are the CSS adapter's `files`, `forcedColors`, `readable` and `derivations`; how the compiled CSS is written (`compressed` and so on) is Sass's own setting, so `minify` changes nothing. The Sass module needs Dart Sass 1.50.0 or later (`sass` or `sass-embedded`).

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
