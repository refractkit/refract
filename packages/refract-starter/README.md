# @theme-registry/refract-starter

The starter theme for [refract](https://www.npmjs.com/package/@theme-registry/refract), 0.2: library-neutral foundations only (colours from a brand seed, type, spacing, radii, shadows, `theme` and `density` modes, globals), no components.
A theme uses it with `extends: starter` and moves the look by a seed: `{ format: 2, extends: starter, colors: { brand: "#e8590c" } }`. The npm name changes with the rename step.
`refract init --starter` writes that file and the component templates.
The five templates (`button`, `field`, `card`, `dialog`, `menu`) are in `templates/components/*.theme.ts`, written in `apply` over the starter's roles; `init --starter` copies them into `src/components/` for you to edit.
`compact` sets the spacing base to 3; a theme that changes the base sets `compact` too.
How to read and change what `init --starter` writes: [With the starter](../../docs/start/first-hour.md#with-the-starter).
