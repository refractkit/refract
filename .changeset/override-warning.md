---
"@refractkit/core": patch
---

In development a part helper says what an override with no condition replaces beside the part's plain value, once for each part, property and set of values: `button.root: color "ink" now shows for every kind; to use it again, add a value to kind in the theme`. It names a value under an attribute, at a breakpoint or in a container, in a mode, one read from a variable that a state sets, and one that an axis changes when the call does not pass that axis. A later state, such as the part's own hover, is kept and not named. What the call states itself is quiet, and so is an override under a condition. Helpers from `createHelpers` do not give the message, and a production bundle has no code for it. With `utilities` in the theme, a part's `varies` is now `{ on, to, loses }` for each property (type `Varies`), or a plain list in a build whose helpers carry no override code; without them the files are the same as before.
