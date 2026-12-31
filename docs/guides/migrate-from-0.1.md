# Migrate from 0.1
<!-- template: guide -->

Move a Refract 0.1 theme to 0.2 in one command, then read its report. A 0.1 `theme.config.ts` goes in; `theme.json`, `refract.config.ts` and `migrate-report.md` come out beside it.

<!-- diagram: migrate -->

<a id="rule-migrate-what-changed"></a>
**What changed.**

- The packages are under a new scope: `@theme-registry/refract*` is now `@refractkit/*` (core is `@refractkit/core`), and each package has its own version ([Packages and versions](../start/packages-and-versions.md)).
- 0.1 gets no new releases and is deprecated after 0.2.0, but it stays installable. The MCP server, the Figma bridge and the skills are only in 0.1 for now. The SCSS and styled-components adapters are in 0.2 ([SCSS](../adapters/scss/start.md), [styled-components](../adapters/styled-components/start.md)); [what `migrate` says about 0.1's styled-components](../reference/migrate.md#rule-migrate-styled).
- A theme is a `"format": 2` theme in TypeScript or JSON: variants are plain keys beside the base, a mode is the token's `modes` table, and a component with one recipe is one part.
- `refract init` does the setup, and the output is the `./refract/` folder with the `@refract-theme` alias.
- The commands `lint`, `diff`, `names`, `add`, `requires`, `skills` and `serve`, and the keys `presets` and `fluid`, are not in 0.2: [the list](../reference/cli.md#rule-cli-not-yet).

<a id="rule-migrate-one-line"></a>
**Convert the theme once.** Give `refract migrate` your 0.1 build config (or a raw theme file). It needs Node 22.18 or later, and it never edits your 0.1 files. Commit or branch first, then run one line, with nothing installed:

```sh
npx @refractkit/migrate theme.config.ts
```

With Yarn 2 or newer, `dlx` installs no peers, so name both packages (`-p` adds a package to the temporary install, `yarn dlx -p <package> <binary>`). Yarn 1 has no `dlx`: use the `npx` line above or the two-package install below.

```sh
yarn dlx -p @refractkit/core -p @refractkit/migrate refract-migrate theme.config.ts
```

or install the packages the config names and run it through the `refract` command:

```sh
npm install -D @refractkit/core @refractkit/css @refractkit/migrate
npx refract migrate theme.config.ts
```

It writes `theme.json`, `migrate-report.md` and, from a build config, `refract.config.ts`, beside your files and never over them. To migrate a raw `theme.json` in place, give `--out` another path.

<a id="rule-migrate-read-report"></a>
**Read the report.** Nothing is dropped silently: each 0.1 feature is converted, or listed in `migrate-report.md` with its file, line and what to do (decisions to make, colours that changed by more than ΔE 2, names to rename in your CSS, what 0.2.0 does not build yet). Work down it, move the report out of the project, install each adapter the config names, then `npx refract build` and `npx refract check`. A walkthrough on a real report is in [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md) in the repository, and every flag, file and exit code is in [`refract migrate`](../reference/migrate.md).

The full guide is MIGRATING.md; [the changelog](https://github.com/refractkit/refract/blob/main/CHANGELOG.md#020) lists what changed.

## Next steps

- [`refract migrate`](../reference/migrate.md): Every flag, the files it writes, its exit codes and the axis map.
- [Getting started](../start/getting-started.md): Everything after the move, from the first build to a styled button.
