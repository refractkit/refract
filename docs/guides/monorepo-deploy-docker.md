# Monorepo, deploy and Docker
<!-- template: guide -->

One theme shared by several apps in a workspace: how to set it up, deploy an app, build it in Docker and keep committed output fresh in CI.

A single app needs none of this: [getting started](../start/getting-started.md) covers it. The examples use a pnpm workspace with a theme package `acme-ui` in `packages/ui` and an app `acme-web` in `apps/web`.

## The monorepo setup

<a id="rule-mono-theme-package"></a>
The theme is a source file shared like any other. Run `init` once from the workspace root, naming the theme package and
each app ([`--theme` and `--app`](../reference/cli.md)):

```sh
refract init --theme packages/ui --app apps/web
```

`init` lists every change before it writes it, as it does for [one app](../reference/cli.md#rule-init-change-list),
and `--dry-run` writes nothing. This is the list for the workspace above (the package manager's `install` line is left
out; the theme package already has a `tsconfig.json`, and the app is a Vite app):

```txt
refract init: a monorepo
packages/ui  (theme package, pnpm, prefix: acme)
  write     packages/ui/refract.config.ts  (adapters: []: the package prints nothing, its apps build their own output)
  keep      packages/ui/theme.ts  (exists: kept)
  edit      packages/ui/package.json  (script prepare)
            + "prepare": "refract build --soft || exit 0"
  edit      packages/ui/tsconfig.json  (compilerOptions.paths: the @refract-theme alias)
            + "paths": { "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] }
  keep      packages/ui/tsconfig.json  (include holds theme.tokens.d.ts, theme.ts)
  edit      packages/ui/.gitignore  (created)
            + # refract
            + /refract/
            + *.tokens.d.ts
apps/web  (app: Vite, pnpm, prefix: acme)
  keep      apps/web/refract.config.ts  (a config exists: kept)
  edit      apps/web/package.json  (script prepare)
            + "prepare": "refract build --soft || exit 0"
  edit      apps/web/package.json  (script prebuild)
            + "prebuild": "refract build"
  edit      apps/web/package.json  (script theme:build)
            + "theme:build": "refract build"
  keep      apps/web/package.json  (script dev stays `vite`: @refractkit/vite runs the watch)
  edit      apps/web/package.json  (devDependencies: the theme package)
            + "acme-ui": "workspace:*"
  keep      apps/web/tsconfig.json  (paths present)
  edit      apps/web/vite.config.ts  (resolve.alias: @refract-theme (Vite does not read tsconfig paths by itself))
            + import { fileURLToPath } from "node:url";
            + resolve: { alias: { "@refract-theme": fileURLToPath(new URL("./refract", import.meta.url)) } }
  edit      apps/web/vite.config.ts  (plugins: refract() (the build and the watch run inside the dev server))
            + import { refract } from "@refractkit/vite";
            + plugins: [refract()]
  edit      apps/web/src/main.tsx  (the theme's CSS, first among the imports)
            + import "@refract-theme/theme.css";
  edit      apps/web/.gitignore  (created)
            + # refract
            + /refract/
dry run: nothing installed or written
```

After the install, `init` builds the app's output itself, so the first `pnpm --filter acme-web build` finds it already
written.

<a id="rule-mono-theme-writes-types"></a>
The theme package prints no CSS or JS: its config has `adapters: []`. It writes the token types (`theme.tokens.d.ts`
beside the theme) and the `@refract-theme` declarations into its own `./refract/`, and `init` adds the `@refract-theme`
alias to its tsconfig when it has one, so `ref()` and component imports type-check where you edit the theme. Its `prepare`
script writes them, so a fresh clone has them after install. `refract/` and `*.tokens.d.ts` are gitignored.

<a id="rule-mono-app-own-folder"></a>
Each app builds its own output. An app's build writes `./refract/` in the app and nothing in the theme package, so two
apps with different themes (one `extends` the shared one) never share an output, and a task runner can cache each app's.

<a id="rule-mono-same-prefix"></a>
Every app prints the same class names: `init --app` writes the theme package's prefix into each app's config
(`prefix: "acme"`); the [prefix](../start/glossary.md) is otherwise taken from the `package.json` beside the config.

<a id="rule-mono-theme-dependency"></a>
`init --app` adds the theme package to each app's `devDependencies` (`"acme-ui": "workspace:*"`; npm uses `"*"`), so a task
runner's graph, `turbo prune` and a filtered install see the dependency.

<a id="rule-mono-build-line"></a>
The app's build line is its `prebuild`: `refract build` runs before the app's own build, so the app builds only after its
output is written. Run it as you run any workspace script:

```sh
pnpm --filter acme-web build
```

Where the package manager does not run `pre*` scripts (Yarn 2 and later, pnpm before 9 without
`enable-pre-post-scripts=true`), `init` puts `refract build && …` into the `build` script instead.

<a id="rule-mono-task-cache"></a>
Where `init` finds `turbo.json` or `nx.json`, it prints the line to add and edits neither file. For Turborepo, add
`"refract/**"` to the `outputs` of the build task; for Nx, add `"{projectRoot}/refract"` to `targetDefaults.build.outputs`.
Either way the cache restores each app's output.

<a id="rule-mono-dev"></a>
While you edit, run the app's `dev` script. A Vite app watches through the [Vite plugin](../start/your-framework.md#rule-vite-plugin)
and a Next 16 app through the [Next plugin](../start/your-framework.md#rule-next-plugin); other apps use
[the scripts](../start/your-framework.md#rule-other-bundlers). Each of these watches also rewrites the token types of a
theme that lies in the same workspace, so `ref()` stays fresh in the theme package. A plain `refract build` writes only
the app's own output.

<a id="rule-mono-commit"></a>
What you commit: `theme.ts` and `refract.config.ts`, the scripts and tsconfig edits `init` made, and the `.gitignore`
files. You do not commit any app's `refract/` or the `*.tokens.d.ts` of the theme package; a fresh clone writes them
(`prepare`).

<a id="rule-mono-add-app"></a>
To add an app later, run `refract init --app apps/admin` from the workspace root. It reuses the theme package's prefix and
theme and writes the same app lines as above; `--dry-run` shows them first.

## Publish the theme

<a id="rule-mono-publish"></a>
To share the theme with apps outside the workspace, or to publish it, build it as a package: `package: "@acme/theme"` in the theme package's config writes `theme/out/manifest/`, which is the package. Set `version` in that folder's `package.json` (the build warns `cli.package-version` while it is `0.0.0`), run `npm publish` there, and an app installs it and imports `@acme/theme/theme.css` and `@acme/theme/components/button`. An app that `extends` a published theme needs a built `.js` or `.json` entry, because Node will not load a `.ts` file from `node_modules`. The keys, the generated `package.json` and the versions are on [Ship the output as a package](../adapters/ship-a-package.md); this guide does not repeat them.

## Shared components

<a id="rule-shared-components"></a>
Components in `packages/ui` that the apps compile import the output through the alias, `@refract-theme/…`, like app code. Say the theme has a `badge`:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#6d28d9" } },
  components: { badge: { css: { display: "inline-block" } } },
} satisfies RawThemeInput;
```

Then `packages/ui/src/badge.ts` is:

```ts
import badge from "@refract-theme/components/badge";

export const badgeProps = () => badge();
```

Each app's alias resolves that import to the app's own `./refract/`, so one shared component gets each app's output. The
theme package's tsconfig has the same alias, so the component type-checks there too. A UI package compiled ahead of time
leaves the import to the app's bundler, or uses `link: true` (next).

<a id="rule-mono-link"></a>
`link: true` is a config setting for one shared, linked output. The build then writes `<out>/manifest` as a package and
`init` links it by a relative path (`link:` on pnpm, Yarn and Bun 1.5 or newer, `file:` on npm and on older Bun), so every app imports the same
name. Because that package's real folder lies outside the app, its peers (react, styled-components) resolve from there,
and `init` adds the bundler lines that need. You would want it for a UI package built ahead of time that several apps
share. The default setup needs none of this. When the theme package's config sets `link`, `refract init --theme` writes the same `link:` line (a relative path
to the theme package's `manifest` folder) into every other workspace package that depends on the theme package, such as a
library the apps import in place, so it resolves the real manifest. A workspace package that has the stub installed instead
resolves the stub, which throws; one that does not depend on the theme package, or whose theme config has no `link`, is
linked with `refract init --app <dir>`. Bun 1.5 and newer link a `link:` folder; older Bun refuses `link:` and copies a `file:` folder, so with an older Bun (read from `packageManager`, else `bun --version`) `init` writes `file:` and you run `bun install` again after a build that changes the manifest.

<a id="rule-mono-peer-range"></a>
A shared library that imports the manifest lists it as a peer written `"@refractkit/manifest": "*"`. The linked package has no published version, so a range such as `^0.2.0` fails to resolve (`ERESOLVE`).

<a id="rule-mono-managers"></a>
**Other package managers.** The setup above is pnpm. `init` reads the manager from `packageManager`, the lock file, or the command that ran it, and writes the dependency as `workspace:*` (pnpm, Yarn, Bun) or `*` (npm). The build line of one app is `npm run build -w acme-web`, `yarn workspace acme-web build` or `bun run --filter acme-web build`, and the Dockerfile's install step becomes `npm ci`, `yarn install --immutable` or `bun install --frozen-lockfile`. Where the manager skips `pre*` scripts, `init` puts `refract build && …` into `build`, as above. `init` at the workspace root with no flag stops with `cli.init-workspace-root` and names the command for each folder it found; `--starter`, `--force` and `--adapter` are not available with `--theme` or `--app` yet ([the refusals](../reference/cli.md#rule-init-refusals)).

## Deploy

<a id="rule-deploy-default"></a>
With the default setup (no `link: true`), an app has an ordinary workspace dependency on the theme package and its own
gitignored output, so a filtered install, `turbo prune` and `pnpm deploy` need nothing from Refract. The output is not
deployed: build the app, then deploy what it built. A build inside the deployed folder cannot reach a theme by its
workspace path, and Node will not load a `.ts` file from `node_modules`, so a theme package the app reads from there needs a built `.js` or
`.json` entry. `pnpm deploy` copies the files the app would publish, and `refract/` is
gitignored: if the app reads it at run time instead of bundling it, keep it in the deploy. An app with a `files` list gets
`"refract"` added to it by `refract init --app` in a pnpm workspace. An app without one is left without: a `files` list would drop every
file it does not name from the deploy, so add a `.npmignore` to the app (even an empty one: it replaces `.gitignore` when packing, so
`refract/` is kept) or set pnpm's `deployAllFiles`. `init` prints this once, when it first wires the app.

<a id="rule-deploy-link"></a>
With `link: true`, older pnpm fails `pnpm deploy` on the linked manifest with `ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY`;
Refract will not change how it links to fix this. Measured on one workspace: an older pnpm fails with that error, a newer one
deploys it, and `pnpm deploy --legacy` deploys it on both, with the manifest's components importing in the deployed folder.
If your pnpm fails, use `--legacy`. [`refract check`](../reference/cli.md#rule-check)
does not look for the error.

## Docker

<a id="rule-docker-single-app"></a>
This is the recipe for **a single app**: a Next.js app with Next's own `output: "standalone"`, built from a fresh clone.
It is the file the first-hour script builds and runs (`scripts/first-hour/Dockerfile.next` in the repository holds the same
text):

```dockerfile
# A single Next app, built from a fresh clone. The build stage runs `pnpm build`, whose `prebuild` runs `refract build`
# in the image, so the app builds only after the theme's output is written; the runtime stage needs only Next's standalone bundle.
FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:24-slim AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
```

<a id="rule-docker-preconditions"></a>
It assumes what `create-next-app` with pnpm gives: a `pnpm-workspace.yaml` and a `public/` folder at the root (drop their
lines if yours has none), and a `.dockerignore` that lists `node_modules` and `.next`, so `COPY . .` does not bring the
host's installs and builds into the image.

<a id="rule-docker-builds-in-image"></a>
**The Dockerfile builds the output inside the image.** The build stage copies the lockfile, installs with dev
dependencies, copies the source and runs `pnpm build`; `prebuild` runs `refract build` there, so the app builds only
after the output is written. The output is gitignored, so `COPY . .` has none to copy. The install runs `prepare` before
the theme is copied; it is `--soft`, so it warns and carries on.

<a id="rule-docker-runtime-stage"></a>
A bundled app (Next, Vite) inlines the output, so the runtime stage needs only the bundle: Next's `.next/standalone` and
`.next/static`, or Vite's `dist/`.

<a id="rule-docker-dockerignore"></a>
**What `.dockerignore` may list.** Keep the build's inputs in the image: `theme.ts`, `refract.config.ts` and, in a
workspace, the theme package. `init` warns only about those:

```txt
warning   .dockerignore: the pattern "theme.ts" hides theme.ts from an image, and the build needs it; add the line !theme.ts after it (init writes no .dockerignore line)
```

<a id="rule-docker-ignore-output"></a>
Because this Dockerfile builds the output inside the image, a `.dockerignore` that lists `refract` is right for it, and
`init` does not warn. `refract check` still notes it, since it cannot tell which choice you made:

```txt
.dockerignore: note[project.dockerignore] refract: the pattern "refract" hides refract/ from an image; the image must run refract build (or build the output inside the image): refract/ is not committed
```

That note is the "or build the output inside the image" half of the advice, which is what this Dockerfile does. In this
setup `refract build --check` fails with `error[project.folder-ignored]` (the output is gitignored): `--check` is for
committed output, and `refract check` is the command here. Inside the image there is no `.git`, so `--check` cannot see
the ignore and passes when the folder is fresh.

<a id="rule-docker-dockerignore-committed"></a>
A team that commits the output and builds it outside the image must keep it in the image instead: `refract check` then
reports a pattern that hides the committed output as an error naming the `!refract/` line to add (see
[CI freshness](#rule-ci-check-folder)). Without that line the image has no output.

<a id="rule-docker-workspace"></a>
A workspace builds from a full workspace install or from `turbo prune` output. This page has no workspace Dockerfile; for the recipe, follow Turborepo's `turbo prune --docker` guide, and build the app with its `prebuild` as above.

<a id="rule-docker-unbundled"></a>
An unbundled runner (plain Node, a custom server, a start-up script that imports `/raw`) needs the manifest at run time,
which exists only under `link: true`: copy `<out>/manifest` into the runtime stage at the same relative path as in the build
stage, since the link is relative.

## CI freshness

The whole pipeline, with the order of the commands, the exit codes and the `--json` result, is on [CI](ci.md); this section is the committed-output half.

<a id="rule-ci-gitignored"></a>
With the output gitignored (the default), every build regenerates it, so it cannot be stale and CI needs no extra step: the
app's build runs `refract build`.

<a id="rule-ci-check"></a>
A team that commits `./refract/` runs `refract build --check` in CI. It writes nothing and exits 1 when the files on disk
differ from what a build would write ([exit codes](../reference/cli.md#rule-exit-1)):

```txt
refract: error[project.stale] out: refract/ is out of date: theme.css differs; run refract build and commit refract/
```

Run it in each app that commits its output (`pnpm --filter acme-web exec refract build --check`). The theme package's
output is not committed, so it has nothing to check.

<a id="rule-ci-check-folder"></a>
`--check` also reports a missing or git-ignored output and files that differ only in line endings
([`--check`](../reference/cli.md#rule-build-check)). Where a `.dockerignore` pattern hides committed output it warns:

```txt
.dockerignore: warning[project.dockerignore] refract: the pattern "refract" hides refract/ from an image; add the line !refract/ after it, or build the output inside the image
```

<a id="rule-ci-same-bytes"></a>
The output is meant to be the same on macOS, Linux and Windows, so a check in a Linux container should agree with the one
on your machine. The release checks compared the worked example's 28 output files on all three systems with a checkout that keeps LF, and they were byte-equal. A theme source with CRLF line endings was not measured.

## Next steps

- [CI](ci.md): Run `check`, `build --check` and `audit` in a pipeline.
- [CLI](../reference/cli.md): Look up `init --theme`, `--app` and `build --check`, which this page uses.
- [Build config](../theme/build-config.md): Choose the prefix, the output folder and several themes for an app.
- [Loading less](../adapters/css/loading-less.md): Load a file per component to keep an app's stylesheet small.
