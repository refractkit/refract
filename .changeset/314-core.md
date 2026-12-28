---
"@refractkit/core": patch
---

The types you see on hover no longer carry the project's internal plan ids (ADR, question and step numbers), `refract build --watch` and `refract dev` no longer print a "changed" line for a file the project's `.gitignore` covers, and a colour written `currentColor` no longer raises `adapter.unknowable` in the JSON and DTCG outputs.
