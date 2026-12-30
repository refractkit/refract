---
"@refractkit/core": patch
"@refractkit/css": patch
---

- `retheme(seeds, { brand: "ocean" })` and `retheme.apply(target, seeds, { brand: "ocean" })` move the seeds of one brand of the theme at run time: on an element with that brand, and below it, every token reads what a build gives with the same seeds written in the brand, in every mode. The brand's own seeds count, other brands and the page keep their values, and `brand` works with `selector`. On one target a sheet for a brand and one without stand side by side. A name the theme does not have, a theme with no brands and a brand with its own file (an island) are errors that say what to do. `derivations.d.ts` types the names as `Brand`. The derivation data of a theme with brands holds what each brand changes (`data.brands`); a theme with no brands does not carry it.
- `retheme` recomputes a colour that follows from a seed with values in two modes (a table inside a table): the shades and steps kept their old value, or the call failed with "cannot read the colour".
