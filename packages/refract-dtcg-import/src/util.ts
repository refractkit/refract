// Small helpers shared by the profile import (index.ts) and the tokens-only import (tokens.ts).
export type Json = Record<string, unknown>;
export const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** The files a set or a context lists, by `$ref` name (`#/sets/x` resolved through the resolver's `sets`). */
export function filesOf(resolver: Json, refs: unknown): string[] {
  if (!Array.isArray(refs)) return [];
  return refs.flatMap((r) => {
    const ref = isObj(r) ? r["$ref"] : undefined;
    if (typeof ref !== "string") return [];
    if (ref.startsWith("#/sets/")) {
      const set = (resolver["sets"] as Json | undefined)?.[ref.slice("#/sets/".length)];
      return isObj(set) ? filesOf(resolver, set["sources"]) : [];
    }
    return [ref];
  });
}
