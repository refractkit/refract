---
"@refractkit/json": patch
---

A colour written `currentColor` prints `{ "unknown": "keyword", "derivation": "currentColor" }` without an `adapter.unknowable` warning, since CSS reads it as written.
