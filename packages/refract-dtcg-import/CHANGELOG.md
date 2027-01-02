# @refractkit/dtcg-import

## 0.2.3

### Patch Changes

- c346640: New: `{ use: "dtcg", for: "figma" }` writes the token files Figma's variables import takes, into `refract/figma/`: a folder for each collection and a complete file for each mode, with lengths in px, times in s and one font name. What Figma has no variable for is named in a note. Also: a mode named `island` with a value of an island's name no longer stops the DTCG export (its file is `island_mode.<value>.tokens.json`).

  `refract import` of what Figma's **Export modes** writes: a number Figma keeps in 32 bits (`0.05999999865889549`) is written short (`0.06`), and the mode's name it notes at the root of a file is no warning. Figma is tested in both directions.

- 00c832f: DTCG import: what two public token files showed.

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

- 6be2746: DTCG: three silent losses closed.

  - A mode or a mode's value with a reserved name (`default`, Figma's name for a collection's only mode) no longer stops the import: it gets a trailing `_`, with an `import.renamed` note.
  - With `profile: true`, the resolver's profile lists every token of every mode under `tokens`, so a token or a mode's value deleted in a tool is reported (`import.deleted`: a generated one is rebuilt, a plain one leaves the theme), and so is a plain one whose unit changed (`import.unit-changed`). A brand's or island's value for a token that left is removed too. The profile stays version 2.
  - A profile import says when it converted a colour or clamped a gradient position, as the import without a profile does (`import.colour-converted`, `import.value-adjusted`).
  - A mode's file that is missing is a warning, and the rest imports.
  - A step written over a live one (`round()`, `multiply()`) in a `rem` slot is exported as a dimension; it was left out as an invalid dimension. In `theme.json` it has its unit; it was a bare number.

- 8c69905: DTCG: the file names the standard recommends. The export writes `base.tokens.json`, `<mode>.<value>.tokens.json` and `theme.resolver.json` (they were `tokens.json`, `<mode>.<value>.json` and `resolver.json`); island files keep their names. If a script of yours reads `refract/dtcg/resolver.json`, change the path. Import still reads the old names, and a build or `refract export dtcg` over an old output folder removes the old files.

  `refract import` into another folder keeps a relative `extends` leading to a file: a brand or island extends the theme written by the same import, and another parent's path is rewritten from the output folder. A token file imported alone says which mode's values it holds.

  With `profile: true`, the profile of the theme's root moves from the resolver's root `$extensions`, which the standard's schema refuses, to `sets.base.$extensions`. It is still version 2, and import reads it at the root too, so a file exported before imports as it did.

  `refract import` again: a JSON theme's `"{path}"` aliases round-trip (a `.ts` output writes `ref()`); a token file imported alone may name a token `constructor`, `prototype` or `__proto__`; a brand or island that extended an imported object extends the written file (the profile records which islands a nested one sits inside); deleting a brand's last value removes `brands`; an unreadable `$value` says what the file holds; `format` stays first in a child theme; the `next:` line names the config's theme; a pin of a colour outside sRGB says why it is not kept.
  An import also names the parent it takes for a brand or island that extended an imported object, and says which values of a brand or island the written theme does not build, when it extended an object between it and the theme.

- 50214d8: The DTCG adapter and importer are stable: the file names, the values and the profile's shape (version 2) stay as documented through 0.2.x, and a file exported by any 0.2 release imports in every later one.
- Updated dependencies [c346640]
- Updated dependencies [00c832f]
- Updated dependencies [6be2746]
- Updated dependencies [8c69905]
- Updated dependencies [50214d8]
  - @refractkit/dtcg@0.2.4

## 0.2.2

### Patch Changes

- 25c09ca: - The CSS and DTCG adapters and the DTCG importer declare the message codes they report, so the config's `messages` can switch their warnings and notes off or raise them; a misspelled code gets the nearest one. Until now a line for one was `config.message-package`.
  - The CSS and DTCG adapters leave the level of a message to the declaration, which needs the core of this release: update them together.
  - Each code has one level. An edit the importer could not apply is `import.edit-unapplied` (it was `import.edited` at the level warning), and a kept edit that replaced what the raw theme had is `import.pin-replaced` (it was `import.pinned` at the level warning).
  - `refract import` shows a pin that the config raises to an error; it used to exit 1 with no error line. `import.missing-file` is one of core's codes, so the config can name it with any importer.
- Updated dependencies [25c09ca]
  - @refractkit/dtcg@0.2.2

## 0.2.1

### Patch Changes

- 3caa827: - `refract import` reads `tokens.json`, the file name the DTCG adapter writes, without `--with dtcg`.
  - A plain export's `$root` comes back as the group's own token (`layout.spacing`), not `layout.spacing["layout-spacing"]`, and a seed with steps beside it is one `import.root-steps` note.
  - A token file that a `resolver.json` beside it names now gets an `import.resolver-beside` note: it holds the base values only, import the resolver for modes and brands.
- cc1caa9: The types you see on hover no longer carry the project's internal plan ids (ADR, question and step numbers).
- Updated dependencies [3caa827]
- Updated dependencies [cc1caa9]
  - @refractkit/dtcg@0.2.1

## 0.2.0

The DTCG importer: `refract import` turns a DTCG file into a raw theme (experimental through 0.2.x). First release.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
