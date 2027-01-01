# @refractkit/dtcg

## 0.2.3

### Patch Changes

- 97a499b: Sizes that grow with the window: the DTCG files hold the small end, with a note that says so, and the profile carries the range and the large end; the conformance kit compares a `clamp()` at any width; `refract explain` shows both ends.

## 0.2.2

### Patch Changes

- 25c09ca: - The CSS and DTCG adapters and the DTCG importer declare the message codes they report, so the config's `messages` can switch their warnings and notes off or raise them; a misspelled code gets the nearest one. Until now a line for one was `config.message-package`.
  - The CSS and DTCG adapters leave the level of a message to the declaration, which needs the core of this release: update them together.
  - Each code has one level. An edit the importer could not apply is `import.edit-unapplied` (it was `import.edited` at the level warning), and a kept edit that replaced what the raw theme had is `import.pin-replaced` (it was `import.pinned` at the level warning).
  - `refract import` shows a pin that the config raises to an error; it used to exit 1 with no error line. `import.missing-file` is one of core's codes, so the config can name it with any importer.

## 0.2.1

### Patch Changes

- 3caa827: - A `live` scale step is written as a dimension in the slot's unit (px, or rem in a rem slot) instead of being left out as an invalid dimension.
  - A plain export says (`dtcg.field-dropped`) when a transition's `property` is not in the file.
  - A `partial` export says (`dtcg.partial-alias`) when it keeps an alias to a token the files do not hold.
- cc1caa9: The types you see on hover no longer carry the project's internal plan ids, and a colour written `currentColor` is left out with its `dtcg.left-out` note and no `adapter.unknowable` warning.

## 0.2.0

The DTCG adapter: prints a theme as DTCG 2025.10 files (`resolver.json` and token files) (experimental through 0.2.x). First release.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
