---
"@refractkit/core": patch
---

A misspelled CSS property fails the build.

**A theme with a typo in a CSS property name that built before now stops with an error.** `css: { colr: "red" }` used to pass every check and print `colr: red`, which a browser drops without a word. Now: `"colr" is not a CSS property; did you mean "color"?` (`name.misspelled-property`). The check covers every place a theme names a property: `css` in components, parts, states, conditions, pseudo-elements, mixins and global elements, keyframe steps, and the `property` of a transition.

A name that is close to no known property prints as before, with a warning (`name.unknown-property`). Vendor-prefixed names always pass. For a new property Refract does not know yet, list it in the config: `cssProperties: ["ruleColor"]`. A listed name gets no error and no warning.
