---
"@refractkit/dtcg": patch
---

- A `live` scale step is written as a dimension in the slot's unit (px, or rem in a rem slot) instead of being left out as an invalid dimension.
- A plain export says (`dtcg.field-dropped`) when a transition's `property` is not in the file.
- A `partial` export says (`dtcg.partial-alias`) when it keeps an alias to a token the files do not hold.
