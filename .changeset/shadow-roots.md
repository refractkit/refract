---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/scss": patch
"@refractkit/styled-components": patch
---

The theme in shadow roots: `shadow`, `prefix` and `root: ":host"` build.

- `{ use: "css", shadow: "inherit" }` prints the theme's sheet for shadow roots of its own page: the variables, modes and brands reach in from the page.
- `{ use: "css", shadow: "isolated", prefix: "widget" }` prints a theme that is its own root on the shadow host. `prefix` renames the instance's variables and mode attributes; the classes stay, so the class helpers fit every sheet.
- `root: ":host"` prints the whole build for shadow roots, in the css and scss adapters. The styled-components adapter doesn't take it yet (`adapter.not-yet`).
- New messages: the warnings `config.shadow-prefix` and `css.shadow-mode-class`, and the notes `css.no-derivations` and `scss.no-derivations`.

A fix: a part that is the scope element of an island (`<button class="df-button" data-df-brand="blue">`) keeps its own colours. It was painted with the page's, `globals.themeSurface`, which now print in `refract.globals.scopes`.
