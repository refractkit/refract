---
"@refractkit/core": patch
"@refractkit/css": patch
---

`retheme` gives every token the value a child theme with the same seeds gives in these forms too, where it left an old value or gave another one:

- A brand points a colour with a dark value at another colour (`ink: ref("colors.night")` in the brand): a call for the page left the dark value old inside the brand.
- A token with a value for a mode, whose value at a breakpoint is a reference (`at: { md: ref("colors.ink") }`): its mode values stayed old from the breakpoint up.
- A ladder with an `anchor` of its own moved to a grey: the shades around it were those of a full colour. A ladder over another colour that has a value for the mode's default value took its anchor from the wrong one of the two.
- A ladder whose mode value refers to a seed that changes in a second mode, and a ladder whose mode value has settings of its own (`ladder: { anchor: 300 }`).
- A ladder that has a colour in a brand and a reference in the theme, or the other way round, in a call for the brand.
- A part that fixes a mode with `sets` kept the old value.
- A scale over a product or a sum of tokens in one mode, and a scale whose value at a breakpoint is the one a mode has.
- A colour or a shadow made from another colour only from a breakpoint up, or only in some modes.

Build the theme again to get the new `derivations.js`. The arguments and the result of `retheme` are the same. For some themes with modes, brands or breakpoints the `data` in it is larger.
