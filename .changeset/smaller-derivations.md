---
"@refractkit/css": patch
---

The shape of `data` in `derivations.js`, and of what `derivationData` returns, changes: code that reads it must change. `retheme` works as before.

- A token has `text` in place of `decls`: one string, or a level for each mode in `dep`, where `""` is the default's. `refs` is gone: the text has the variables.
- A token's `seed` is `true`: its entry of `seeds` has the path as `token`.
- A cell of `resolved` has a `value` only where the token's `text` does not say it, and no `chain`: follow `source` (or the cell's `own.source`) and that token's `text`.
- `ladders` has no `labels` and `at`: the steps in `resolved` have them.
- An island's values are only in its own file.
- `names` is new: the module fills in each `variable` from it when it loads.

With 441 tokens the data is 9.8 kB gzip instead of 19.6.
