---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/scss": patch
"@refractkit/styled-components": patch
---

A part now beats a layout structure (a row, column or stack) on the same element, and an instance part beats its component under forced colours, reduced motion and more contrast, whatever order the files or style blocks load in.

A `revert-layer` in a part now falls back to a structure's value on the same element.

If your app lists Refract's layers by hand, add `refract.base.parts.structures` before `refract.base.parts`, and `refract.env.instances` between `refract.env.parts` and `refract.env.utilities`. Until every Refract sheet on a page is rebuilt with this version, or your list has the new names, an instance part's accessibility rule also beats a `forced-colors:` or `reduced-motion:` utility on the same element.
