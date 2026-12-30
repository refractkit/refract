---
"@refractkit/core": patch
---

The size report counts utility classes. For each CSS instance that prints them, `diagnostics.json` has `size.instances.<name>.utilities`: classes and raw bytes in all and per family, plain and prefixed apart, and the bytes of the blocks around the rules. The build summary prints one line with the count, raw and gzip bytes and the largest family (`summary.css[].utilities`). A theme without `utilities` has the same `diagnostics.json` as before.
