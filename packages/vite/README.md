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

In a Storybook that builds with Vite, add it in `.storybook/main.ts`: `viteFinal: async (config) => ({ ...config, plugins: [...(config.plugins ?? []), refract()] })`.

## What it does

- Runs `refract build` once at start (dev and `vite build`), then in dev rebuilds on every save of the config, the theme or a file the build read. Unchanged files are not rewritten.
- An invalid theme: in dev its messages show in the error overlay and the server keeps serving the last output; the next valid save clears the overlay. `vite build` fails with the messages.
- Under Vitest it builds once and does not watch; an invalid theme fails the run.
- Adds every package in the manifest's `peers` to `resolve.dedupe`, and the folder of a manifest outside the app to `server.fs.allow`.
- Peers on `@refractkit/core` at the release line it was built against (`^0.2.0`) and on `vite` 5 to 8. Another core line is an error naming both versions.

It adds no transform: the theme's CSS and helpers are imported through the `@refract-theme` alias `init` writes.

## Options

| Option | Default | |
|---|---|---|
| `cwd` | Vite's `root` | the app's folder, where `refract.config.*` and the theme are read |
| `only` | all | a theme or adapter instance name, or a list: `refract build --only` |

The plugin runs core's own `refract` command from the `@refractkit/core` installed in the app (`node_modules/@refractkit/core`), so the theme is never loaded into the dev server's process.
