// P7.S1 run 5, variant D (the decided form, Q63/Q64): a plain, non-generic defineTheme against a stand-in schema type,
// and ref(path: TokenPath | (string & {})) so the editor completes from `<theme>.tokens.d.ts` beside the theme file (Q320) and never shows a false error.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RefractPaths {}
export type TokenPath = keyof RefractPaths extends never ? string : Extract<keyof RefractPaths, string>;

export interface Ref { ref: string; modifiers?: readonly unknown[] }
type Scalar = string | number | boolean | null;
/** Any value of ADR 0002 decision 6 (literal, ref, join, local, external, var, structured). */
export type Value = Scalar | Ref | readonly Value[] | { readonly [k: string]: Value | undefined };
type Entry = Value | { base?: Value; modes?: Record<string, unknown>; when?: Record<string, unknown>; ladder?: unknown; scale?: unknown };
export interface TokenForm {
  base?: Value;
  variants?: Record<string, Value | { base?: Value; modes?: Record<string, unknown>; $description?: string; $extensions?: unknown }>;
  text?: Value | { base?: Value; modes?: Record<string, unknown> };
  modes?: Record<string, Record<string, Entry>>;
  ladder?: true | string | { steps?: readonly (string | number)[]; at?: Record<string, unknown>; labels?: readonly (string | number)[] }; // a colour string is the seed (Q330)
  scale?: { steps?: readonly (string | number)[]; ratio?: string | number; precision?: number; unit?: string; curve?: string; factors?: readonly number[] };
  $description?: string;
  $extensions?: unknown;
}
export type Token = string | number | Ref | TokenForm;
type Domain = Record<string, Token | Record<string, unknown>>;
export interface Part { css?: Record<string, unknown>; [k: string]: unknown }
export interface RawThemeStandIn {
  $schema?: string; format?: 2; extends?: unknown; external?: { prefix: string };
  modes?: Record<string, unknown>; states?: Record<string, unknown>; presets?: Record<string, unknown>;
  breakpoints?: Record<string, number | string>; containers?: Record<string, unknown>;
  colors?: Domain; typography?: Domain; layout?: Domain; borders?: Domain; effects?: Domain; animation?: Domain;
  components?: Record<string, { parts: Record<string, Part>; [k: string]: unknown }>;
  globals?: Record<string, unknown>; utilities?: Record<string, unknown>;
}

export function defineTheme(raw: RawThemeStandIn): RawThemeStandIn {
  return raw;
}

export function ref(path: TokenPath | (string & {}), extra?: { modifiers?: readonly unknown[] }): Ref {
  return { ref: path, ...extra };
}
