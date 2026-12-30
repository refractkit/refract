// Utilities as rules (ADR 0007 decisions 1, 4, 6; ADR 0002 decision 13; ADR 0004 decision 7; M2.5.T1.S3): each class a family prints, plain and under each prefix it lists, becomes one
// `Rule` owned by `{ kind: "utility" }`, its condition in the fields a part's rule of that condition gets, placed and ranked by the comparator parts use. A mode
// prefix is the plain `mode` condition (a printer reads `bind` from the context), a `group-` prefix a `within` of the reserved part `group` (M2.5.T1.S4). A class with several prefixes (`md:hover:p-lg`) is no product of
// the lists: `stackReader` reads one from its name, which `keep` or a scanned file gives (M2.5.T4.S1).
import type { CatalogueData } from "../catalogue-data.js";
import { kebab } from "../names/kebab.js";
import { STARTER_SETTINGS, utilityClass } from "../names/utility.js";
import type { UtilityNameEntry } from "../names/utility.js";
import { conditionPrefix, prefixNamespace } from "../names/prefixes.js";
import type { UtilityConditions } from "../names/prefixes.js";
import { boundPx } from "./bound-px.js";
import { canonicalize, conditionKey, ENV_NAMES } from "./condition.js";
import { descendants, isLeaf } from "./longhands.js";
import { containerEdges, keyTuple, orderContextOf, refine } from "./order.js";
import type { OrderContext } from "./order.js";
import { placeOf } from "./places.js";
import { cssExpr } from "./tokens.js";
import { BANDS, GROUP_PART } from "./types.js";
import type { Condition, Context, Declaration, Expr, Rule, Token } from "./types.js";
import type { Catalogue } from "../catalogue.js";
import type { Unranked } from "./mixin-classes.js";
import { readProblems } from "./validate-refs.js";

type Dict = Record<string, unknown>;
const css = (text: string): Expr => ({ kind: "literal", value: { kind: "css", text } });
const attr = (v: string): [string, string | true] => {
  const i = v.indexOf("=");
  return i < 0 ? [v, true] : [v.slice(0, i), v.slice(i + 1)];
};

/** One prefix a family lists: the condition, the prefix's input, where it is written. */
export interface Prefix {
  readonly condition: Condition;
  readonly pre: UtilityConditions;
  readonly source: string;
}

/** The prefixes of one family, plain first. */
export function prefixesOf(f: Dict, context: Context, at: string): Prefix[] {
  const list: Prefix[] = [{ condition: {}, pre: {}, source: at }];
  // `utilities: true` has no family path: its rules point at `utilities`
  const src = (s: string): string => (at === "utilities" ? at : at + s);
  // an entry listed twice (or in two spellings of one condition) makes its classes once
  const add = (condition: Condition, pre: UtilityConditions, source: string): void => {
    const c = canonicalize(condition);
    if (!list.some((p) => conditionKey(p.condition) === conditionKey(c))) list.push({ condition: c, pre, source: src(source) });
  };
  ((f["states"] as string[] | undefined) ?? []).forEach((v, i) => {
    const source = `.states[${i}]`;
    const group = v.startsWith("group-");
    const s = group ? v.slice(6) : v;
    let c: Condition = { state: { all: [s] } };
    let pre: UtilityConditions = { state: [s] };
    if (/^(data|aria)-/.test(s)) {
      const kind = s.slice(0, 4) as "data" | "aria";
      const [k, x] = attr(s.slice(5));
      c = { [kind]: { [k]: x === true ? (kind === "data" ? "" : "true") : x } };
      pre = { [kind]: { [k]: x } };
    }
    if (group) add({ within: { part: GROUP_PART, ...c } }, { group: pre }, source);
    else add(c, pre, source);
  });
  ((f["modes"] as string[] | undefined) ?? []).forEach((v, i) => {
    // `name=value`, or the value alone (an on/off mode: its name); a name no mode has is the reference pass's error
    const [m, x] = attr(v);
    const found = Object.entries(context.modes).find(([n, info]) => (info.kind === "onOff" ? n === m : x === true ? info.values.includes(v) : n === m));
    if (found === undefined) return;
    const mode = { [found[0]]: found[1].kind === "onOff" || (x === true ? v : x) };
    add({ mode }, { mode }, `.modes[${i}]`);
  });
  ((f["env"] as string[] | undefined) ?? []).forEach((v, i) => {
    const dir = v === "rtl" || v === "ltr";
    add({ env: [dir ? { dir: v } : v] }, dir ? { dir: v } : v === "print" ? { print: true } : { env: [v] }, `.env[${i}]`);
  });
  const at_ = f["at"];
  for (const [i, b] of (at_ === true ? context.breakpoints.map((x) => x.name) : ((at_ as string[] | undefined) ?? [])).entries()) add({ at: { min: b } }, { at: { min: b } }, at_ === true ? ".at" : `.at[${i}]`);
  const cs = f["containers"];
  const sizes = cs === true ? context.containers.flatMap((c) => Object.keys(c.sizes).map((z) => `${c.name}/${z}`)) : ((cs as string[] | undefined) ?? []);
  sizes.forEach((v, i) => {
    const [c, z] = v.split("/") as [string, string];
    add({ container: { [c]: { min: z } } }, { container: { [c]: { min: z } } }, cs === true ? ".containers" : `.containers[${i}]`);
  });
  return list;
}

/** The families a theme's `utilities` lists: the name, its settings (`true` is `{}`; the starter's own for `utilities: true`) and where they are written. */
export const familiesOf = (utilities: unknown, catalogue: CatalogueData): [family: string, settings: Dict, at: string][] =>
  utilities === true
    ? catalogue.starter.map((f) => [f, (STARTER_SETTINGS[f] ?? {}) as Dict, "utilities"])
    : Object.entries((utilities ?? {}) as Dict).flatMap(([f, v]) => (!catalogue.families.includes(f) || v === null || (v !== true && typeof v !== "object") ? [] : [[f, v === true ? {} : (v as Dict), `utilities.${f}`]]));

/** The declarations of one class: each property its row sets reads the token (`var(--…)`; a negative `calc(-1 * …)`, a CSS function around it) or the keyword's value, read as a part's `css` value is (`100%` a length), then the row's `implies`. */
function declarationsOf(e: UtilityNameEntry, catalogue: CatalogueData, source: string): { properties: readonly string[]; declarations: Declaration[] } {
  const entry = catalogue.properties[e.property]!;
  const short = entry.shorts.find((s) => s.short === e.short);
  const properties = short?.properties ?? [e.property];
  let value: Expr;
  if (e.keyword !== undefined) {
    const word = (short?.keywords ?? entry.keywords)[e.keyword];
    if (word === undefined) throw new Error(`internal: ${e.name}: the catalogue has no keyword ${e.keyword}`);
    value = cssExpr(word);
  } else {
    value = { kind: "ref", path: e.token! };
    if (short?.wrap !== undefined) value = { kind: "derive", fn: "join", args: [css(`${short.wrap}(`), value, css(")")] };
    if (e.negative) value = { kind: "derive", fn: "join", args: [css("calc(-1 * "), value, css(")")] };
  }
  const declarations: Declaration[] = properties.map((property) => ({ property, value, source }));
  for (const [property, v] of Object.entries(entry.implies ?? {})) if (!properties.includes(property)) declarations.push({ property, value: cssExpr(v), source });
  return { properties, declarations };
}

/** How many longhands the properties cover: a shorthand covers more than each of its longhands, so sorting on it puts a shorthand first (`padding` 4, `paddingInline` 2, `paddingLeft` 1). */
const breadth = (properties: readonly string[]): number => properties.reduce((n, p) => n + (descendants(p).filter(isLeaf).length || 1), 0);

/** One class to rank: how many longhands it covers, and its name. */
export interface Ranked {
  readonly breadth: number;
  readonly name: string;
}
/** The classes of one condition; `before`: the buckets of its tier that must come first (a refinement: `md` before `lg`). */
export interface Bucket<T extends Ranked> {
  readonly list: T[];
  before?: readonly Bucket<T>[];
}
/**
 * One tier in order. The classes of a condition stay together: the conditions are taken in the order given (`conditionRank`), one that has a `before` still waiting after it,
 * and inside one condition the shorthand comes before the longhand, then by name.
 */
export function mergeBuckets<T extends Ranked>(buckets: readonly Bucket<T>[]): T[] {
  const tie = (a: T, b: T): number => b.breadth - a.breadth || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const left = [...buckets];
  const out: T[] = [];
  while (left.length > 0) {
    const i = left.findIndex((b) => !b.before?.some((x) => left.includes(x)));
    // each refinement orders one coordinate with the rest equal, so no cycle can form; a class is never dropped silently
    if (i < 0) throw new Error("internal: the refinements of the utilities form a cycle");
    for (const u of left.splice(i, 1)[0]!.list.sort(tie)) out.push(u);
  }
  return out;
}

/**
 * Where a condition stands among the others of its tier when no refinement orders them: by the kind of its prefix, in this order (a later one wins): width, container, mode, `data`, `aria`,
 * state, `print`, direction, accessibility env; then the theme's own order (breakpoints by width, containers then their sizes, modes then their values, states in state order, the settings as `ENV_NAMES` lists them). A `group-`
 * condition ranks by what it reads on the group. This ranks one prefix; the key text settles what is left.
 */
function conditionRank(c: Condition, o: OrderContext, states: readonly string[]): readonly number[] {
  const read: Condition = c.within ? { ...(c.within.data && { data: c.within.data }), ...(c.within.aria && { aria: c.within.aria }), ...(c.within.state && { state: c.within.state }) } : c;
  const { context } = o;
  if (read.at) return [0, boundPx(read.at.min!, context) ?? 0];
  if (read.container) {
    const [name, range] = Object.entries(read.container)[0]!;
    return [1, o.containerRank(name), containerEdges(context, name).find((x) => x[0] === range.min)?.[1] ?? 0];
  }
  if (read.mode) {
    const [name, value] = Object.entries(read.mode)[0]!;
    const info = context.modes[name]!;
    return [2, info.order, info.kind === "values" ? info.values.indexOf(String(value)) : 0];
  }
  if (read.data) return [3];
  if (read.aria) return [4];
  if (read.state) return [5, states.findIndex((x) => kebab(x) === kebab(read.state!.all![0]!))];
  const env = read.env?.[0];
  return env === "print" ? [6] : typeof env === "object" ? [7] : [8, ENV_NAMES.indexOf(env as (typeof ENV_NAMES)[number])];
}
const cmpRank = (a: readonly number[], b: readonly number[]): number => {
  for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return a.length - b.length;
};

/**
 * Which classes `utilityNames` makes (`keep`), and what the build says of the others (`left`, per family). No class for a property that can't print the token (`KindSpec.readBy`, the check a part's `css`
 * gets), by its value and each mode's, in the theme or in any brand (`sets`: the theme's tokens first, then each brand's under its name; the brands share the classes). None either, and nothing said, for
 * the numbers a live scale makes beside its steps (`ratio`, `px`): a property that reads them would get a bare number, and the author wrote neither.
 */
export function printableNames(sets: readonly (readonly [brand: string, tokens: readonly Token[]])[], readBy: Catalogue["readBy"]) {
  const maps = sets.map(([brand, tokens]) => [brand, new Map(tokens.map((t) => [t.path, t]))] as const);
  /** Family → why → the classes. */
  const out: Record<string, Record<string, string[]>> = {};
  const keep = (name: string, property: string, path: string, family: string): boolean => {
    /** What the check says → who has it: `""` the theme (a brand that has what the theme has is not named), else the brands. */
    const found: Record<string, string[]> = {};
    for (const [brand, byPath] of maps) {
      const t = byPath.get(path);
      if (t?.live && t.source !== t.path && /\.(ratio|px)$/.test(path)) return false;
      const read = t && readBy[t.kind];
      if (!read) continue;
      const text = readProblems(t, property, byPath, read, true).map((p) => p.problem).join("; ");
      if (text && found[text]?.[0] !== "") (found[text] ??= []).push(brand);
    }
    const why = Object.entries(found)
      .map(([text, brands]) => text + (brands[0] ? ` (brand ${brands.join(", ")})` : ""))
      .join("; ");
    if (!why) return true;
    (((out[family] ??= {})[`for ${path}: ${why}`]) ??= []).push(name);
    return false;
  };
  const left = (): [family: string, problem: string][] => Object.entries(out).map(([family, whys]) => [family, Object.entries(whys).map(([why, classes]) => `no class ${classes.join(", ")} ${why}`).join(". ")]);
  return { keep, left };
}

/** A class with several prefixes, read from its name (`md:hover:p-lg`): the parts it is made of and their conditions as one. */
export interface Stack {
  readonly family: string;
  readonly entry: UtilityNameEntry;
  /** The prefixes, each as the family lists it. */
  readonly parts: readonly Prefix[];
  readonly condition: Condition;
  /** The prefixes in the one order a class has them (`md:hover`). */
  readonly prefix: string;
}
/** Two conditions as one, key by key (lists joined); undefined when they set one key to two values (`md:lg:`, two values of one mode). */
function joinKeys<T extends object>(a: T, b: T): T | undefined {
  const out = { ...a } as Dict;
  for (const [k, v] of Object.entries(b as Dict)) {
    const was = out[k];
    const both = was === undefined || was === v ? v : Array.isArray(was) ? [...(was as unknown[]), ...(v as unknown[])] : typeof was === "object" && was !== null ? joinKeys(was, v as object) : undefined;
    if (both === undefined) return undefined;
    out[k] = both;
  }
  return out as T;
}
/**
 * Reads a class with two or more prefixes from its bare name (`md:hover:p-lg`, no theme prefix): every prefix is one its family lists, each once, and they hold together. The prefixes may be in any order here:
 * the name is a class only when its order is `prefix`'s. Undefined: no class of the theme.
 */
export function stackReader(utilities: unknown, names: readonly UtilityNameEntry[], catalogue: CatalogueData, context: Context): (name: string) => Stack | undefined {
  const ns = prefixNamespace(context);
  const families = new Map(familiesOf(utilities, catalogue).map(([family, f, at]) => [family, new Map(prefixesOf(f, context, at).flatMap((p) => { const pre = conditionPrefix(p.pre, ns); return typeof pre === "string" && pre !== "" ? [[pre, p] as const] : []; }))]));
  const byValue = new Map(names.map((e) => [e.value, e]));
  return (name) => {
    const pieces = name.split(":");
    const entry = byValue.get(pieces.pop()!);
    if (entry === undefined || pieces.length < 2 || new Set(pieces).size < pieces.length) return undefined;
    const parts = pieces.map((x) => families.get(entry.family)!.get(x));
    if (!parts.every((p) => p !== undefined)) return undefined;
    const pre = parts.reduce<UtilityConditions | undefined>((a, p) => a && joinKeys(a, p.pre), {});
    const condition = parts.reduce<Condition | undefined>((a, p) => a && joinKeys(a, p.condition), {});
    const prefix = pre && conditionPrefix(pre, ns);
    return condition === undefined || typeof prefix !== "string" ? undefined : { family: entry.family, entry, parts, condition: canonicalize(condition), prefix };
  };
}

/**
 * The utility rules of a theme's `utilities` (`true` or family → `true` | settings): `names` is `utilityNames`' list (the value names each family prints); every name becomes one rule
 * plain and one per prefix its family lists, and each of `stacks` one more. Ordered as `Owner.kind: "utility"` says: the parts' key tuple (a tier per tuple); inside a tier one condition after the other (its
 * refinements, then `conditionRank`); inside one condition shorthand before longhand, then the name. `mixins`: the listed mixins' rules per layer, each before the families' classes of its layer.
 */
export function utilityRules(utilities: unknown, names: readonly UtilityNameEntry[], catalogue: CatalogueData, context: Context, prefix: string, stacks: readonly Stack[] = [], mixins: readonly Unranked[][] = []): Rule[] {
  const ns = prefixNamespace(context);
  const o = orderContextOf(context);
  interface U extends Ranked { rule: Unranked }
  interface B extends Bucket<U> { id: string; condition: Condition; tuple: readonly number[]; rank: readonly number[] }
  const buckets = new Map<string, B>();
  const bucketOf = (condition: Condition, parts: readonly Condition[]): B => {
    const id = conditionKey(condition);
    let bucket = buckets.get(id);
    // a stack ranks by its last-placed prefix, then by the one before it
    if (bucket === undefined) buckets.set(id, (bucket = { id, condition, tuple: keyTuple({ condition, place: placeOf(condition, context) }), rank: parts.map((c) => conditionRank(c, o, ns.states!)).sort((a, b) => cmpRank(b, a)).flat(), list: [] }));
    return bucket;
  };
  const add = (bucket: B, family: string, e: UtilityNameEntry, pre: string, source: string): void => {
    const c = utilityClass(e.value, pre, { prefix });
    const { properties, declarations } = declarationsOf(e, catalogue, source);
    bucket.list.push({
      rule: { owner: { kind: "utility", path: `utilities.${family}`, name: c.name, selector: c.selector! }, condition: bucket.condition, band: BANDS[bucket.tuple[1]!]!, declarations, source },
      breadth: breadth(properties) + (declarations.length > properties.length ? 100 : 0), // a class with implied declarations before those that set them: `border-dashed` beats the `solid` of `border-thin`
      name: c.name,
    });
  };
  for (const [family, f, at] of familiesOf(utilities, catalogue)) {
    for (const p of prefixesOf(f, context, at)) {
      const pre = conditionPrefix(p.pre, ns);
      // a prefix with no name (an unknown state, a member written as an attribute) is the reference pass's or the prefix check's error: nothing to build
      if (typeof pre !== "string") continue;
      const bucket = bucketOf(p.condition, [p.condition]);
      for (const e of names) if (e.family === family) add(bucket, family, e, pre, p.source);
    }
  }
  for (const x of stacks) add(bucketOf(x.condition, x.parts.map((p) => p.condition)), x.family, x.entry, x.prefix, x.parts[0]!.source);
  const rules: Rule[] = [];
  let tier = 0;
  let layer = 0;
  const mixinsTo = (last: number): void => {
    for (; layer <= last; layer++) for (const r of mixins[layer] ?? []) rules.push({ ...r, order: rules.length, tier: tier++ });
  };
  const cmp = (a: B, b: B): number => a.tuple.reduce((d, x, i) => d || x - b.tuple[i]!, 0);
  const sorted = [...buckets.values()].sort(cmp);
  while (sorted.length > 0) {
    mixinsTo(sorted[0]!.tuple[0] ? 4 : sorted[0]!.tuple[1]!);
    // the conditions of one key tuple: one tier, taken by rank and key text; a refinement that says otherwise wins (`lg` after `md`)
    const same = sorted.splice(0, sorted.filter((b) => cmp(b, sorted[0]!) === 0).length).sort((a, b) => cmpRank(a.rank, b.rank) || (a.id < b.id ? -1 : 1));
    for (const b of same) b.before = same.filter((x) => x !== b && refine(b.condition, x.condition, "utilities", o).result > 0);
    for (const u of mergeBuckets<U>(same)) rules.push({ ...u.rule, order: rules.length, tier });
    tier++;
  }
  mixinsTo(4);
  return rules;
}
