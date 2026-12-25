# @refractkit/json

The JSON adapter for [refract](https://www.npmjs.com/package/@refractkit/core): it prints the theme's tokens as `theme.json`.

```sh
npm install -D @refractkit/core @refractkit/css @refractkit/json
```

Add it to `refract.config.ts`:

```ts
import type { RefractConfig } from "@refractkit/core/config";

export default {
  prefix: "acme",
  adapters: ["css", "json"],
} satisfies RefractConfig;
```

Docs: <https://refract.style>. Coming from 0.1: [MIGRATING.md](https://github.com/theme-registry/refract/blob/main/MIGRATING.md).

**Stability.** Experimental through 0.2.x: it can change in a 0.2.x release, with a changelog note.
