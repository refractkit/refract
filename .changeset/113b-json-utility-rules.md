---
"@refractkit/json": patch
---

- `theme.json` lists the utility rules: each family is an owner of kind `"utility"` under `rules` (`utilities.spacing`), and each of its rules also has `name`, the class as markup writes it, and `selector`, the class escaped. The schema gains the kind and the two optional keys.
