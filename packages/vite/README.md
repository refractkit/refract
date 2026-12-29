# @refractkit/vite

The Refract plugin for Vite. It builds your theme when the dev server or `vite build` starts, rebuilds on save, shows an invalid theme in Vite's error overlay, and dedupes the packages the theme's output imports.

`refract init` installs it and writes the line for you in a Vite app. By hand:

```sh
pnpm add -D @refractkit/vite
```

```ts
// vite.config.ts
import { refract } from "@refractkit/vite";

export default defineConfig({ plugins: [refract()] });
```

The plugin only builds and watches: `init` also writes the theme, the config, the `prepare` and `prebuild` scripts and the `@refract-theme` alias. Keep `prebuild`, because `tsc` runs before the plugin has written the theme's types.

In a Storybook that builds with Vite and has no wired `vite.config`, add it in `.storybook/main.ts` (a Storybook on a Vite app reads the app's `vite.config`; with `refract()` in both, the later one does nothing): `viteFinal: async (config) => ({ ...config, plugins: [...(config.plugins ?? []), refract()] })`.

## What it does

- Runs `refract build` in the Vite process (core's `@refractkit/core/node`; no child process): once per start (the dev server's first build is the first run of its watch, `vite build` and Vitest build once, `vite preview` builds nothing), then in dev rebuilds on every save of the config, the theme or a file the build read. Unchanged files are not rewritten.
- Logs to the terminal (Vite's logger): a failed build, its recovery and every warning, in dev and in `vite build`.
- An invalid theme: in dev its messages show in the terminal and in the error overlay and the server keeps serving the last output; the next valid save clears the overlay. `vite build` fails with the messages.
- Under Vitest it builds once and does not watch; an invalid theme fails the run.
- Adds every package in the manifests' `peers` to `resolve.dedupe`, and an output folder outside the app to `server.fs.allow`; when a save changes either, the dev server restarts.
- One watch per project folder: a restarted server takes it over, so two never run at once.
- Peers on `@refractkit/core` at the range this package publishes and on `vite` 5 to 8. Another core line is an error naming both versions.

It adds no transform: the theme's CSS and helpers are imported through the `@refract-theme` alias `init` writes.

## Options

| Option | Default | |
|---|---|---|
| `cwd` | Vite's `root` | the app's folder, where `refract.config.*` and the theme are read |
| `only` | all | a theme or adapter instance name, or a list: `refract build --only` |

The plugin calls `build` and `watch` of the `@refractkit/core/node` installed in the app (`node_modules/@refractkit/core`): the same build as `refract build`, no second compiler in the plugin.
