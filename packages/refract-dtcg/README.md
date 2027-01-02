# @refractkit/dtcg

The DTCG adapter for [refract](https://www.npmjs.com/package/@refractkit/core): it prints the theme as [DTCG 2025.10](https://www.designtokens.org/) files (`theme.resolver.json` and `*.tokens.json` token files).

```sh
npm install -D @refractkit/core @refractkit/css @refractkit/dtcg
```

Add it to `refract.config.ts`, then `npx refract export dtcg`:

```ts
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "dtcg"],
} satisfies RefractConfig;
```

Docs: <https://refractkit.com>. Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).

**Stability.** Stable: the file names, the values and the profile's shape (version 2) stay as documented through 0.2.x.
