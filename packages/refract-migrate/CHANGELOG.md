# @refractkit/migrate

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
