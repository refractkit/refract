---
"@refractkit/dtcg": patch
"@refractkit/dtcg-import": patch
"@refractkit/json": patch
---

DTCG: three silent losses closed.

- A mode or a mode's value with a reserved name (`default`, Figma's name for a collection's only mode) no longer stops the import: it gets a trailing `_`, with an `import.renamed` note.
- With `profile: true`, a plain token deleted in a tool is reported (`import.deleted`), and so is one whose unit changed (`import.unit-changed`): the resolver's profile lists the plain tokens and their units under `plain`. The profile stays version 2.
- A step written over a live one (`round()`, `multiply()`) in a `rem` slot is exported as a dimension; it was left out as an invalid dimension. In `theme.json` it has its unit; it was a bare number.
