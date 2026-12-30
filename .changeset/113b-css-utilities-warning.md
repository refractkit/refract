---
"@refractkit/css": patch
"@refractkit/core": patch
---

- The CSS adapter prints `utilities`: each class in its state's `utilities` layer (`refract.env.utilities` for `reduced-motion:`, `forced-colors:` and `more-contrast:`), shorthand before longhand, always in `theme.css`, `files: "components"` too. List `"utilities"` in the instance's `skip` to leave them out.
- Under `tokens: "used"`, a token only a utility reads is kept when the instance prints that class, and left out when it skips the utilities.
