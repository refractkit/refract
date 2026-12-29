---
"@refractkit/conformance": patch
---

The layers form now probes breakpoints, containers, `has` and forced colors, and `Emulate` gains two fields a runner of your own must handle: `viewportWidth` (the page's width in px; absent, pages render at 1280, the exported `DEFAULT_WIDTH`, which the oracle assumes) and `forcedColors: "active"` (a runner that cannot emulate it returns readings with `skip` naming the engine). A probe may also carry `sized`, the elements whose content inline size the runner must verify (`contentWidthInPage`, exported) before reading, reporting the probe `unreached` on a mismatch. A runner that ignores the new fields fails the fixtures with `at` rules loudly.
