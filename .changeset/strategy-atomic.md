---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/scss": patch
---

`strategy: "atomic"` in the config prints shared classes (experimental).

- Under `atomic` a part keeps its own class and carries shared classes beside it, one per token or keyword value (`t-card t_p-md t_hover:text-b`). Every element looks the same as with `composed`, which stays the default. Read the class strings from the helpers or the manifest: they are too long to write by hand.
- The CSS and SCSS adapters print it. In Sass, `_components.scss` holds every component's rules and the shared classes, and a part's mixin still writes the part's whole CSS. There is no `scss/components/<name>` under it: load the theme, which has them all. The styled-components adapter prints each part's whole CSS, as with `composed`, and the note `adapter.composed` says so.
- `budget.classAtoms` warns about a part with more shared classes than you allow. The build prints one line about them (`shared classes: 195 (80 on two or more parts), 4 per part (median), 19 at most (button.root)`), and `diagnostics.json` has the details in `classStrings`.
- `refract check` warns (`check.shared-classes`) about a class attribute in your files that holds a part's own class without the shared classes the part has now.
- `refract check --list=strategies` shows the CSS and the class string sizes as `composed` and as `atomic`, to help you choose. It builds once more to do it; no other command does.
- For adapter authors: `core.atomName` gives the shared class of a declaration, and `ctx.strategy` is `"atomic"` for an adapter that lists it in `capabilities.strategies`. Both are experimental.
