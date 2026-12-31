# @refractkit/migrate

## 0.2.4

### Patch Changes

- 9c526cd: A project on 0.1's styled-components: the report gives the 0.2 line for each usage (theme reads, recipes, media, scheme, lighten, darken and alpha, GlobalStyle, ThemeProvider), at each place with `--scan`, also where the names are read through a file of the app that re-exports them; a read with no line is listed. It says what to mount, which `styled-components` range to raise, which of 0.1's files to delete and which file names are written.

## 0.2.3

### Patch Changes

- 48af722: `refract migrate` writes a 0.1 `scss` target as a live instance, names `sass` when the project has no compiler, and reports each 0.1 Sass usage with the line that replaces it: the `@use` lines, `df.$color-brand` (without the prefix), `df.value()` where Sass calculates, the mixin for an `@extend`, the media mixin for a query at a theme breakpoint, and a partial that keeps the old `$dt-…` names for a while.

## 0.2.2

### Patch Changes

- 871b410: - 0.1's `blur` and `backdrop-blur` utility classes are written under the `filters` family, which the utilities now have; they were listed as dropped.
- 47b72c2: - `migrate` writes utility classes the build prints: 0.1's recipe classes become `utilities.mixins`, clashing names are settled, classes with no 0.2 form are listed with the reason, and the run says to change your markup.
  - A theme with a fixed container and no `breakpoints` keeps 0.1's widths: they are written into the new theme.
  - `effects.transitions` written under `base` and `variants` becomes `animation.transitions`.

## 0.2.1

### Patch Changes

- cc1caa9: The types you see on hover no longer carry the project's internal plan ids (ADR, question and step numbers).

## 0.2.0

`refract migrate`: converts a 0.1 raw theme or build config to a 0.2 one and writes a report of what to do by hand (experimental through 0.2.x). First release.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
