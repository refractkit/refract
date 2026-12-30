---
"@refractkit/core": patch
---

- `refract import` of a token file, or a file its `$ref` names, nested deeper than 64 levels is `shape.json-syntax` naming the file, as for a theme file. It stopped with an internal error.
- A theme path that is a folder named like a JSON file is `config.load-failed`. It stopped with an internal error. An include entry that names a folder says so instead of "does not exist".
