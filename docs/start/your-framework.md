# Your framework

Refract works with the framework you already use: the theme is one file and the build prints the same CSS for every
framework, so what changes from one to the next is one import line and the command that rebuilds on save. `refract init`
detects your framework and wires what it can; this page says what it does for each, and what is yours to add.
Vite and Next 16 have a plugin that builds and watches the theme inside your own `dev` and `build`
([Vite](#the-vite-plugin), [Next](#the-next-plugin)). Everything else uses [the scripts](#other-bundlers).
An app styled in Sass loads the theme from a `.scss` file instead: `init --adapter scss` wires it ([SCSS](../adapters/scss/start.md)). An app written with styled-components takes `init --adapter styled-components` ([styled-components](../adapters/styled-components/start.md)).

| Framework | `init` sets up | The CSS import, and where | `dev` |
| --- | --- | --- | --- |
| Next.js (app router) | the `@refract-theme` alias in the tsconfig, `@refractkit/next` and `withRefract(…)` around the export of `next.config` ([below](#the-next-plugin)), the import, the build scripts | `import "@refract-theme/theme.css"` in `app/layout.tsx` (or `src/app/`) | Next 16: not wrapped, the Next plugin builds and watches inside `next dev`. Below 16: no plugin, wraps `next dev` |
| Next.js (pages router) | the same | the same import in `pages/_app.tsx` | not wrapped, as above |
| Vite (React, Vue, Svelte, Solid, Preact…) | the alias in the tsconfig and in `vite.config`, `@refractkit/vite` and `plugins: [refract()]` in `vite.config` ([below](#the-vite-plugin)), the import, the build scripts | `import "@refract-theme/theme.css"` first in `src/main.ts` (or `.tsx`, `.js`, `.jsx`) | not wrapped: the Vite plugin builds and watches inside `vite` |
| Astro | the build scripts and the `dev` wrap; the import and the alias are yours | `import "../../refract/theme.css"` in the frontmatter of your base layout, `src/layouts/Layout.astro` | wraps `astro dev` |
| Nuxt | the build scripts; the import and the alias are yours | `./refract/theme.css` in the `css` list of `nuxt.config.ts` | not wrapped: run `npx refract build --watch` beside `nuxt dev` |
| SvelteKit | the build scripts and the `dev` wrap; the import and the alias are yours | `import "../../refract/theme.css"` in the script of `src/routes/+layout.svelte` | wraps `vite dev` |
| Remix | the build scripts; the import and the alias are yours | `import "../refract/theme.css"` in `app/root.tsx` | not wrapped: run `npx refract build --watch` beside it |
| Angular | the build scripts; the import and the alias are yours | `"refract/theme.css"` in the `styles` list of `angular.json` | not wrapped: run `npx refract build --watch` beside `ng serve` |
| Plain HTML | the build scripts and a `<link>` in `index.html` | `<link rel="stylesheet" href="/refract/theme.css">` in the `<head>` | no dev script: run `npx refract build --watch`, and serve the folder |
| A JavaScript app (no `tsconfig.json`) | the build scripts and the import; with a `vite.config` the alias is wired there and the import uses it, with none the import is relative; the token types are not wired either way | `import "@refract-theme/theme.css"` first in the entry, or with no `vite.config` `import "../refract/theme.css"` (the path from that file) | as Vite |
| A headless library (a package with `exports` and no `index.html`, or a peer dependency on a UI framework) | the theme and the first build; its own wiring is not available yet, and it prints what is yours: add `refract/` to `.gitignore`, run `refract build` before the library's build script, and map `@refract-theme` in the tsconfig `paths` if you want that import name | none: the library's own build reads `./refract/` | none |

For Astro, SvelteKit and Remix `init` prints one general line under "do this yourself for now": add the import yourself, map `@refract-theme` and add `theme.tokens.d.ts` to the tsconfig `include`. It names no file, so this table is the place to look. For Angular it names the `styles` list of `angular.json`, and for Nuxt the `css` list of `nuxt.config.ts`, and then gives the same two lines; each row gives the path for the file it names, counted from that file to `./refract/`.
`init --dry-run` prints the whole plan and writes nothing, so you can see your row before you run it
([what `init` changes](../reference/cli.md#rule-init-change-list)). Where a path of yours is deeper or shallower, count the folders from the importing file
(`../refract/theme.css` one folder down).

> **Good to know:** The Astro, Nuxt, SvelteKit, Remix and Angular lines are the usual places for a stylesheet in those
> frameworks. `init` does not edit their files. In a JavaScript app with no `tsconfig.json` it writes the relative import and says `keep tsconfig.json (none found (a plain JS app): the @refract-theme alias and the token types are not wired)`.

<a id="rule-init-detect"></a>
`init` reads the project to choose a row, in this order: `next` is Next.js; then `astro`, `nuxt`, `@sveltejs/kit`, `@remix-run/*` and `@angular/core`; then `vite` or a `vite.config` is Vite (a SvelteKit app has `vite` and is SvelteKit, because it is tested first); a package with `exports` and no `index.html`, or a peer dependency on a UI framework, is a headless library; anything else is plain. It also picks the package manager from `packageManager`, then the lock file, then the command that ran it. With no `package.json` it stops (`cli.init-no-package`, exit 2): run `npm init -y` first.

## The Next plugin

<a id="rule-next-plugin"></a>
`init` installs `@refractkit/next` in a Next 16 app and wraps the export of `next.config.js`, `.mjs`, `.ts` or `.mts`, the first of these as Next picks it (it creates `next.config.ts`, or `.mjs` with no tsconfig, when there is none). Below Next 16 it installs no plugin, writes no config, keeps `refract dev -- next dev` and says why. A `withRefract` already sitting inside another wrapper is not edited: `init` prints the line that moves it out.

```txt
// next.config.ts
import type { NextConfig } from "next";
import { withRefract } from "@refractkit/next";

const nextConfig: NextConfig = {};

export default withRefract(nextConfig);
```

To add it by hand instead of running `init`, install it and wrap the config as above:

```sh
npm install -D @refractkit/core @refractkit/css @refractkit/next
```

The plugin only builds and watches. You also need a `theme.ts` and a `refract.config.ts` ([the config](first-hour.md#3-the-config)), the `prepare` and `prebuild` scripts from [Other bundlers](#other-bundlers) (keep your own `dev`), `refract/` in `.gitignore`, [the alias](#the-refract-theme-alias-by-hand) and the CSS import from the table. Without `prebuild`, a fresh clone can fail in `tsc`, which runs before the plugin has written the theme's types.

`withRefract(nextConfig, options?)` takes the config as an object or as Next's function form (`(phase, { defaultConfig }) => config`, sync or async) and returns the function form. It runs `refract build` for you, in the Next process (no child process, nothing left running when you stop `next dev`): `next dev` builds once and then rebuilds on every save of the config, the theme or a file it imports; `next build` builds once and fails with the messages on an invalid theme; `next start` and every other phase and command (`next typegen`, `next upgrade`, `next test`, `next request-insights`, a custom server) do nothing: they get your config untouched. Next loads the config more than once (Turbopack twice in the dev server), and the plugin builds and watches in one process only: later loads share the first one's result. It adds no transform; the import still resolves through the alias. It also:

- shows an invalid theme's messages where your bundler shows errors: with webpack (`next dev --webpack`) as a compilation error in Next's error overlay, cleared by the next valid save; with Turbopack (Next 16's default), which has no build hook, in the terminal (`[refract] the theme is invalid; the last output is kept:` and the messages, then `[refract] the theme is valid again: rebuilt`, and each warning once; webpack gets the warnings as compilation warnings). The server keeps serving the last output either way;
- under Vitest builds once, does not watch, and fails the run on an invalid theme;
- adds every package in the manifests' `peers` except `react` and `react-dom` (Next resolves one React per layer) to webpack's `resolve.alias` and to `turbopack.resolveAlias`, resolved from the app's folder; a key your config already has is never replaced. It always sets `turbopack` (at least `{}`): Next 16 refuses a `webpack` key beside none. When the peers change while `next dev` runs, it prints `[refract] restart next dev to pick up …`;
- sets `experimental.webpackBuildWorker: true` unless you set it or have a `webpack` function of your own (the plugin's `webpack` key would otherwise turn the build worker off);
- peers on `@refractkit/core` at the range its own `package.json` publishes: another line is an error naming both versions.

<a id="rule-next-invalid"></a>
**When the theme is invalid.** In `next dev`, the message names the file, the key and a fix:

```txt
[refract] the theme is invalid; the last output is kept:
theme.ts: error[shape.unknown-key] colorz in theme: unknown key in the top level; did you mean "colors"?
```

`next build` run on its own fails with `[refract] the theme is invalid:` and the same lines. `npm run build` stops earlier, in `prebuild`, with `refract build`'s own report of the same problem.

<a id="rule-next-limits"></a>
**Known limits.**

- With Turbopack (the default in Next 16), a failed theme shows in the terminal only, not in an error overlay in the browser.
- A custom Next server gets no build and no watch. Run `npx refract build --watch` beside it ([Other bundlers](#other-bundlers)).

`withRefract` returns a function, so it has to be the **outermost** wrapper: a wrapper around it gets a function it cannot spread, and the whole config is silently dropped.

```txt
// wrong: the bundle analyzer spreads a function
export default withBundleAnalyzer({ enabled })(withRefract(nextConfig));
// right
export default withRefract(withBundleAnalyzer({ enabled })(nextConfig));
```

The same holds the other way round: if your config is itself a function, a wrapper inside `withRefract` cannot spread it either; wrap what the function returns (`withRefract((phase, context) => withBundleAnalyzer({ enabled })(config))`). The result is not a `NextConfig`, so `const config: NextConfig = withRefract(…)` is a type error: annotate the object you pass in, and leave the result to be inferred (or write `ReturnType<typeof withRefract>`).

`withRefract` takes two options, both optional: `cwd` (the app's folder, default the folder Next runs in) and `only` (a theme or adapter instance name, or a list, as `refract build --only`). A webpack-based Storybook (`@storybook/nextjs`) gets no plugin: it relies on `prebuild` and `refract build --watch`. Keep `prebuild`: the second build is a no-op because unchanged files are not rewritten, and `tsc` still needs the output.

## The Vite plugin

<a id="rule-vite-plugin"></a>
`init` installs `@refractkit/vite` in a Vite app (and in an app whose Storybook builds with Vite) and writes it into the config:

```txt
// vite.config.ts
import { refract } from "@refractkit/vite";

export default defineConfig({ plugins: [react(), refract()] });
```

To add it by hand instead of running `init`, install it and add `refract()` to the plugins:

```sh
npm install -D @refractkit/core @refractkit/css @refractkit/vite
```

The plugin only builds and watches. You also need a `theme.ts` and a `refract.config.ts` ([the config](first-hour.md#3-the-config)), the `prepare` and `prebuild` scripts from [Other bundlers](#other-bundlers) (keep your own `dev`), `refract/` in `.gitignore`, [the alias](#the-refract-theme-alias-by-hand) and the CSS import from the table. Without `prebuild`, a fresh clone can fail in `tsc`, which runs before the plugin has written the theme's types.

<a id="rule-vite-invalid"></a>
**When the theme is invalid.** In `vite`, the terminal and the error overlay in the browser show the file, the key and a fix, and the page keeps the last good styles:

```txt
[refract] the theme is invalid; the last output is kept:
theme.ts: error[shape.unknown-key] colorz in theme: unknown key in the top level; did you mean "colors"?
```

`vite build` run on its own fails with `[refract] the theme is invalid:` and the same lines. `npm run build` stops earlier, in `prebuild`, with `refract build`'s own report of the same problem.

In a Storybook with the Vite builder and no wired `vite.config`, `init` adds `viteFinal: async (config) => ({ ...config, plugins: [...(config.plugins ?? []), refract()] })` to `.storybook/main.ts` (a `viteFinal` you already have gets a printed line: add `refract()` to the plugins it returns). A Storybook on a Vite app reads the app's `vite.config`, which already has the plugin, so it gets no `viteFinal`; if both have one, the later `refract()` does nothing, and the build still runs once. A Storybook on webpack (`@storybook/nextjs`) is left to `refract build --watch`.

The plugin runs `refract build` for you, in the Vite process (no child process, nothing left running when you stop `vite`): once per start (the dev server's first build is the first run of its watch; `vite build` and Vitest build once; `vite preview` builds nothing), and in dev again on every save of the config, the theme or a file it imports. It adds no transform; the import still resolves through the alias. It also:

- logs a failed build, its recovery and every warning to the terminal (Vite's logger), in dev and in `vite build`, and shows an invalid theme's messages in Vite's error overlay while the server keeps serving the last output; the next valid save clears the overlay. `vite build` fails with the messages. A fresh clone whose theme is invalid starts the server, shows the messages, and the imports of the output fail until a valid save;
- under Vitest builds once, does not watch, and fails the run on an invalid theme;
- adds every package in the manifests' `peers` to `resolve.dedupe`, and an output folder outside the app to `server.fs.allow`; when a save changes either, the dev server restarts itself;
- peers on `@refractkit/core` at the range its own `package.json` publishes: another line is an error naming both versions.

`refract()` takes two options, both optional: `cwd` (the app's folder, default Vite's `root`) and `only` (a theme or adapter instance name, or a list, as `refract build --only`). Keep `prebuild`: the second build is a no-op because unchanged files are not rewritten, and `tsc` still needs the output.

## Other bundlers

<a id="rule-other-bundlers"></a>
Vite and Next 16 have their own plugin, above. With any other bundler or server, and with Next below 16, three scripts in
`package.json` build the theme, and you add the CSS import yourself where the table says `init` does not:

```json
{
  "scripts": {
    "prepare": "refract build --soft || exit 0",
    "prebuild": "refract build",
    "dev": "refract dev -- astro dev"
  }
}
```

- `prepare` builds the theme after an install, so a fresh clone has its files. It never fails the install.
- `prebuild` builds before your `build` script and stops it when the theme is invalid.
- `refract dev -- <your dev command>` rebuilds on every save and runs your command. `init` writes it when your `dev` is one plain command (here `astro dev`).
- When your `dev` is not one plain command, or you have a custom server, run `npx refract build --watch` in a second terminal.

[`refract dev`](../reference/cli.md#rule-dev) has the details.

## The @refract-theme alias by hand

<a id="rule-refract-theme-alias"></a>
`@refract-theme` is an alias for the folder the build writes, `./refract/` (or the config's `out`):
`@refract-theme/theme.css` is `./refract/theme.css`, and `@refract-theme/components/button` is
`./refract/components/button`. It keeps an import the same from any file of the app. `init` wires it for Next.js
(tsconfig `paths`) and for Vite apps of any UI library, Vue included (tsconfig `paths` for the types, and
`resolve.alias` in `vite.config`, unless the config already reads `paths` through `vite-tsconfig-paths` or
`resolve.tsconfigPaths`). Anywhere else the relative path always works, and a helper import
(`@refract-theme/components/button`) needs the alias or a relative path too.

To add the alias by hand, add the two `paths` to the tsconfig that checks your app, so the editor and the types find
the folder:

```json
{ "compilerOptions": { "paths": { "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] } } }
```

and tell the bundler. For Vite, the alias in `vite.config.ts`:

```txt
import { fileURLToPath } from "node:url";

// in vite.config.ts, under defineConfig({ … })
resolve: { alias: { "@refract-theme": fileURLToPath(new URL("./refract", import.meta.url)) } }
```

Add `theme.tokens.d.ts` to the tsconfig's `include` if it does not match already (the default `include` does). Another
bundler has its own alias setting, and the path is `./refract`. A second theme with no scope gets its own alias,
`@refract-<name>`.

## Editor setup

<a id="rule-editor-setup"></a>
Three lines make the editor know your theme. `init` does the first; the other two are yours.

- **Token types.** `init` adds `theme.tokens.d.ts` to the tsconfig `include`, so `ref("colors.brand")` completes and a wrong path is a type error. By hand, add `"theme.tokens.d.ts"` to the `include` of the tsconfig that checks `theme.ts`.
- **Variable names in CSS.** The build writes `refract/css-data.json`, VS Code's CSS custom data. Turn it on in `.vscode/settings.json`, and every `--acme-…` variable completes with its value on hover:

```json
{ "css.customData": ["./refract/css-data.json"] }
```

- **The config schema.** A JSON config names the schema file of `@refractkit/core`; a build accepts the key, and the editor completes the keys and flags a wrong one before you build. A JSON theme names its own, `theme.schema.json`, the same way ([Anatomy](../theme/anatomy.md)):

```json
{ "$schema": "./node_modules/@refractkit/core/schema/refract-config.schema.json" }
```

A TypeScript config needs neither: `satisfies RefractConfig` does the same. The schema's `$id` is `https://refractkit.com/schema/config.json`, and core exports the file as `@refractkit/core/config.schema.json` for tools that resolve a package path.

## Next steps

- [Getting started](getting-started.md): Run `init` and style a button, in three steps.
- [CSS › Add it to your app](../adapters/css/start.md): See the files the build writes and what each is for.
- [Loading less](../adapters/css/loading-less.md): Load a page with no bundler, a file per component, or the fonts on their own.

### Reference

- [CLI › init](../reference/cli.md#refract-init): What `init` changes, its flags and `--dry-run`.
- [Config › alias](../reference/config.md): The `alias` key of `refract.config.ts`.
