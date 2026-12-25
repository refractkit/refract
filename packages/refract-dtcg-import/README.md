# @refractkit/dtcg-import

The DTCG importer for [refract](https://www.npmjs.com/package/@refractkit/core): `refract import` reads a DTCG file and writes the raw theme.

```sh
npm install -D @refractkit/core @refractkit/dtcg-import
```

Write the files with `refract export dtcg`, read them back into a raw theme. Give `--out` a file of its own (`theme.ts` and `theme.json` side by side are an error), and set `profile: true` on the `dtcg` instance in the config for a full round trip:

```sh
refract export dtcg
refract import refract/dtcg/resolver.json --out imported/theme.json
```

Docs: <https://refract.style>. Coming from 0.1: [the 0.1 → 0.2 guide](https://github.com/theme-registry/refract/blob/main/docs/guides/migrate-from-0.1.md).

**Stability.** Experimental through 0.2.x: it can change in a 0.2.x release, with a changelog note.
