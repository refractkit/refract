---
"@refractkit/core": patch
---

A brand or child theme that writes a palette's `[light, dark]` pair re-seeds it as a single colour does: the palette keeps its `ladder` and `harmony` (shades are placed around the new seeds, members follow), the theme's dark value gives way to the pair's, and `{ ladder: [light, dark] }` keeps the parent's ladder settings. A pair over a `live` palette or a token with another mode's table now gets the same messages as the long form `{ base: [light, dark] }`.
