# @refractkit/conformance

## 0.2.0

The conformance suite for Refract output adapters, under its public name. First release.

- Token form: `runTokenConformance` and `describeConformance` (vitest) build the fixtures with your adapter and compare the files it prints, read back through a `read` function you write (or `readJson` / `readCssVariables`), with what the model holds.
- Layers form: `layersConformance` with the Playwright runner `layersRunner` (Chromium, Firefox, WebKit) compares computed styles in a browser with the model.
- Built to `dist` (ESM, CJS, declarations); the fixtures are bundled. `@refractkit/core` is a peer dependency; `vitest` and `playwright-core` are optional peers.
