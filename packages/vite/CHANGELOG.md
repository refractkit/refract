# @refractkit/vite

## 0.2.0

The Refract plugin for Vite. First release.

- `refract()` in `plugins`: builds the theme once when the dev server or `vite build` starts, and in dev rebuilds on save.
- An invalid theme shows its messages in Vite's error overlay while the server keeps serving the last output; the next valid save clears it. `vite build` fails with the messages.
- Under Vitest it builds once and does not watch; an invalid theme fails the run.
- Writes `resolve.dedupe` for every package in the manifests' `peers`, and `server.fs.allow` for an output folder outside the app; a save that changes either restarts the dev server.
- Builds in the Vite process through `@refractkit/core/node` (`build`, `watch`): one build per start, no child process, one watch per project folder (a restarted server takes it over), `vite preview` builds nothing.
- A failed build, its recovery and every warning go to the terminal (Vite's logger) as well as the overlay, in dev and in `vite build`.
- A second `refract()` in the same config (an app's `vite.config` and a Storybook's `viteFinal`) does nothing.
- Peers on `@refractkit/core` (the range it was built against) and on `vite`; a core outside that range is an error naming both versions.
