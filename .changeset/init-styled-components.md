---
"@refractkit/core": patch
---

`refract init --adapter styled-components`: installs the adapter and `styled-components`, renders `<GlobalStyle />` at a Vite app's root, and in a Next app writes the style registry or `_document`, or adds to the ones you have, and sets `compiler.styledComponents`. `init --json` gives `result.warnings` on every run.
