# @refractkit/scss

## 0.2.1

### Patch Changes

- f6ce2d2: `readable`: a value that holds `*/` (a `content` or a font name) no longer ends its comment early, which broke the rules after it.

## 0.2.0

The SCSS adapter for 0.2. First release.

- Two entries: `@use "refract/scss/theme"` prints the theme, once; `@use "refract/scss/api" as acme` prints nothing and gives the variables, maps, functions and mixins.
- The compiled CSS has the CSS adapter's classes, attributes, layers and rules.
- A variable for every token (`acme.$color-brand`), and `token()`, `value()`, `alpha()` and `mix()`; a wrong name stops the build and lists the right ones.
- A mixin for every component part, with its axes as arguments: `@include acme.button($kind: soft)`. `$unlayered: true` keeps the rules out of the theme's layers.
- `media-up`, `media-down`, `media-only`, `media-between`, `container-*`, `mode()` and `state()` on the theme's own names, and `typography()`.
- Dart Sass 1.50.0 or later, `sass` or `sass-embedded`; an older one stops with a message that says so.
- `refract init --adapter scss` in `@refractkit/core` sets an app up, and `refract migrate` gives the 0.2 line for each use of 0.1's SCSS.
