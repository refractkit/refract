---
"@refractkit/core": patch
---

`refract init` writes `#3b5bdb` as the default brand (and the starter theme `init --starter` writes the same), so the theme a new project starts from passes `refract audit`: white on `#4c6ef5` was 4.32:1, white on `#3b5bdb` clears 4.5.
