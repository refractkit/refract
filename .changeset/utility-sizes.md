---
"@refractkit/core": patch
---

The size report counts utility classes. For each CSS instance that prints them, `diagnostics.json` has `size.instances.<name>.utilities`: classes and raw bytes in all and per family, plain and prefixed apart, and the bytes of those layers outside the class rules. The command line prints one line with the count, raw and gzip bytes and the largest family, with how many of its classes carry a prefix; `summary.css[].utilities` holds the same figures as the report, with the gzip size. A theme without `utilities` has the same `diagnostics.json` as before.
