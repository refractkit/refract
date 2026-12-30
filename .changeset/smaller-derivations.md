---
"@refractkit/css": patch
---

`derivations.js` is smaller. In a design system with 441 tokens, two palettes and five brands its data goes from 19.6 kB to 9.8 kB gzip, in one with 156 tokens from 5.2 kB to 3.8 kB. `retheme`, `retheme.apply` and their options give the same result.

If your code reads the exported `data`, its shape is another. `variable`, `dep`, `scale`, `seeds`, `modes`, `scales` and the names of the brands are as they were.

- A token has `text` in place of `decls`: one string, or a level for each mode in `dep`, where `""` is the default's text (`{ "": "var(--df-color-red-100)", dark: "var(--df-color-red-700)" }`). The names of the tokens a text reads (`refs`) are gone: the text has their variables.
- A token's `seed` is `true`. Its path is the entry of `seeds` that has the token as its `token`.
- A cell of `resolved` has no `chain`, and has a `value` only where the token's `text` does not say it.
- `ladders` has no `labels` and `at`: each step in `resolved` has its `label`, lightness and chroma.
- The values of a brand with its own file are not in the data; they are in that brand's file.
- `names` is new: how a variable begins, by how its token's path does. The module fills in `variable` from it when it loads.
- The types of `data` now fit what it holds: an on/off mode has `true` and `false`, and a brand's `resolved` entry has the same type as the theme's.
