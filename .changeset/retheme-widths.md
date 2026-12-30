---
"@refractkit/core": patch
"@refractkit/css": patch
---

- `retheme` dropped the value a token has per breakpoint. With `fontSize: { base: 16, at: { md: 18 } }`, `retheme({ typography: { fontSize: { base: 20 } } })` printed 20 for every width, and the steps of the scale with it, because its layer wins over the theme's own `@media` rules. Now the `css` has an `@media` block per breakpoint, and every token has the value a child theme with the same seeds gives, at every width, in every mode and brand, with `selector` and with `retheme.apply`. No call changes: build the theme again.
- A new value for one breakpoint (`at` in the seeds) is refused with a message that says what to do: the `at` values stay as built, and a child theme moves them.
- `vars` leaves out a `live` seed that has a value per breakpoint: set inline, it would hold at every width.
- `derivations.js` holds what each breakpoint changes in `data.widths`, and `ThemeModel.derivations` the theme at each breakpoint in `widths` (a token whose own value there holds is marked `kept`). A theme with no value per breakpoint prints the file it printed before.
