---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/dtcg": patch
"@refractkit/dtcg-import": patch
---

- The CSS and DTCG adapters and the DTCG importer declare the message codes they report, so the config's `messages` can switch their warnings and notes off or raise them; a misspelled code gets the nearest one. Until now a line for one was `config.message-package`.
- The CSS and DTCG adapters leave the level of a message to the declaration, which needs the core of this release: update them together.
- Each code has one level. An edit the importer could not apply is `import.edit-unapplied` (it was `import.edited` at the level warning), and a kept edit that replaced what the raw theme had is `import.pin-replaced` (it was `import.pinned` at the level warning).
- `refract import` shows a pin that the config raises to an error; it used to exit 1 with no error line. `import.missing-file` is one of core's codes, so the config can name it with any importer.
