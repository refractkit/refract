# First-hour run

Packs the Refract packages, builds four fresh fixture apps in a temp folder (never in this workspace), and times the first hour: install the packs, `refract init`, add one component, build, serve, and check in headless Chromium that the page's button carries the theme's style.

```
pnpm -r build                                   # the packs are made from the built packages
node scripts/first-hour/run.mjs [--fixtures next,vite,html,monorepo] [--keep] [--cold] [--from packs|npm]
```

- Fixtures: `next` (create-next-app, tiny theme), `vite` (create-vite react-ts, `init --starter`), `html` (a folder with `index.html`; also runs `refract audit` and the `json` adapter), `monorepo` (a pnpm workspace: `packages/ui` and a create-vite app, `init --theme` and `init --app`).
- Each step is timed. The budget line per fixture is the sum from "install packs" through "page checked" against 300 s; the scaffold and the app's own install are shown but not in the sum.
- The check loads the built page, reads the button's computed `background-color`, `padding-left` and (for the `soft` value) `color`, and compares them with what the browser resolves from the theme's own variables; the background must not be the browser default.
- Acceptance: `refract init --json` lists no `install` change (the packs are installed first, so init installs nothing from the registry). init's warning about an untouched template stylesheet is followed (the file is emptied), as the warning says.
- `--cold` gives pnpm an empty package store (the first run on a new machine); without it the user's store is used. The registry's metadata cache is not cleared.
- `--from npm` is for the published 0.2.0 (M1.T9.S18) and exits 2 until then.
- `@refractkit/dtcg` is packed too: the JSON adapter depends on it, and its pack's dependency is pointed at that pack (the registry has no 0.2 copy yet).
- Needs the network and the cached Chromium of `packages/browser-tests` (`pnpm browser:install`). Not part of `pnpm test`.
- Output: `scripts/out/first-hour.json` (gitignored) and the table as Markdown on stdout; progress on stderr. The temp folder is removed unless `--keep`. Servers the run starts are stopped by the run.

## Container cell (step 225b)

`node scripts/first-hour/run.mjs --container [--keep] [--cold]` makes the Next fixture with its packs vendored as `vendor/*.tgz` (`file:` ranges, a stand-in for the registry), sets `output: "standalone"` (Next's own setting), commits it to a git repo, clones it fresh (no `refract/` folder, no `node_modules`) and builds it with `Dockerfile.next`. The script reads that file; the one line it adds is `COPY vendor ./vendor` after the lockfile `COPY` (the packs are not published; the docs' copy has no such line). It builds with `--no-cache`, checks the build log shows `refract build` before `next build`, runs the container on a free port, runs the page check of the other fixtures, and in the build stage runs `refract build --check` and `refract check` (reported, not gates). The container and the images it builds are removed at the end (`--keep` keeps the images and the work folder). Needs Docker and the network.
