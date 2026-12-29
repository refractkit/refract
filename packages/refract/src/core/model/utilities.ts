// Utilities as rules (ADR 0007 decisions 1, 4, 6; ADR 0002 decision 13; ADR 0004 decision 7; M2.5.T1.S3): each class a family prints, plain and under each prefix it lists, becomes one
// `Rule` owned by `{ kind: "utility" }`, its condition in the fields a part's rule of that condition gets, placed and ranked by the comparator parts use. Mode and `group-` prefixes are
// M2.5.T1.S4's: a family that lists one is returned in `later` and builds the rest. Prefixes are not stacked here (a stacked class needs the content scan or `keep`, M2.5.T4).
import type { CatalogueData } from "../catalogue-data.js";
import { STARTER_SETTINGS, utilityClass } from "../names/utility.js";
import type { UtilityNameEntry } from "../names/utility.js";
import { conditionPrefix, prefixNamespace } from "../names/prefixes.js";
import type { UtilityConditions } from "../names/prefixes.js";
import { canonicalize, conditionKey } from "./condition.js";
import { descendants, isLeaf } from "./longhands.js";
import { keyTuple, orderContextOf, refine } from "./order.js";
import { placeOf } from "./places.js";
import { BANDS } from "./types.js";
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

/** The prefixes of one family (plain first), and whether it lists a mode or `group-` prefix. */
function prefixesOf(f: Dict, context: Context, at: string): { list: Prefix[]; later: boolean } {
  const list: Prefix[] = [{ condition: {}, pre: {}, source: at }];
  let later = ((f["modes"] as unknown[] | undefined)?.length ?? 0) > 0;
  // `utilities: true` has no family path: its rules point at `utilities`
  const src = (s: string): string => (at === "utilities" ? at : at + s);
  // an entry listed twice (or in two spellings of one condition) makes its classes once
  const add = (condition: Condition, pre: UtilityConditions, source: string): void => {
    const c = canonicalize(condition);
    if (!list.some((p) => conditionKey(p.condition) === conditionKey(c))) list.push({ condition: c, pre, source: src(source) });
  };
  ((f["states"] as string[] | undefined) ?? []).forEach((v, i) => {
    const source = `.states[${i}]`;
    if (v.startsWith("group-")) later = true;
    else if (/^(data|aria)-/.test(v)) {
      const kind = v.slice(0, 4) as "data" | "aria";
      const [k, x] = attr(v.slice(5));
      add({ [kind]: { [k]: x === true ? (kind === "data" ? "" : "true") : x } }, { [kind]: { [k]: x } }, source);
    } else add({ state: { all: [v] } }, { state: [v] }, source);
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
  return { list, later };
}

/** The declarations of one class: each property its row sets reads the token (`var(--…)`; a negative `calc(-1 * …)`, a CSS function around it) or the keyword's value, then the row's `implies`. */
function declarationsOf(e: UtilityNameEntry, catalogue: CatalogueData, source: string): { properties: readonly string[]; declarations: Declaration[] } {
  const entry = catalogue.properties[e.property]!;
  const short = entry.shorts.find((s) => s.short === e.short);
  const properties = short?.properties ?? [e.property];
  let value: Expr;
  if (e.keyword !== undefined) value = { kind: "literal", value: { kind: "string", value: (short?.keywords ?? entry.keywords)[e.keyword] ?? "" } };
  else {
    value = { kind: "ref", path: e.token! };
    if (short?.wrap !== undefined) value = { kind: "derive", fn: "join", args: [css(`${short.wrap}(`), value, css(")")] };
    if (e.negative) value = { kind: "derive", fn: "join", args: [css("calc(-1 * "), value, css(")")] };
  }
  const declarations: Declaration[] = properties.map((property) => ({ property, value, source }));
  for (const [property, v] of Object.entries(entry.implies ?? {})) if (!properties.includes(property)) declarations.push({ property, value: { kind: "literal", value: { kind: "string", value: v } }, source });
  return { properties, declarations };
}

/** How many longhands the properties cover: a shorthand covers more than each of its longhands, so sorting on it puts a shorthand first (`padding` 4, `paddingInline` 2, `paddingLeft` 1). */
const breadth = (properties: readonly string[]): number => properties.reduce((n, p) => n + (descendants(p).filter(isLeaf).length || 1), 0);

/**
 * The utility rules of a theme's `utilities` (`true` or family → `true` | settings): `names` is `utilityNames`' list (the value names each family prints); every name becomes one rule
 * plain and one per prefix its family lists. Ordered as `Owner.kind: "utility"` says: the parts' key tuple (a tier per tuple), its in-tier refinements, then
 * shorthand before longhand, then the name. `later`: the families that list a mode or `group-` prefix (not built yet: their other prefixes build).
 */
export function utilityRules(utilities: unknown, names: readonly UtilityNameEntry[], catalogue: CatalogueData, context: Context, prefix: string): { rules: Rule[]; later: string[] } {
  const ns = prefixNamespace(context);
  const o = orderContextOf(context);
  const later: string[] = [];
  const families: [string, Dict, string][] =
    utilities === true
      ? catalogue.starter.map((f) => [f, (STARTER_SETTINGS[f] ?? {}) as Dict, "utilities"])
      : Object.entries((utilities ?? {}) as Dict).flatMap(([f, v]) => (!catalogue.families.includes(f) || v === null || (v !== true && typeof v !== "object") ? [] : [[f, v === true ? {} : (v as Dict), `utilities.${f}`]]));
  interface U { rule: Omit<Rule, "order" | "tier">; tuple: string; id: string; breadth: number; name: string }
  const all: U[] = [];
  const tuples = new Map<string, readonly number[]>();
  for (const [family, f, at] of families) {
    const { list, later: l } = prefixesOf(f, context, at);
    if (l) later.push(family);
    for (const p of list) {
      const pre = conditionPrefix(p.pre, ns);
      // a prefix with no name (an unknown state, a member written as an attribute) is the reference pass's or the prefix check's error: nothing to build
      if (typeof pre !== "string") continue;
      const id = conditionKey(p.condition);
      const place = placeOf(p.condition, context);
      const tuple = keyTuple({ condition: p.condition, place });
      tuples.set(id, tuple);
      for (const e of names) {
        if (e.family !== family) continue;
        const c = utilityClass(e.value, pre, { prefix });
        const { properties, declarations } = declarationsOf(e, catalogue, p.source);
        all.push({
          rule: { owner: { kind: "utility", path: `utilities.${family}`, name: c.name, selector: c.selector! }, condition: p.condition, band: BANDS[place.band]!, declarations, source: p.source },
          tuple: tuple.join(),
          id,
          breadth: breadth(properties),
          name: c.name,
        });
      }
    }
  }
  const cmp = (a: readonly number[], b: readonly number[]): number => a.reduce((d, x, i) => d || x - b[i]!, 0);
  const tie = (a: U, b: U): number => b.breadth - a.breadth || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const tiers = new Map<string, U[]>();
  for (const u of all) tiers.set(u.tuple, [...(tiers.get(u.tuple) ?? []), u]);
  const rules: Rule[] = [];
  let tier = 0;
  for (const list of [...tiers.values()].sort((a, b) => cmp(tuples.get(a[0]!.id)!, tuples.get(b[0]!.id)!))) {
    // the refinements order two conditions of one tier (`lg` after `md`); a rule goes when every condition that must come before its own has no rule left
    const ids = [...new Set(list.map((u) => u.id))];
    const conds = new Map(list.map((u) => [u.id, u.rule.condition] as const));
    const before = new Map(ids.map((id) => [id, ids.filter((x) => x !== id && refine(conds.get(id)!, conds.get(x)!, "utilities", o).result > 0)] as const));
    const left = new Map(ids.map((id) => [id, list.filter((u) => u.id === id).length] as const));
    const queue = list.sort(tie);
    while (queue.length > 0) {
      const i = Math.max(0, queue.findIndex((u) => before.get(u.id)!.every((x) => left.get(x) === 0)));
      const u = queue.splice(i, 1)[0]!;
      left.set(u.id, left.get(u.id)! - 1);
      rules.push({ ...u.rule, order: rules.length, tier });
    }
    tier++;
  }
  return { rules, later };
}
