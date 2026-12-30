---
"@refractkit/core": patch
"@refractkit/css": patch
---

`retheme` now gives every token the value a child theme with the same seeds gives:

- With modes, breakpoints or brands together, some colours, ladders, scales and shadows kept their old value or took a wrong one: a dark value a brand writes as a reference, a ladder over another colour or moved to a grey, a brand's `at` value for a length that is a reference.
- Parts that fix a mode with `sets` show the new values, and a mode attribute on the same element still wins, also inside a brand.

Build the theme again to get the new `derivations.js`. You call `retheme` as before; for some themes the `data` in that file is larger.
