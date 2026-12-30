---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/json": patch
---

Inside a brand, a token now has the value of a theme that extends yours with the brand's changes, at every width and in every mode. One gap is left: an island (`brands: "island"`) does not follow a part with `sets`.

- A brand's value no longer loses to your theme's value for a breakpoint or for more modes.
- CSS: a brand's `at` over a token with a mode value printed two values at once (`10px 31px`).
- CSS: an island left out values for a mode only the brand writes and kept some breakpoint values of the theme.
- JSON: a token that a brand changes lists only the `responsive` entries a reader needs.

Without a brand:

- **The steps of a `ladder` can change** where a child theme or a brand gives it a reference: it keeps the palette's step for its seed, as with a plain colour. Set `ladder.anchor` to choose it.
- A scale's step or `-px` token can return to the base's value at a wider breakpoint or in two modes together.
- A breakpoint value inside a mode takes that mode's `ladder` settings.
- A colour made from another only at a breakpoint now gets a `derivations.js`.
