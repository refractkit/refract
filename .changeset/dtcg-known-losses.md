---
"@refractkit/dtcg": patch
"@refractkit/dtcg-import": patch
"@refractkit/json": patch
---

DTCG: three silent losses closed.

- A mode or a mode's value with a reserved name (`default`, Figma's name for a collection's only mode) no longer stops the import: it gets a trailing `_`, with an `import.renamed` note.
- With `profile: true`, the resolver's profile lists every token of every mode under `tokens`, so a token or a mode's value deleted in a tool is reported (`import.deleted`: a generated one is rebuilt, a plain one leaves the theme), and so is a plain one whose unit changed (`import.unit-changed`). A brand's or island's value for a token that left is removed too. The profile stays version 2.
- A profile import says when it converted a colour or clamped a gradient position, as the import without a profile does (`import.colour-converted`, `import.value-adjusted`).
- A mode's file that is missing is a warning, and the rest imports.
- A step written over a live one (`round()`, `multiply()`) in a `rem` slot is exported as a dimension; it was left out as an invalid dimension. In `theme.json` it has its unit; it was a bare number.
