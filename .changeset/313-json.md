---
"@refractkit/json": patch
---

- A `live` scale step prints as `{ value, unit }` in the slot's unit, like the base, instead of a bare number.
- A token that reads a `{ var }` prints `{ "unknown": "var", "var": "--name" }`, naming the variable.
- `theme.json` has an `options` field (`meta`, `modes`) when an option that changes its shape is on.
- The JSON Schema gains the optional `var` and `options` fields: a schema vendored from 0.2.0 or 0.2.1 rejects a 0.2.2 file that has them, so validate against the 0.2.2 schema. `var` is printed only for a token that is the variable or a plain alias of it.
