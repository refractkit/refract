---
"@refractkit/core": patch
---

In development a part helper says what an override replaces beside the part's plain value, once per part and property: a value under an attribute or a state in the same place of the cascade, at a breakpoint or in a container, one read from a variable that a state sets, and one that an axis changes. The message says what to write instead (`button.root: this backgroundColor replaces the part's own; button changes backgroundColor by kind; to recolour it, use kind or add a value`). A later state, such as the part's own hover under a plain override, is kept and not named. `manifest.json` holds the same list as `overridden` on a part's property when the theme lists `utilities`; a theme without them prints the same files as before, and a production bundle has no code for the warning.
