---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/json": patch
---

A token with values per breakpoint and per mode, and a token made from one, now has the value the theme says at every width and in every mode:

- CSS: a scale step, a ladder step, `alpha()` and the other colour functions, and a colour inside a shadow kept their base value from the breakpoint up on a page with no mode attribute, when the token they are made from has both an `at` and a value for a mode. With `fontSize: { base: 16, scale: "major-third", at: { md: 20 }, modes: { density: { compact: 12 } } }`, `--df-text-lg` stayed 1.25rem from 768px; it is 1.5625rem now, as it already was under `data-df-density="roomy"`. An `at` value that refers to a token with values for a mode was missing in the same way.
- CSS: a value written for the mode's default value wins over the token's own `at`, also on a page with no attribute, as it did under the attribute. With `a: { base: 10, at: { md: 12 }, modes: { density: { roomy: 11 } } }` and `roomy` the default, `--df-sizes-a` was 12px from 768px on a page with no attribute; it is 11px now.
- CSS: a mode value that equals the token's base was left out, so the `at` won over it. With `a: { base: 16, at: { md: 24 }, modes: { density: { compact: 16 } } }`, `--df-sizes-a` was 24px from 768px under `compact`; it stays 16px now, and so do the tokens made from it.
- CSS: a mode value that writes only an `at`, and ranges that cross (`max: "md"` beside `at: { sm }`), now give the value the theme says. A brand built as an island says its breakpoint values under every mode value too.
- CSS, JSON and `core.values()`: in a theme with brands or several modes, a breakpoint value inside a mode (`modes.density.compact.at.lg`) did not reach the tokens made from it, because the wider breakpoint's entry won over it.
- CSS: a part that fixes a mode with `sets` kept the mode's value without a breakpoint. With `box: { base: 16, at: { md: 20 }, modes: { density: { compact: { base: 12, at: { md: 14 } } } } }` in `layout.sizes` and `sets: { density: "compact" }` on a part, `--df-sizes-box` stayed 12px in the part from 768px; it is 14px now, as under `data-df-density="compact"`. The same for a `sets` in an axis value or under `within`, and for a brand reached by its own `selector` in the config (`.acme`).
- CSS, JSON, `core.values()` and every other output: the steps of a `ladder` whose `at` or mode value refers to a token with breakpoint or mode values of its own were made with the lightness of one value and the hue of another. With `line: { base: ref("colors.plain"), ladder: true, at: { md: ref("colors.grade") } }` and a `grade` that changes at `lg`, the steps of `line` from `lg` up are now those of the `lg` colour. The same for a ladder made from a function of such a token, and for a ladder's mode value that equals its base beside an `at`.
- CSS: a brand built as an island left out a token that reads a changed one only from a breakpoint up, so the token kept the theme's value there.
- JSON: where a short `responsive` list can't tell a mode's value from the base (a value written for the mode's default value, or one that equals the base), the list now has an entry for each combination of the token's modes, each with its `condition.mode`. An `at` value that refers to a token with a wider breakpoint of its own is listed with that token's change too, and a step of a `live` scale has its unit in `responsive`. The JSON page says how to read a value for a width and a combination, as a function to copy.

A theme with none of these prints the same files as before. If yours has one, build it again.
