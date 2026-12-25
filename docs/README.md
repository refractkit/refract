# Refract docs

The short 0.2 pages, in five folders.

## Start

- [Getting started](start/getting-started.md) — from nothing to a built theme.
- [Who is Refract for?](start/who-is-it-for.md) — find the pages and levels that fit you.
- [First hour](start/first-hour.md) — the first hour with Refract.
- [Glossary](start/glossary.md) — the words the docs use.

## Theme

- [Writing a theme](theme/README.md) — every part of the theme file, from the smallest form to the most complete.
  - [Colors](theme/colors.md) — colours, palettes, light and dark, roles, modes and brands.

## Adapters

What a build prints, by adapter, and how you use it. [CSS › Start](adapters/css/start.md) is the shortest way to a styled page.

- Setup
  - [How adapters work](adapters/how-adapters-work.md) — themes in, files out: the adapters that are built, the output folder, the alias and the build step.
  - [Configure adapters](adapters/configure-adapters.md) — `use`, `name`, `theme`, `out` and several instances of one adapter.
  - [What every build writes](adapters/every-build.md) — the manifest, the raw theme, the diagnostics and the token types.
- CSS (stable)
  - [Start](adapters/css/start.md) — what you get, the one import, three steps.
  - [Your CSS and the theme](adapters/css/your-css.md) — cascade layers from zero, and your rules over or under the theme's.
  - [Loading less](adapters/css/loading-less.md) — a file per component, fonts, a page with no bundler.
  - [Helpers and switching themes](adapters/css/helpers.md) — the typed helpers, `scope()`, brands and `retheme`.
  - [Options](adapters/css/options.md) — every option with an example.
- [JSON](adapters/json.md) (experimental) — the theme as data.
- DTCG (experimental)
  - [Export](adapters/dtcg/export.md) — the files for a design tool, and the profile.
  - [Import](adapters/dtcg/import.md) — a design tool's file back into a raw theme.
- Custom
  - [Write an adapter](adapters/custom/write-an-adapter.md) — a walkthrough from a small working adapter.
  - [The contract](adapters/custom/contract.md) — the spec, the call and the model.
  - [Test it](adapters/custom/test-it.md) — check an adapter against the model.

## Reference

- [CLI](reference/cli.md) — the commands and their flags.
- [Config](reference/config.md) — every key of `refract.config.ts` and every adapter's options.
- [`refract migrate`](reference/migrate.md) — the command that converts a 0.1 theme.
- Formats: the [manifest format](adapters/every-build.md#the-manifest).

## Guides

- [Monorepo, deploy and Docker](guides/monorepo-deploy-docker.md) — one theme in a monorepo, in CI and in a container.
- [Migrate from 0.1](guides/migrate-from-0.1.md) — running `refract migrate`, reading its report, what 0.2.0 does not build yet.

## Writing a page

`pnpm docs:check` keeps the pages honest: links and anchors resolve, rule ids are unique, and every code block that claims to be a theme, a config or app code compiles.

Rules a page states are marked `<a id="rule-<words>"></a>` right before their paragraph; link to them as `page.md#rule-<words>`. A code block's fence says what the check does with it:

| fence | the check |
| --- | --- |
| `ts theme`, `json theme` | type-check, then build with the CSS adapter as the app `acme-web` (the prefix is `acme`); add `expect=<code>,<code>` to allow listed warnings. A JSON theme needs `"format": 2` |
| `ts config` | type-check, then `checkConfig`; `expect=` as above |
| `ts`, `tsx` | type-check, with `@refract-theme/…` read from the build of the nearest `ts theme` or `json theme` block before it on the page, else from the worked example's build (prefix `df`); a failure says which. `ts continues` joins the previous `ts` block of the page. JSX is checked for Refract's imports and calls only, not for element or prop names |
| `html` | every `acme-…` class and `data-acme-…` attribute (and its value, where the manifest lists values) must be in the manifest of that same build (failure `markup`). With no theme block before it, the worked example's manifest answers under its own prefix `df`, so `acme-…` names are not checked |
| `css output` | must be a contiguous run of rules of that build's `theme.css`: same selectors and declarations, same order, whitespace ignored (failure `output`, naming the first rule that differs) |
| `css`, `sh`, `bash`, `txt`, `dockerfile`, `jsonc`, `json`, none, other languages | not compiled |
| `typescript`, `js`, `jsx`, `javascript`, `mjs` | fail: write `ts` or `tsx` |

Skip a block with `<!-- docs-check: skip <reason> -->` on the line right before it; the reason is required and listed in the output.

The check builds from `packages/*/dist`: when a `src` file is newer than its `dist`, it stops with exit 2 and asks for `pnpm -r build`.
