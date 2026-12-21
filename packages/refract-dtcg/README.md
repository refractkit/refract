# @refractkit/dtcg

The **DTCG adapter** for refract, 0.2, token part (experimental until M2.1). It prints a theme as a
[DTCG 2025.10](https://www.designtokens.org/) resolver document plus token files, written against
`@theme-registry/refract/adapter` only (the npm scope changes with the rename step).

```ts
// refract.config.ts
export default { adapters: [{ use: "dtcg" }] };
```

`refract build` writes `<out>/dtcg/` (the package's `./dtcg/*`; a second instance writes under its own name):

- `resolver.json`: `{ version: "2025.10", sets: { base }, modifiers, resolutionOrder }`. Each registry mode is a modifier, in registry
  order: its values are the contexts, its `default` is the modifier's `default` (an on/off mode has the contexts `"false"` and `"true"`),
  and `$extensions["com.refractkit.profile"]` names the mode and its OS binding (`theme` is `prefers-color-scheme`). The root's profile
  key holds `{ version: 2, prefix }`.
- `tokens.json`: the base set, every token at its default values.
- `<mode>.<value>.json` (`theme.dark.json`, `tone.danger.json`): one file per mode value that changes a token, holding only those
  tokens, each with its value in that single mode. A mode value that changes nothing has an empty context in the resolver.

## Tokens

- Every token has a real `$value` and a `$type`: colours are DTCG 2025.10 colour objects (`{ colorSpace: "srgb", components, alpha, hex }`),
  lengths `dimension`, times `duration`, and so on. The value shapes are the JSON adapter's (`dtcgValue`), so the two outputs agree.
- An alias stays an alias: `{colors.brand.600}`, in every file it appears in.
- A token that is also the parent of other tokens (`colors.accent` and `colors.accent.hover`) is written at its group's `$root`, and
  an alias to it reads `{colors.accent.$root}`.
- Names, `$description` and source ids travel under `$extensions["com.refractkit.profile"]` (`{ source, name?, ids? }`); a Figma id is also
  written under `com.refractkit.figma`.
- A token the build can't compute (over `{ external }` or `{ var }` in any cell), every token that reads it, and a token with any cell DTCG 2025.10
  has no type for or that is invalid for its type (a `%` or `em` dimension, a keyword colour, a shadow with a keyword colour, a weight outside
  DTCG's list, a transition or gradient until the kind mapping returns) is left out of the token files whole. Each gets one `dtcg.left-out` note
  (path and reason: `external`, `var`, `reads <path>`, `no $type`, `invalid <type>`), and one `dtcg.left-out-count` note gives the total.
- The value shapes (`dtcgValue`, `dtcgShape`) live in this package, and the JSON adapter follows them.

## Combinations

DTCG has no value for a pair of modes. A token that two modes change prints its single-mode values; a resolver reader that selects both gets the
later modifier's file for the pair, which may differ from the build. Each such token gets a `dtcg.combination` note naming the pairs. The pair
values travel in Refract's profile (step S2); until then read the pair from `theme.json`, or flatten the pair into one mode.

## Which tools read it

- Tools that implement the 2025.10 resolver (Terrazzo 2.x loads `resolver.json` natively) read it as is: the modes become modifiers.
- Style Dictionary has no resolver support: build one platform per permutation from `tokens.json` plus the mode files that apply
  (`theme.dark.json`, then `tone.danger.json`), later files winning, and write the aliases as references.
- Tokens Studio does not read this layout directly.
- A token that is also a parent (`colors.accent` with `colors.accent.hover`) sits at `$root` of its group, as 2025.10 specifies.

Not printed yet: the profile object beyond `{ source, name?, ids? }`, combination values, brand-mode children and islands.
