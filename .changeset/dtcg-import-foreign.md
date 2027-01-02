---
"@refractkit/dtcg-import": patch
"@refractkit/dtcg": patch
"@refractkit/json": patch
---

DTCG import: what two public token files showed.

- Two names that print the same (`color.brand.charcoal` and `color.brand-charcoal`) no longer stop the import with `name.clash`: the later one gets a trailing `_`, its aliases follow, with an `import.renamed` note.
- A `var()` in a font list is read as its fallback or left out (`import.font-var`), and a quoted family name loses its outer quotes. Any other literal `var()` keeps its token under `unplaced` with a warning.
- A field a composite does not have (`marginTop` on a typography) is kept with the token and listed (`import.field-unknown`).
- A group's `$description` becomes the raw theme's group's, and its `$deprecated` holds for the tokens under it; what has no place is kept and said (`import.group-unplaced`).
- Each entry of `unplaced` has `why`, its reason. A value that is an object of modes (`{ default, dark }`) is said to be that.
- A family name with an apostrophe (`Bob's Font`) is written in double quotes; it was broken CSS. A group's `$extends` is not read yet, and a message now names it.
