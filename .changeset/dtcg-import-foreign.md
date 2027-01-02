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
- A family name with an apostrophe (`Bob's Font`) is written in double quotes; it was broken CSS.
- Every colour space of the colour module is read: `hsl` and `oklch` are written as they are, the others are converted to `oklch()` without clipping (`import.colour-converted`). A colour that cannot be read is kept under `unplaced` instead of stopping the import. `fromDTCGValue` returns these spaces as `oklch()` too (it returned `color(…)`, `lab(…)` and others, which the raw theme does not take), and lists them in `converted`.
- `$ref` on a token or inside a value, and a group's `$extends`, are followed; a circle or a missing target is said.
- Names that end up alike are each placed, the later one with a trailing `_`; `-1` is `neg-1`; a name with letters outside ASCII is written by its code points; a token named `constructor` gets a `_`.
- Messages say what is wrong with a value, list the nearest slot hints, say where `groupMapping` goes, and have no `path` of their own (the problem lists the tokens). `*.tokens` files are read too.
- Tokens under a token (older files have them) are read beside it, the parent as its group's `$root` (`import.token-children`); they were left out with no message.
- A token whose path is a slot (`layout.gutters`) is the slot's own token, so a plain export comes back with the same CSS variable; a path that starts with a slot's own goes to that slot.
- A `$ref` to a token that is a `$ref` is followed over any number of hops. `$extends` to a group inside itself is said as that.
- A number such as `1e400` leaves its token under `unplaced` and no longer stops the import; a token of two types in two files is said (`import.type-conflict`).
