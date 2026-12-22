# @theme-registry/refract-json

The **JSON adapter** for [refract](https://www.npmjs.com/package/@theme-registry/refract), 0.2, **tokens only**
(experimental until M2.1; the npm name changes with the rename step). It prints `theme.json`, written against
`@theme-registry/refract/adapter` only. `registry`, `rules`, responsive values and the JSON Schema come with T6.S7.

```ts
import { json } from "@theme-registry/refract-json";
```

## The file

`{ version, rootSize, modes, tokens }`, tokens keyed by path as written (no case change).

- `version: 0` until M2.1 (experimental). From M2.1, additive changes do not bump it; a removal or a change of meaning does.
- `rootSize`: px per `rem`.
- `fonts` (only the theme's file, only with `typography.fontFaces`): `[{ family, faces: [{ src: [{ url, format }], weight, style?, stretch?, display, unicodeRange?, preload? }], fallback? }]` in written order; `url` is after the config's `fontsBase`, `fallback` is `{ family, local, sizeAdjust?, ascentOverride?, descentOverride?, lineGapOverride? }`. The build copies no font file.
- `modes`: `{ <mode>: { values: [...], default } }` in registry order (an on/off mode is `values: [false, true]`, `default: false`).
- A token: `{ kind, $description?, $extensions?, source, alias? | derivation?, unknown?, value?, values? }`.
  - The top-level `value`, `alias` and `derivation` are the token **at the defaults** of every mode.
  - `values` is the full product of the modes the token varies with, one entry per combination:
    `{ modes: { theme: "dark" }, alias? | derivation?, unknown?, value? }`. Each entry describes itself. An on/off mode is `false`/`true`.
  - `alias`: the referenced path of a plain reference (the value is still printed).
  - `derivation`: printed only when it holds a reference, an external or a `var`; literal leaves are bare values.
    A function is `{ fn, args, params? }`, a reference `{ ref }`, an external `{ external }`, a var `{ var, fallback? }`,
    a structured value `{ struct, layers }`.
  - A value that can't be known has no `value`: `unknown` is `"keyword"`, `"external"` or `"var"`, with its derivation
    (the keyword itself for a keyword).
- A token with responsive overrides (`at`, `container`) prints its default values here; responsive values return with the registry (T6.S7).

## Value shapes (DTCG 2025.10)

| Kind | Shape | Example |
|---|---|---|
| colour | `{ colorSpace: "srgb", components: [r, g, b] (0-1, 4 decimals), alpha, hex }` (`hex` is opaque, alpha is a number) | `{"colorSpace":"srgb","components":[0.2,0.4,0.6],"alpha":1,"hex":"#336699"}` |
| length | `{ value, unit }` in the slot's unit | `{"value":1,"unit":"rem"}` |
| time | `{ value, unit: "ms" }` | `{"value":200,"unit":"ms"}` |
| easing | `cubic-bezier` and the keywords as `[x1, y1, x2, y2]`; `steps(...)` and `linear(...)` as text | `[0.2,0,0,1]` |
| font family | an array of names | `["Inter","sans-serif"]` |
| number, text | as itself | `1.5` |
| shadow | an array of layers; `offsetX`, `offsetY`, `blur`, `spread` are px dimensions, `color` a colour | `[{"offsetX":{"value":0,"unit":"px"},...,"color":{...}}]` |
| gradient, transition, border, ... | the same rules over their fields (`duration` and `delay` in ms) | `[{"property":"all","duration":{"value":200,"unit":"ms"}}]` |

Peer-depends on `@theme-registry/refract`. MIT (c) Petyo Stoyanov
