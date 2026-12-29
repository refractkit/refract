# @refractkit/next

The Refract plugin for Next.js. It builds your theme when `next dev` or `next build` starts, rebuilds on save, shows an invalid theme (in Next's error overlay with webpack, in the terminal with Turbopack), and aliases the packages the theme's output imports.

`refract init` installs it and wraps your config for you in a Next app. By hand:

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

## What it does

- Runs `refract build` in the Next process (core's `@refractkit/core/node`; no child process): `next dev` builds once, then rebuilds on every save of the config, the theme or a file the build read; `next build` builds once and fails with the messages on an invalid theme; `next start` and every other phase do nothing. Unchanged files are not rewritten.
- One process builds and watches: Next loads the config more than once, and the later loads share the first one's result; a process Next forks afterwards inherits a marker in its environment (`REFRACT_NEXT_OWNER_*`) and builds nothing.
- An invalid theme in dev: webpack shows the messages as a compilation error in Next's overlay and clears it on the next valid save; Turbopack has no build hook, so the terminal gets `[refract] the theme is invalid; the last output is kept:` with the messages, then `[refract] the theme is valid again: rebuilt`, and each warning once. The server keeps serving the last output.
- Adds every package in the manifests' `peers` to webpack's `resolve.alias` and to `turbopack.resolveAlias` (the app's copy); a key your config already has is never replaced. `turbopack` is always set (at least `{}`), as Next 16 refuses a `webpack` key beside none.
- Under Vitest it builds once and does not watch; an invalid theme fails the run.
- Peers on `@refractkit/core` at the range this package publishes and on `next` 15.3 or later. Another core line is an error naming both versions.

It adds no transform: the theme's CSS and helpers are imported through the `@refract-theme` alias `init` writes. A webpack-based Storybook (`@storybook/nextjs`) gets no plugin: it relies on `prebuild` and `refract build --watch`.

## Options

| Option | Default | |
|---|---|---|
| `cwd` | the folder Next runs in | the app's folder, where `refract.config.*` and the theme are read |
| `only` | all | a theme or adapter instance name, or a list: `refract build --only` |
