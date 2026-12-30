---
"@refractkit/core": patch
"@refractkit/css": patch
---

- `retheme` gives every token the value a child theme with the same seeds gives, in every mode. These were wrong before:
  - a colour made another way in a mode (another function, another opacity or source, a function in one mode and a plain colour or a reference in the other) got the default mode's way in that mode, or kept the old colour there;
  - a colour worked out inside a shadow or a gradient (`alpha("colors.ink", 0.1)`) got the default mode's opacity and source in the other modes;
  - a ladder's steps ignored the pins and the `anchor` a mode writes, and a ladder over a reference kept its old anchor step;
  - a scale that isn't `live` printed the default mode's steps in a mode with another ratio, other factors, another base or another precision; a `live` one did where the mode's base differs;
  - the steps of a time or opacity scale were not rounded as the build rounds them, and a scale that grows from a reference (`base: ref("layout.sizes")`) threw a `TypeError`;
  - a length written with a unit of its own (`"20rem"`, `"100%"`) took a plain number in that unit; it is a number of px, as in the theme.
- In a theme with brands, a call for the whole page also moves the mode values a brand leaves to the theme.
- `ThemeModel.derivations` says how a value is made in each mode: a resolved colour's cell has `own` when it is made another way there, a colour inside a structured value has an entry of its own (`effects.shadow.md#0`), and a scale's cell holds the base, ratio, curve, steps and precision the mode changes, beside `at`.
- A scale whose pins are all taken away (`at: { lg: null }` over `at: { lg: 20 }`) has no `at` in `ThemeModel.derivations`, as a scale written without pins; it had an empty one.
