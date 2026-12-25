# @refractkit/dtcg

The DTCG adapter for [refract](https://www.npmjs.com/package/@refractkit/core): it prints the theme as [DTCG 2025.10](https://www.designtokens.org/) files (`resolver.json` and token files).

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

Docs: <https://refract.style>. Coming from 0.1: [the 0.1 → 0.2 guide](https://github.com/theme-registry/refract/blob/main/docs/guides/migrate-from-0.1.md).

**Stability.** Experimental through 0.2.x: it can change in a 0.2.x release, with a changelog note.
