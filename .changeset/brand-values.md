---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/json": patch
---

Inside a brand, every token now has the value a theme that extends yours with the brand's changes has, at every width and in every mode:

- CSS, JSON and `core.values()`: a brand's value lost to a value of your theme for a breakpoint or for more modes. With a ladder whose `dark` value changes at `md` in the theme, and a brand that writes its own `dark` seed, the steps from 768px had the lightness of the theme's colour; they have the brand's now.
- CSS: a brand's `at` value for a token that has a value for a mode printed two values at once under the mode's attribute. With `s: { base: 10, modes: { density: { compact: 8 } } }` in `layout.sizes` and `s: { at: { md: 31 } }` in the brand, `--df-sizes-s` was `10px 31px` from 768px under `data-df-density="roomy"`, which no property takes; it is 31px in the brand now, and 10px outside it.
- CSS: a brand built as an island (`brands: "island"`) left out a value for a mode the theme's token has no value for, and could keep a breakpoint value of the theme inside a mode.
- A brand or a child theme that gives a `ladder` colour a reference (`brand: { ref: "colors.sea" }`) keeps the step the palette's own colour sits at, as it does with a plain colour. **The steps of such a ladder can change**; write `ladder: { anchor: 600 }` to choose the step yourself.

Without a brand:

- A `live` scale whose value at a wider breakpoint is the base again kept the narrower breakpoint's number in its `-px` token. With `spacing: { base: 10, live: true, scale: { ratio: 1.25 }, at: { md: 12, lg: 10 } }`, `--df-spacing-px` stayed 12 from `lg`; it is 10 now. The same for a scale step where two modes together give the base's step again.
- A breakpoint value inside a mode takes that mode's own `ladder` settings, as a scale does. With `dark: { base: "#…", ladder: { anchor: 300 }, at: { md: "#…" } }`, the colour for `md` now sits at step 300.
- A theme whose only colour made from another stands at a breakpoint now has its `derivations.js`, so `retheme` works for it.

A theme with none of these forms prints the same files as before.
