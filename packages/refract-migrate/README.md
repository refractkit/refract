# @refractkit/migrate

Migrates a 0.1 raw theme to a 0.2 one, once (0.2, experimental until M2.1). It plugs into core's `refract` bin: install the package in the project and `refract migrate` works. Without it, core says which package to install.

```sh
npm install -D @refractkit/migrate
npx refract migrate theme.raw.json
```

## `refract migrate <file>`

```
refract migrate <file> [--axes <axes.json>] [--draft-axes] [--out <path>] [--format json|ts] [--force] [--delta-e <n>] [--json]
```

- The file is a 0.1 raw theme: `.json`, or `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs` (imported by Node). The theme is the default export or a named one (`raw`, `theme`, `rawTheme`, then any) that has a 0.1 key; a default export that is a 0.1 build config gives its `raw`, and the config itself is listed as not built yet. While it loads, `defineTheme`, `defineConfig`, `ref`, `local` and `join` imported from `@theme-registry/refract` (or `/build`) are 0.1's helpers as plain data, so a 0.1 theme file loads with 0.2 core installed; a helper that does more (`extendTheme`) and an adapter package are not available.
- It writes a fresh 0.2 raw theme (`format: 2` first; not syntax-preserving) and `migrate-report.md` beside it, then checks the written theme the way `refract check` does. Both files are written even when the check has errors: each error is a `check` item in the report, and the exit code is 1.
- `--out` defaults to `theme.json` (`theme.ts` with `--format ts`); the format is `--out`'s extension and must agree with `--format`. An existing output or report needs `--force`; the output is never the input.
- `--json` prints the one envelope every command prints, its `result` holding `{ out, report, items }`.
- Exit 0 when the written theme checks clean, 1 when it has errors, 2 for a usage error.

This release builds the frame: the loader, the pass pipeline, the report and the pass that copies the token domains (`colors`, `typography`, `layout`, `borders`, `effects`, `animation`). Everything else of the 0.1 theme is copied as it is and listed under "Not built yet" in the report, with each 0.1-only key inside a domain (`variants`, `recipes`, `responsive`, ...); the rewrites arrive in later releases. A check error under such a key is listed there too, not as a decision. `--axes` and `--draft-axes` are accepted and say they are not built yet.

## The report

`migrate-report.md` starts with a summary line, then the sections that are not empty: decisions to make, guesses to review, colour changes, renames, call sites, not built yet, mechanical rewrites. A decision is a task item to tick: `- [ ] <kind>: <path> (<file>:<line>) — <what>. Fix: <fix>.` The line is the 0.1 file's (a JSON input only). The same input writes the same bytes.

## From code

```ts
import { migrate } from "@refractkit/migrate";

const { raw, report, items } = migrate(theme01, { file: "theme.raw.json" }); // pure: no file is read or written
```
