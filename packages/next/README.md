# @refractkit/next

The Refract plugin for Next.js. It builds your theme when `next dev` or `next build` starts, rebuilds on save, shows an invalid theme (in Next's error overlay with webpack, in the terminal with Turbopack), and aliases the packages the theme's output imports.

It needs Next 16. `refract init` installs it and wraps your config for you in a Next 16 app (below 16 it keeps `refract dev -- next dev` and says why). By hand:

```sh
pnpm add -D @refractkit/next
```

```ts
// next.config.ts
import type { NextConfig } from "next";
import { withRefract } from "@refractkit/next";

const nextConfig: NextConfig = {};

export default withRefract(nextConfig);
```

`withRefract` takes the config as an object or as Next's function form (`(phase, { defaultConfig }) => config`, sync or async) and returns the function form, which Next reads the phase from.

`withRefract` returns a function, so it has to be the **outermost** wrapper: a wrapper around it gets a function it cannot spread, and the whole config is silently dropped.

```txt
// wrong: the bundle analyzer spreads a function
export default withBundleAnalyzer({ enabled })(withRefract(nextConfig));
// right
export default withRefract(withBundleAnalyzer({ enabled })(nextConfig));
```

The same holds the other way round: if your config is itself a function, a wrapper inside `withRefract` cannot spread it either; wrap what the function returns (`withRefract((phase, context) => withBundleAnalyzer({ enabled })(config))`). The result is not a `NextConfig`, so `const config: NextConfig = withRefract(…)` is a type error: annotate the object you pass in, and leave the result to be inferred (or write `ReturnType<typeof withRefract>`).

## What it does

- Runs `refract build` in the Next process (core's `@refractkit/core/node`; no child process): `next dev` builds once, then rebuilds on every save of the config, the theme or a file the build read; `next build` builds once and fails with the messages on an invalid theme; `next start` and every other phase and command do nothing (`next typegen`, `next upgrade`, `next test`, `next request-insights` and a custom server included: they get your config untouched). Unchanged files are not rewritten.
- One process builds and watches: Next loads the config more than once, and the later loads share the first one's result; a process Next forks afterwards inherits a marker in its environment (`REFRACT_NEXT_OWNER_*`) and builds nothing while the first one lives. `next dev` prints `[refract] watching the theme` once.
- An invalid theme in dev: webpack shows the messages as a compilation error in Next's overlay and clears it on the next valid save; Turbopack has no build hook, so the terminal gets `[refract] the theme is invalid; the last output is kept:` with the messages, then `[refract] the theme is valid again: rebuilt`, and each warning once. The server keeps serving the last output. Warnings are warnings of the webpack compilation.
- Adds every package in the manifests' `peers` except `react` and `react-dom` (Next resolves one React per layer) to webpack's `resolve.alias` and to `turbopack.resolveAlias` (the app's copy); a key your config already has is never replaced. The same packages join `transpilePackages`, unless your `serverExternalPackages` names them: Turbopack would otherwise leave them outside the pages router's server bundle, a copy for each importer. `turbopack` is always set (at least `{}`), as Next 16 refuses a `webpack` key beside none. The aliases are read once: when the peers change, it prints `[refract] restart next dev to pick up …`.
- Sets `experimental.webpackBuildWorker: true` unless you set it or have a `webpack` function of your own: the plugin's `webpack` key would otherwise turn Next's build worker off.
- Under Vitest it builds once and does not watch; an invalid theme fails the run.
- Peers on `@refractkit/core` at the range this package publishes and on `next` 16. Another core line is an error naming both versions.

It adds no transform: the theme's CSS and helpers are imported through the `@refract-theme` alias `init` writes. A webpack-based Storybook (`@storybook/nextjs`) gets no plugin: it relies on `prebuild` and `refract build --watch`.

## Known limits

- With Turbopack (Next 16's default), a failed theme shows in the terminal only, not in an error overlay in the browser.
- A custom Next server gets no build and no watch: run `npx refract build --watch` beside it.

## Options

| Option | Default | |
|---|---|---|
| `cwd` | the folder Next runs in | the app's folder, where `refract.config.*` and the theme are read |
| `only` | all | a theme or adapter instance name, or a list: `refract build --only` |
