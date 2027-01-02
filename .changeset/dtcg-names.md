---
"@refractkit/core": patch
"@refractkit/dtcg": patch
"@refractkit/dtcg-import": patch
---

DTCG: the file names the standard recommends. The export writes `base.tokens.json`, `<mode>.<value>.tokens.json` and `theme.resolver.json` (they were `tokens.json`, `<mode>.<value>.json` and `resolver.json`); island files keep their names. If a script of yours reads `refract/dtcg/resolver.json`, change the path. Import still reads the old names, and a build over an old output folder removes the old files.

With `profile: true`, the profile of the theme's root moves from the resolver's root `$extensions`, which the standard's schema refuses, to `sets.base.$extensions`. It is still version 2, and import reads it at the root too, so a file exported before imports as it did.
