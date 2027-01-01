---
"@refractkit/core": patch
---

Faster builds of large themes: the Brotli size in the summary is counted only when you ask for it.

Compressing the CSS with Brotli took more than a third of the build of a large theme, for one number in the summary. `refract build` now shows the raw and the gzip size. `refract build --brotli` (and `refract check --brotli`) adds the Brotli size, in the text and as `brotli` in `--json`. If a script of yours reads `summary.themes[].css[].brotli`, pass `--brotli`. The files a build writes are the same.
