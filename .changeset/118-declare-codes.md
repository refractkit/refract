---
"@refractkit/css": patch
"@refractkit/dtcg": patch
"@refractkit/dtcg-import": patch
---

- The CSS and DTCG adapters and the DTCG importer declare the message codes they report, so the config's `messages` can switch their warnings and notes off or raise them; a misspelled code gets the nearest one. Until now a line for one was `config.message-package`.
- The CSS adapter's note that a brand with no island gets no file has its own code, `css.brand-no-file`; `css.not-yet` is always a warning.
