# @refractkit/scss

The SCSS adapter for [refract](https://www.npmjs.com/package/@refractkit/core). It prints a Sass module with two entries:

- `scss/_theme.scss` emits the theme; load it once, from the app's root stylesheet: `@use "refract/scss/theme";`.
- `scss/_api.scss` emits nothing; every other stylesheet loads it for the variables, functions and mixins: `@use "refract/scss/api" as df;` (`df` is your theme's prefix).

**Not released yet.** `_theme.scss` compiles to the CSS of `@refractkit/css` with a file per component, rule for rule, from partials under `scss/` (`_reset`, `_root`, `components/_<name>` and so on; a component's partial can be loaded on its own). A theme with font faces also gets `scss/_fonts.scss`: add `@use "refract/scss/fonts";` beside the theme. `_api.scss` gives the token variables (`df.$color-brand-600`) and the maps `df.$tokens` (the same, to loop over), `df.$tokens-static` (the default values, for Sass's colour and number functions; they don't follow modes) and `df.$scopes-static` (what an island or a brand changes of them); there are no mixins yet, and brand islands get no file.

The options are the CSS adapter's `forcedColors` and `derivations`; how the compiled CSS is written (`compressed` and so on) is Sass's own setting, so `minify` changes nothing. The Sass module needs Dart Sass 1.50.0 or later (`sass` or `sass-embedded`).

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
