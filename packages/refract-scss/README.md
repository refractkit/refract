# @refractkit/scss

The SCSS adapter for [refract](https://www.npmjs.com/package/@refractkit/core). It prints a Sass module with two entries:

- `scss/_theme.scss` emits the theme; load it once, from the app's root stylesheet: `@use "refract/scss/theme";`.
- `scss/_api.scss` emits nothing; every other stylesheet loads it for the variables, functions and mixins: `@use "refract/scss/api" as df;` (`df` is your theme's prefix).

**Not released yet.** For now `_theme.scss` holds only a check of your Sass version, and `_api.scss` gives the token variables (`df.$color-brand-600`) and the maps `df.$tokens` (the same, to loop over), `df.$tokens-static` (the default values, for Sass's colour and number functions; they don't follow modes) and `df.$scopes-static` (what an island or a brand changes of them). The Sass module needs Dart Sass 1.50.0 or later (`sass` or `sass-embedded`).

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
