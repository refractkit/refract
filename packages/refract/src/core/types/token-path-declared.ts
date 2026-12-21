import type { RefractTokens } from "./token-path.js";
/**
 * The paths the generated `<theme>.tokens.d.ts` declares, as their own alias so a type error names it: `Argument of type '"colors.nope"' is not assignable to parameter of type 'TokenPath'`, not a private alias.
 * `TokenPath` (token-path.ts) is this one, or `string` when no file declares a path, or this one and any string under `strictTokens: false`.
 */
export type TokenPath = Extract<keyof RefractTokens, string>;
