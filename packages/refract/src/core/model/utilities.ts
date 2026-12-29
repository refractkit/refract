// Utilities as rules (ADR 0007 decisions 1, 4, 6; ADR 0002 decision 13; ADR 0004 decision 7; M2.5.T1.S3): each class a family prints, plain and under each prefix it lists, becomes one
// `Rule` owned by `{ kind: "utility" }`, its condition in the fields a part's rule of that condition gets, placed and ranked by the comparator parts use. A mode
// prefix is the plain `mode` condition (a printer reads `bind` from the context), a `group-` prefix a `within` of the reserved part `group` (M2.5.T1.S4). Prefixes are not stacked here (a stacked class needs the content scan or `keep`, M2.5.T4).
import type { CatalogueData } from "../catalogue-data.js";
import { STARTER_SETTINGS, utilityClass } from "../names/utility.js";
import type { UtilityNameEntry } from "../names/utility.js";
import { conditionPrefix, prefixNamespace } from "../names/prefixes.js";
import type { UtilityConditions } from "../names/prefixes.js";
import { canonicalize, conditionKey } from "./condition.js";
import { descendants, isLeaf } from "./longhands.js";
import { keyTuple, orderContextOf, refine } from "./order.js";
import { placeOf } from "./places.js";
import { cssExpr } from "./tokens.js";
import { BANDS, GROUP_PART } from "./types.js";
import type { Condition, Context, Declaration, Expr, Rule } from "./types.js";

type Dict = Record<string, unknown>;
const css = (text: string): Expr => ({ kind: "literal", value: { kind: "css", text } });
const attr = (v: string): [string, string | true] => {
  const i = v.indexOf("=");
  return i < 0 ? [v, true] : [v.slice(0, i), v.slice(i + 1)];
};

/** One prefix a family lists: the condition, the prefix's input, where it is written. */
interface Prefix {
  readonly condition: Condition;
  readonly pre: UtilityConditions;
  readonly source: string;
}

/** The prefixes of one family, plain first. */
function prefixesOf(f: Dict, context: Context, at: string): Prefix[] {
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
/** The classes of one condition; `before`: the buckets of its tier whose classes all come first (a refinement: `md` before `lg`). */
export interface Bucket<T extends Ranked> {
  readonly list: T[];
  before?: readonly Bucket<T>[];
}
/**
 * One tier in order: the smallest class (shorthand before longhand, then by name) of the buckets whose `before` have none left, again and again. Each bucket is sorted once and only the
 * buckets' first classes are compared, so the work is the sort and one comparison per class and open bucket.
 */
export function mergeBuckets<T extends Ranked>(buckets: readonly Bucket<T>[]): T[] {
  const tie = (a: T, b: T): number => b.breadth - a.breadth || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const at = new Map(buckets.map((b) => [b, 0]));
  for (const b of buckets) b.list.sort(tie);
  const more = (b: Bucket<T>): boolean => at.get(b)! < b.list.length;
  const isOpen = (b: Bucket<T>): boolean => more(b) && !b.before?.some(more);
  const out: T[] = [];
  for (let open = buckets.filter(isOpen); open.length > 0; ) {
    const head = (b: Bucket<T>): T => b.list[at.get(b)!]!;
    const next = open.reduce((a, b) => (tie(head(b), head(a)) < 0 ? b : a));
    out.push(head(next));
    at.set(next, at.get(next)! + 1);
    if (!more(next)) open = buckets.filter(isOpen);
  }
  // each refinement orders one coordinate with the rest equal, so no cycle can form; a class is never dropped silently
  if (buckets.some(more)) throw new Error("internal: the refinements of the utilities form a cycle");
  return out;
}

/**
 * The utility rules of a theme's `utilities` (`true` or family → `true` | settings): `names` is `utilityNames`' list (the value names each family prints); every name becomes one rule
 * plain and one per prefix its family lists. Ordered as `Owner.kind: "utility"` says: the parts' key tuple (a tier per tuple), its in-tier refinements, then
 * shorthand before longhand, then the name.
 */
export function utilityRules(utilities: unknown, names: readonly UtilityNameEntry[], catalogue: CatalogueData, context: Context, prefix: string): Rule[] {
  const ns = prefixNamespace(context);
  const o = orderContextOf(context);
  const families: [string, Dict, string][] =
    utilities === true
      ? catalogue.starter.map((f) => [f, (STARTER_SETTINGS[f] ?? {}) as Dict, "utilities"])
      : Object.entries((utilities ?? {}) as Dict).flatMap(([f, v]) => (!catalogue.families.includes(f) || v === null || (v !== true && typeof v !== "object") ? [] : [[f, v === true ? {} : (v as Dict), `utilities.${f}`]]));
  interface U extends Ranked { rule: Omit<Rule, "order" | "tier"> }
  interface B extends Bucket<U> { condition: Condition; tuple: readonly number[] }
  const buckets = new Map<string, B>();
  for (const [family, f, at] of families) {
    for (const p of prefixesOf(f, context, at)) {
      const pre = conditionPrefix(p.pre, ns);
      // a prefix with no name (an unknown state, a member written as an attribute) is the reference pass's or the prefix check's error: nothing to build
      if (typeof pre !== "string") continue;
      const id = conditionKey(p.condition);
      const place = placeOf(p.condition, context);
      let bucket = buckets.get(id);
      if (bucket === undefined) buckets.set(id, (bucket = { condition: p.condition, tuple: keyTuple({ condition: p.condition, place }), list: [] }));
      for (const e of names) {
        if (e.family !== family) continue;
        const c = utilityClass(e.value, pre, { prefix });
        const { properties, declarations } = declarationsOf(e, catalogue, p.source);
        bucket.list.push({
          rule: { owner: { kind: "utility", path: `utilities.${family}`, name: c.name, selector: c.selector! }, condition: p.condition, band: BANDS[place.band]!, declarations, source: p.source },
          breadth: breadth(properties) + (declarations.length > properties.length ? 100 : 0), // a class with implied declarations before those that set them: `border-dashed` beats the `solid` of `border-thin`
          name: c.name,
        });
      }
    }
  }
  const rules: Rule[] = [];
  let tier = 0;
  const cmp = (a: B, b: B): number => a.tuple.reduce((d, x, i) => d || x - b.tuple[i]!, 0);
  const sorted = [...buckets.values()].sort(cmp);
  while (sorted.length > 0) {
    // the conditions of one key tuple: one tier; the refinements order two of them (`lg` after `md`)
    const same = sorted.splice(0, sorted.filter((b) => cmp(b, sorted[0]!) === 0).length);
    for (const b of same) b.before = same.filter((x) => x !== b && refine(b.condition, x.condition, "utilities", o).result > 0);
    for (const u of mergeBuckets<U>(same)) rules.push({ ...u.rule, order: rules.length, tier });
    tier++;
  }
  return rules;
}
