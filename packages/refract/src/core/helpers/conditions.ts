// Condition builders (A0004 decision 8): plain functions that return exactly the JSON data form, typed from the generated types.
// The key order is a copy of `CONDITION_KEYS` (grammar/conditions.ts), kept here so the main entry does not bundle the
// grammar; test/helpers-builders.test.ts compares them.
import type { Condition } from "../types/raw-theme.generated.js";

type Of<K extends keyof Condition> = NonNullable<Condition[K]>;

export const KEY_ORDER = ["state", "aria", "axis", "mode", "at", "container", "data", "env", "has", "within"] as const;

/** `{ state: name }`: a core state or an alias of the theme (`states: { busy: [...] }`); the names complete. */
export const state = <const N extends Of<"state">>(name: N): { readonly state: N } => ({ state: name });
/** `{ aria }`: an attribute name, a list, or attribute to value. */
export const aria = <const X extends Of<"aria">>(x: X): { readonly aria: X } => ({ aria: x });
/** `{ axis }`: a component's axis values (not in a global element or a foundation mixin). */
export const axis = <const X extends Of<"axis">>(x: X): { readonly axis: X } => ({ axis: x });
/** `{ mode }`: mode to value. */
export const mode = <const X extends Of<"mode">>(x: X): { readonly mode: X } => ({ mode: x });
/** `{ at }`: a breakpoint name, `{ max }`, `{ only }` or `{ min, max }`. */
export const at = <const X extends Of<"at">>(x: X): { readonly at: X } => ({ at: x });
/** `{ env }`: an environment condition or a list. */
export const env = <const X extends Of<"env">>(x: X): { readonly env: X } => ({ env: x });

type HasCond = Pick<Of<"has">, "state" | "aria" | "axis">;
/** `{ has: { part?, ...condition } }`: a descendant's state, aria or axis. */
export function has<const C extends HasCond>(condition: C): { readonly has: C };
export function has<const P extends string, const C extends HasCond = Record<never, never>>(part: P, condition?: C): { readonly has: { readonly part: P } & C };
export function has(a: string | HasCond, b?: HasCond): { has: object } {
  return typeof a === "string" ? { has: { part: a, ...b } } : { has: { ...a } };
}

type WithinCond = Pick<Of<"within">, "state" | "aria" | "has" | "axis">;
type WithinOptions = Pick<Of<"within">, "depth" | "disabled">;
/** `{ within: { part, ...condition, ...options } }`: a state of another part of the component. */
export const within = <const P extends string, const C extends WithinCond = Record<never, never>, const O extends WithinOptions = Record<never, never>>(
  part: P,
  condition?: C,
  options?: O,
): { readonly within: { readonly part: P } & C & O } => ({ within: { part, ...condition, ...options } }) as never;

// ---- and()

type KeysOf<T extends readonly unknown[]> = Extract<T[number] extends infer U ? (U extends unknown ? keyof U : never) : never, keyof Condition>;
const fail = (key: string, problem: string, fix: string): never => {
  throw new Error(`and(): ${problem}; ${fix} (key: ${key})`);
};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [v]);
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const union = (values: unknown[]): unknown[] => {
  const out: unknown[] = [];
  for (const v of values.flatMap(list)) if (!out.some((o) => same(o, v))) out.push(v);
  return out;
};
/** A list of one name is the name: the canonical form of a single state, aria, data or env. */
const names = (values: unknown[]): unknown => {
  const out = union(values);
  return out.length === 1 && typeof out[0] === "string" ? out[0] : out;
};
const mergeObjects = (key: string, values: Record<string, unknown>[]): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const o of values)
    for (const [k, v] of Object.entries(o)) {
      if (k in out && !same(out[k], v)) fail(key, `${key} ${k} is ${JSON.stringify(out[k])} and ${JSON.stringify(v)}, which can never both hold`, `keep one value for ${k}`);
      out[k] = v;
    }
  return out;
};

function combine(key: string, values: unknown[]): unknown {
  if (values.length === 1) return values[0];
  switch (key) {
    case "state":
      if (values.some(isObj)) return fail(key, "a state { any } cannot join another state", "write the states in one list, or give the set an alias in states");
      return names(values);
    case "aria":
    case "data":
      if (values.every(isObj)) return mergeObjects(key, values as Record<string, unknown>[]);
      if (values.some(isObj)) return fail(key, `a ${key} name or list and a ${key} object cannot be joined`, `write the object ({ name: "value" }) for all of them`);
      return names(values);
    case "env":
      return names(values);
    case "axis":
    case "mode":
    case "container":
      return mergeObjects(key, values as Record<string, unknown>[]);
    default:
      return fail(key, `two ${key} conditions`, key === "at" ? "write one range ({ min, max })" : `write one ${key} condition`);
  }
}

/** One condition from several: keys in the order of the grammar whatever the argument order; a key given twice joins where the data can hold both, else it throws. */
export const and = <const T extends readonly Condition[]>(...conditions: T): Pick<Condition, KeysOf<T>> => {
  const by = new Map<string, unknown[]>();
  for (const c of conditions) for (const [k, v] of Object.entries(c)) by.set(k, [...(by.get(k) ?? []), v]);
  const keys = [...KEY_ORDER.filter((k) => by.has(k)), ...[...by.keys()].filter((k) => !(KEY_ORDER as readonly string[]).includes(k))];
  return Object.fromEntries(keys.map((k) => [k, combine(k, by.get(k)!)])) as never;
};
