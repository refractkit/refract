---
"@refractkit/core": patch
"@refractkit/conformance": patch
---

`core.values()` lists every mode a token's value changes in, also when it changes only through a token it reads: an alias of a colour with a dark value now has its dark value in `modes`. An adapter that prints values left those out and showed the light value in dark mode. An adapter that prints references (`var()`) can read `dep` of the model's token: the modes in which the printed text changes. The conformance suite asks for the new entries, and for every combination of modes at every width: a reader answers with the value the files give there (before, the entry for exactly that range was enough). The output of the CSS, JSON and DTCG adapters is the same.

Also in the values an adapter gets:

- `modes` and `when` read together give the token's value at any mode and width; a mode's value that beats a width entry was missing from `when`.
- `alias`, `derivation` and `print` are those that hold at the default modes, as `value`.
- `EntryValue` is a closed union: checking `kind` gives the exact type.
- `core.valueAt` and `core.entryAt` throw on a mode, or a value of a mode, that the theme doesn't have.
