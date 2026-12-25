# Moving from Refract 0.1 to 0.2

0.2 is published under a new scope, `@refractkit/*` (core is `@refractkit/core`), and each package versions on its own.
The 0.1 packages (`@theme-registry/refract` and its adapters) get no new releases; they are deprecated after 0.2.0 and
stay installable.

**Convert your theme once.** Install the core and the migrate package, then give `refract migrate` your 0.1 build config
(or a raw theme file); install each adapter the config names (`@refractkit/css` at least, as [the guide](docs/guides/migrate-from-0.1.md#install-the-adapters-the-config-names) does):

```sh
npm install -D @refractkit/core @refractkit/css @refractkit/migrate
npx refract migrate theme.config.ts
```

`npx @refractkit/migrate theme.config.ts` does the same in one line, without adding the packages to the project first.

It writes `theme.json`, `migrate-report.md` and, from a build config, `refract.config.ts`, beside your files and never over
them. Nothing is dropped silently: each 0.1 feature is converted, or listed in the report with its file, line and what to do.
To migrate a raw `theme.json` in place, give `--out` another path: the output is never the input, and the message says so. Review the diff, fix what the report lists, then `npx refract build`.

Not in 0.2.0: the SCSS adapter, the styled-components adapter, the MCP server, the Figma bridge and the skills (they stay
on 0.1 for now), and the keys `utilities`, `presets` and `fluid` (skipped with a warning that names them).

The walkthrough, with a real report: [the 0.1 → 0.2 guide](docs/guides/migrate-from-0.1.md). What changed:
[CHANGELOG.md](CHANGELOG.md#020).
