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

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).

**Stability.** `theme.json` says `version: 1`: within 0.2.x no field changes its meaning, goes away or changes type, and new fields and values may come ([what a reader does about it](https://github.com/refractkit/refract/blob/main/docs/adapters/json.md#rule-json-stable)).
