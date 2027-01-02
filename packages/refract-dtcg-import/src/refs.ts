// The references DTCG 2025.10 defines beside the `{a.b}` alias, followed before the tokens are read: a group's `$extends` (or `$ref`) and `$ref` on a token or
// inside a value. Format module §6.4: "The $extends property is syntactic sugar for JSON Schema's $ref keyword"; "Inheritance: All tokens and properties from
// the referenced group are inherited (circular references are not allowed)"; "Override: Local tokens and properties replace inherited ones with the same path";
// "Complete replacement: When overriding, the entire token definition is replaced". §7.1.2: "`$ref`: `#/colors/blue/$value` is equivalent to `{colors.blue}`".
import { type Json, isObj } from "./util.js";

/** A key set as an own property, whatever its name (`__proto__` included). */
export const own = (o: Json, k: string, v: unknown): void => void Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** Whether a document uses `$extends` or `$ref` anywhere outside `$extensions`: only such a file is rewritten. */
export const hasReferences = (v: unknown): boolean => {
  if (Array.isArray(v)) return v.some(hasReferences);
  if (!isObj(v)) return false;
  return Object.entries(v).some(([k, x]) => k === "$ref" || k === "$extends" || (k !== "$extensions" && hasReferences(x)));
};

/** A key of a node that names a token or a group under it. */
const isChild = (k: string): boolean => !k.startsWith("$") || k === "$root";
/** A token by its shape: it has a `$value`, or a `$ref` and nothing under it. */
const tokenShaped = (v: Json): boolean => "$value" in v || (typeof v["$ref"] === "string" && !Object.entries(v).some(([k, x]) => isChild(k) && isObj(x)));

/** The tokens and groups written under a node. */
const childrenOf = (v: Json): Json => Object.fromEntries(Object.entries(v).filter(([k, x]) => isChild(k) && isObj(x)));

/** Groups merged key by key, `b`'s winning; a token is replaced whole (the tokens under it, which older files have, stay). */
const merge = (a: Json, b: Json): Json => {
  const out: Json = {};
  for (const [k, v] of Object.entries(a)) own(out, k, v);
  for (const [k, v] of Object.entries(b)) {
    const prev = has(out, k) ? out[k] : undefined;
    const both = isChild(k) && isObj(prev) && isObj(v);
    own(out, k, !both ? v : !tokenShaped(prev) && !tokenShaped(v) ? merge(prev, v) : tokenShaped(prev) && tokenShaped(v) ? { ...v, ...merge(childrenOf(prev), childrenOf(v)) } : v);
  }
  return out;
};

/** A JSON Pointer in the document (`#/a/b`) as its segments. */
const pointer = (s: string): string[] | undefined => (s.startsWith("#/") ? s.slice(2).split("/").map((x) => x.replace(/~1/g, "/").replace(/~0/g, "~")) : undefined);
/** A `$extends` or a group's `$ref`: `{a.b}` or `#/a/b`. */
const groupTarget = (s: unknown): string[] | undefined => (typeof s !== "string" ? undefined : /^\{[^{}]+\}$/.test(s) ? s.slice(1, -1).split(".") : pointer(s));
const isAlias = (v: unknown): v is string => typeof v === "string" && /^\{[^{}]+\}$/.test(v);
const startsWith = (path: string[], prefix: string[]): boolean => prefix.length <= path.length && prefix.every((s, i) => s === path[i]);

export interface References {
  /** The documents of one selection as one tree, their references followed. A token that needed no change is the same object as in its file. */
  expand(docs: Json[]): Json;
  /** A rewritten token whose reference leads nowhere, with why. */
  broken: Map<Json, string>;
  /** A rewritten token as its file has it. */
  written: Map<Json, Json>;
}

/** `problem` takes each group whose `$extends` cannot be followed. */
export function references(problem: (item: string) => void): References {
  const broken = new Map<Json, string>();
  const written = new Map<Json, Json>();
  const rewritten = new Map<Json, Map<string, Json>>();

  const expand = (docs: Json[]): Json => {
    let budget = 200_000; // groups: a chain of extensions can double at each step
    const merged = docs.reduce<Json>((a, d) => merge(a, d), {});
    const childOf = (node: Json, k: string): unknown => (has(node, k) ? node[k] : undefined);
    const groupRef = (node: Json): unknown => (node["$extends"] !== undefined ? node["$extends"] : "$value" in node ? undefined : node["$ref"]);
    /** A node with its own extension applied (its children's are not); `chain` is the targets already being followed. */
    const open = (node: Json, path: string[], chain: string[][]): Json => {
      const ref = groupRef(node);
      // a `$ref` to something that is no group makes a token, not an extension
      if (ref === undefined || (node["$extends"] === undefined && !pointsAtGroup(ref) && (tokenShaped(node) || isRefToken(node)))) return node;
      const fail = (why: string): Json => {
        problem(`${path.join(".") || "(root)"} (${node["$extends"] !== undefined ? "$extends" : "$ref"}: ${JSON.stringify(ref)}, ${why})`);
        return node;
      };
      const target = groupTarget(ref);
      if (target === undefined) return fail("it is no reference to a group");
      if (target.length > path.length && startsWith(target, path)) return fail("the group it names is inside it");
      if (startsWith(path, target) || chain.some((t) => t.join(".") === target.join(".") || startsWith(t, target))) return fail("it is circular");
      const found = group(target, [...chain, path]);
      if (found === undefined) return fail("there is no such group");
      if (budget-- <= 0) return fail("the extensions grow too large");
      const rest = Object.fromEntries(Object.entries(node).filter(([k]) => k !== "$extends" && k !== "$ref"));
      return merge(found, rest);
    };
    /** The group at a path, the extensions on the way applied. */
    const group = (path: string[], chain: string[][]): Json | undefined => {
      if (chain.length > 32) return undefined;
      let node = open(merged, [], chain);
      for (let i = 0; i < path.length; i++) {
        const next = childOf(node, path[i]!);
        if (!isObj(next) || "$value" in next) return undefined;
        node = open(next, path.slice(0, i + 1), chain);
      }
      return node;
    };
    const pointsAtGroup = (ref: unknown): boolean => {
      const segs = typeof ref === "string" ? pointer(ref) : undefined;
      if (segs === undefined || segs.includes("$value")) return false;
      let node: unknown = merged;
      for (const s of segs) node = isObj(node) ? childOf(node, s) : undefined;
      return isObj(node) && !tokenShaped(node);
    };
    /** Whether a node's `$ref` makes it a token: it names one, or nothing is under the node. A node with tokens under it and a `$ref` that names neither is a group. */
    const isRefToken = (v: Json): boolean => {
      const ref = v["$ref"];
      if (typeof ref !== "string" || pointsAtGroup(ref)) return false;
      if (tokenShaped(v) || pointer(ref)?.includes("$value") === true) return true;
      let node: unknown = merged;
      for (const s of pointer(ref) ?? []) node = isObj(node) ? childOf(node, s) : undefined;
      return isObj(node) && ("$value" in node || typeof node["$ref"] === "string");
    };
    const groups = (node: Json, path: string[], chain: string[][]): Json => {
      const opened = open(node, path, chain);
      // what came by an extension may not extend the same target again
      const target = opened === node ? undefined : groupTarget(groupRef(node));
      const deeper = target === undefined ? chain : [...chain, target];
      const out: Json = {};
      for (const [k, v] of Object.entries(opened)) {
        if (!isChild(k) || !isObj(v) || "$value" in v || isRefToken(v)) own(out, k, v);
        else if (budget-- > 0 && path.length < 64) own(out, k, groups(v, [...path, k], has(node, k) ? chain : deeper));
        else problem(`${[...path, k].join(".")} (the extensions grow too large)`);
      }
      return out;
    };
    const tree = groups(merged, [], []);

    // ---- `$ref` on a token and inside a value, read in the tree
    class Missing extends Error {}
    /** What a pointer reads: an alias or a `$ref` token on the way is followed. */
    const read = (segs: string[], seen: Set<string>): unknown => {
      const key = segs.join("/");
      if (seen.has(key)) throw new Missing("is circular");
      const deeper = new Set(seen).add(key);
      let node: unknown = tree;
      const missing = (): never => {
        throw new Missing("points at nothing");
      };
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i]!;
        // follow what stands in the way, until the segment is there
        let there = false; // set when what was followed is the `$value` itself
        for (let hops = 0; ; hops++) {
          if (hops > 50) throw new Missing("is circular");
          if (Array.isArray(node) ? /^(0|[1-9][0-9]*)$/.test(s) && Number(s) < node.length : isObj(node) && has(node, s)) break;
          if (isAlias(node)) node = read([...node.slice(1, -1).split("."), "$value"], deeper);
          else if (isObj(node) && typeof node["$ref"] === "string") {
            node = read(pointer(node["$ref"]) ?? missing(), deeper);
            // `#/a/$value` of a token that is a `$ref`: what its `$ref` reads is the value, unless it reads the next token
            if (s === "$value" && !(isObj(node) && ("$value" in node || "$ref" in node))) {
              there = true;
              break;
            }
          } else missing();
        }
        if (!there) node = (node as Json)[s];
      }
      return node;
    };
    /** The token a pointer names as a whole (`#/a/b` or `#/a/b/$value`), as an alias's path. */
    const tokenAt = (segs: string[]): string | undefined => {
      const path = segs[segs.length - 1] === "$value" ? segs.slice(0, -1) : segs;
      if (path.includes("$value")) return undefined;
      let node: unknown = tree;
      for (const s of path) node = isObj(node) ? childOf(node, s) : undefined;
      return isObj(node) && (tokenShaped(node) || isRefToken(node)) ? path.join(".") : undefined;
    };
    /**
     * A value with the `$ref`s that reach into another value replaced by what they read; one that names a token stays, an alias. `plain` is set inside a part
     * read out of another value or inside `components`, where an alias cannot stand and is read too.
     */
    const inline = (v: unknown, plain: boolean, seen: Set<string>): unknown => {
      if (Array.isArray(v)) return v.map((x) => inline(x, plain, seen));
      if (plain && isAlias(v)) {
        const segs = [...v.slice(1, -1).split("."), "$value"];
        return inline(read(segs, seen), true, new Set(seen).add(segs.join("/")));
      }
      if (!isObj(v)) return v;
      const ref = v["$ref"];
      if (typeof ref !== "string" || Object.keys(v).length !== 1) {
        const out: Json = {};
        for (const [k, x] of Object.entries(v)) own(out, k, inline(x, plain || k === "components", seen));
        return out;
      }
      const segs = pointer(ref);
      if (segs === undefined) throw new Missing("is no pointer into the file (`#/…`)");
      if (seen.has(segs.join("/"))) throw new Missing("is circular");
      const found = read(segs, seen);
      if (tokenAt(segs) !== undefined && !plain) return v;
      const value = isObj(found) && "$value" in found ? found["$value"] : found;
      return inline(value, true, new Set(seen).add(segs.join("/")));
    };
    const isToken = (v: Json): boolean => "$value" in v || isRefToken(v);
    const token = (node: Json): Json => {
      let next: Json;
      let why: string | undefined;
      const ref = "$value" in node ? undefined : (node["$ref"] as string);
      try {
        if (ref === undefined) next = { ...node, $value: inline(node["$value"], false, new Set()) };
        else {
          const segs = pointer(ref);
          if (segs === undefined) throw new Missing("is no pointer into the file (`#/…`)");
          const found = read(segs, new Set());
          const alias = tokenAt(segs);
          const { $ref: _, ...rest } = node;
          next = { ...rest, $value: alias !== undefined ? `{${alias}}` : inline(found, true, new Set([segs.join("/")])) };
        }
      } catch (e) {
        if (!(e instanceof Missing)) throw e;
        const at = ref ?? refIn(node["$value"]) ?? "";
        why = `\`$ref\` "${at}" ${e.message}`;
        const { $ref: _, ...rest } = node;
        next = { ...rest, $value: ref === undefined ? node["$value"] : { $ref: ref } };
      }
      for (const [k, v] of Object.entries(node)) if (isChild(k) && isObj(v)) own(next, k, isToken(v) ? token(v) : tokens(v)); // tokens under a token
      const text = JSON.stringify(next);
      if (why === undefined && text === JSON.stringify(node)) return node;
      const seen = rewritten.get(node) ?? rewritten.set(node, new Map()).get(node)!;
      const kept = seen.get(text) ?? (seen.set(text, next), next);
      written.set(kept, node);
      if (why !== undefined) broken.set(kept, why);
      return kept;
    };
    const tokens = (node: Json): Json => {
      const out: Json = {};
      for (const [k, v] of Object.entries(node)) own(out, k, !isChild(k) || !isObj(v) ? v : isToken(v) ? token(v) : tokens(v));
      return out;
    };
    return tokens(tree);
  };
  return { expand, broken, written };
}

/** The first `$ref` inside a value. */
const refIn = (v: unknown): string | undefined => {
  if (v === null || typeof v !== "object") return undefined;
  const o = v as Json;
  if (typeof o["$ref"] === "string") return o["$ref"];
  for (const x of Object.values(o)) {
    const found = refIn(x);
    if (found !== undefined) return found;
  }
  return undefined;
};
