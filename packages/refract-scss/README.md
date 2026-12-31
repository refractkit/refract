# @refractkit/scss

The SCSS adapter for [refract](https://www.npmjs.com/package/@refractkit/core). It prints a Sass module with two entries:

- `scss/_theme.scss` emits the theme; load it once, from the app's root stylesheet: `@use "refract/scss/theme";`.
- `scss/_api.scss` emits nothing; every other stylesheet loads it for the variables, functions and mixins: `@use "refract/scss/api" as acme;` (`acme` is your theme's prefix).

In the app's folder:

```sh
npx @refractkit/core init --adapter scss
```

Then, in a stylesheet:

```scss
@use "refract/scss/api" as acme;

.save { @include acme.button($kind: soft); } // this kind, with no attribute in the markup
.link { @include acme.button; }              // every kind, by the attribute, as .acme-button does
```

It needs Dart Sass 1.50.0 or later (`sass` or `sass-embedded`).

- [Add it to your app](https://github.com/refractkit/refract/blob/main/docs/adapters/scss/start.md): the two entries, each tool's setting, and what can surprise.
- [Reference](https://github.com/refractkit/refract/blob/main/docs/adapters/scss/reference.md): variables, maps, functions, mixins and options.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
