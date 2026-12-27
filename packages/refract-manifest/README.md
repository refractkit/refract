# @refractkit/manifest

A stub. Importing it, or any path under it, throws:

```txt
link your theme's manifest: run `refract init`
```

**Why it exists.** With `link: true` in your Refract config, your build writes the theme's manifest as a real package,
and `refract init` links that folder into your project under the name `@refractkit/manifest`. A shared UI library lists
`@refractkit/manifest` as a peer dependency. If a package manager installs the peer by itself, you get this stub instead
of your manifest, and the import fails at once with the fix, not with a silent `any`. Publishing the stub also keeps the
name from being taken by anyone else.

**What you see.** `import x from "@refractkit/manifest/components/button"` and `require(...)` print the message above. A *named* import from the root (`import { a } from "@refractkit/manifest"`) cannot link, so Node prints its own `SyntaxError: ... does not provide an export named 'a'` before the stub runs; the fix is the same: run `npx refract init`.

**What to do.** Run `npx refract init` in the app (it links the folder by a relative path: `link:` on pnpm, Yarn and Bun 1.5+,
`file:` on npm and on older Bun, which copies a `file:` folder: run `bun install` again after a rebuild). A shared library lists the peer as `"@refractkit/manifest": "*"`: the linked package has no published version, so a range such as `^0.2.0` fails to resolve (ERESOLVE) against it.

Nothing here is meant to be used directly. See [the manifest page](https://github.com/refractkit/refract/blob/main/docs/adapters/every-build.md#the-manifest)
for the manifest and the `link` setting.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
