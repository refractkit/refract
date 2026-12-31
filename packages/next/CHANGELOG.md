# @refractkit/next

## 0.2.1

### Patch Changes

- 96237c9: With webpack, a theme outside the app that has a React installed beside it uses the app's React, as it already did under Turbopack.

## 0.2.0

The Refract plugin for Next.js. First release.

- `withRefract(nextConfig, options?)` takes the config as an object or as Next's function form and returns the function form: `next dev` builds the theme once and rebuilds on save, `next build` builds once and fails with the messages on an invalid theme, every other phase does nothing.
- An invalid theme: with webpack it is a compilation error in Next's error overlay, cleared by the next valid save; with Turbopack (no build hook) the messages, the recovery and each warning go to the terminal. The server keeps serving the last output.
- Writes `resolve.alias` (webpack) and `turbopack.resolveAlias` for every package in the manifests' `peers`, resolved from the app's folder; a key the user's config already has is never replaced.
- Builds in the Next process through `@refractkit/core/node` (`build`, `watch`): no child process, one build and one watch per process and project folder (Next loads the config more than once, and forks processes that inherit a marker), an app's build writes only its own folder.
- Under Vitest it builds once and does not watch; an invalid theme fails the run.
- Peers on `@refractkit/core` (the range it was built against) and on `next` 16; a core outside that range is an error naming both versions.
