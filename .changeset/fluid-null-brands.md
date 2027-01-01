---
"@refractkit/core": patch
---

`fluid: null` in a child theme stops the growth in the parent's brands too.

- A child theme that wrote `fluid: null` on a scale left a brand of its parent growing, or failed with `build.generator-invalid` when that brand took its range from the theme. Now the brand stops too, as the parent's mode entries already did. To keep one brand growing, write its `fluid` in the child's brand, with its `from` and `to`; a child of that child does the same.
- `fluid: null` in a child's brand no longer warns (`merge.null-missing`) when the parent's brand of that name has a `fluid`.
