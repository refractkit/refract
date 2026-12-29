# @refractkit/dtcg

## 0.2.1

### Patch Changes

- 3caa827: - A `live` scale step is written as a dimension in the slot's unit (px, or rem in a rem slot) instead of being left out as an invalid dimension.
  - A plain export says (`dtcg.field-dropped`) when a transition's `property` is not in the file.
  - A `partial` export says (`dtcg.partial-alias`) when it keeps an alias to a token the files do not hold.
- cc1caa9: The types you see on hover no longer carry the project's internal plan ids, and a colour written `currentColor` is left out with its `dtcg.left-out` note and no `adapter.unknowable` warning.

## 0.2.0

The DTCG adapter: prints a theme as DTCG 2025.10 files (`resolver.json` and token files) (experimental through 0.2.x). First release.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
