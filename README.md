# Refract

[![CI](https://github.com/refractkit/refract/actions/workflows/ci.yml/badge.svg)](https://github.com/refractkit/refract/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@refractkit/core)](https://www.npmjs.com/package/@refractkit/core)
[![license](https://img.shields.io/npm/l/@refractkit/core)](LICENSE)

Refract turns one theme file into the formats your stack needs; the CSS, SCSS, styled-components and JSON (stable) and DTCG (experimental) adapters ship today. CSS has variables for your tokens, one class
per component and attributes for its variations; JSON and DTCG are data for scripts and design tools (both
experimental in 0.2), and any other format comes through an adapter. You write the theme once; the `refract` command builds it, and an adapter prints each format. Docs: **[refractkit.com](https://refractkit.com)**.

> **Status: 0.2 (`0.x`).** Published on npm under `@refractkit/*`; each package versions on its own. Pin exact
> versions through `0.x`. Coming from 0.1: [MIGRATING.md](MIGRATING.md) and [the short guide](docs/guides/migrate-from-0.1.md).

## Quick start

You need Node 22.18 or later. Run one command in your app's folder (Next.js, Vite or a plain HTML page; under pnpm use `pnpm dlx`, under Yarn 2 or newer `yarn dlx`, instead of `npx`; Yarn 1 uses `npx`):

```sh
npx @refractkit/core init
```

It installs `@refractkit/core` and the CSS adapter `@refractkit/css`, writes `theme.ts`, the file you edit, and a small
`refract.config.ts`, adds the scripts that build the theme (`prepare`, `theme:build`), makes your `dev` rebuild it on every save (with the plugin for Vite or Next 16, with `refract dev` elsewhere), runs the first build into
`./refract/`, and links `theme.css` from your layout or entry:

```ts
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

`--theme-format`, `--config-format` and `--adapter` choose the file formats and the adapters, for example `npx @refractkit/core init --theme-format json --adapter css,dtcg`; `init --help` lists every flag.

Each token is a CSS variable, with the prefix from your `package.json` name (`acme-web` → `acme`):

```css
.hero {
  color: var(--acme-color-brand);
  padding: var(--acme-spacing);
}
```

`npx refract build` rebuilds the CSS by hand; `init` also adds it before your app's `build` script, so `npm run build` rebuilds the theme first. [Getting started](docs/start/getting-started.md) goes on
to a styled button.

## Packages

| Package | What it is | Version |
| --- | --- | --- |
| `@refractkit/core` | core and the `refract` command; its output interface (`/adapter`) is frozen from 0.2.4 | 0.2.0 |
| `@refractkit/css` | CSS adapter | 0.2.0 |
| `@refractkit/scss` | SCSS adapter | 0.2.5 |
| `@refractkit/styled-components` | styled-components adapter | 0.2.6 |
| `@refractkit/json` | JSON adapter | 0.2.0 |
| `@refractkit/conformance` | the test suite for an adapter of your own | 0.2.4, experimental through 0.2.x |
| `@refractkit/dtcg` | DTCG adapter | 0.2.0, experimental through 0.2.x |
| `@refractkit/dtcg-import` | DTCG importer | 0.2.0, experimental through 0.2.x |
| `@refractkit/migrate` | `refract migrate`, 0.1 to 0.2 | 0.2.0, experimental through 0.2.x |
| `@refractkit/starter` | the starter theme | 0.2.0 |
| `@refractkit/tools` | `refract audit` and `explain` | 0.2.0, experimental through 0.2.x |
| `@refractkit/manifest` | a stub: importing it throws "link your theme's manifest: run `refract init`" | 0.2.0 |
| `@theme-registry/refract-styled-components` | styled-components adapter | **0.1 only** (`@theme-registry/refract@^0.1`); the 0.2 package is [`@refractkit/styled-components`](docs/adapters/styled-components/start.md) |
| `@theme-registry/refract-mcp` | MCP server | **0.1 only**; `@refractkit/mcp` planned |
| `@theme-registry/refract-figma` | Figma bridge | **0.1 only**; `@refractkit/figma` planned |

## Versioning

Each package versions on its own, all on the npm `latest` tag. Release history: **[CHANGELOG.md](CHANGELOG.md)** · mechanics + policy: **[RELEASING.md](RELEASING.md)**.

## Documentation

- **[Getting started](docs/start/getting-started.md)** and **[the first hour](docs/start/first-hour.md)**, the **[glossary](docs/start/glossary.md)**.
- Adapters: [how they work](docs/adapters/how-adapters-work.md), [CSS](docs/adapters/css/start.md), [SCSS](docs/adapters/scss/start.md), [manifest](docs/adapters/every-build.md#the-manifest), [JSON](docs/adapters/json.md), [DTCG](docs/adapters/dtcg/export.md), [write an adapter](docs/adapters/custom/write-an-adapter.md).
- Reference: [CLI](docs/reference/cli.md), [config](docs/reference/config.md), [`refract migrate`](docs/reference/migrate.md).
- Guides: [CI](docs/guides/ci.md), [migrate from 0.1](docs/guides/migrate-from-0.1.md), [monorepo and Docker](docs/guides/monorepo-deploy-docker.md).
- **[docs/README.md](docs/README.md)** lists the pages; **[AGENTS.md](AGENTS.md)** is the orientation for AI coding agents.

## Background

refract didn't start as a library. It started as the infrastructure behind a **flagship site and ~130
sister sites** that shared one administration and one foundation — each differing in little more than its
colour palette and logo, none allowed to drift in look and feel. The frontends were Next.js +
styled-components on a shared CMS-backed admin, templates loaded lazily, one style-guide driving them
all. That pattern — **one base theme, many brands, override only what's yours** — went on to run a
multi-brand media group, a pan-European NGO network, and a multi-identity civic institution.

Those estates ran on a UI-focused theme registry: a main theme plus child themes that override whatever they need,
consumed at runtime or as a prebuilt library. What it never standardized were the **foundations** — the
layout system (grids, columns, spacing), the media/breakpoint model, and colour/type synthesis — solved
well but ad-hoc, project by project. refract is those foundations, taken from what actually worked, made
solid and **format-neutral**, and made to **show their work** (WCAG `audit`) before
anything ships. **The idea has the better part of a decade of production behind it; the package itself is
new** — a clean, standardized rewrite that earns its own miles (see the test suite and size budgets).

## License

MIT © Petyo Stoyanov
