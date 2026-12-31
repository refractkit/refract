---
"@refractkit/core": patch
---

The output's `package.json` lists the style sheets as its only side effects (`"sideEffects": ["**/*.css", "**/*.scss"]`), so a bundler leaves out every printed module a page doesn't use. When the out folder holds a `package.json` of your own, the `build.package-json-kept` note now also says when it has no `sideEffects`.
