# @refractkit/vite

## 0.2.0

The Refract plugin for Vite. First release.

- `refract()` in `plugins`: builds the theme once when the dev server or `vite build` starts, and in dev rebuilds on save.
- An invalid theme shows its messages in Vite's error overlay while the server keeps serving the last output; the next valid save clears it. `vite build` fails with the messages.
- Under Vitest it builds once and does not watch; an invalid theme fails the run.
- Writes `resolve.dedupe` for every package in the manifest's `peers`, and `server.fs.allow` for a manifest outside the app.
- Peers on `@refractkit/core` (the range it was built against) and on `vite`; a core outside that range is an error naming both versions.
