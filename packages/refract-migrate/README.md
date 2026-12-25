# @refractkit/migrate

Moves a 0.1 raw theme or build config to a 0.2 one, once: `refract migrate` writes the theme and a report of what to do by hand. It plugs into core's `refract` bin, and runs alone as `npx @refractkit/migrate <file>`.

```sh
npm install -D @refractkit/core @refractkit/migrate
```

Give it the 0.1 build config. A 0.1 `extendTheme(parent, ...patches)` file becomes a 0.2 child theme; a `null` stays unless a later patch writes the key again.

```sh
npx refract migrate theme.config.ts
```

Docs: <https://refract.style>. Coming from 0.1: [MIGRATING.md](https://github.com/theme-registry/refract/blob/main/MIGRATING.md).

**Stability.** Experimental through 0.2.x: it can change in a 0.2.x release, with a changelog note.
