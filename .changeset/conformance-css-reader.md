---
"@refractkit/conformance": patch
---

`readCssVariables` reads each selector of a list on its own, and takes a `var()` with no fallback over nothing as invalid, as a browser does: a mode toggle written `var(--_)` (the comma of `var(--_,)` lost, as Less loses it) now fails the token form. It now also names a token selector it can't read (an on/off mode is read as `:not(:where(…))`) instead of leaving its block out in silence.
