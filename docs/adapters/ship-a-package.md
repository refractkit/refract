# Ship the output as a package
<!-- template: guide -->

Build the theme into a package that several apps import by one name, or that you publish.

Apps then share one theme and one set of CSS, helpers and manifest instead of each building its own copy, and a version number says when it changed. Two config keys do it, and both write into a `manifest` folder under the theme's output folder, not into `./refract/`.

**Read first:** [How adapters work](how-adapters-work.md), [What every build writes](every-build.md).

<a id="rule-ship-package"></a>
The config:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  package: "@acme/theme",
} satisfies RefractConfig;
```

With `package` or `link` set, the default `out` is `theme/out`, so the build writes `./theme/out/manifest/` (with `out: "dist"` it is `./dist/manifest/`):

```txt
wrote 15 files to ./theme/out/manifest
```

`package` makes a versioned package under that name; `link: true` (or `link: "@acme/theme"`) writes a linked package that apps import by one name, `@refractkit/manifest` for `true`, and `alias` is then ignored (`config.alias-with-link`). Setting both is the error `config.link-package`. Today neither key checks a new build against the last published one (continuity checks arrive with `refract diff`). Every token prints in a package ([Loading less](css/loading-less.md#print-fewer-tokens)), and so does every utility class the theme lists ([Utility classes](../theme/utility-classes.md#what-is-printed)).

<a id="rule-ship-package-json"></a>
The folder holds what the adapters wrote, and a `package.json` the build generates:

```txt
theme/out/manifest/package.json
theme/out/manifest/theme.css
theme/out/manifest/index.js, index.d.ts, components/*.js, _runtime.js
theme/out/manifest/derivations.js, derivations.d.ts
theme/out/manifest/raw.js, raw.d.ts
theme/out/manifest/manifest.json, css-data.json
```

```json
{
  "name": "@acme/theme",
  "version": "0.0.0",
  "type": "module",
  "sideEffects": ["**/*.css", "**/*.scss"],
  "exports": {
    ".": { "types": "./index.d.ts", "default": "./index.js" },
    "./theme.css": "./theme.css",
    "./components/*": { "types": "./components/*.d.ts", "default": "./components/*.js" },
    "./derivations": "./derivations.js",
    "./raw": { "types": "./raw.d.ts", "default": "./raw.js" },
    "./manifest.json": "./manifest.json"
  },
  "files": ["_runtime.d.ts", "_runtime.js", "components", "css-data.json", "derivations.d.ts", "derivations.js", "index.d.ts", "index.js", "manifest.json", "raw.d.ts", "raw.js", "theme.css"]
}
```

`exports` and `files` follow what the instances wrote (a `fonts.css`, a `theme.json`, a second instance's `<name>/theme.css` each add a subpath); the `exports` above are trimmed to the ones this theme has.

<a id="rule-ship-version"></a>
The build writes `version: "0.0.0"` once and warns until you change it (`cli.package-version`: "set version in theme/out/manifest/package.json before publishing"). It never bumps the version. Set `version`, and add `license`, `repository`, `description` or `publishConfig` there too: a later build keeps every field of an existing `package.json` that it does not own (it rewrites `name`, `type`, `sideEffects`, `exports` and `files`), so you edit that file by hand and commit it. That folder is the package, so publish from it:

```sh
cd theme/out/manifest
npm publish
```

<a id="rule-ship-consume"></a>
An app installs it like any package and imports the two files it needs:

```txt
import "@acme/theme/theme.css";
import button from "@acme/theme/components/button";
```

<a id="rule-ship-messages"></a>
The messages of this task: [`cli.package-version`](../reference/messages.md#cli.package-version) (warning, the version is still `0.0.0`), [`config.link-package`](../reference/messages.md#config.link-package) (error, both keys set), [`config.alias-with-link`](../reference/messages.md#config.alias-with-link) (warning, `alias` is ignored with `link`).


## Next steps

- [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md): one theme in a monorepo, built in CI and in a container.
- [Build config](../theme/build-config.md#share-or-publish-the-output): `link` and `package` among the other build keys.
- [What every build writes](every-build.md): the files the package holds besides its own `package.json`.
