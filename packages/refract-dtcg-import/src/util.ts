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

/** The key of Refract's profile under a node's `$extensions`. */
export const PROFILE = "com.refractkit.profile";
/** A node's profile object, when it has one. */
export const profileOf = (node: Json): Json | undefined => {
  const ext = node["$extensions"];
  const p = isObj(ext) ? ext[PROFILE] : undefined;
  return isObj(p) ? p : undefined;
};

/** The root profile of a resolver: on `sets.base` (DTCG allows `$extensions` there, not at a resolver's root), else at the root, where 0.2.9 and before wrote it. */
export const rootProfileOf = (resolver: Json): Json | undefined => {
  const base = (resolver["sets"] as Json | undefined)?.["base"];
  return (isObj(base) ? profileOf(base) : undefined) ?? profileOf(resolver);
};

/** The `source` a node's profile names, else the DTCG path (the export leaves out a source equal to the path). */
export const sourceOf = (node: Json, path: string): string => {
  const s = profileOf(node)?.["source"];
  return typeof s === "string" ? s : path;
};

/**
 * Walks a token file: every token with its DTCG path (a `$root` token at its group's path) and every group with its path. A token with no `$type` is given the nearest group's (DTCG 2025.10 group type
 * inheritance), as a copy.
 */
export function walk(doc: Json, visit: { token: (path: string, t: Json, root: boolean) => void; group: (path: string, g: Json) => void }, prefix = "", inherited: unknown = doc["$type"]): void {
  for (const [k, v] of Object.entries(doc)) {
    if (!isObj(v) || (k.startsWith("$") && k !== "$root")) continue;
    const path = k === "$root" ? prefix.replace(/\.$/, "") : `${prefix}${k}`;
    const type = v["$type"] ?? inherited;
    if ("$value" in v) visit.token(path, v["$type"] === undefined && type !== undefined ? { ...v, $type: type } : v, k === "$root");
    else {
      visit.group(path, v);
      walk(v, visit, `${path}.`, type);
    }
  }
}
