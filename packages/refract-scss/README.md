# @theme-registry/refract-scss

> 0.1 only: works with `@theme-registry/refract@^0.1`; a `@refractkit/scss` 0.2 version is planned.

The **SCSS adapter** for [refract](https://www.npmjs.com/package/@theme-registry/refract) — emits Sass
`$variables` + classes.

**Docs, live playground & API:** <https://refractkit.com/0.1/>

```bash
npm install @theme-registry/refract @theme-registry/refract-scss
```

```ts
import { createTheme } from "@theme-registry/refract";
import { createScssAdapter } from "@theme-registry/refract-scss";

const theme = createTheme(raw, { adapter: createScssAdapter() });
theme.scss;   // $variables + classes
```

Options: `inline`, `indent`, `prefix`, cascade `@layer`. Peer-depends on `@theme-registry/refract`.
See the [SCSS adapter docs](https://refractkit.com/0.1/adapters/scss.html).

MIT © Petyo Stoyanov
