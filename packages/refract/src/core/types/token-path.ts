/** Token paths of the theme, written by `refract build` into `<theme>.tokens.d.ts` (augment, don't edit). */
// An empty interface on purpose: the generated `<theme>.tokens.d.ts` augments it.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RefractTokens {}
/** Type options the generated file sets; `{ strictTokens: false }` keeps completion without the error. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RefractTypeOptions {}
type Paths = Extract<keyof RefractTokens, string>;
export type TokenPath = [Paths] extends [never] ? string : RefractTypeOptions extends { strictTokens: false } ? Paths | (string & {}) : Paths;
