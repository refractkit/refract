---
"@refractkit/core": patch
---

`@refractkit/core/node` exports `build({ cwd, only? })` and `watch({ cwd, only?, onResult })`: `refract build` and `refract build --watch` as functions in your own process (the report is the envelope `--json` prints, plus `folders`; `watch` returns `{ close() }`). `refract init` installs `@refractkit/vite` at its own release line, writes `viteFinal` only for a Storybook whose project has no wired `vite.config`, and reads "already wired" from the code (the import and a `refract()` call in `plugins`), not from a substring.
