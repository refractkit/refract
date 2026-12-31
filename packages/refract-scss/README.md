# @refractkit/scss

The SCSS adapter for [refract](https://www.npmjs.com/package/@refractkit/core). It prints a Sass module with two entries:

- `scss/_theme.scss` emits the theme; load it once, from the app's root stylesheet: `@use "refract/scss/theme";`.
- `scss/_api.scss` emits nothing; every other stylesheet loads it for the variables, functions and mixins: `@use "refract/scss/api" as df;` (`df` is your theme's prefix).

**Not released yet.** For now the two files hold only a check of your Sass version. The Sass module needs Dart Sass 1.50.0 or later (`sass` or `sass-embedded`).

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
