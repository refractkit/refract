# Releasing

The monorepo publishes eleven packages under the `@refractkit` scope with [Changesets](https://github.com/changesets/changesets).
Each versions on its own: there is no lockstep group (the `fixed` group is gone).

| Package | Version | What it is |
|---|---|---|
| `@refractkit/core` | 0.2.2 | the core and the `refract` command |
| `@refractkit/css` | 0.2.1 | the CSS adapter |
| `@refractkit/json` | 0.2.1 | the JSON adapter (depends on `@refractkit/dtcg`) |
| `@refractkit/dtcg` | 0.2.1 | the DTCG adapter |
| `@refractkit/dtcg-import` | 0.2.1 | the DTCG importer (depends on `@refractkit/dtcg`) |
| `@refractkit/migrate` | 0.2.1 | `refract migrate`, 0.1 to 0.2 |
| `@refractkit/starter` | 0.2.0 | the starter theme |
| `@refractkit/tools` | 0.2.1 | `refract audit` and `refract explain` |
| `@refractkit/conformance` | 0.2.0 | the adapter conformance suite (first publish, versioned by hand with an empty changeset; peers on core, `vitest` and `playwright-core` optional) |
| `@refractkit/vite` | 0.2.0 | the Vite bundler plugin (first publish, versioned by hand with an empty changeset; peers on core and `vite`) |
| `@refractkit/next` | 0.2.0 | the Next bundler plugin (first publish, versioned by hand with an empty changeset; peers on core and `next`) |
| `@refractkit/manifest` | 0.2.0 | a stub that throws "link your theme's manifest: run `refract init`"; no dependencies, no build |

The 0.1 packages (`@theme-registry/refract-scss`,
`-styled-components`, `-mcp`, `-figma`, and `create-refract-theme`) are `"private": true` here: their source is in
`legacy/` and nothing publishes from this branch. The adapters, the MCP server and the Figma bridge peer on
`@theme-registry/refract@^0.1`; `create-refract-theme` has it as a dependency. The private workspace
packages (`theme-fixtures`, `browser-tests`, `toy-adapter`) never publish and are not versioned.

## Versions and peers

- Internal dependencies are `workspace:^`; `pnpm pack` and `pnpm publish` rewrite them (`@refractkit/core: ^0.2.0`).
  Every adapter and tool lists `@refractkit/core` in `peerDependencies`; `json` and `dtcg-import` also depend on `@refractkit/dtcg`.
- `onlyUpdatePeerDependentsWhenOutOfRange` is on (`.changeset/config.json`): a core **patch** does not bump the packages that peer on it.
- `privatePackages` is `{ version: false, tag: false }`: private workspace packages get no version and no CHANGELOG.
- Publish with `pnpm` (through `changeset publish`), never `npm publish`: only pnpm rewrites `workspace:^`.
- No package has a `prepublishOnly` script: the release builds everything first (`pnpm -r build`), and a per-package build in a
  parallel publish could run core's `rimraf dist` while css is building against it.
- Use one npm tag, `latest`. A surface that may still change is marked **Experimental** in the docs, not by a tag. The output
  interface (`@refractkit/core/adapter`) is experimental until the 0.2 contract freeze.

## What a patch may do

A patch never stops a theme that built before. A new check starts as a warning and becomes an error in the next minor at the earliest, named in the changelog. Output that was already wrong in every browser is the exception, and it is a warning too. *Stable* means: patches are safe, and a minor may change things and says how to move.

## The guard: no new minor of core while it is 0.x

`scripts/guard-changesets.mjs` runs at the front of `pnpm version-packages` and in CI (`pnpm guard-changesets`, tests:
`pnpm guard-changesets:test`). It reads the real release plan (`@changesets/get-release-plan`), so every way of writing a
changeset counts, and the bumps Changesets adds for dependents count too. While core is 0.x it fails when the plan

- moves `@refractkit/core` to a new minor or major, or
- takes any public package to a new major.

Why: the adapters peer on core as `^0.N.0`. A core minor takes core out of that range, so Changesets sends every package
that peers on it to `1.0.0`, and each needs a release of its own. Through 0.x release core with `patch` changesets and put
features in the CHANGELOG. An adapter's own `minor` is free: no package peers on it (a `dtcg` minor still patch-bumps `json` and `dtcg-import`, which depend on it). The first minor of core is a
planned, joint release (each adapter is released with it). Once core is 1.0 the guard is a no-op.

## Code the adapters bundle

`packages/css-print` is private: the CSS-family adapters bundle it, so a change there reaches users only in a release of those adapters.

- A changeset names the adapters, never `@refractkit/css-print` (the guard fails on a private package).
- `pnpm release` stops when `css-print/src` differs from the release tag of a bundling package that is still at that version. It needs the release tags in the clone.

## `baseBranch`

`.changeset/config.json` has `"baseBranch": "next/0.2"` while that branch lives, so `changeset status` compares against it.
**At the merge (D1) set it back to `"main"`.**

## The empty changeset

`.changeset/applied-first-02.md` is an empty changeset (frontmatter with no packages). The 0.2.0 versions were applied
with `pnpm version-packages`, which consumed the real changeset; against `next/0.2` that leaves package changes with no
changeset, and `changeset status` would fail. The empty file keeps it passing. The next `changeset version` removes it.

## The release gate

`pnpm release` runs `scripts/release-gate.mjs` first and stops unless `REFRACT_RELEASE_GO=1` is set: the 0.2.0 versions are set
but unpublished. For the real release run (after the 0.2.0 go) set it for that one command.

## The first 0.2.0 release

The versions (`0.2.0`) and the CHANGELOG stubs are already applied (step 261a), so **skip `pnpm version-packages`**. Before the go:

1. The READMEs and CHANGELOG entries are final (S22), and every gate is green (`pnpm -r build`, typecheck, lint, size, test, `docs:check`, guard tests), and the Release checks run is green for the commit you release (push it to `ci/<name>` or run the workflow `Release checks` by hand).
2. The merge is done: `baseBranch` in `.changeset/config.json` is back to `main`, and you publish from `main`.
3. The `@refractkit` organisation exists on npm and the publish token covers its scope.
4. Get a fresh OTP from the authenticator, then:

```sh
REFRACT_RELEASE_GO=1 pnpm release --otp <code>
```

`pnpm release` runs the gate, builds, and runs `changeset publish`; pnpm passes `--otp <code>` on to `changeset publish`.
It publishes every public package whose version is not on npm, and creates a git tag per package: **push the tags** (`git push --tags`;
the user does this). An `E404` on a PUT means the npm session expired: `npm login` again. Poll the package's `.tgz` URL on the
registry before the smoke test: it can lag.

## A patch release

```sh
pnpm changeset          # describe the change: writes .changeset/*.md
pnpm version-packages   # guard, changeset version, gen-version.mjs; removes the empty changeset
# review the version and CHANGELOG diff, commit
REFRACT_RELEASE_GO=1 pnpm release --otp <code>
```

When the output interface (`@refractkit/core/adapter`) changes in a 0.2.x patch, release the affected adapters together with core
and say so in the changelog: an adapter is written against that interface, so a core patch alone can leave it printing the old way.

### Smoke test after a release

Workspace links hide packaging bugs (a missing dependency resolves from a sibling, a bin that never runs looks fine when run
directly), so install from the registry as a user would. `node scripts/first-hour/run.mjs --from npm` is meant for this, but it
exits 2 until step S18 lands it. Until then, by hand:

```sh
cd $(mktemp -d)
npm init -y
npm i -D @refractkit/core @refractkit/css
npx refract init
npx refract build
```

Then open a page that links the built `refract/theme.css` and check that it is styled (a class or variable from the theme applies).
Confirm the resolved core is the version you just published, in that folder:

```sh
node -p "require('@refractkit/core/package.json').version"
```

## History: the 0.1 to 0.2 versioning (step 261a, one time)

Moving core from 0.1.66 to 0.2.0 takes it out of the adapters' `^0.1.66` peer range, so `changeset version` read it as a
breaking change and sent all seven to `1.0.0` (the cascade the guard exists to stop). It was done once like this: with the
changeset in place, every adapter's `@refractkit/core` peer was set to `*` for that single `changeset version` run, then
set back to `workspace:^` (published as `^0.2.0`). No later release needs this: from 0.2.0 on, a core patch stays in range.
