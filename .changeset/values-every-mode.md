---
"@refractkit/core": patch
"@refractkit/conformance": patch
---

`core.values()` lists every mode a token's value changes in, also when it changes only through a token it reads: an alias of a colour with a dark value now has its dark value in `modes`. An adapter that prints values left those out and showed the light value in dark mode. An adapter that prints references (`var()`) can read `dep` of the model's token: the modes in which the printed text changes. The conformance suite asks for the new entries. The output of the CSS, JSON and DTCG adapters is the same.
