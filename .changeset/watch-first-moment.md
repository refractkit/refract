---
"@refractkit/core": patch
---

- `refract build --watch` and `refract dev` no longer miss a file saved in the first moment after they start to watch its folder: the files are compared once more a second later.
