---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/scss": patch
"@refractkit/styled-components": patch
"@refractkit/json": patch
---

Sizes that grow with the window: `fluid` beside `base` and `scale`.

`fontSize: { base: 16, scale: "major-third", fluid: { from: "sm", to: "xl", base: 20 } }` makes every step a `clamp()` between its size in a small window and its size in a large one. It works on every scale of lengths (type, spacing, gutters, sizes, border widths, radii and offsets), with its own ratio at the large end, over the nearest container (`follow: "container"`), in modes and brands (`fluid: null` stops it) and in a `live` scale. One size may run between two steps: `{ ref: "layout.spacing.md", fluid: { to: "xl", value: ref("layout.spacing.2xl") } }`. `retheme` works the steps out again from a new seed. An adapter of your own gets the small ends until it states `api: 2`; one that prints CSS rules is refused for such a theme until then. The build warns when a font size grows so much that zooming in can't reach 200%.

In `theme.json` the small end stays the token's `value`, and `fluid` beside it holds both ends, the range and the `clamp()`.
