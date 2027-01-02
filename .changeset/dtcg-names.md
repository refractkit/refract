---
"@refractkit/core": patch
"@refractkit/dtcg": patch
"@refractkit/dtcg-import": patch
---

DTCG: the file names the standard recommends. The export writes `base.tokens.json`, `<mode>.<value>.tokens.json` and `theme.resolver.json` (they were `tokens.json`, `<mode>.<value>.json` and `resolver.json`); island files keep their names. If a script of yours reads `refract/dtcg/resolver.json`, change the path. Import still reads the old names, and a build or `refract export dtcg` over an old output folder removes the old files.

`refract import` into another folder keeps a relative `extends` leading to a file: a brand or island extends the theme written by the same import, and another parent's path is rewritten from the output folder. A token file imported alone says which mode's values it holds.

With `profile: true`, the profile of the theme's root moves from the resolver's root `$extensions`, which the standard's schema refuses, to `sets.base.$extensions`. It is still version 2, and import reads it at the root too, so a file exported before imports as it did.

`refract import` again: a JSON theme's `"{path}"` aliases round-trip (a `.ts` output writes `ref()`); a token file imported alone may name a token `constructor`, `prototype` or `__proto__`; a brand or island that extended an imported object extends the written file (the profile records which islands a nested one sits inside); deleting a brand's last value removes `brands`; an unreadable `$value` says what the file holds; `format` stays first in a child theme; the `next:` line names the config's theme; a pin of a colour outside sRGB says why it is not kept.
An import also names the parent it takes for a brand or island that extended an imported object, and says which values of a brand or island the written theme does not build, when it extended an object between it and the theme.
