---
"@refractkit/core": patch
---

A role that names a palette that does not exist (`colors.accent: { palette: "blue" }` with no `blue`) is now an error at the role's `palette` key, naming the palettes there are and the nearest name. It built with no error before when the role wrote no shade number, and with one error per shade when it did.
