import type { TokenPath as Declared } from "./token-path-declared.js";
/** Token paths of the theme, written by `refract build` into `<theme>.tokens.d.ts` (augment, don't edit). */
// An empty interface on purpose: the generated `<theme>.tokens.d.ts` augments it.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RefractTokens {}
/** Type options the generated file sets; `{ strictTokens: false }` keeps completion without the error. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RefractTypeOptions {}
// The alias a type error shows is the one that declares the union (TS names the innermost alias), so it is declared under the public name in its own module.
export type TokenPath = [Declared] extends [never] ? string : RefractTypeOptions extends { strictTokens: false } ? Declared | (string & {}) : Declared;
