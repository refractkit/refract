// The resolver document, read as DTCG 2025.10 reads it (M1.T7.S4 fix round, A): `resolutionOrder` when present (else every set, then every modifier), a set's
// sources in order, inline sources and `$ref`s alike. The result is a list of steps; the importer applies them, later over earlier.
import { type Json, isObj } from "./util.js";

export type Step =
  | { kind: "set"; name: string; docs: Json[] }
  | { kind: "modifier"; name: string; default?: string; contexts: { name: string; docs: Json[] }[] };

export interface ResolverEnv {
  /** A token file by the name a `$ref` uses (undefined when the input has none: the caller reports it). */
  file: (name: string) => Json | undefined;
  /** Something skipped or not applied: it is a message, never silent. */
  skipped: (subject: string, item: string, fix: string) => void;
}

/** The token documents a list of sources holds, in order: a file, a set by `#/sets/<name>`, or the document itself written inline. */
function docsOf(resolver: Json, refs: unknown, env: ResolverEnv, used: Set<string>, depth = 0): Json[] {
  if (!Array.isArray(refs)) return [];
  return refs.flatMap((r): Json[] => {
    if (!isObj(r)) return [];
    const ref = r["$ref"];
    if (typeof ref !== "string") return [r];
    if (ref.startsWith("#/sets/")) {
      const set = (resolver["sets"] as Json | undefined)?.[ref.slice("#/sets/".length)];
      used.add(ref); // applied through this source, whether or not `resolutionOrder` names it
      if (isObj(set) && depth < 8) return docsOf(resolver, set["sources"], env, used, depth + 1);
      env.skipped("a source names a set that is not in the resolver", ref, "name a set of `sets`");
      return [];
    }
    if (ref.startsWith("#")) {
      env.skipped("a source is a pointer into the resolver, which is not read", ref, "list the token file, or write the tokens inline");
      return [];
    }
    const [name] = ref.split("#");
    if (ref.includes("#")) env.skipped("a source points inside a file; the whole file is read", ref, "list a file of the tokens you want");
    const f = env.file(name!);
    return f === undefined ? [] : [f];
  });
}

/** One context's docs: `[{ $ref }]`, or the doc written inline. */
const contextsOf = (resolver: Json, contexts: unknown, env: ResolverEnv, used: Set<string>): { name: string; docs: Json[] }[] =>
  isObj(contexts) ? Object.entries(contexts).map(([name, refs]) => ({ name, docs: docsOf(resolver, refs, env, used) })) : [];

export function readResolver(resolver: Json, env: ResolverEnv): Step[] {
  const sets = isObj(resolver["sets"]) ? (resolver["sets"] as Json) : {};
  const mods = isObj(resolver["modifiers"]) ? (resolver["modifiers"] as Json) : {};
  const used = new Set<string>(); // the sets and modifiers applied, as their `$ref`
  const set = (name: string, s: Json): Step => ({ kind: "set", name, docs: docsOf(resolver, s["sources"], env, used) });
  const modifier = (name: string, m: Json): Step => ({ kind: "modifier", name, ...(typeof m["default"] === "string" && { default: m["default"] }), contexts: contextsOf(resolver, m["contexts"], env, used) });
  const order = resolver["resolutionOrder"];
  if (!Array.isArray(order)) return [...Object.entries(sets).flatMap(([n, s]) => (isObj(s) ? [set(n, s)] : [])), ...Object.entries(mods).flatMap(([n, m]) => (isObj(m) ? [modifier(n, m)] : []))];
  const steps: Step[] = [];
  for (const item of order) {
    const ref = isObj(item) ? item["$ref"] : undefined;
    if (typeof ref === "string" && ref.startsWith("#/sets/") && isObj(sets[ref.slice(7)])) {
      used.add(ref);
      steps.push(set(ref.slice(7), sets[ref.slice(7)] as Json));
    } else if (typeof ref === "string" && ref.startsWith("#/modifiers/") && isObj(mods[ref.slice(12)])) {
      used.add(ref);
      steps.push(modifier(ref.slice(12), mods[ref.slice(12)] as Json));
    } else if (isObj(item) && item["type"] === "set") steps.push(set(typeof item["name"] === "string" ? item["name"] : `set${steps.length}`, item));
    else if (isObj(item) && item["type"] === "modifier" && typeof item["name"] === "string") steps.push(modifier(item["name"], item));
    else env.skipped("a `resolutionOrder` entry is not a set or a modifier of the resolver", typeof ref === "string" ? ref : JSON.stringify(item), "use `{ \"$ref\": \"#/sets/<name>\" }` or `{ \"$ref\": \"#/modifiers/<name>\" }`");
  }
  for (const n of Object.keys(sets)) if (!used.has(`#/sets/${n}`)) env.skipped("a set is not in `resolutionOrder`, so it is not applied", `sets.${n}`, "add it to `resolutionOrder`");
  for (const n of Object.keys(mods)) if (!used.has(`#/modifiers/${n}`)) env.skipped("a modifier is not in `resolutionOrder`, so it is not applied", `modifiers.${n}`, "add it to `resolutionOrder`");
  return steps;
}
