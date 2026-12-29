---
"@refractkit/css": patch
---

- The CSS adapter says it does not print `utilities` yet: a theme with the key gets one `build.not-yet` warning per CSS instance, with the number of rules left out. List `"utilities"` in the instance's `skip` to accept it.
