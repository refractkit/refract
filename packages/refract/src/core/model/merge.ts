// The child-theme merge (ADR 0001 decision 9; ADR 0002 decisions 10 and 11): `mergeTheme(parent, child, { grammar })` merges a raw
// partial over a raw parent into one raw theme (UNCHECKED: it does not shape-check the result), `resolveExtends` walks an `extends`
// chain to its root and merges it root first (also unchecked), and `buildMerged` is the checked entry point: resolve, merge, then
// shape-check the merged theme with the full grammar (a partial skips the builder's `refine` rules). Raw to raw, before the model.
//
// The merge is guided by the full grammar it is given (`RawTheme`, or `RawThemeJson`), so what a value is, what a map is, what a seed is
// and what a list with identity is come from the same nodes the checker uses: a node the grammar marks atomic is replaced whole, a list
// whose items are partial (`partialItems`: `when` entries, state members) is merged by identity, any other list is replaced, a token
// node's `seed` key says where a bare colour re-seeds. Core takes the grammar as an argument because it never imports a subsystem.
//
// Left to M1.T2.S11: the `additions` note and check, `$replace` acting (until then a note says so), re-seeding warnings, the hidden brand
// base, scoped-child limits, brand and island rules. `$new` and `$replace` are stripped from the merged theme (a full theme refuses them)
// and listed in `markers`. Left to M1.T2.S5: "every reference resolves" with did-you-mean, over the same walk (`refs.ts`).
import { MARKS } from "../grammar/marks.js";
import { CORE_KEYS } from "../grammar/top.js";
import { and } from "../helpers/conditions.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { checkShape, formatPath, isPlain, testHolds } from "../schema/index.js";
import type { AnyNode, ArrNode, ChoiceNode, ObjNode, PathSegment } from "../schema/index.js";
import { conditionKey, parseIf } from "./condition.js";
import { STANDARD_BREAKPOINTS } from "./context.js";
import { factsOf, hasPath, referencesOf, resolves } from "./refs.js";
import type { Reference } from "./refs.js";

type Dict = Record<string, unknown>;
type Seg = PathSegment;

/** A `$new` or `$replace` a child wrote: stripped from the merged theme and listed here for M1.T2.S11. */
export interface Marker {
  path: string;
  mark: (typeof MARKS)[number];
  /** The theme that wrote it (a file path, a package, or `(imported theme)`), when the merge knows it. */
  layer?: string;
  /** For `$new` on a node the parent lacks: the paths of what the node holds, so S11 can count what was added. */
  added?: string[];
}
export interface MergeOptions {
  /** The full raw-theme grammar (`RawTheme` or `RawThemeJson`): it says what is atomic, a map, a seed or a keyed list. */
  grammar: AnyNode;
  /** The name of the child layer, put on its markers. */
  layer?: string;
}
export interface MergeResult {
  /** The merged raw theme: `format` set, `extends` and the markers gone. Not shape-checked. */
  theme: Dict;
  messages: Message[];
  markers: Marker[];
  /** Maps the child's `null`s emptied and the merge kept as `{}` (their absence means something else): path to the paths of the nulls. */
  emptied: Record<string, string[]>;
}

function msg(code: Code, path: string, problem: string, fix?: string, sources?: { path: string }[]): Message {
  return { code, level: CODES[code].level, path, problem, ...(fix !== undefined && { fix }), ...(sources !== undefined && sources.length > 0 && { sources }) };
}
const at = (path: readonly Seg[]): string => formatPath(path);
/** Key order does not matter: `{ a, b }` and `{ b, a }` are the same value. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (isPlain(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
  return JSON.stringify(v) ?? "undefined";
}
const same = (a: unknown, b: unknown): boolean => stable(a) === stable(b);
const names = (xs: readonly string[], max = 3): string => `${xs.slice(0, max).join(", ")}${xs.length > max ? `, and ${xs.length - max} more` : ""}`;

interface Ctx {
  messages: Message[];
  markers: Marker[];
  layer: string | undefined;
  /** The map keys a `null` removed, with the path of each. */
  removed: Seg[][];
  /** Objects whose own `null`s emptied them. */
  gone: WeakSet<object>;
  emptied: Record<string, string[]>;
}

function clone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clone) as T;
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as T;
  return v;
}

const nullMissing = (path: readonly Seg[]): Message =>
  msg("merge.null-missing", at(path), `null removes ${at(path)}, which the parent does not have (a parent upgrade can cause this)`, "remove the null, or check the name");

const isMark = (k: string, v: unknown): boolean => v === true && (MARKS as readonly string[]).includes(k);
function mark(ctx: Ctx, path: Seg[], k: string, added?: string[]): void {
  ctx.markers.push({ path: at(path), mark: k as Marker["mark"], ...(ctx.layer !== undefined && { layer: ctx.layer }), ...(added !== undefined && { added }) });
  if (k === "$replace")
    ctx.messages.push(
      msg("merge.replace-pending", at(path), `$replace on ${at(path)} is not acted on yet: the node is merged into the parent's, not replaced`, "write null for what the parent has and this node drops, until replacing a node whole is supported"),
    );
}

/** A node the parent lacks, copied whole: the markers stripped and recorded, a `null` (nothing to remove) warned and dropped. */
function copyNew(v: unknown, path: Seg[], ctx: Ctx): unknown {
  if (Array.isArray(v)) return v.map((x, i) => copyNew(x, [...path, i], ctx));
  if (!isPlain(v)) return v;
  const out: Dict = {};
  for (const [k, x] of Object.entries(v)) {
    if (x === undefined) continue;
    if (isMark(k, x)) {
      const added = k === "$new" ? Object.keys(v).filter((y) => v[y] !== undefined && !y.startsWith("$")).map((y) => at([...path, y])) : undefined;
      mark(ctx, path, k, added);
      continue;
    }
    if (x === null) {
      ctx.messages.push(nullMissing([...path, k]));
      continue;
    }
    out[k] = copyNew(x, [...path, k], ctx);
  }
  return out;
}

// ---- walking the grammar

/** The node a value is read through: a def is looked through. */
function unwrap(n: AnyNode): AnyNode {
  let x = n;
  while (x.tag === "def" && !x.atomic) x = x.get();
  return x;
}
/** Atomic anywhere on the way down through defs (the grammar marks either the def or the node inside). */
function isAtomic(n: AnyNode): boolean {
  let x = n;
  for (;;) {
    if (x.atomic) return true;
    if (x.tag !== "def") return false;
    x = x.get();
  }
}
const branchOf = (n: ChoiceNode, v: unknown): AnyNode | undefined => n.cases.find(([t]) => testHolds(t, v))?.[1];
/** The node a value is held by: defs looked through, a choice resolved by the value. */
function nodeOf(n: AnyNode, v: unknown): AnyNode | undefined {
  let x = unwrap(n);
  if (x.tag === "choice") {
    const b = branchOf(x, v);
    if (!b) return undefined;
    x = unwrap(b);
  }
  return x;
}
const hasBase = (n: AnyNode): boolean => n.tag === "obj" && "base" in n.props;
/** A light/dark pair: the list the grammar fixes at two items. */
const isPair = (n: AnyNode): boolean => n.tag === "arr" && n.opts.minItems?.n === 2 && n.opts.maxItems?.n === 2;
/** Whether a token's own `base` holds a light/dark pair. */
const basePair = (token: ObjNode, v: Dict): boolean => {
  let node: AnyNode | undefined = token.props["base"]?.node;
  // looked through every def, atomic ones too: a token's value def is atomic, and holds the pair
  for (let i = 0; node !== undefined && i < 4; i++) {
    if (node.tag === "def") node = node.get();
    else if (node.tag === "choice") node = branchOf(node, v["base"]);
    else break;
  }
  return node !== undefined && isPair(node) && Array.isArray(v["base"]);
};

/** The identity of a list entry (ADR 0002 decision 10): a `when` entry by its canonical condition, a state member by its one key. */
function identity(item: unknown, component: string | undefined): string | undefined {
  if (!isPlain(item)) return undefined;
  if (isPlain(item["if"])) return `if:${condKey(item["if"], component) ?? stable(item["if"])}`;
  const { remove: _remove, ...member } = item;
  const keys = Object.keys(member).sort();
  return keys.length > 0 ? `member:${stable(keys.map((k) => [k, member[k]]))}` : undefined;
}
function condKey(cond: unknown, component: string | undefined): string | undefined {
  try {
    const o = component !== undefined ? { component } : {};
    return conditionKey(parseIf(cond as never, o), o);
  } catch {
    return undefined;
  }
}
const componentOf = (path: readonly Seg[]): string | undefined => (path[0] === "components" && typeof path[1] === "string" ? path[1] : undefined);

const TOMB = Symbol("removed");
/** A keyed list: the parent's order kept, a matching entry merged in place, a new one appended; `remove: true` takes an entry out. */
function mergeList(n: ArrNode, p: unknown[], c: unknown[], path: Seg[], ctx: Ctx): unknown[] {
  const component = componentOf(path);
  // removals first, so every path written below is a path in the merged list
  let out: unknown[] = p.map(clone);
  const index = new Map<string, number>();
  const reindex = (): void => {
    index.clear();
    out.forEach((it, i) => {
      const k = identity(it, component);
      if (k !== undefined && !index.has(k)) index.set(k, i);
    });
  };
  reindex();
  c.forEach((entry, ci) => {
    if (!isPlain(entry) || entry["remove"] !== true) return;
    const k = identity(entry, component);
    const j = k === undefined ? undefined : index.get(k);
    if (j === undefined || k === undefined) ctx.messages.push(msg("merge.remove-missing", at([...path, ci]), "remove: true names an entry the parent does not have", "remove the entry, or check its condition"));
    else {
      out[j] = TOMB;
      index.delete(k);
    }
  });
  out = out.filter((x) => x !== TOMB);
  reindex();
  for (const entry of c) {
    if (isPlain(entry) && entry["remove"] === true) continue;
    if (!isPlain(entry)) {
      out.push(clone(entry));
      continue;
    }
    const k = identity(entry, component);
    const j = k === undefined ? undefined : index.get(k);
    if (j === undefined || k === undefined) {
      out.push(copyNew(entry, [...path, out.length], ctx));
      if (k !== undefined) index.set(k, out.length - 1);
    } else {
      const before = out[j];
      const merged = mergeNode(n.item, before, entry, [...path, j], ctx);
      // an entry the child's removals left with nothing but its condition is gone
      if (isPlain(merged) && isPlain(before) && Object.keys(before).some((x) => x !== "if") && Object.keys(merged).every((x) => x === "if")) {
        out[j] = TOMB;
        index.delete(k);
      } else out[j] = merged;
    }
  }
  return out.filter((x) => x !== TOMB);
}

// ---- one condition, three spellings (ADR 0004 decisions 4 and 6)

/** One conditioned block of a part, wherever it is written: a `when` entry (nested too), a `states` group, an `at` group. */
interface Block {
  key: string;
  /** Where it sits in its part, as the path of keys and indexes. */
  addr: Seg[];
  /** The spelling: `addr` with a list index as `*` (two `when` entries in one place are the same form at different indexes). */
  form: string;
  content: Dict;
}
const BLOCK_KEYS = ["if", "when", "states", "at"];
function condOf(kind: "states" | "at", name: string): Dict {
  if (kind === "states") return { state: name };
  if (name.startsWith("@")) {
    const [container, size] = name.slice(1).split("/");
    return { container: { [container ?? ""]: size ?? "" } };
  }
  return { at: name };
}
function andOf(a: Dict, b: Dict): Dict | undefined {
  try {
    return and(a as never, b as never) as Dict;
  } catch {
    return undefined;
  }
}
/** The blocks of a part, nested ones with their conditions joined (`and`): the key is the canonical condition of the whole. */
function blocksOf(part: Dict, component: string | undefined): Block[] {
  const out: Block[] = [];
  const add = (cond: Dict | undefined, addr: Seg[], holder: Dict): void => {
    if (cond === undefined) return;
    const key = condKey(cond, component);
    if (key !== undefined) out.push({ key, addr, form: stable(addr.map((x) => (typeof x === "number" ? "*" : x))), content: Object.fromEntries(Object.entries(holder).filter(([k]) => !BLOCK_KEYS.includes(k))) });
    visit(holder, addr, cond);
  };
  const visit = (o: Dict, base: Seg[], parent: Dict | undefined): void => {
    if (Array.isArray(o["when"])) o["when"].forEach((e, i) => isPlain(e) && isPlain(e["if"]) && add(parent === undefined ? e["if"] : andOf(parent, e["if"]), [...base, "when", i], e));
    for (const kind of ["states", "at"] as const) {
      const group = o[kind];
      if (isPlain(group)) for (const [name, e] of Object.entries(group)) if (isPlain(e)) add(parent === undefined ? condOf(kind, name) : andOf(parent, condOf(kind, name)), [...base, kind, name], e);
    }
  };
  visit(part, [], undefined);
  return out;
}
const get = (root: unknown, addr: readonly Seg[]): unknown => addr.reduce<unknown>((o, s) => (Array.isArray(o) ? o[s as number] : isPlain(o) ? o[s as string] : undefined), root);

/**
 * A part's conditions can be written as a `when` entry, a `states` group, an `at` group, or nested `when` entries: one identity (ADR 0004
 * decision 6). A child block whose condition the parent writes in another form or place is moved to where the parent has it, so the
 * ordinary merge finds the twin. The merged theme keeps the parent's form.
 */
function relocateTwins(p: Dict, c0: Dict, component: string | undefined): Dict {
  const parentBlocks = blocksOf(p, component);
  const childBlocks = blocksOf(c0, component);
  const moves = childBlocks.filter((b) => {
    const twin = parentBlocks.find((x) => x.key === b.key);
    return twin !== undefined && twin.form !== b.form;
  });
  if (moves.length === 0) return c0;
  const c = clone(c0);
  const dead: Seg[][] = [];
  for (const b of moves) {
    const twin = parentBlocks.find((x) => x.key === b.key)!;
    // build the parent's path in the child and put the content there
    let pc: unknown = p;
    let cc: Dict = c;
    for (let k = 0; k < twin.addr.length; k += 2) {
      const kind = twin.addr[k] as "when" | "states" | "at";
      const where = twin.addr[k + 1] as string | number;
      const pe = isPlain(pc) ? (kind === "when" ? (pc[kind] as unknown[])[where as number] : (pc[kind] as Dict)[where as string]) : undefined;
      if (kind === "when") {
        const list = (cc["when"] ??= []) as unknown[];
        const want = condKey((pe as Dict)["if"], component);
        let entry = list.find((e): e is Dict => isPlain(e) && condKey(e["if"], component) === want);
        if (!entry) list.push((entry = { if: clone((pe as Dict)["if"]) }));
        cc = entry;
      } else {
        const group = (cc[kind] ??= {}) as Dict;
        cc = (group[where as string] ??= {}) as Dict;
      }
      pc = pe;
    }
    for (const [k, v] of Object.entries(b.content)) cc[k] = isPlain(cc[k]) && isPlain(v) ? { ...(cc[k] as Dict), ...clone(v) } : clone(v);
    dead.push(b.addr);
  }
  // take each moved block's content out of its written place; a block left with nothing is dropped
  for (const addr of dead) {
    const holder = get(c, addr);
    if (!isPlain(holder)) continue;
    for (const k of Object.keys(holder)) if (!BLOCK_KEYS.includes(k)) delete holder[k];
    if (Object.keys(holder).some((k) => k !== "if" && BLOCK_KEYS.includes(k))) continue;
    const container = get(c, addr.slice(0, -1));
    const last = addr[addr.length - 1]!;
    if (Array.isArray(container)) container[last as number] = TOMB;
    else if (isPlain(container)) delete container[last as string];
  }
  const compact = (v: unknown): void => {
    if (Array.isArray(v)) {
      for (let i = v.length - 1; i >= 0; i--) if (v[i] === TOMB) v.splice(i, 1);
      v.forEach(compact);
    } else if (isPlain(v))
      for (const [k, x] of Object.entries(v)) {
        compact(x);
        if ((Array.isArray(x) && x.length === 0 && k === "when") || (isPlain(x) && Object.keys(x).length === 0 && (k === "states" || k === "at"))) delete v[k];
      }
  };
  compact(c);
  return c;
}

// ---- tokens: a bare value, a seed

/**
 * A bare value over a token written in token form sets its `base` and keeps the rest (ADR 0002 decision 11); a pair keeps its second value.
 * A slot with a seed key (a colour's `ladder`) keeps its form: a bare colour over `{ ladder: "#…" }` is the new seed there, so the
 * ladder's own settings stay (Q351).
 */
function reseed(token: ObjNode, p: Dict, c: unknown): Dict {
  const out: Dict = clone(p);
  const seed = token.opts.seed;
  if (seed !== undefined && typeof p[seed] === "string") {
    if (typeof c === "string") {
      out[seed] = c;
      delete out["base"];
    } else {
      out["base"] = clone(c);
      out[seed] = true;
    }
  } else if (basePair(token, p) && !Array.isArray(c)) out["base"] = [clone(c), clone((p["base"] as unknown[])[1])];
  else out["base"] = clone(c);
  return out;
}
/** `{ ladder: "#…" }` in a child over a parent palette is a re-seed, the same as the bare value; a `base` over a seed in `ladder` moves the seed. */
function reseedKey(seed: string, p: Dict, c: Dict, out: Dict): void {
  const cs = c[seed];
  if (typeof cs === "string" && c["base"] === undefined) {
    if (p["base"] !== undefined) {
      out["base"] = cs;
      out[seed] = p[seed] === undefined || typeof p[seed] === "string" ? true : clone(p[seed]);
    } else out[seed] = cs;
  } else if (c["base"] !== undefined && c[seed] === undefined && typeof p[seed] === "string") {
    if (typeof c["base"] === "string") {
      out[seed] = c["base"];
      delete out["base"];
    } else out[seed] = true;
  }
}

function mergeObj(n: ObjNode, p: Dict, c0: Dict, path: Seg[], ctx: Ctx): Dict {
  const c = "states" in n.props && "when" in n.props ? relocateTwins(p, c0, componentOf(path)) : c0;
  const out: Dict = { ...p };
  let nulls = 0;
  for (const [k, v] of Object.entries(c)) {
    if (v === undefined) continue;
    if (isMark(k, v)) {
      mark(ctx, path, k, k === "$new" ? [] : undefined);
      continue;
    }
    const here = [...path, k];
    if (v === null) {
      if (p[k] !== undefined) {
        delete out[k];
        ctx.removed.push(here);
        nulls++;
      } else ctx.messages.push(nullMissing(here));
      continue;
    }
    const sub = n.props[k]?.node ?? n.opts.rest?.value;
    const merged = p[k] === undefined ? copyNew(v, here, ctx) : sub === undefined ? clone(v) : mergeNode(sub, p[k], v, here, ctx);
    // a map the child's own `null`s emptied: the grammar has no empty form. Gone where absence means nothing; kept (and reported) where it
    // means the implied set. Never deleted past the key the child wrote.
    if (isPlain(merged) && ctx.gone.has(merged)) {
      const node = sub === undefined ? undefined : nodeOf(sub, merged);
      if (node?.tag === "obj" && node.opts.minProps !== undefined) {
        if (node.opts.absenceMeans) {
          ctx.emptied[at(here)] = ctx.removed.filter((r) => r.length > here.length && here.every((s, i) => r[i] === s)).map(at);
          out[k] = merged;
        } else delete out[k];
        continue;
      }
    }
    if (Array.isArray(merged) && merged.length === 0 && Array.isArray(p[k]) && (p[k] as unknown[]).length > 0 && Array.isArray(v) && v.every((e) => isPlain(e) && e["remove"] === true)) {
      delete out[k];
      continue;
    }
    out[k] = merged;
  }
  if (n.opts.seed !== undefined) reseedKey(n.opts.seed, p, c, out);
  if (nulls > 0 && Object.keys(out).length === 0) ctx.gone.add(out);
  return out;
}

function mergeNode(n0: AnyNode, p: unknown, c: unknown, path: Seg[], ctx: Ctx): unknown {
  if (c === undefined) return p;
  if (p === undefined) return copyNew(c, path, ctx);
  if (isAtomic(n0)) return clone(c);
  const n = unwrap(n0);
  switch (n.tag) {
    case "choice": {
      const bc = branchOf(n, c);
      const bp = branchOf(n, p);
      if (bc === undefined || bp === undefined) return copyNew(c, path, ctx);
      const ac = isAtomic(bc);
      const ap = isAtomic(bp);
      if (ac && ap) return clone(c);
      if (bc === bp) return mergeNode(bc, p, c, path, ctx);
      if (ac) {
        // a shorthand over a structured parent: the token form takes it as its base, a pair keeps its second value
        const pu = unwrap(bp);
        if (pu.tag === "obj" && hasBase(pu) && isPlain(p)) return reseed(pu, p, c);
        if (isPair(pu) && Array.isArray(p) && !Array.isArray(c)) return [clone(c), clone(p[1])];
        return clone(c);
      }
      if (ap && hasBase(unwrap(bc)) && isPlain(c) && !Array.isArray(p)) return mergeNode(bc, { base: clone(p) }, c, path, ctx);
      return copyNew(c, path, ctx);
    }
    case "obj":
      return isPlain(p) && isPlain(c) ? mergeObj(n, p, c, path, ctx) : copyNew(c, path, ctx);
    case "arr":
      return n.opts.partialItems && Array.isArray(p) && Array.isArray(c) ? mergeList(n, p, c, path, ctx) : copyNew(c, path, ctx);
    default:
      return clone(c);
  }
}

// ---- what a removal leaves dangling (ADR 0002 decision 11, Q467)

type Facts = ReturnType<typeof factsOf>;
/** The removed thing a dangling reference names, and where it was: a token's missing prefix, a breakpoint, a container (size), a mode (value), a mixin. */
function removedOf(r: Reference, parent: Facts, merged: Facts): { what: string; name: string; path: string } {
  switch (r.kind) {
    case "token":
    case "mixin": {
      const what = r.kind === "mixin" ? "the mixin" : "the token";
      const segs = r.target.split(".");
      for (let i = 1; i <= segs.length; i++) {
        const prefix = segs.slice(0, i).join(".");
        if (hasPath(parent, prefix, false) && !hasPath(merged, prefix, false)) return { what, name: prefix, path: prefix };
      }
      return { what, name: r.target, path: r.target };
    }
    case "breakpoint":
      return { what: "the breakpoint", name: JSON.stringify(r.target), path: `breakpoints.${r.target}` };
    case "container":
      return r.part !== undefined && merged.containers.has(r.target)
        ? { what: "the container size", name: `@${r.target}/${r.part}`, path: `containers.${r.target}` }
        : { what: "the container", name: JSON.stringify(r.target), path: `containers.${r.target}` };
    case "mode": {
      if (r.target === "*") {
        // a bare value: the mode the parent registered it under
        const owner = [...parent.modes].find(([, vs]) => r.part !== undefined && vs.includes(r.part))?.[0];
        return { what: "the mode value", name: owner !== undefined ? `${owner}: ${r.part}` : (r.part ?? ""), path: owner !== undefined ? `modes.${owner}` : "modes" };
      }
      return r.part !== undefined && merged.modes.has(r.target)
        ? { what: "the mode value", name: `${r.target}: ${r.part}`, path: `modes.${r.target}` }
        : { what: "the mode", name: JSON.stringify(r.target), path: `modes.${r.target}` };
    }
    case "state":
      return { what: "the state", name: JSON.stringify(r.target), path: `states.${r.target}` };
    case "pair": // a pair resolves always (`resolves`), so it is never dangling
    case "local": // a variable read, set or scope resolves always too: `validateReferences` checks it
    case "var":
    case "scope":
      return { what: "the theme mode", name: "theme", path: "modes.theme" };
  }
}
const label = (r: Reference): string =>
  r.kind === "breakpoint" ? `at ${r.target}` : r.kind === "container" ? `reads @${r.target}${r.part ? `/${r.part}` : ""}` : r.kind === "mode" ? `reads ${r.target === "*" ? "" : `${r.target}: `}${r.part ?? ""}` : `reads ${r.target}`;

/** What the brands write: a token a brand sets that the child removed is a dangling write, read like a reference. */
function brandWrites(theme: Dict): Reference[] {
  const out: Reference[] = [];
  if (!isPlain(theme["brands"])) return out;
  for (const [brand, entry] of Object.entries(theme["brands"]))
    if (isPlain(entry))
      for (const [domain, tokens] of Object.entries(entry))
        if (isPlain(tokens) && !CORE_KEYS.includes(domain) && !domain.startsWith("$")) for (const t of Object.keys(tokens)) out.push({ kind: "token", target: `${domain}.${t}`, path: ["brands", brand, domain, t] });
  return out;
}

/** Drop what a removed state read: a state block (its key), or the entry whose condition names it (the whole `when` entry, as the nearest `if` says). */
function dropReaders(root: Dict, reads: readonly Reference[], messages: Message[]): void {
  const drops = new Map<string, Seg[]>();
  for (const r of reads) {
    const iIf = r.path.lastIndexOf("if");
    const target = r.key || iIf < 0 ? r.path : r.path.slice(0, iIf);
    if (!drops.has(at(target)))
      messages.push(
        msg(
          "merge.removed-condition",
          at(target),
          `${r.key ? "this state block" : "this entry"} read the state ${JSON.stringify(r.target)}, which the child removes, so it is dropped`,
          `keep the state in the child, or write the ${r.key ? "block" : "entry"} again for another state`,
        ),
      );
    drops.set(at(target), target);
  }
  const touched = new Map<string, Seg[]>();
  for (const addr of drops.values()) {
    const parentAddr = addr.slice(0, -1);
    const parent = get(root, parentAddr);
    const last = addr[addr.length - 1]!;
    if (Array.isArray(parent)) parent[last as number] = TOMB;
    else if (isPlain(parent)) delete parent[last as string];
    touched.set(at(parentAddr), parentAddr);
  }
  const compact = (v: unknown): void => {
    if (Array.isArray(v)) {
      for (let i = v.length - 1; i >= 0; i--) if (v[i] === TOMB) v.splice(i, 1);
      v.forEach(compact);
    } else if (isPlain(v)) Object.values(v).forEach(compact);
  };
  compact(root);
  // a list or a group the drops emptied goes with them (the grammar has no empty form)
  for (const addr of [...touched.values()].sort((a, b) => b.length - a.length)) {
    if (addr.length === 0) continue;
    const holder = get(root, addr);
    if ((Array.isArray(holder) && holder.length === 0) || (isPlain(holder) && Object.keys(holder).length === 0)) {
      const parent = get(root, addr.slice(0, -1));
      if (isPlain(parent)) delete parent[addr[addr.length - 1] as string];
    }
  }
}

/** The merged theme still reads something the child removed: an error naming the readers; a removed state drops its readers with a note. */
function checkRemoved(parent: Dict, merged: Dict, grammar: AnyNode, messages: Message[]): void {
  const fp = factsOf(parent, grammar);
  const fm = factsOf(merged, grammar);
  const reads = [...referencesOf(merged, grammar), ...brandWrites(merged)];
  const dangling = reads.filter((r) => !resolves(fm, r) && resolves(fp, r));
  const groups = new Map<string, { removed: ReturnType<typeof removedOf>; readers: Reference[] }>();
  for (const r of dangling.filter((x) => x.kind !== "state")) {
    const removed = removedOf(r, fp, fm);
    const key = `${removed.what}|${removed.name}`;
    const g = groups.get(key) ?? { removed, readers: [] };
    g.readers.push(r);
    groups.set(key, g);
  }
  for (const { removed, readers } of groups.values()) {
    const who = names(readers.map((r) => `${at(r.path)} (${label(r)})`));
    messages.push(
      msg(
        "merge.removed-read",
        removed.path,
        `${removed.what} ${removed.name} is removed, but ${who} still reads it, so it would have nothing to print`,
        `keep ${removed.name}, or change or remove the ${readers.length === 1 ? "reader" : "readers"} in the child`,
        readers.map((r) => ({ path: at(r.path) })),
      ),
    );
  }
  const states = dangling.filter((x) => x.kind === "state");
  if (states.length > 0) dropReaders(merged, states, messages);
}

// ---- mergeTheme

/**
 * Merge a child over a parent: maps merge by path; a value (anything the grammar marks atomic: a value form, a shadow, a gradient) is
 * replaced whole; a bare value over a token sets its `base` only; `when` entries (in any spelling: a `states` or `at` group, a nested entry)
 * and state members match by identity and merge per property; lists without identity (layers, stops, steps) are replaced; `null` removes a
 * key (a warning when the parent lacks it); `{ if, remove: true }` removes an entry. A child may not change `format` or the parent's
 * `external`; a removed token, breakpoint, container, container size, mode value or mixin that the merged theme still reads is an error
 * naming the readers; a removed state alias or preset drops its readers with a note. **The result is not shape-checked**: use `buildMerged`.
 */
export function mergeTheme(parent: object, child: object, options: MergeOptions): MergeResult {
  const ctx: Ctx = { messages: [], markers: [], layer: options.layer, removed: [], gone: new WeakSet(), emptied: {} };
  const P = parent as Dict;
  const C = child as Dict;
  const strip = (t: Dict): Dict => {
    const { extends: _e, format: _f, external: _x, ...rest } = t;
    return rest;
  };
  if (P["format"] !== undefined && C["format"] !== undefined && P["format"] !== C["format"])
    ctx.messages.push(msg("merge.format-changed", "format", `the child's format ${JSON.stringify(C["format"])} differs from its parent's ${JSON.stringify(P["format"])}`, "a child has its parent's format: write format: 2 or leave it out"));
  if (P["external"] !== undefined && C["external"] !== undefined && !same(P["external"], C["external"]))
    ctx.messages.push(msg("merge.external-changed", "external", "the child changes the external settings its parent sets", "remove external from the child: it keeps the parent's (a child may add external only when its parent has none)"));
  // `breakpoints: true` is the standard set: a child's map changes only the names it writes over it (ADR 0001 decision 9)
  const base = strip(P);
  if (base["breakpoints"] === true && isPlain(C["breakpoints"])) base["breakpoints"] = { ...STANDARD_BREAKPOINTS };
  const root = unwrap(options.grammar);
  const body = root.tag === "obj" ? mergeObj(root, base, strip(C), [], ctx) : clone(strip(C));
  const external = C["external"] ?? P["external"];
  const merged = clone<Dict>({ format: P["format"] ?? C["format"] ?? 2, ...(external !== undefined && { external }), ...body });
  checkRemoved(P, merged, options.grammar, ctx.messages);
  return { theme: merged, messages: ctx.messages, markers: ctx.markers, emptied: ctx.emptied };
}

/**
 * The shape check of a merged theme with the full grammar: the `refine` rules `partial()` drops run here (ADR 0002 decision 11). With
 * `from`, each message names the layer and says it was found after the merge.
 */
export function checkMerged(theme: object, grammar: AnyNode, from?: { child: string; parent: string }): Message[] {
  const found = checkShape(grammar, theme);
  if (from === undefined) return found;
  return found.map((m) => ({ ...m, theme: from.child, problem: `${m.problem} (found after merging ${from.child} over ${from.parent})` }));
}

// ---- resolveExtends

/**
 * What `load` is asked for. A `file` is a path that starts with `./`, `../` or `/`, resolved against the folder of the file that names
 * it and written with `/` separators (a Windows path is normalised first). A `package` is anything else, a spec such as `@acme/ds/raw` or
 * `@acme/ds/theme.json`: the caller's `load` resolves it with its own module resolution.
 */
export type ExtendsTarget = { kind: "file"; path: string; spec: string } | { kind: "package"; name: string };
export interface ResolveOptions extends MergeOptions {
  /** Reads a parent. Injected, so core never touches the disk or a module system; may be async; may return a module (`{ default }`). */
  load: (target: ExtendsTarget) => unknown | Promise<unknown>;
  /** The file the theme was read from: a relative `extends` path is resolved against its folder, so it is required for one. */
  file?: string;
}
export interface ResolveResult extends MergeResult {
  /** The layers, root first: a file path, a package name, or `(imported theme)`; the last is the theme itself. */
  chain: string[];
}

function normalizePath(p: string): string {
  const q = p.replace(/\\/g, "/");
  const out: string[] = [];
  for (const s of q.split("/")) {
    if (s === "" || s === ".") continue;
    if (s === ".." && out.length > 0 && out[out.length - 1] !== "..") out.pop();
    else out.push(s);
  }
  return `${q.startsWith("/") ? "/" : ""}${out.join("/")}`;
}
const dirname = (p: string): string => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const FILE_SPEC = /^(\.{1,2}\/|\/)/;

/**
 * Walk `extends` to the root and merge root first, one layer at a time. Unchecked (see `buildMerged`). A cycle, an unreadable parent or a
 * relative path with no `file` is an error and stops the walk.
 */
export async function resolveExtends(theme: object, options: ResolveOptions): Promise<ResolveResult> {
  const layers: { theme: Dict; label: string }[] = [];
  const seen = new Set<object>();
  const keys = new Set<string>();
  const fail = (code: "merge.extends-cycle" | "merge.extends-unresolved", problem: string, fix: string): ResolveResult => ({
    theme: {},
    messages: [msg(code, "extends", problem, fix)],
    markers: [],
    emptied: {},
    chain: layers.map((l) => l.label).reverse(),
  });
  let cur: Dict = theme as Dict;
  let file = options.file === undefined ? undefined : normalizePath(options.file);
  let label = file ?? "(this theme)";
  if (file !== undefined) keys.add(`file:${file}`);
  for (;;) {
    if (seen.has(cur)) return fail("merge.extends-cycle", `extends loops: ${[...layers.map((l) => l.label), label].join(" -> ")}`, "a theme cannot extend itself, directly or through a chain: remove one extends");
    seen.add(cur);
    layers.push({ theme: cur, label });
    const ext = cur["extends"];
    if (ext === undefined) break;
    if (isPlain(ext)) {
      cur = ext;
      label = "(imported theme)";
      continue;
    }
    if (typeof ext !== "string" || ext === "") return fail("merge.extends-unresolved", "extends is not a path, a package name or a raw theme", 'write a path ("./base.json"), a package ("@acme/ds/raw") or import the parent theme');
    const spec = ext.replace(/^(\.{1,2})\\/, "$1/");
    let target: ExtendsTarget;
    if (FILE_SPEC.test(spec)) {
      if (!spec.startsWith("/") && file === undefined) return fail("merge.extends-unresolved", `extends ${JSON.stringify(ext)} is relative, and the theme's own file is not known`, "pass the theme's file (resolveExtends(theme, { file })), or write an absolute path");
      target = { kind: "file", path: normalizePath(spec.startsWith("/") ? spec : `${dirname(file ?? "")}/${spec}`), spec: ext };
    } else target = { kind: "package", name: ext };
    const key = target.kind === "file" ? `file:${target.path}` : `package:${target.name}`;
    const name = target.kind === "file" ? target.path : target.name;
    if (keys.has(key)) return fail("merge.extends-cycle", `extends loops: ${[...layers.map((l) => l.label), name].join(" -> ")}`, "a theme cannot extend itself, directly or through a chain: remove one extends");
    keys.add(key);
    let loaded: unknown;
    try {
      loaded = await options.load(target);
    } catch (e) {
      return fail("merge.extends-unresolved", `extends ${JSON.stringify(ext)} could not be read: ${e instanceof Error ? e.message : String(e)}`, "check the path or the package name");
    }
    // a module: its default export is the theme (a raw theme has no key named default)
    if (isPlain(loaded) && "default" in loaded) loaded = loaded["default"];
    if (!isPlain(loaded)) return fail("merge.extends-unresolved", `extends ${JSON.stringify(ext)} is not a raw theme`, "name a file or a package whose export is a raw theme object");
    cur = loaded;
    if (target.kind === "file") file = target.path;
    label = name;
  }
  const ordered = layers.reverse();
  let acc: Dict = ordered[0]!.theme;
  const messages: Message[] = [];
  const markers: Marker[] = [];
  const emptied: Record<string, string[]> = {};
  for (const layer of ordered.slice(1)) {
    const r = mergeTheme(acc, layer.theme, { grammar: options.grammar, layer: layer.label });
    acc = r.theme;
    messages.push(...r.messages.map((m) => ({ ...m, theme: layer.label })));
    markers.push(...r.markers);
    Object.assign(emptied, r.emptied);
  }
  if (ordered.length === 1) {
    const { extends: _e, ...rest } = acc;
    acc = { format: 2, ...rest };
  }
  return { theme: acc, messages, markers, emptied, chain: ordered.map((l) => l.label) };
}

/**
 * The checked entry point: resolve the `extends` chain, merge it, and shape-check the merged theme with the full grammar. A shape
 * error names the layer and says it was found after the merge; a map the child's `null`s emptied (whose absence means the implied set)
 * gets the paths of those nulls as `sources`. (A public wrapper that binds `grammar` comes with the build entry point.)
 */
export async function buildMerged(theme: object, options: ResolveOptions): Promise<ResolveResult> {
  const r = await resolveExtends(theme, options);
  if (r.messages.some((m) => m.code === "merge.extends-cycle" || m.code === "merge.extends-unresolved")) return r;
  const n = r.chain.length;
  const found = checkMerged(r.theme, options.grammar, n > 1 ? { child: r.chain[n - 1]!, parent: r.chain[n - 2]! } : undefined).map((m) =>
    m.code === "shape.empty" && r.emptied[m.path] !== undefined ? { ...m, problem: `${m.problem}: the child's nulls removed every entry`, sources: r.emptied[m.path]!.map((path) => ({ path })) } : m,
  );
  return { ...r, messages: [...r.messages, ...found] };
}
