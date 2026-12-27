# @theme-registry/refract-styled-components

> 0.1 only: works with `@theme-registry/refract@^0.1`; a `@refractkit/styled-components` 0.2 version is planned.

The **styled-components adapter** for [refract](https://www.npmjs.com/package/@theme-registry/refract) —
emits TS/JS theme modules: a literal `theme` object, tree-shakeable `css` recipes, a `GlobalStyle`, and
(in TS) a `theme.d.ts` that augments styled-components' `DefaultTheme`.

**Docs, live playground & API:** <https://refractkit.com/0.1/>

> **Status:** stable in 0.1, which gets no new releases. styled-components itself has been in maintenance mode since
> 2025, so for a new project the CSS adapter (`@theme-registry/refract-css`) is the default choice; this one is
> for apps already on styled-components.

```bash
npm install @theme-registry/refract @theme-registry/refract-styled-components styled-components
```

```ts
import { createTheme } from "@theme-registry/refract";
import { createStyledComponentsAdapter } from "@theme-registry/refract-styled-components";

const theme = createTheme(raw, { adapter: createStyledComponentsAdapter() });
```

Peer-depends on `@theme-registry/refract` and `styled-components`. See the
[styled-components adapter docs](https://refractkit.com/0.1/adapters/sc.html).

MIT © Petyo Stoyanov
