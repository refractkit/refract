---
"@refractkit/json": patch
---

`@refractkit/json` is stable. `theme.json` and an island's file say `version: 1`, and within 0.2.x no field changes its meaning, goes away or changes type ([what stays the same](https://github.com/refractkit/refract/blob/main/docs/adapters/json.md#rule-json-stable)). The package depends on no other adapter.

If your script reads version 0, four things differ:

- `version` is `1`, in both files; the schema's `$id` is `theme.v1.schema.json`, and the package exports it by that name in place of `theme.v0.schema.json`.
- A colour keyword prints as `{ "unknown": "keyword", "keyword": "currentColor" }`. It was `{ "unknown": "keyword", "derivation": "currentColor" }`. The same in a token, in `values` and in `responsive`. `derivation` (with `meta: true`) is now a derivation only.
- A value that is CSS text the build does not read (`calc(100% - 2px)`), or holds some, prints `"unknown": "css"`, with `"css": "<the text>"` when the token is that text or a plain alias of it. It printed as `"unknown": "keyword"`.
- A transition's or an animation's `timingFunction` prints as an easing token does: four numbers, or text for `steps()` and `linear()`. A keyword printed as text (`"ease"`), and a `cubic-bezier()` left the whole token `unknown`.
