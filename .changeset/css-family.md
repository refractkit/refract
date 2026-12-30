---
"@refractkit/core": patch
"@refractkit/css": patch
---

An adapter can say that it belongs to the CSS family: `capabilities: { family: "css" }`. When several members build one theme, the first in the config writes the files they share: the helpers, `_runtime.js`, the manifest's class names and, with `ctx.first`, `derivations.js`. The CSS adapter says so, which needs the core of this release: update them together. Its output is the same.
