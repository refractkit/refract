---
"@refractkit/migrate": patch
---

`refract migrate` writes a 0.1 `scss` target as a live instance, names `sass` when the project has no compiler, and reports each 0.1 Sass usage with the line that replaces it: the `@use` lines, `df.$color-brand` (without the prefix), `df.value()` where Sass calculates, the mixin for an `@extend`, the media mixin for a query at a theme breakpoint, and a partial that keeps the old `$dt-…` names for a while.
