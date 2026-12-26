# Your framework

Refract works with the framework you already use: the theme is one file and the build prints the same CSS for every
framework, so what changes from one to the next is one import line and the command that rebuilds on save. `refract init`
detects your framework and wires what it can; this page says what it does for each, and what is yours to add.

| Framework | `init` sets up | The CSS import, and where | `dev` |
| --- | --- | --- | --- |
| Next.js (app router) | the `@refract-theme` alias in the tsconfig, the import, the build scripts | `import "@refract-theme/theme.css"` in `app/layout.tsx` (or `src/app/`) | wraps `next dev` as `refract dev -- next dev` |
| Next.js (pages router) | the same | the same import in `pages/_app.tsx` | wraps `next dev` |
| Vite (React, Vue, Svelte, Solid, Preact…) | the alias in the tsconfig and in `vite.config`, the import, the build scripts | `import "@refract-theme/theme.css"` first in `src/main.ts` (or `.tsx`, `.js`, `.jsx`) | wraps `vite` as `refract dev -- vite` |
| Astro | the build scripts and the `dev` wrap; the import and the alias are yours | `import "./refract/theme.css"` in your base layout's frontmatter | wraps `astro dev` |
| Nuxt | the build scripts; the import and the alias are yours | `./refract/theme.css` in the `css` list of `nuxt.config.ts` | not wrapped: run `npx refract build --watch` beside `nuxt dev` |
| SvelteKit | the build scripts and the `dev` wrap; the import and the alias are yours | `import "../refract/theme.css"` in the script of `src/routes/+layout.svelte` | wraps `vite dev` |
| Remix | the build scripts; the import and the alias are yours | `import "./refract/theme.css"` (relative to the file) in `app/root.tsx` | not wrapped: run `npx refract build --watch` beside it |
| Angular | the build scripts; the import and the alias are yours | `"refract/theme.css"` in the `styles` list of `angular.json` | not wrapped: run `npx refract build --watch` beside `ng serve` |
| Plain HTML | the build scripts and a `<link>` in `index.html` | `<link rel="stylesheet" href="/refract/theme.css">` in the `<head>` | no dev script: run `npx refract build --watch`, and serve the folder |

`init` prints the lines it leaves to you, under "do this yourself for now", with the relative path filled in; its
`--dry-run` prints the whole plan and writes nothing, so you can see your row before you run it
([what `init` changes](../reference/cli.md#rule-init-change-list)). Where the table gives a relative path, count the folders from the importing file
(`../refract/theme.css` one folder down).

> **Good to know:** The Astro, Nuxt, SvelteKit, Remix and Angular lines are the usual places for a stylesheet in those
> frameworks. `init` does not edit their files, and prints the path that works from the app's folder.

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

## Next steps

- [Getting started](getting-started.md): Run `init` and style a button, in three steps.
- [CSS › Start](../adapters/css/start.md): See the files the build writes and what each is for.
- [Loading less](../adapters/css/loading-less.md): Load a page with no bundler, a file per component, or the fonts on their own.

### Reference

- [CLI › init](../reference/cli.md#refract-init): What `init` changes, its flags and `--dry-run`.
- [Config › alias](../reference/config.md): The `alias` key of `refract.config.ts`.
