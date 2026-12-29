---
"@refractkit/core": patch
"@refractkit/json": patch
"@refractkit/conformance": patch
---

A token's value at a viewport width. `valueAt(model, path, modes?, { width })` (`./query`, and `core.valueAt` for an adapter) applies the token's `at` entries (min inclusive, max exclusive) in the winner order core already has, and reads what the token reads at the same width; without the option it is the value it was. `resolve` reads the tokens a part's winners read at the context's `width`.

`core.values()` computes each `when` entry's value at its width: `follow: { base: 4, at: { md: { ref: "layout.spacing.gap" } } }` with `gap: { base: 16, at: { md: 24 } }` is 24 at md, not gap's base 16 (CSS printed `var()` and was right; the JSON output printed 16). A token that reads a responsive token without an `at` of its own (`echo: { ref: "layout.spacing.gap" }`) now gets a `when` entry per width of what it reads, marked with the new optional `WhenValue.via` (the path of the token whose width it is); the JSON output prints them in its `responsive` list, naming the breakpoints.

Conformance: the token form's other-range check reads the model with `core.valueAt(..., { width })` (no winner logic of its own). The layers oracle reads tokens at the probe's width and probes a part below and at each edge of a responsive token it reads, so a part reading `gutters: { base: 16, at: { md: 24 } }` is no longer a known false failure (and its skip note is gone). The `responsive` fixture gains `follow` and `echo` (14 responsive entries, from 11).
