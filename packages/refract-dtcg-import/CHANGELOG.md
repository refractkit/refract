# @refractkit/dtcg-import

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
