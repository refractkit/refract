---
"@refractkit/core": patch
"@refractkit/css": patch
---

A token made from another one now follows its value per breakpoint in every case:

- CSS: a scale step, a ladder step, `alpha()` and the other colour functions, and a colour inside a shadow kept their base value from the breakpoint up on a page with no mode attribute, when the token they are made from has both an `at` and a value for a mode. With `fontSize: { base: 16, scale: "major-third", at: { md: 20 }, modes: { density: { compact: 12 } } }`, `--df-text-lg` stayed 1.25rem from 768px; it is 1.5625rem now, as it already was under `data-df-density="roomy"`. An `at` value that refers to a token with values for a mode was missing in the same way.
- CSS: a mode value that writes only an `at`, a value written for a mode's default value, and ranges that cross (`max: "md"` beside `at: { sm }`) now give the value the theme says at every width. A brand built as an island says its breakpoint values under every mode value too.
- CSS, JSON and `core.values()`: in a theme with brands or several modes, a breakpoint value inside a mode (`modes.density.compact.at.lg`) did not reach the tokens made from it, because the wider breakpoint's entry won over it.

A theme with none of these prints the same files as before. If yours has one, build it again: the added `@media` rules are the values that were missing.
