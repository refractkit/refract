---
"@refractkit/core": patch
---

Two names that print one `data-<prefix>-…` attribute are now compared as printed, over every attribute a theme prints: modes, component and global element axes, responsive axes per breakpoint, column spans and offsets, the container's variants and `retheme`'s mark. A pair the build refused before stays the error `name.clash`. A pair it newly finds (`buttonSize` beside `button`'s `size`, for one) is the new warning `name.attribute-twice`, which becomes an error in 0.3.
