---
"@refractkit/core": patch
---

The `utilities` key makes no class whose property can't print its token: a shadow of several layers has no `drop-shadow-` class, and a shadow with a spread or `inset: true` has neither a `drop-shadow-` nor a `text-shadow-` class, also when only one mode or brand has that value. The `shadow-` class stays. The build says it once per family, as the note `value.utility-unprintable`.

The numbers a live scale makes beside its steps (`ratio`, `px`) get no utility class: `w-ratio` or `text-px` read a bare number.
