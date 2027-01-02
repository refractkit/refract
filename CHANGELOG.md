# Changelog

The 0.2 line is published under the `@refractkit` scope. Each package versions on its own (no lockstep group), so an
entry below says which package it is about; per-package detail lives in each package's own `CHANGELOG.md`. Release
mechanics: [RELEASING.md](RELEASING.md). The 0.1 history, when all six packages versioned in lockstep, is kept under
[0.1.x](#01x-theme-registryrefract) at the end.

This project adheres to [Semantic Versioning](https://semver.org). While on `0.x`, minor releases may carry breaking
changes. What is and isn't frozen is spelled out in [the docs](docs/start/packages-and-versions.md).

**What a patch may do.** A patch never stops a theme that built before. A new check starts as a warning and becomes an error in the next minor at the earliest, named in the changelog. Output that was already wrong in every browser is the exception, and it is a warning too. *Stable* means: patches are safe, and a minor may change things and says how to move.

## 0.2.0

Refract 0.2 is a rebuild on one model: a theme (a few seed values, tokens and a rule list for components) is compiled
once into a model, and each adapter prints that model in its own format; the build also writes a manifest of the class
names, variables and helpers, so your code imports names instead of typing them. A child theme states only what it
changes, and modes (`theme`, `density`, or your own) are `data-*` attributes that swap variables instead of classes.

| Package | Version | What it is |
| --- | --- | --- |
| `@refractkit/core` | 0.2.0 | the core and the `refract` command; its output interface (`@refractkit/core/adapter`) is experimental through 0.2.x |
| `@refractkit/css` | 0.2.0 | the CSS adapter |
| `@refractkit/json` | 0.2.0 | the JSON adapter (experimental through 0.2.x) |
| `@refractkit/dtcg` | 0.2.0 | the DTCG adapter (experimental through 0.2.x) |
| `@refractkit/dtcg-import` | 0.2.0 | the DTCG importer (experimental through 0.2.x) |
| `@refractkit/migrate` | 0.2.0 | `refract migrate`, 0.1 to 0.2 (experimental through 0.2.x) |
| `@refractkit/starter` | 0.2.0 | the starter theme |
| `@refractkit/tools` | 0.2.0 | `refract audit` and `refract explain` (experimental through 0.2.x) |
| `@refractkit/manifest` | 0.2.0 | a stub that throws "link your theme's manifest: run `refract init`" so a peer installed by itself fails loudly |

The SCSS adapter, the styled-components adapter, the MCP server and the Figma bridge are **0.1 only** for now
(`@theme-registry/refract-scss`, `-styled-components`, `-mcp`, `-figma`); they are not part of 0.2.0.

What changed for a 0.1 user:

- **New scope.** Everything is `@refractkit/*`, and each package has its own version. `@theme-registry/refract*` (0.1)
  gets no new releases after 0.2.0 and is deprecated.
- **Raw theme v2.** A theme is a `"format": 2` theme in TypeScript or JSON; variants are plain keys beside the base,
  a mode is the token's `modes` table, and a component with one recipe is one part.
- **`refract migrate`.** `@refractkit/migrate` converts a 0.1 theme or build config and writes `theme.json`,
  `migrate-report.md` and, from a build config, `refract.config.ts`. Nothing is dropped silently: each 0.1 feature is
  converted or listed in the report.
- **The `./refract/` folder and the `@refract-theme` alias.** A build writes its output and manifest into `./refract/`;
  your code imports `@refract-theme/…`, which `refract init` wires into the tsconfig. With `link: true` the folder is a
  package linked under `@refractkit/manifest`.
- **Adapters are separate packages.** CSS, JSON and DTCG ship as `@refractkit/css`, `-json` and `-dtcg`; an adapter is
  written against the output interface, which is experimental through 0.2.x.
- **`init` does the setup.** `npx @refractkit/core init` installs core and the CSS adapter, writes `theme.ts`, runs the
  first build and adds the CSS import where it finds your entry (else it prints the line to add).
- **Not built yet.** The commands `lint`, `diff`, `names`, `add`, `requires`, `skills` and `serve`, and the theme keys `utilities`,
  `presets` and `fluid`, are not in 0.2.0 (a key not built yet is skipped with a warning that names it); see the
  [CLI page](docs/reference/cli.md#rule-cli-not-yet).
- **0.2 ships no skills yet.** The 0.1 skills and `refract skills` are not in 0.2.0; the 0.1 skills are kept in
  [legacy/skills-0.1](legacy/skills-0.1).

Coming from 0.1: [MIGRATING.md](MIGRATING.md) and the [short guide](docs/guides/migrate-from-0.1.md).

## 0.1.x (@theme-registry/refract*)

All six 0.1 packages versioned **in lockstep**: `@theme-registry/refract`, `-css`, `-styled-components`, `-scss`,
`-json` and `-mcp` (a Changesets `fixed` group), so an entry in this section applies to the matched set.

## 0.1.7

Bug fix in the MCP server; the rest of the group bumps for lockstep only.

- **`refract-mcp` no longer wakes on its own compiler output.** Loading a `.ts` `theme.config`
  graph-compiles it to hidden `.mjs` files emitted beside each compiled source, which are imported and
  then unlinked — and those writes matched the config watcher's source pattern, so every load triggered
  a reload, which emitted them again. The result was an endless reload loop with no user edit involved,
  churning the config's directory (an editor showing a file tree that never stops refreshing). The
  watcher now skips any hidden path, which also drops the spurious reloads caused by `.next` / `.turbo`
  / `.cache` build churn when the config sits at a monorepo root, and reloads no longer overlap. Only
  `.ts` configs were affected; `.mjs`/`.js` are imported directly and emit nothing.

> **0.1.3 – 0.1.6** shipped `refract create`, the `create-refract-theme` initializer, and the arrow-key
> interview without an entry here. They are recorded in each package's own `CHANGELOG.md`.

## 0.1.2

Post-publish review pass — surface the rigor and close the silent-failure/drift traps. Additive; no
breaking changes (a patch across the lockstep group).

- **Fail loud on bad input.** `refract diff` rejects a mis-shaped candidate (e.g. a `defineConfig`
  passed where the raw theme was wanted) with a coded `REFRACT_E_RAW_SHAPE` — via a new exported
  `assertRawTheme` guard — instead of a nonsense "everything removed" diff at exit 0. The CLI now
  surfaces a `RefractError`'s stable `code` and its collect-all failures.
- **MCP bin robustness.** The `refract-mcp` server resolves symlinks and starts when launched through a
  `node_modules/.bin` shim instead of silently exiting 0; the README documents the `reload` tool (11th)
  and the named-vs-positional `getClass` shapes.
- **Dogfood the auditor.** The `refract init` starter palette is retuned to pass its own WCAG `audit`.
- **Docs can't drift.** Every self-contained doc example is compiled in CI; the status page surfaces the
  test suite, CI gates, and CI-enforced gzip budgets (all drift-gated); the docs site serves `llms.txt`,
  `manifest.json`, `sitemap.xml`, and `robots.txt` at its root; and the skills' `docs/` links are
  repointed to canonical URLs so they resolve once installed.

## 0.1.1

- Add a package README to every package so the npm page renders documentation. No API or output change.

## 0.1.0 — initial public release

- **Monorepo split.** Core ships zero adapter implementations — every adapter is its own installable
  package (`-css`, `-styled-components`, `-scss`, `-json`). Core keeps everything adapter-_enabling_:
  the `createTheme` / `defineAdapter` / `ThemeAdapter` contract, the Model / RawTheme types, DTCG
  interop (`./dtcg`), OKLCH color-math (`./color-math`), the shared naming helpers (`./adapter-kit`),
  and the `refract` CLI.
- **Unified override grammar.** `modes`, `states`, and `responsive` are three arrays of overrides over
  one shared spine (WHEN · WHERE · WHAT), with cross-property derivations, a `target` write-channel, a
  top-level `modes` registry (undeclared modes throw), and colour derivation via a `modifiers` chain.
  `toDTCG(theme, { includeRecipes: true })` round-trips the whole Model losslessly via the
  `com.theme-registry.refract` extension.
- **Eight subsystems** (colors · typography · layout · effects · borders · animation · globals ·
  components), numeric scale synthesis, container queries, a WCAG contrast `audit`, structured
  `RefractError` codes with collect-all validation, and immutable `override()` child themes.
- **`@theme-registry/refract-mcp`** — an MCP server exposing live theme queries (resolve/list/search
  tokens, recipes, contrast, validate, diff) to AI agents over stdio.

## Stability (0.1)

Two tiers, signalled by npm **dist-tag** (not by divergent versions):

- **Stable** — breaking changes are deliberate, announced events. Core (+ CLI + DTCG interop at
  `/dtcg`), the **CSS** and **styled-components** adapters, and the **MCP** server. Ride `latest`.
- **Experimental** — the shape may still change; pin and expect churn. The **SCSS** and **JSON**
  adapters. Reachable via the `experimental` dist-tag.

**Frozen already, within `0.x`:** token paths are stable identifiers (a path won't change or vanish in
a minor/patch), and emitted output is a stable contract (same theme → byte-identical CSS — same
variable names, class names, and rule order; a change to an emitted name is a breaking release). **Still
moving:** the SCSS/JSON adapter shapes, and the planned work listed under "What's next" on the
[status page](https://refractkit.com/0.1/reference/status).

**At `1.0`** the `fixed` group splits into independent lines (core on its own `1.x`), and the public
contract — the `RawTheme` grammar, the `REFRACT_E_*` error codes, the manifest schema, and the
four-primitive adapter contract — becomes semver-stable.
