# @refractkit/migrate

Moves a 0.1 raw theme or build config to a 0.2 one, once: `refract migrate` writes the theme and a report of what to do by hand. It plugs into core's `refract` bin, and runs alone as `npx @refractkit/migrate <file>`.

```sh
npm install -D @refractkit/core @refractkit/migrate
```

Give it the 0.1 build config. A 0.1 `extendTheme(parent, ...patches)` file becomes a 0.2 child theme; a `null` stays unless a later patch writes the key again.

```sh
npx refract migrate theme.config.ts
```

**Utility classes.** 0.2's names differ (`dt-utilities-padding-md` is `dt-p-md`), and an app build prints only the classes its files write. Change your markup: `--scan <glob>` writes `migrate-classes.json`, old name to new. Put names built at run time in `utilities.keep`. 0.1's recipe classes become `utilities.mixins`; a class with no 0.2 form is in the report with the reason.

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).

**Stability.** Experimental through 0.2.x: it can change in a 0.2.x release, with a changelog note.
