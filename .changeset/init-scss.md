---
"@refractkit/core": patch
---

`refract init --adapter scss` (alone or with `css`) wires an app: the Sass load path, `@use "refract/scss/theme";` in the root stylesheet (the theme is loaded once, so no `theme.css` import then), and `sass` when the project has no compiler.
