---
"@refractkit/core": patch
"@refractkit/css": patch
---

`strategy: "atomic"` in the config prints shared classes (experimental).

- Under `atomic` a part keeps its own class and carries shared classes beside it, one per token or keyword value (`t-card t_p-md t_hover:text-b`). Every element looks the same as with `composed`, which stays the default. Read the class strings from the helpers or the manifest: they are too long to write by hand.
- The CSS adapter prints it. The SCSS and styled-components adapters print each part's whole CSS under it, as with `composed`, and the note `adapter.composed` says so.
- For adapter authors: `core.atomName` gives the shared class of a declaration, and `ctx.strategy` is `"atomic"` for an adapter that lists it in `capabilities.strategies`. Both are experimental.
