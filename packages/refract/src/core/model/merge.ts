// The child-theme merge (ADR 0001 decision 9; ADR 0002 decisions 10 and 11): `mergeTheme(parent, child, { grammar })` merges a raw
// partial over a raw parent into one raw theme (UNCHECKED: it does not shape-check the result), `resolveExtends` walks an `extends`
// chain to its root and merges it root first (also unchecked), and `buildMerged` is the checked entry point: resolve, merge, then
// shape-check the merged theme with the full grammar (a partial skips the builder's `refine` rules). Raw to raw, before the model.
//
// The merge is guided by the full grammar it is given (`RawTheme`, or `RawThemeJson`), so what a value is, what a map is, what a seed is
// and what a list with identity is come from the same nodes the checker uses: a node the grammar marks atomic is replaced whole, a list
// whose items are partial (`partialItems`: `when` entries, state members) is merged by identity, a `union` list (`utilities.keep`) joins the parent's, any other list is replaced, a token
// node's `seed` key says where a bare colour re-seeds. Core takes the grammar as an argument because it never imports a subsystem.
//
// The child and brand rules (M1.T2.S11) live here too: `$replace` replaces a node whole, an unscoped child's additions are listed (the
// `additions` note and check; `$new` marks one), a base written over a token the parent holds more under (a width, a mode cell, a pair's
// dark value, a literal child) warns, a re-seed keeps the parent's first seed for the kind's generator, a scale merges into the parent's full form, container
// sizes change only in a white-label child, and a brand (`brands.<name>`, `mergeBrands`) merges into the theme's full form like a child.
// Not here: a scoped child's structure limits (adding a token, a part, a mode: M1.T4.S7/S8). `$new` and `$replace` are stripped from
// the merged theme (a full theme refuses them) and listed in `markers`. "Every reference resolves" with did-you-mean is `validate-refs.ts`.
import { fluid, fluidEntry } from "../grammar/fluid.js";
import { MARKS } from "../grammar/marks.js";
import { STARTER_SET } from "../names/utility.js";
import { CORE_KEYS } from "../grammar/top.js";
import { and } from "../helpers/conditions.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { checkShape, formatPath, INTERNAL_FIX, isPlain, testHolds } from "../schema/index.js";
import type { AnyNode, ArrNode, ChoiceNode, DefNode, ObjNode, PathSegment } from "../schema/index.js";
import type { Locator } from "../build/json-positions.js";
import { conditionKey, parseIf } from "./condition.js";
import { STANDARD_BREAKPOINTS } from "./context.js";
import { factsOf, hasPath, referencesOf, resolves } from "./refs.js";
import type { Reference } from "./refs.js";
import { near } from "./validate-refs.js";
import { modePairOf, modePairText, modeSetsOf } from "./mode-pair.js";
import { maxKeyBound } from "../grammar/width-key.js";

type Dict = Record<string, unknown>;
type Seg = PathSegment;

/** A `$new` or `$replace` a child wrote: stripped from the merged theme and listed here. */
export interface Marker {
  path: string;
  mark: (typeof MARKS)[number];
  /** The theme that wrote it (a file path, a package, or `(imported theme)`), when the merge knows it. */
  layer?: string;
  /** For `$new` on a node the parent lacks: the paths of what the node holds, so what was added can be counted. */
  added?: string[];
}
/** A scoped child's route: an island, or a brand-mode child file. */
export type Route = "island" | "mode";
export interface MergeOptions {
  /** The full raw-theme grammar (`RawTheme` or `RawThemeJson`): it says what is atomic, a map, a seed or a keyed list. */
  grammar: AnyNode;
  /** The name of the child layer, put on its markers. */
  layer?: string;
  /** The child's `route` (a `themes` entry's). None is an unscoped child: a white-label theme of its own, which may add and may change container sizes. */
  route?: Route;
  /** A scoped child's name, the value of its `data-<prefix>-brand` (the `themes` entry's `name`). */
  name?: string;
  /** What an unscoped child's addition not marked `$new: true` is: a note (default) or an error (the config's `additions`; also per `themes` entry). */
  additions?: "note" | "error";
  /** How the theme's `brands` entries print by default (the config's `brands`, also per `themes` entry): `"mode"` (default) or `"island"`; a brand's own `route` wins. */
  brands?: "mode" | "island";
}
/** What a scoped child leaves of the theme's brands: none (an island resets the brand; a brand-mode child is a value of the brand mode itself). */
export interface Scope {
  route: Route;
  /** The scoped child's own brand: its name. */
  brand: string | undefined;
  /** An island's scope element also carries the brand mode's `default` value, so no brand of the page reaches it. */
  resetsBrand: boolean;
}
export interface MergeResult {
  /** The merged raw theme: `format` set, `extends` and the markers gone. Not shape-checked. */
  theme: Dict;
  messages: Message[];
  markers: Marker[];
  /** Maps the child's `null`s emptied and the merge kept as `{}` (their absence means something else): path to the paths of the nulls. */
  emptied: Record<string, string[]>;
  /** Set for a scoped child. */
  scope?: Scope;
  /** The token names (`colors.brand-complement`) this layer wrote that the layer under it lacked: over a token a generator makes at that name, this one wins. */
  fresh: string[];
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

type Walk = Route | "brand" | undefined;
interface Ctx {
  /** `"brand"` is a `brands` entry merged over its theme; none is an unscoped child. */
  route: Walk;
  /** The brand's or child's name, when it has one. */
  name?: string | undefined;
  /** The parent theme, as written. */
  root: Dict;
  additions: "note" | "error";
  /** The paths an unscoped child adds without `$new`, with the parent's names beside each. */
  added: { path: string; siblings: string[]; unmarkable?: boolean }[];
  /** A message once per code and path: a token reaches the checks by more than one way. */
  reported: Set<string>;
  /** The name of the theme mode: where a light/dark pair's second value goes. */
  themeMode: string;
  messages: Message[];
  markers: Marker[];
  layer: string | undefined;
  /** The map keys a `null` removed, with the path of each. */
  removed: Seg[][];
  /** Objects whose own `null`s emptied them. */
  gone: WeakSet<object>;
  emptied: Record<string, string[]>;
  fresh: string[];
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
}

/** Whether a grammar node is a scale's `fluid` setting: told by the node and never by the name, which a token, an axis, a mode value or a component may have too. */
const isFluid = (n: AnyNode | undefined): boolean => n !== undefined && (n === fluid || keepsNull(n));
/** Where `fluid: null` is a value (the scale is not fluid there) and so stays: a mode entry, and a brand's slot, whose grammar is the partial one. In a theme's own slot it removes the parent's. */
const keepsNull = (n: AnyNode | undefined): boolean => n !== undefined && (n === fluidEntry || n === (fluidEntry as DefNode).partial() || n === (fluid as DefNode).partial());
const childOf = (n: AnyNode | undefined, k: string): AnyNode | undefined => (n?.tag === "obj" ? (n.props[k]?.node ?? n.opts.rest?.value) : undefined);

/** The node a value is read by, every choice on the way resolved: a brand's slot is null or a token, and a token a bare value or an object. */
function valueNode(n0: AnyNode | undefined, v: unknown): AnyNode | undefined {
  let n = n0;
  do n = n && nodeOf(n, v);
  while (n?.tag === "choice");
  return n;
}

/**
 * A node the parent lacks, copied whole: the markers stripped and recorded, a `null` (nothing to remove) warned and dropped. `replacing` is
 * the node a `$replace` replaces (the parent has it): inside it a `null` has nothing to say, and the node's own `$replace` is no surprise; a
 * `$replace` anywhere else replaces nothing, and a note says it adds.
 */
function copyNew(n0: AnyNode | undefined, v: unknown, path: Seg[], ctx: Ctx, replacing = false): unknown {
  const n = valueNode(n0, v);
  if (Array.isArray(v)) return v.map((x, i) => copyNew(n?.tag === "arr" ? n.item : undefined, x, [...path, i], ctx, replacing));
  if (!isPlain(v)) return v;
  const out: Dict = {};
  for (const [k, x] of Object.entries(v)) {
    if (x === undefined) continue;
    if (isMark(k, x)) {
      const added = k === "$new" ? Object.keys(v).filter((y) => v[y] !== undefined && !y.startsWith("$")).map((y) => at([...path, y])) : undefined;
      mark(ctx, path, k, added);
      if (k === "$replace" && !replacing) ctx.messages.push(msg("merge.replace-nothing", at(path), `$replace on ${at(path)}, which the parent does not have: there is nothing to replace, so this adds it`, "remove $replace, or mark the addition $new: true"));
      continue;
    }
    const sub = childOf(n, k);
    if (x === null && !keepsNull(sub)) {
      if (!replacing) ctx.messages.push(nullMissing([...path, k]));
      continue;
    }
    out[k] = copyNew(sub, x, [...path, k], ctx, replacing);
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

/** The identity of a list entry: a `when` entry by its canonical condition, a state member by its one key. */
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
      out.push(copyNew(n.item, entry, [...path, out.length], ctx));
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
  const max = maxKeyBound(name);
  return max !== undefined ? { at: { max } } : { at: name };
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
 * A part's conditions can be written as a `when` entry, a `states` group, an `at` group, or nested `when` entries: one identity (*). A child block whose condition the parent writes in another form or place is moved to where the parent has it, so the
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

// ---- additions, hidden bases and re-seeds (ADR 0002 decision 11: Q378, Q463, Q465, Q500)

/** Every def looked through, atomic ones too. */
const thru = (n: AnyNode): AnyNode => {
  let x = n;
  while (x.tag === "def") x = x.get();
  return x;
};
const formOf = (n: AnyNode): ObjNode | undefined => {
  const t = thru(n);
  return t.tag === "obj" && hasBase(t) ? t : undefined;
};
/** The token form a node holds (the object with `base`), whether the node is a choice of value forms and that form, or the form itself. */
function tokenNode(n: AnyNode): ObjNode | undefined {
  const t = thru(n);
  if (t.tag === "obj") return hasBase(t) ? t : undefined;
  if (t.tag === "choice") for (const [, b] of t.cases) { const f = formOf(b); if (f) return f; }
  return undefined;
}
type Written = { kind: "form" } | { kind: "pair" } | { kind: "bare" };
/** How a value sits in a token: in the token form, as a light/dark pair, or as a bare value; undefined where the node is not a token. */
function writtenAs(n: AnyNode, v: unknown): Written | undefined {
  const t = thru(n);
  if (t.tag === "obj") return hasBase(t) && isPlain(v) ? { kind: "form" } : undefined;
  if (t.tag !== "choice" || tokenNode(t) === undefined) return undefined;
  const b = branchOf(t, v);
  if (b === undefined) return undefined;
  const bt = thru(b);
  if (bt.tag === "obj" && hasBase(bt)) return { kind: "form" };
  return isPair(bt) && Array.isArray(v) ? { kind: "pair" } : { kind: "bare" };
}
/** Whether a node can carry `$new` (a token, a child token, a component, a part, an axis value: the grammar's `marked`). */
function markable(n: AnyNode): boolean {
  const t = thru(n);
  if (t.tag === "obj") return t.opts.partialProps !== undefined && "$new" in t.opts.partialProps;
  return t.tag === "choice" && t.cases.some(([, b]) => markable(b));
}
/** Record what an unscoped child adds: the highest nodes the grammar lets carry `$new`, each unless it is marked. */
function noteAdded(sub: AnyNode | undefined, v: unknown, path: Seg[], siblings: string[], ctx: Ctx): void {
  if (ctx.route !== undefined || sub === undefined || v === null || v === undefined) return;
  if (markable(sub)) {
    if (!(isPlain(v) && v["$new"] === true)) ctx.added.push({ path: at(path), siblings });
    return;
  }
  const n = nodeOf(sub, v);
  if (n?.tag !== "obj" || !isPlain(v)) return;
  for (const [k, x] of Object.entries(v)) if (!k.startsWith("$")) noteAdded(n.props[k]?.node ?? n.opts.rest?.value, x, [...path, k], [], ctx);
}

/** The additions inside a node a child replaces: the sub-paths the parent's node did not have (what it had is a change, not an addition). */
function noteAddedIn(n0: AnyNode, c: unknown, p: unknown, path: Seg[], ctx: Ctx): void {
  if (ctx.route !== undefined || !isPlain(c)) return;
  const n = nodeOf(n0, c);
  if (n?.tag !== "obj") return;
  for (const [k, x] of Object.entries(c)) {
    if (k.startsWith("$") || x === null || x === undefined) continue;
    const sub = n.props[k]?.node ?? n.opts.rest?.value;
    if (!isPlain(p) || p[k] === undefined) noteAdded(sub, x, [...path, k], isPlain(p) ? Object.keys(p) : [], ctx);
    else if (sub !== undefined) noteAddedIn(sub, x, p[k], [...path, k], ctx);
  }
}

/** What a parent's token holds besides its base: a width, a condition, a mode cell, each with where it is written. */
interface Cell {
  name: string;
  src: string;
}
function cellsOf(form: Dict, path: string): Cell[] {
  const out: Cell[] = [];
  const add = (name: string, src: string): void => void (out.some((c) => c.name === name) || out.push({ name, src }));
  if (isPlain(form["at"])) for (const k of Object.keys(form["at"])) add(k, `${path}.at.${k}`);
  if (Array.isArray(form["when"]))
    form["when"].forEach((e, i) => {
      if (!isPlain(e) || !isPlain(e["if"])) return;
      const only = Object.keys(e["if"]);
      add(only.length === 1 && only[0] === "at" && typeof e["if"]["at"] === "string" ? e["if"]["at"] : (condKey(e["if"], undefined) ?? stable(e["if"])), `${path}.when[${i}]`);
    });
  const modes = (m: unknown, prefix: string, src: string): void => {
    if (!isPlain(m)) return;
    for (const [mode, values] of Object.entries(m))
      if (isPlain(values))
        for (const [value, entry] of Object.entries(values)) {
          const name = `${prefix}${mode}.${value}`;
          add(name, `${src}.${mode}.${value}`);
          if (isPlain(entry)) modes(entry["modes"], `${name}/`, `${src}.${mode}.${value}.modes`);
        }
  };
  modes(form["modes"], "", `${path}.modes`);
  return out;
}
/** A kept child counts as literal when it is a plain value; a token form is read by its base; a reference or a derivation follows the new base on its own. */
function literalChild(v: unknown): boolean {
  if (isPlain(v)) return "base" in v ? literalChild(v["base"]) : false;
  return v !== null && v !== undefined;
}

/** A base written over a token the parent holds more under; a re-seed far from the palette's anchor. */
function checkBase(n0: AnyNode, p: unknown, c: unknown, path: Seg[], ctx: Ctx): void {
  const tn = tokenNode(n0);
  const sc = writtenAs(n0, c);
  const sp = writtenAs(n0, p);
  if (tn === undefined || sc === undefined || sp === undefined) return;
  const cForm = sc.kind === "form" && isPlain(c) ? c : undefined;
  const pForm = sp.kind === "form" && isPlain(p) ? p : undefined;
  const seedKey = tn.opts.seed;
  const seedWritten = seedKey !== undefined && cForm !== undefined && typeof cForm[seedKey] === "string";
  if (cForm !== undefined && cForm["base"] === undefined && !seedWritten) return; // the child writes no base: nothing is hidden by it
  const here = at(path);
  const who = ctx.route === "brand" ? "brand" : "child";
  const key = `merge.hidden-base|${here}`;
  // what the parent writes besides its base, and what the child writes of it
  const dark = `${ctx.themeMode}.dark`;
  const pBasePair = pForm !== undefined && basePair(tn, pForm);
  const childDark = sc.kind === "pair" || (cForm !== undefined && Array.isArray(cForm["base"]) && cForm["base"].length === 2);
  const written = new Set((cForm === undefined ? [] : cellsOf(cForm, here)).map((x) => x.name));
  // a pair writes the dark value: the parent's dark cell is the child's, not hidden
  const hidden: Cell[] = pForm === undefined ? [] : cellsOf(pForm, here).filter((x) => !written.has(x.name) && !(childDark && x.name === dark));
  if ((sp.kind === "pair" || pBasePair) && !childDark && !written.has(dark)) hidden.push({ name: dark, src: sp.kind === "pair" ? here : `${here}.base` });
  const kept: Cell[] =
    // only a re-seeded token keeps children a new base does not move (Q465): a slot with no seed (a radius, a font size) names none
    pForm === undefined || tn.opts.seed === undefined
      ? []
      : Object.keys(pForm)
          .filter((k) => !(k in tn.props) && !k.startsWith("$") && (cForm === undefined || cForm[k] === undefined) && literalChild(pForm[k]))
          .map((k) => ({ name: k, src: `${here}.${k}` }));
  if ((hidden.length > 0 || kept.length > 0) && !ctx.reported.has(key)) {
    ctx.reported.add(key);
    const hides = hidden.length > 0 ? `${here} writes a base the parent hides at ${names(hidden.map((x) => x.name), 6)}` : undefined;
    const keeps = kept.length > 0 ? `keeps the parent's ${names(kept.map((x) => x.name), 6)}, a literal the new base does not move` : undefined;
    const problem = hides !== undefined && keeps !== undefined ? `${hides}, and ${keeps}` : (hides ?? `${here} writes a base and ${keeps}`);
    const darkOnly = hidden.length > 0 && hidden.every((x) => x.name === dark);
    // a brand's literal over a role whose palette has a seed (a ladder): the seed is what a brand changes (Q1354)
    const domain = here.slice(0, here.indexOf("."));
    const literal = typeof c === "string" || (Array.isArray(c) && c.length === 2 && c.every((x) => typeof x === "string"));
    const palette = ctx.route === "brand" && literal && pForm !== undefined && typeof pForm["palette"] === "string" ? pForm["palette"] : undefined;
    const pal = palette !== undefined ? get(ctx.root, [domain, palette]) : undefined;
    const seeded = isPlain(pal) && pal["ladder"] !== undefined && pal["ladder"] !== false;
    const fixes = [
      ...(hidden.some((x) => x.name !== dark) ? [`write the entry in the ${who} too, or move the steps the token reads`] : []),
      ...(darkOnly || (hidden.length > 0 && hidden.some((x) => x.name === dark)) ? [`write the pair [light, dark] in the ${who}`] : []),
      ...(kept.length > 0 ? [`write ${names(kept.map((x) => x.name), 6)} in the ${who} as well`] : []),
    ];
    const fix = seeded ? `a brand sets seeds: set brands.${ctx.name ?? "<name>"}.${domain}.${palette}: "<colour>" and the role follows; or ${fixes.join("; ")}` : fixes.join("; ");
    ctx.messages.push(msg("merge.hidden-base", here, problem, fix, [...hidden, ...kept].map((x) => ({ path: x.src }))));
  }
}

/** Whether a child writes a new seed for a token: a bare value, or the token form with a base or a seed of its own. */
/** The seed a value writes: a string, or a pair's first (default) side (a re-seeded pair keeps the parent's anchor as a plain seed does). */
const seedOf = (v: unknown): string | undefined => (typeof v === "string" ? v : Array.isArray(v) && typeof v[0] === "string" ? v[0] : undefined);
/** Whether a child gives the slot a seed: a value, or a reference to one. */
function writesSeed(c: unknown, seedKey: string): boolean {
  return !isPlain(c) || "ref" in c || c["base"] !== undefined || typeof c[seedKey] === "string";
}
/**
 * A palette re-seeded over its parent's keeps where the parent's seed sat: the merge writes the parent's first seed into the
 * seed's settings object under the slot's `seedKeep` key, once (a chain keeps the root's), unless the parent or the child sets it
 * already. It is data for the kind's generator; the merge reads no colour. `$replace` makes a new palette, so it keeps nothing.
 */
function keepSeed(n0: AnyNode, p: unknown, c: unknown, merged: unknown): unknown {
  const tn = tokenNode(n0);
  const sk = tn?.opts.seed;
  const kk = tn?.opts.seedKeep;
  if (sk === undefined || kk === undefined || !isPlain(p) || !isPlain(merged) || p[sk] === undefined || !writesSeed(c, sk)) return merged;
  const had = p[sk];
  const prev = typeof had === "string" ? had : seedOf(p["base"]);
  const set = (o: unknown): boolean => isPlain(o) && (o["anchor"] !== undefined || o[kk] !== undefined);
  if (prev === undefined || set(had) || set(merged[sk])) return merged;
  const now = merged[sk];
  const seedNow = typeof now === "string" ? now : seedOf(merged["base"]);
  if (seedNow === prev) return merged;
  const out: Dict = { ...merged };
  const more = tn?.opts.seedKeepWith?.(had, prev) ?? {};
  if (typeof now === "string") {
    out["base"] = now;
    out[sk] = { [kk]: prev, ...more };
  } else out[sk] = { ...(isPlain(now) ? now : {}), [kk]: prev, ...more };
  return out;
}

// ---- tokens: a bare value, a seed

/**
 * A bare value or a [light, dark] pair over a token written in token form sets its `base` and keeps the rest; a single value over a pair keeps its second value.
 * A slot with a seed key (a colour's `ladder`) keeps its form: a bare colour over `{ ladder: "#…" }` is the new seed there, so the
 * ladder's own settings stay.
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
  if ((typeof cs === "string" || (isPlain(cs) && "ref" in cs)) && c["base"] === undefined) {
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

const ADDED_REGISTRY: ReadonlySet<string> = new Set(["modes", "states", "containers"]);

/** A mode table without the `fluid` its entries took from the parent: a child that removes a scale's fluid removes what the parent's entries set on it, and keeps its own. */
function withoutFluid(modes: Dict, own: unknown): Dict {
  const at = (v: unknown, k: string): unknown => (isPlain(v) ? v[k] : undefined);
  const entry = (e: unknown, c: unknown): unknown => {
    if (!isPlain(e)) return e;
    const { fluid, modes: inner, ...rest } = e;
    return { ...rest, ...(fluid !== undefined && at(c, "fluid") !== undefined && { fluid }), ...(inner !== undefined && { modes: isPlain(inner) ? withoutFluid(inner, at(c, "modes")) : inner }) };
  };
  return Object.fromEntries(Object.entries(modes).map(([m, table]) => [m, isPlain(table) ? Object.fromEntries(Object.entries(table).map(([v, e]) => [v, entry(e, at(at(own, m), v))])) : table]));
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
    const sub = childOf(n, k);
    if (v === null && keepsNull(sub)) {
      out[k] = null;
      continue;
    }
    if (v === null) {
      if (p[k] !== undefined) {
        delete out[k];
        ctx.removed.push(here);
        nulls++;
      } else ctx.messages.push(nullMissing(here));
      continue;
    }
    if (p[k] === undefined) {
      if (here.length === 2) ctx.fresh.push(at(here));
      // a mode, a state or a container the parent lacks is an addition too (ADR 0002 lines 703-706); the grammar has no `$new` mark for them, so under `additions: "error"` the fix is the setting
      if (ctx.route === undefined && here.length === 2 && ADDED_REGISTRY.has(String(here[0])) && !k.startsWith("$")) ctx.added.push({ path: at(here), siblings: Object.keys(p), unmarkable: true });
      noteAdded(sub, v, here, Object.keys(p), ctx);
    }
    const merged = p[k] === undefined ? copyNew(sub, v, here, ctx) : sub === undefined ? clone(v) : mergeNode(sub, p[k], v, here, ctx);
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
  if (c["fluid"] === null && isFluid(n.props["fluid"]?.node) && isPlain(p["fluid"]) && isPlain(out["modes"])) out["modes"] = withoutFluid(out["modes"], c["modes"]);
  if (n.opts.seed !== undefined) reseedKey(n.opts.seed, p, c, out);
  if (nulls > 0 && Object.keys(out).length === 0) ctx.gone.add(out);
  return out;
}

/** A seed key written as a [light, dark] pair is the long form `{ base: pair, <seed>: true }` (the same model), so every rule below reads one form. */
const longForm = (n: AnyNode, v: unknown): unknown => {
  const k = tokenNode(n)?.opts.seed;
  return k !== undefined && isPlain(v) && Array.isArray(v[k]) && v["base"] === undefined ? { ...v, base: v[k], [k]: true } : v;
};
function mergeNode(n0: AnyNode, p0: unknown, c0: unknown, path: Seg[], ctx: Ctx): unknown {
  const p = longForm(n0, p0);
  let c = longForm(n0, c0);
  // `{ ladder: [l, d] }` over a parent whose ladder holds settings (`{ anchor: 600 }`) is a re-seed: the settings stay, as for the bare pair
  const k = tokenNode(n0)?.opts.seed;
  if (k !== undefined && c !== c0 && isPlain(c) && isPlain(p) && isPlain(p[k])) {
    const { [k]: _seed, ...rest } = c;
    c = rest;
  }
  const merged = mergeNodeIn(n0, p, c, path, ctx);
  return isPlain(c) && c["$replace"] === true ? merged : keepSeed(n0, p, c, pairOwnsDark(n0, c0, c, merged, ctx));
}
/**
 * A child that writes a token's [light, dark] pair (bare or as its `base`) writes its dark value too: the parent's dark cell under the theme mode
 * (`modes.<theme>.dark`) gives way. A plain cell goes; a cell in token form keeps its other settings (a ladder's pins) and loses its base.
 */
function pairOwnsDark(n0: AnyNode, c0: unknown, c: unknown, merged: unknown, ctx: Ctx): unknown {
  if (tokenNode(n0) === undefined || !isPlain(merged)) return merged;
  const wroteBase = isPlain(c0) ? c0["base"] : c0;
  if (!Array.isArray(wroteBase) || wroteBase.length !== 2) return merged;
  const childModes = isPlain(c) && isPlain(c["modes"]) ? c["modes"] : undefined;
  const childTheme = childModes && isPlain(childModes[ctx.themeMode]) ? childModes[ctx.themeMode] : undefined;
  if (childTheme && (childTheme as Dict)["dark"] !== undefined) return merged; // the child writes the dark cell itself
  const modes = merged["modes"];
  const theme = isPlain(modes) ? modes[ctx.themeMode] : undefined;
  if (!isPlain(theme) || theme["dark"] === undefined) return merged;
  const cell = theme["dark"];
  const nextTheme: Dict = { ...theme };
  if (isPlain(cell) && Object.keys(cell).some((k) => k !== "base")) {
    const { base: _b, ...rest } = cell;
    nextTheme["dark"] = rest;
  } else delete nextTheme["dark"];
  const nextModes: Dict = { ...(modes as Dict) };
  if (Object.keys(nextTheme).length > 0) nextModes[ctx.themeMode] = nextTheme;
  else delete nextModes[ctx.themeMode];
  const out: Dict = { ...merged };
  if (Object.keys(nextModes).length > 0) out["modes"] = nextModes;
  else delete out["modes"];
  return out;
}
function mergeNodeIn(n0: AnyNode, p: unknown, c: unknown, path: Seg[], ctx: Ctx): unknown {
  if (c === undefined) return p;
  if (p === undefined) return copyNew(n0, c, path, ctx);
  // a node marked `$replace: true` replaces the parent's whole (Q464): what the parent had and it drops is read like any removal (`checkRemoved`)
  if (isPlain(c) && c["$replace"] === true) {
    noteAddedIn(n0, c, p, path, ctx);
    return copyNew(n0, c, path, ctx, true);
  }
  checkBase(n0, p, c, path, ctx);
  if (isAtomic(n0)) return clone(c);
  const n = unwrap(n0);
  switch (n.tag) {
    case "choice": {
      const bc = branchOf(n, c);
      const bp = branchOf(n, p);
      if (bc === undefined || bp === undefined) return copyNew(n0, c, path, ctx);
      // a bare value over a parent's object (or the object over a bare value) merges in the full form: a scale's `1.25` is its `ratio` (Q356)
      if (bc !== bp) {
        const pt = thru(bp);
        const ct = thru(bc);
        const into = (o: AnyNode): string | undefined => (o.tag === "obj" ? o.opts.shorthand : undefined);
        const scalar = (v: unknown): boolean => !isPlain(v) && !Array.isArray(v);
        const ps = into(pt);
        const cs = into(ct);
        const refused = pt.tag === "obj" && isPlain(p) && scalar(c) ? pt.opts.refuseShorthand?.(p) : undefined;
        if (refused !== undefined) {
          // a bare value over an object with no key for it (a ratio over a factor map): the parent's value stays, and the merge says why
          ctx.messages.push(msg((refused.code ?? "merge.ratio-over-factors") as Code, at(path), refused.problem, refused.fix));
          return clone(p);
        }
        // an object of one form over a parent's object of another (`{ at }` over a scale's factor map): the parent in the child's form, when the child changes only what both forms share
        const lifted = ct.tag === "obj" && isPlain(p) && isPlain(c) ? ct.opts.liftFrom?.(p as Record<string, unknown>, c as Record<string, unknown>) : undefined;
        if (lifted !== undefined) return mergeObj(ct as ObjNode, lifted, c as Dict, path, ctx);
        if (ps !== undefined && isPlain(p) && scalar(c)) return mergeObj(pt as ObjNode, p, { [ps]: c }, path, ctx);
        if (cs !== undefined && isPlain(c) && scalar(p)) return mergeObj(ct as ObjNode, { [cs]: p }, c, path, ctx);
      }
      const ac = isAtomic(bc);
      const ap = isAtomic(bp);
      if (ac && ap) return clone(c);
      if (bc === bp) return mergeNode(bc, p, c, path, ctx);
      // two object forms of one node (a global element with axes, and one without): what the child writes is a change to the parent's form, kept whole
      if (!ac && !ap && isPlain(p) && isPlain(c)) {
        const pt = unwrap(bp);
        const ct = unwrap(bc);
        if (pt.tag === "obj" && ct.tag === "obj" && Object.keys(c).every((k) => k in pt.props)) return mergeObj(pt, p, c, path, ctx);
      }
      if (ac) {
        // a shorthand over a structured parent: the token form takes it as its base, a pair keeps its second value
        const pu = unwrap(bp);
        if (pu.tag === "obj" && hasBase(pu) && isPlain(p)) return reseed(pu, p, c);
        if (isPair(pu) && Array.isArray(p) && !Array.isArray(c)) return [clone(c), clone(p[1])];
        return clone(c);
      }
      if (ap && hasBase(unwrap(bc)) && isPlain(c) && !Array.isArray(p)) return mergeNode(bc, { base: clone(p) }, c, path, ctx);
      // a [light, dark] pair over a token form re-seeds it as a bare value does: the token's settings (its ladder, its harmony) stay and the pair is its base
      if (Array.isArray(c) && isPair(unwrap(bc)) && isPlain(p)) {
        const pu = unwrap(bp);
        if (pu.tag === "obj" && hasBase(pu)) return reseed(pu, p, c);
      }
      return copyNew(n0, c, path, ctx);
    }
    case "obj":
      return isPlain(p) && isPlain(c) ? mergeObj(n, p, c, path, ctx) : copyNew(n0, c, path, ctx);
    case "arr":
      if (n.opts.union && Array.isArray(p) && Array.isArray(c)) return [...new Set([...p, ...c])];
      return n.opts.partialItems && Array.isArray(p) && Array.isArray(c) ? mergeList(n, p, c, path, ctx) : copyNew(n0, c, path, ctx);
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
function dropReaders(root: Dict, reads: readonly Reference[], messages: Message[], what: (r: Reference) => string = (r) => `the state ${JSON.stringify(r.target)}`, noun = "state"): void {
  const drops = new Map<string, Seg[]>();
  for (const r of reads) {
    const iIf = r.path.lastIndexOf("if");
    const target = r.key || iIf < 0 ? r.path : r.path.slice(0, iIf);
    if (!drops.has(at(target)))
      messages.push(
        msg(
          "merge.removed-condition",
          at(target),
          `${r.key ? "this state block" : "this entry"} read ${what(r)}, which the child removes, so it is dropped`,
          `keep the ${noun} in the child, or write the ${r.key ? "block" : "entry"} again for another ${noun}`,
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
  const listed = (r: Reference): boolean => r.kind === "mixin" && r.path[0] === "utilities";
  for (const r of dangling.filter((x) => x.kind !== "state" && !listed(x))) {
    const removed = removedOf(r, fp, fm);
    const key = `${removed.what}|${removed.name}`;
    const g = groups.get(key) ?? { removed, readers: [] };
    g.readers.push(r);
    groups.set(key, g);
  }
  const sets = modeSetsOf(isPlain(merged["modes"]) ? merged["modes"] : undefined);
  for (const { removed, readers } of groups.values()) {
    const who = names(readers.map((r) => `${at(r.path)} (${label(r)})`));
    // the child wrote a pair as children (`{ light, dark }`): the pair is the fix (Q1353)
    const g = get(merged, removed.path.split("."));
    const pair = isPlain(g) && removed.what === "the token" ? modePairOf(Object.keys(g), sets) : undefined;
    const t = pair && modePairText(removed.path, pair);
    messages.push(
      msg(
        "merge.removed-read",
        removed.path,
        t ? `${removed.name} is now a group, not one token (its children ${t.children}), but ${who} still reads it` : `${removed.what} ${removed.name} is removed, but ${who} still reads it, so it would have nothing to print`,
        t ? t.fix : `keep ${removed.name}, or change or remove the ${readers.length === 1 ? "reader" : "readers"} in the child`,
        readers.map((r) => ({ path: at(r.path) })),
      ),
    );
  }
  const states = dangling.filter((x) => x.kind === "state");
  if (states.length > 0) dropReaders(merged, states, messages);
  // a list of mixin classes only adds, so a child can take none out of it: a mixin it removes goes from the list too
  dropReaders(merged, dangling.filter(listed), messages, (r) => `the mixin ${r.target}`, "mixin");
  const u = merged["utilities"];
  if (isPlain(u) && Object.keys(u).length === 0) delete merged["utilities"];
  const axes = axisReaders(parent, merged);
  if (axes.length > 0) dropReaders(merged, axes, messages, (r) => (r.part === undefined ? `the axis ${r.target}` : `the axis value ${r.target}: ${r.part}`), "axis value");
}

/** A component axis's values: a value map's keys, a long form's `values`, or `true` for an on/off axis. */
function axisValues(axis: unknown): string[] {
  if (axis === true || axis === null) return ["true"];
  if (Array.isArray(axis)) return axis.map(String);
  if (!isPlain(axis)) return [];
  if (Array.isArray(axis["values"])) return axis["values"].map(String);
  return Object.keys(axis).filter((k) => !k.startsWith("$"));
}

/**
 * What a removed axis value leaves dangling: an axis value is a condition name, so like a removed state
 * the entries of that component whose condition reads it are dropped with a note. `axes.size.sm: null` drops the entries on `size: "sm"`;
 * `axes.block: null` drops every entry on the axis `block`. A `has` or `within` read names the same component's axis (on another
 * instance or part of it), so it is a reader too and its entry goes.
 */
function axisReaders(parent: Dict, merged: Dict): Reference[] {
  const out: Reference[] = [];
  const pc = parent["components"];
  const mc = merged["components"];
  if (!isPlain(pc) || !isPlain(mc)) return out;
  for (const [name, comp] of Object.entries(mc)) {
    const before = pc[name];
    if (!isPlain(comp) || !isPlain(before) || !isPlain(before["axes"])) continue;
    const now = isPlain(comp["axes"]) ? comp["axes"] : {};
    const gone = new Map<string, Set<string> | "all">();
    for (const [axis, def] of Object.entries(before["axes"])) {
      if (!(axis in now)) {
        gone.set(axis, "all");
        continue;
      }
      const kept = new Set(axisValues(now[axis]));
      const lost = axisValues(def).filter((v) => !kept.has(v));
      if (lost.length > 0) gone.set(axis, new Set(lost));
    }
    if (gone.size === 0) continue;
    const walk = (v: unknown, path: Seg[], underIf: boolean): void => {
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i], underIf));
      else if (isPlain(v))
        for (const [k, x] of Object.entries(v)) {
          if (underIf && k === "axis" && isPlain(x)) {
            for (const [axis, value] of Object.entries(x)) {
              const g = gone.get(axis);
              if (g === "all" || (g !== undefined && g.has(String(value))))
                out.push({ kind: "state", target: axis, ...(g !== "all" && { part: String(value) }), path: [...path, k, axis] });
            }
          } else walk(x, [...path, k], underIf || k === "if");
        }
    };
    walk(comp, ["components", name], false);
  }
  return out;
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
  return mergeWith(parent, child, options, options.route);
}

/** The theme mode's name: the one with a `scheme`, else `theme`. */
function themeModeOf(t: Dict): string {
  if (isPlain(t["modes"])) for (const [k, e] of Object.entries(t["modes"])) if (isPlain(e) && e["scheme"] !== undefined) return k;
  return "theme";
}
const CONTAINER_WHO: Record<Exclude<Walk, undefined>, string> = {
  brand: "a brand",
  island: "an island",
  mode: "a brand-mode child",
};
/** A container size as a length: `"440px"` is `440`; any other form is compared as written. */
function lengthOf(v: unknown): unknown {
  if (typeof v === "string") {
    const m = /^(\d+(?:\.\d+)?)px$/.exec(v.trim());
    if (m) return Number(m[1]);
  }
  return v;
}
/**
 * A scoped child, a brand or an island may not add, remove or change a container or a size: a `@container` threshold can't read a variable,
 * and the parent's rule would still apply between the two widths. A white-label child may: the readers of what it removes
 * are the removal rule's.
 */
function containerSizes(parent: Dict, child: Dict, route: Exclude<Walk, undefined>, ctx: Ctx): void {
  const leaves = (v: unknown, path: Seg[], out: { path: Seg[]; value: unknown }[]): void => {
    if (isPlain(v) && Object.keys(v).length > 0) for (const [k, x] of Object.entries(v)) leaves(x, [...path, k], out);
    else out.push({ path, value: v });
  };
  const found: { path: Seg[]; value: unknown }[] = [];
  leaves(child["containers"], ["containers"], found);
  for (const { path, value } of found) {
    const was = get(parent, path);
    if (value === undefined || same(lengthOf(was), lengthOf(value))) continue;
    const verb = value === null ? "remove" : was === undefined ? "add" : "change";
    ctx.messages.push(
      msg(
        "merge.container-size",
        at(path),
        `${CONTAINER_WHO[route]} can't ${verb} container sizes: a @container threshold can't read a variable, and the parent's rule would still apply between the two widths`,
        "move the change to a white-label child (an unscoped extends with its own sheet)",
      ),
    );
  }
}
/** The maps of page-wide entries the grammar marks (`pageWide()`), by path: found through the objects of the grammar. */
function pageWideNodes(n: AnyNode, path: Seg[], found: { node: AnyNode; path: Seg[] }[], depth = 0): void {
  const x = unwrap(n);
  if (x.pageWide !== undefined) found.push({ node: x, path });
  if (x.tag === "obj" && depth < 4) for (const [k, p] of Object.entries(x.props)) pageWideNodes(p.node, [...path, k], found, depth + 1);
}
/**
 * An island or a `route: "mode"` child shares the page with its parent, and `@font-face` and the like are page-wide: it may add an entry but
 * not replace one it inherits. Checked on the merged theme, so a whole-map `null` or `$replace` is read like any other
 * write. A removal changes nothing on the page (the parent still prints it): its own text. A white-label child may replace.
 */
function pageWideEntries(root: AnyNode, parent: Dict, merged: Dict, ctx: Ctx): void {
  const found: { node: AnyNode; path: Seg[] }[] = [];
  pageWideNodes(root, [], found);
  const mapAt = (t: Dict, path: Seg[]): Dict => {
    const v = path.reduce<unknown>((o, k) => (isPlain(o) ? o[k as string] : undefined), t);
    return isPlain(v) ? v : {};
  };
  for (const { node, path } of found) {
    const w = node.pageWide!;
    const was = mapAt(parent, path);
    const now = mapAt(merged, path);
    for (const [k, v] of Object.entries(was)) {
      if (k.startsWith("$")) continue;
      const gone = !(k in now);
      if (!gone && (w.same ?? same)(v, now[k])) continue;
      const verb = gone ? "removes" : "replaces";
      ctx.messages.push(msg(w.code, at([...path, k]), w.problem(verb, k), w.fix(verb, k)));
    }
  }
}
/** The additions of an unscoped child: one summary note, a note per path with a near name; under `additions: "error"` an error per path. */
function reportAdditions(ctx: Ctx): void {
  const norm = (x: string): string => x.toLowerCase().replace(/[-_]/g, "");
  const nearTo = (a: { path: string; siblings: string[] }): string | undefined => {
    const last = a.path.slice(a.path.lastIndexOf(".") + 1);
    const found = a.siblings.find((s) => norm(s) === norm(last)) ?? near(last, a.siblings)[0];
    return found === undefined ? undefined : `${a.path.slice(0, a.path.length - last.length)}${found}`;
  };
  const fix = (x: string | undefined, unmarkable = false): string => (unmarkable ? 'a mode, a state or a container has no $new mark: write it in the parent, or set additions: "note" on this theme\'s entry' : x !== undefined ? `fix the name (did you mean ${x}?), or mark it $new: true` : "mark it $new: true if it is meant, or check the name");
  const error = ctx.additions === "error";
  for (const a of ctx.added) {
    const like = nearTo(a);
    if (!error && like === undefined) continue;
    const m = msg("merge.addition", a.path, like === undefined ? `adds ${a.path}, which the parent does not have` : `adds ${a.path}; the parent has ${like}`, fix(like, a.unmarkable === true));
    ctx.messages.push(error ? { ...m, level: "error" } : m);
  }
  if (!error && ctx.added.length > 0) {
    const shown = ctx.added.slice(0, 3).map((a) => a.path);
    ctx.messages.push(msg("merge.additions", "", `adds ${ctx.added.length} path${ctx.added.length === 1 ? "" : "s"} over its parent (${shown.join(", ")}${ctx.added.length > 3 ? ", …" : ""})`, undefined, ctx.added.map((a) => ({ path: a.path }))));
  }
}

/** The value at a path of plain objects. */
const dig = (v: unknown, ...keys: string[]): unknown => keys.reduce<unknown>((x, k) => (isPlain(x) ? x[k] : undefined), v);
/**
 * A scale's growth in the brands of a merged child theme. A child that stops the growth its parent's scale has stops it in the parent's brands too, as in its mode entries: a `fluid`
 * the child writes in its own brand stays. And a brand's `null` over a parent's brand that grew has done its work where the theme itself does not grow.
 */
function brandsFluid(root: AnyNode, P: Dict, C: Dict, merged: Dict): void {
  for (const [b, brand] of Object.entries(isPlain(merged["brands"]) ? merged["brands"] : {}))
    for (const [d, domain] of Object.entries(isPlain(brand) ? brand : {}))
      for (const [s, e] of Object.entries(isPlain(domain) ? domain : {})) {
        const was = dig(P, "brands", b, d, s);
        const slot = dig(merged, d, s);
        if (!isPlain(e) || !isPlain(was) || !isPlain(slot) || !isFluid(childOf(valueNode(childOf(valueNode(childOf(root, d), merged[d]), s), slot), "fluid"))) continue;
        const own = dig(C, "brands", b, d, s);
        if (dig(C, d, s, "fluid") === null && isPlain(dig(P, d, s, "fluid"))) {
          if (dig(own, "fluid") === undefined) delete e["fluid"];
          if (isPlain(e["modes"])) e["modes"] = withoutFluid(e["modes"], dig(own, "modes"));
        }
        if (e["fluid"] === null && isPlain(was["fluid"]) && slot["fluid"] === undefined) delete e["fluid"];
      }
}

function mergeWith(parent: object, child: object, options: MergeOptions, route: Walk): MergeResult {
  const P = parent as Dict;
  const C = child as Dict;
  const ctx: Ctx = {
    route,
    name: options.name,
    root: P,
    additions: options.additions ?? "note",
    added: [],
    reported: new Set(),
    themeMode: themeModeOf(P),
    messages: [],
    markers: [],
    layer: options.layer,
    removed: [],
    gone: new WeakSet(),
    emptied: {},
    fresh: [],
  };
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
  const own = strip(C);
  // a brand merges over the theme without the brands (it is one of them); the brands a scoped child would inherit are not its own (below)
  if (route === "brand") delete base["brands"];
  if (base["breakpoints"] === true && isPlain(C["breakpoints"])) base["breakpoints"] = { ...STANDARD_BREAKPOINTS };
  // and `utilities: true` the starter set: a child's object adds to it, changes a family of it or removes one
  if (base["utilities"] === true && isPlain(C["utilities"])) base["utilities"] = STARTER_SET;
  // a family's `include` as a list is its tokens: over the parent's `{ properties }`, those stay
  const lists = [base, own].map((t) => (isPlain(t["utilities"]) ? (t["utilities"] = { ...t["utilities"] }) : {}) as Record<string, { include?: unknown } | undefined>);
  for (const f of Object.keys(lists[1]!)) {
    const list = lists.map((t) => Array.isArray(t[f]?.include));
    if (list[0] !== list[1] && lists.every((t) => t[f]?.include)) for (const t of lists) if (Array.isArray(t[f]!.include)) t[f] = { ...t[f], include: { tokens: t[f]!.include } };
  }
  const root = unwrap(options.grammar);
  const body = root.tag === "obj" ? mergeObj(root, base, own, [], ctx) : clone(own);
  const external = C["external"] ?? P["external"];
  const merged = clone<Dict>({ format: P["format"] ?? C["format"] ?? 2, ...(external !== undefined && { external }), ...body });
  if (route === undefined) brandsFluid(root, P, C, merged);
  if (route !== undefined && route !== "brand") {
    // a scoped child holds no brand: only an unscoped child adds or removes one (Q461), and the page's brands do not reach an island (Q457)
    if (C["brands"] !== undefined)
      ctx.messages.push(msg("merge.scoped-brands", "brands", `${route === "island" ? "an island" : "a brand-mode child"} can't write brands: only an unscoped child adds or removes a brand`, "move the brands to the unscoped theme, or remove route to make this child unscoped"));
    delete merged["brands"];
    // the states are the page's vocabulary (ADR 0004 decision 5, Q444): a scoped child may not touch them, and the merged theme keeps its parent's
    if (C["states"] !== undefined) {
      ctx.messages.push(msg("merge.scoped-structure", "states", `${route === "island" ? "the island" : "the brand-mode child"}${options.name !== undefined ? ` ${options.name}` : ""} can't write states: a state name means one selector set in every component of the page`, "move the states to the unscoped theme, or remove route to make this child unscoped; even a restatement of the parent's states is refused"));
      if (P["states"] === undefined) delete merged["states"];
      else merged["states"] = clone(P["states"]);
    }
  }
  // the widths and the unit of the page are its own (ADR 0003 decision 7: a brand refuses them; ADR 0002 decision 12): a media query can't read a variable, so a scoped child may not change them
  if (route === "island" || route === "mode")
    for (const key of ["breakpoints", "rootSize", "queryUnit"]) {
      if (C[key] === undefined) continue;
      ctx.messages.push(msg("merge.scoped-structure", key, `${route === "island" ? "the island" : "the brand-mode child"}${options.name !== undefined ? ` ${options.name}` : ""} can't write ${key}: a media query or a length unit can't read a variable, so the page's widths and unit are the parent's`, "move the change to the parent theme, or remove route to make this child an unscoped child (white-label) with a sheet of its own"));
      if (P[key] === undefined) delete merged[key];
      else merged[key] = clone(P[key]);
    }
  checkRemoved(P, merged, options.grammar, ctx.messages);
  if (route === "island" || route === "mode") pageWideEntries(root, P, merged, ctx);
  if (route !== undefined && isPlain(C["containers"])) containerSizes(P, C, route, ctx);
  if (route === undefined) reportAdditions(ctx);
  const scope: Scope | undefined = route === "island" || route === "mode" ? { route, brand: options.name, resetsBrand: route === "island" } : undefined;
  return { theme: merged, messages: ctx.messages, markers: ctx.markers, emptied: ctx.emptied, fresh: ctx.fresh, ...(scope && { scope }) };
}

// ---- brands (ADR 0003 decision 7; ADR 0002 decision 11)

export interface BrandMerge {
  name: string;
  /** `island` when the entry says `route: "island"` or the `brands` option does; else `mode`. */
  route: "mode" | "island";
  /** The brand's full theme: the theme with the brand's values merged over it, no `brands`. */
  theme: Dict;
  /** The token names the brand wrote that the theme lacks (see `MergeResult.fresh`). */
  fresh: string[];
}
export interface BrandsOptions {
  grammar: AnyNode;
  brands?: "mode" | "island";
}
/** A brand's message is named by the brand; its `sources` stay paths of the theme (the parent's entries it reads or hides). */
const under = (prefix: string) => (m: Message): Message => ({ ...m, path: m.path === "" ? prefix : `${prefix}.${m.path}` });
/**
 * Every `brands` entry merged over its theme into that brand's full form, by the rules of a child: a value merges by path, a scale
 * into its full form, a mode entry cell by cell; a base the theme holds more under warns (`merge.hidden-base`), a seed nearest another
 * label than the palette's anchor warns, and a container size is an error (a brand may not change one). The messages are named
 * `brands.<name>.…`. An unscoped child inherits its parent's `brands` and they are merged here over the child's own values.
 */
export function mergeBrands(theme: object, options: BrandsOptions): { brands: BrandMerge[]; messages: Message[] } {
  const T = theme as Dict;
  const brands: BrandMerge[] = [];
  const messages: Message[] = [];
  if (!isPlain(T["brands"])) return { brands, messages };
  for (const [name, entry] of Object.entries(T["brands"])) {
    if (!isPlain(entry)) continue;
    const { route, ...values } = entry;
    const r = mergeWith(T, values, { grammar: options.grammar, layer: `brands.${name}`, name }, "brand");
    messages.push(...r.messages.map(under(`brands.${name}`)));
    brands.push({ name, route: route === "island" ? "island" : (options.brands ?? "mode"), theme: r.theme, fresh: r.fresh });
  }
  return { brands, messages };
}

/**
 * The shape check of a merged theme with the full grammar: the `refine` rules `partial()` drops run here. With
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
  /**
   * Reads a parent. Injected, so core never touches the disk or a module system; may be async; may return a module (`{ default }`). It may return the theme as it is, or
   * `{ theme, format?, locate? }` (a `LoadedLayer`) to say which grammar the file is written in and where its paths are (`parseJson(text).locate`).
   */
  load: (target: ExtendsTarget) => unknown | Promise<unknown>;
  /** The file the theme was read from: a relative `extends` path is resolved against its folder, so it is required for one. */
  file?: string;
  /** The grammar of a JSON layer: given, a chain with a JSON layer is merged, checked and built with it (`grammar` is the TS one). A JSON theme and a TS theme build to one model. */
  jsonGrammar?: AnyNode;
  /** The own theme is written as JSON (the JSON grammar, `"{path}"` aliases). */
  json?: boolean;
  /** Where the own theme's paths are, when it was read from JSON. */
  locate?: Locator;
}
/** What a loader may return for a parent: the theme, with the format it is written in and where its paths are. A raw theme has no key `theme`, so this is told by its `theme` key. */
export interface LoadedLayer {
  theme: object;
  format?: "json" | "ts";
  locate?: Locator;
}
/** One layer of the chain, root first. */
export interface Layer {
  label: string;
  /** `file`: a path; `package`: a name the caller resolves; `inline`: an object written in the `extends` key, or the theme itself with no file. */
  kind: "file" | "package" | "inline";
  format: "json" | "ts";
  locate?: Locator;
  /** What this layer wrote (the raw theme as its file holds it, with its `extends` key). */
  theme: Dict;
}
export interface ResolveResult extends MergeResult {
  /** The layers' labels, root first: a file path, a package name, or `(imported theme)`; the last is the theme itself. */
  chain: string[];
  /** The same layers with what the build needs to place a message: kind, format, positions, what each wrote. Empty on a failed resolve. */
  layers: Layer[];
  /** The grammar the chain is merged with: the JSON one when any layer is JSON, else `grammar`. */
  grammar: AnyNode;
  /** The theme after each layer, root first: the last is `theme`. */
  stages: Dict[];
}
export interface BuiltResult extends ResolveResult {
  /** The theme's brands merged over its full form, inherited ones included (none for a scoped child). */
  brands: BrandMerge[];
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
/** The folder of a file path; `.` for a bare file name (a relative `extends` of `child.json` is read from the same folder, never from the root). */
const dirname = (p: string): string => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) || "/" : ".");
const FILE_SPEC = /^(\.{1,2}\/|\/)/;

/**
 * Walk `extends` to the root and merge root first, one layer at a time. Unchecked (see `buildMerged`). A cycle, an unreadable parent or a
 * relative path with no `file` is an error and stops the walk.
 */
export async function resolveExtends(theme: object, options: ResolveOptions): Promise<ResolveResult> {
  const layers: Layer[] = [];
  const seen = new Set<object>();
  const keys = new Set<string>();
  const fail = (code: "merge.extends-cycle" | "merge.extends-unresolved", problem: string, fix: string): ResolveResult => ({
    theme: {},
    messages: [msg(code, "extends", problem, fix)],
    markers: [],
    emptied: {}, fresh: [],
    stages: [],
    chain: layers.map((l) => l.label).reverse(),
    layers: [],
    grammar: options.grammar,
  });
  let cur: Dict = theme as Dict;
  let file = options.file === undefined ? undefined : normalizePath(options.file);
  let label = file ?? "(this theme)";
  let kind: Layer["kind"] = file !== undefined ? "file" : "inline";
  let format: Layer["format"] = options.json === true ? "json" : "ts";
  let locate: Locator | undefined = options.locate;
  if (file !== undefined) keys.add(`file:${file}`);
  for (;;) {
    if (seen.has(cur)) return fail("merge.extends-cycle", `extends loops: ${[...layers.map((l) => l.label), label].join(" -> ")}`, "a theme cannot extend itself, directly or through a chain: remove one extends");
    seen.add(cur);
    layers.push({ theme: cur, label, kind, format, ...(locate && { locate }) });
    const ext = cur["extends"];
    if (ext === undefined) break;
    if (isPlain(ext)) {
      // an object written in `extends` is read as the layer that holds it is
      cur = ext;
      label = "(imported theme)";
      kind = "inline";
      locate = undefined;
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
      return fail("merge.extends-unresolved", `extends ${JSON.stringify(ext)} could not be read: ${e instanceof Error ? e.message : String(e)}`, /unsupported for files under node_modules/i.test(e instanceof Error ? e.message : String(e)) ? "Node does not run a .ts file from node_modules: have the theme package ship a built .js or .json entry, and name that file in extends; see the Monorepo, deploy and Docker guide, section Deploy" : "check the path or the package name");
    }
    // a module: its default export is the theme (a raw theme has no key named default)
    if (isPlain(loaded) && "default" in loaded) loaded = loaded["default"];
    // `{ theme, format?, locate? }`: the loader says what the file is written in and where its paths are (a raw theme has no key `theme`)
    let told: Partial<LoadedLayer> = {};
    if (isPlain(loaded) && isPlain(loaded["theme"]) && Object.keys(loaded).every((k) => k === "theme" || k === "format" || k === "locate")) {
      told = loaded as unknown as LoadedLayer;
      loaded = told.theme;
    }
    if (!isPlain(loaded)) return fail("merge.extends-unresolved", `extends ${JSON.stringify(ext)} is not a raw theme`, "name a file or a package whose export is a raw theme object");
    cur = loaded;
    // with no word from the loader a file ending in .json is JSON and anything else is TS
    format = told.format ?? (target.kind === "file" && target.path.endsWith(".json") ? "json" : "ts");
    kind = target.kind;
    locate = told.locate;
    if (target.kind === "file") file = target.path;
    label = name;
  }
  const ordered = layers.reverse();
  // a chain with a JSON layer is read with the JSON grammar: it takes `"{path}"` aliases, and a TS layer's `ref()` objects are the same data in it (ADR 0001 decision 11)
  const grammar = options.jsonGrammar !== undefined && ordered.some((l) => l.format === "json") ? options.jsonGrammar : options.grammar;
  let acc: Dict = ordered[0]!.theme;
  const messages: Message[] = [];
  // a parent that is the author's own file is the author's text as much as the entry: a key the merge writes is refused there too (the entry's own check is the build's shape stage); a package or an inline parent is not
  for (const layer of ordered.slice(0, -1)) {
    if (layer.kind !== "file") continue;
    for (const m of checkShape(grammar, layer.theme, { authored: true })) if (m.fix === INTERNAL_FIX) messages.push({ ...m, theme: layer.label });
  }
  const markers: Marker[] = [];
  const emptied: Record<string, string[]> = {};
  const fresh: string[] = [];
  const stages: Dict[] = [acc];
  let scope: Scope | undefined;
  const rest = ordered.slice(1);
  for (const [i, layer] of rest.entries()) {
    // the route, the name and the `additions` setting are the theme's own (its config entry): its parents are other themes
    const own = i === rest.length - 1;
    const r = mergeTheme(acc, layer.theme, {
      grammar,
      layer: layer.label,
      ...(own && { ...(options.route && { route: options.route }), ...(options.name && { name: options.name }), ...(options.additions && { additions: options.additions }) }),
    });
    if (!own) r.messages = r.messages.filter((m) => m.code !== "merge.additions" && m.code !== "merge.addition");
    scope = r.scope;
    acc = r.theme;
    stages.push(acc);
    messages.push(...r.messages.map((m) => ({ ...m, theme: layer.label })));
    markers.push(...r.markers);
    Object.assign(emptied, r.emptied);
    fresh.push(...r.fresh);
  }
  if (ordered.length === 1) {
    const { extends: _e, ...rest } = acc;
    acc = { format: 2, ...rest };
    stages[0] = acc;
  }
  return { theme: acc, messages, markers, emptied, fresh, ...(scope && { scope }), stages, chain: ordered.map((l) => l.label), layers: ordered, grammar };
}

/**
 * The checked entry point: resolve the `extends` chain, merge it, and shape-check the merged theme with the full grammar. A shape
 * error names the layer and says it was found after the merge; a map the child's `null`s emptied (whose absence means the implied set)
 * gets the paths of those nulls as `sources`. (A public wrapper that binds `grammar` comes with the build entry point.)
 */
export async function buildMerged(theme: object, options: ResolveOptions): Promise<BuiltResult> {
  const r0 = await resolveExtends(theme, options);
  const r: BuiltResult = { ...r0, brands: [] };
  if (r.messages.some((m) => m.code === "merge.extends-cycle" || m.code === "merge.extends-unresolved")) return r;
  const n = r.chain.length;
  const found = [...checkMerged(r.theme, r.grammar, n > 1 ? { child: r.chain[n - 1]!, parent: r.chain[n - 2]! } : undefined).map((m) =>
    m.code === "shape.empty" && r.emptied[m.path] !== undefined ? { ...m, problem: `${m.problem}: the child's nulls removed every entry`, sources: r.emptied[m.path]!.map((path) => ({ path })) } : m,
  )];
  // the brands of an unscoped theme (its own and its parents', Q461) merged over its full form; a scoped child has none
  const b = r.scope === undefined && !found.some((m) => m.level === "error") ? mergeBrands(r.theme, { grammar: r.grammar, ...(options.brands && { brands: options.brands }) }) : undefined;
  // a brand's message belongs to the layer that wrote what it is about: the first layer from which it holds through to the theme's own, named by `theme`
  const key = (m: Message): string => `${m.code}|${m.path}|${m.problem}`;
  const held = r.stages.slice(0, -1).map((st) => new Set(mergeBrands(st, { grammar: r.grammar }).messages.map(key)));
  const origin = (m: Message): string => {
    let i = held.length;
    while (i > 0 && held[i - 1]!.has(key(m))) i--;
    return r.chain[i] ?? r.chain[r.chain.length - 1]!;
  };
  const brandMessages = (b?.messages ?? []).map((m) => ({ ...m, theme: origin(m) }));
  return { ...r, messages: [...r.messages, ...found, ...brandMessages], brands: b?.brands ?? [] };
}
