---
"@refractkit/core": patch
---

A misspelled CSS property fails the build.

**A theme with a typo in a CSS property name that built before now stops with an error.** `css: { colr: "red" }` used to pass every check and print `colr: red`, which a browser drops without a word. Now: `"colr" is not a CSS property; did you mean "color"?` (`name.misspelled-property`). The check covers every key of a `css` block, in components, parts, states, conditions, pseudo-elements, mixins and global elements, keyframe steps, and the `property` of a transition. A name inside a value (`transitionProperty: "colr"`) is not checked, and neither is an at-rule in `globals.elements` (`@page`, `@font-face`), which has names of its own.

A name that is close to no known property prints as before, with a warning (`name.unknown-property`). Vendor-prefixed names always pass, written as `WebkitLineClamp`. For a new property Refract does not know yet, list it in the config: `cssProperties: ["itemFlow"]`. A listed name gets no error and no warning; `messages` cannot lower the error. A theme that extends another lists the new names of both.

A transition whose `property` is `unset`, `inherit`, `initial`, `revert` or `revertLayer` now gets a warning: browsers drop such a transition.
