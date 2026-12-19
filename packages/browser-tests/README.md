# @theme-registry/browser-tests

Private (never published). The three-engine browser gate for the CSS output: Chromium, Firefox and WebKit through
`playwright-core`. It checks what an engine computes against what the build resolved, and first paint (no flash, the
OS with no attribute, the attribute beating the OS).

- **Run it:** `pnpm browser:check` from the repo root. It is a local gate, not part of `pnpm test` (CI later).
- **One-time install:** `pnpm browser:install` downloads the three browsers into Playwright's cache
  (`~/Library/Caches/ms-playwright` on macOS). Installing the workspace downloads no browser. An engine that cannot
  launch fails the gate naming it; there is no skip.
- **Version pin:** `playwright-core` is pinned exactly (1.59.1). A new version needs new browser builds: bump the pin
  and run `pnpm browser:install` again in the same change, never one without the other.
- **Parity checks** (`test/function-parity.test.ts`, `test/resolved-colours.test.ts`): every colour function with a CSS form (`alpha`, `adjust`, `shift`, ladder steps, two-step chains) and every number function (`multiply`, `add`, `pow`, `round`, scale `calc()`) is read in each engine against its JS form (the printed derivations module's own functions) or the model's resolved value; the resolved `oklch()` colours of the worked example are read against the build's values.
