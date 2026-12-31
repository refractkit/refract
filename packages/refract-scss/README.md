# @refractkit/scss

The SCSS adapter for [refract](https://www.npmjs.com/package/@refractkit/core). It prints a Sass module with two entries:

- `scss/_theme.scss` emits the theme; load it once, from the app's root stylesheet.
- `scss/_api.scss` emits nothing; other stylesheets load it for the members.

**Not released.** The entries hold no tokens, mixins or rules yet, only the version guard. The Sass module needs Dart Sass 1.50.0 or later (`sass` or `sass-embedded`).

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
