// The overrides a part helper takes beside its props (`button({ kind: "soft" }, { padding: "lg" })`, ADR 0007 decision 7; M2.5.T3.S1): from the classes the theme's `utilities` print, one table per family, which
// `utilities/<family>.js` and the manifest hold. The runtime joins a class name from it (`<prefix><condition>:<property's short>-<value>`); `joined` is that join, and every class goes through it here: one it would
// get wrong is listed in `exceptions`. A class is reached through the CSS property it sets, so one that sets two (`size-md`, `rounded-t-md`) has no override: write both properties.
import type { CatalogueData, CatalogueDataEntry } from "../catalogue-data.js";
import { camel } from "../names/index.js";
import { kebab } from "../names/kebab.js";
import { conditionPrefix, prefixNamespace } from "../names/prefixes.js";
import type { UtilityConditions } from "../names/prefixes.js";
import type { UtilityNameEntry } from "../names/utility.js";
import { cutCondition } from "../model/components.js";
import { conditionKey, conditionText } from "../model/condition.js";
import { descendants, isLeaf, twinsOf } from "../model/longhands.js";
import { keyTuple } from "../model/order.js";
import { canBothMatch } from "../model/overlap.js";
import { bare } from "../model/paint.js";
import { placeOf, textOptions } from "../model/places.js";
import type { Condition, Context, Within } from "../model/types.js";
import { familiesOf, prefixesOf } from "../model/utilities.js";
import type { ScanText } from "./utilities.js";

/** Properties that take the same values under the same conditions. */
export interface OverrideSet {
  readonly properties: string[];
  readonly values: readonly string[];
  readonly conditions: readonly string[];
}
export interface OverrideFamily {
  /** Property → what its class names start with (`p`; `""` for a keyword that is the whole class). */
  readonly properties: Record<string, string>;
  /** What the join gets wrong: a value → what stands for it in the class, `<property> <value>` → the class, or `<condition>:` → its prefix. */
  readonly exceptions: Record<string, string>;
  readonly values: OverrideSet[];
}
export interface OverrideClash {
  readonly family: string;
  readonly problem: string;
}

/** The class of a property's value, as `_runtime.js` joins it. */
const joined = (f: OverrideFamily, property: string, value: string): string => {
  const [, sign, name] = /^(-?)(.*)$/.exec(value)!;
  const own = (key: string): string | undefined => (Object.prototype.hasOwnProperty.call(f.exceptions, key) ? f.exceptions[key] : undefined);
  return own(`${property} ${value}`) ?? sign + [f.properties[property], own(name!) ?? name!.replace(/\./g, "-")].filter(Boolean).join("-");
};

/**
 * The classes of a family (bare: `p-lg`, `hover:p-lg`) an override may name when only some words are written: its property, its value and, for a class under a condition, that condition, each as an override writes it.
 * A property that only ever stands before a literal it doesn't take (`padding: 8`) is none. `properties`: those that may be overridden.
 */
export function overriddenClasses(f: OverrideFamily, text: Pick<ScanText, "word" | "literals">): { classes: Set<string>; properties: string[] } {
  const out = new Set<string>();
  const may: string[] = [];
  const word = (x: string): boolean => text.word(x);
  for (const set of f.values) {
    const properties = set.properties.filter((p) => word(p) && [...(text.literals?.(p) ?? set.values)].some((v) => set.values.includes(v)));
    if (properties.length === 0) continue;
    may.push(...properties);
    const prefixes = set.conditions.filter(word).map((c) => `${f.exceptions[`${c}:`] ?? c}:`);
    // a value written alone may be negated in code (`-gutter`)
    for (const value of set.values.filter((v) => word(v) || (v.startsWith("-") && word(v.slice(1))))) for (const p of properties) for (const pre of ["", ...prefixes]) out.add(pre + joined(f, p, value));
  }
  return { classes: out, properties: may };
}

/** What a property's classes start with, and the domain whose tokens are written by their path inside it. A property with two shorts of its own (`filter`: `blur`, `drop-shadow`) has no such domain: its tokens take their full path. */
function headOf(entry: CatalogueDataEntry): { head: string; domain?: string } {
  const own = entry.shorts.filter((s) => s.properties.length < 2);
  if (entry.shorts.length > 0) return { head: own[0]?.short ?? "", ...(own.length === 1 && { domain: own[0]!.domains[0] }) };
  // no short: a keyword is a whole class, and the start its keywords share is the property's (`items-center`, `items-start`: `items`, `center`)
  const words = Object.keys(entry.keywords).map((k) => k.split("-"));
  let n = 0;
  while (words.length > 0 && words.every((w) => w.length > n + 1 && w[n] === words[0]![n])) n++;
  return { head: words[0]?.slice(0, n).join("-") ?? "", domain: entry.domains[0] };
}

/** The override table of each family with a class an override reaches, and the values that would name two classes. `names`: the classes, `values`: each token's value text. */
export function overridesOf(utilities: unknown, names: readonly UtilityNameEntry[], catalogue: CatalogueData, context: Context, tokens: ReadonlyMap<string, string>): { families: Record<string, OverrideFamily>; clashes: OverrideClash[] } {
  const families: Record<string, OverrideFamily> = {};
  const clashes: OverrideClash[] = [];
  const home: Record<string, string> = {};
  const ns = prefixNamespace(context);
  // in the catalogue's order, so where a property of two families sits never follows how the theme lists them
  for (const [family, settings, at] of familiesOf(utilities, catalogue).sort((a, b) => catalogue.families.indexOf(a[0]) - catalogue.families.indexOf(b[0]))) {
    /** As the class has it before the colon. `base` means none in an override, so a condition of that name says what it is (`size=base`, `at=base`, `state=base`). */
    const conditions: string[] = [];
    const based: string[] = [];
    for (const { pre } of prefixesOf(settings, context, at)) {
      const prefix = conditionPrefix(pre, ns);
      if (typeof prefix !== "string" || prefix === "") continue;
      const spelled = prefix === "base" ? `${pre.mode ? kebab(Object.keys(pre.mode)[0]!) : pre.at ? "at" : "state"}=base` : prefix;
      if (spelled !== prefix) based.push(spelled);
      conditions.push(spelled);
    }
    const byProperty = new Map<string, Map<string, UtilityNameEntry>>();
    for (const e of names) {
      const entry = catalogue.properties[e.property]!;
      if (e.family !== family || (entry.shorts.find((s) => s.short === e.short)?.properties.length ?? 1) > 1) continue;
      const { head, domain } = headOf(entry);
      let written = e.token ?? (e.short !== undefined || head === "" ? e.keyword! : e.keyword!.slice(head.length + 1));
      if (domain !== undefined && e.token?.startsWith(`${domain}.`)) written = e.token.slice(domain.length + 1).split(".").map(kebab).join("-");
      if (e.negative) written = `-${written}`;
      // a property two families have (`filter`) sits in the first one's table
      const f = (families[(home[e.property] ??= family)] ??= { properties: {}, exceptions: {}, values: [] });
      f.properties[e.property] ??= head;
      for (const c of based) f.exceptions[`${c}:`] = "base";
      let values = byProperty.get(e.property);
      if (values === undefined) byProperty.set(e.property, (values = new Map()));
      const was = values.get(written);
      if (was !== undefined) {
        // a keyword and a token of one property, two classes (`border-dashed`, `border-style-dashed`): one value when they print the same, the token's
        const [word, token] = was.keyword !== undefined ? [was, e] : [e, was];
        // one class for both is the names' own clash
        if (was.name !== e.name && (token.token === undefined || word.keyword === undefined || tokens.get(token.token) !== entry.keywords[word.keyword])) clashes.push({ family, problem: `the override ${e.property}: ${JSON.stringify(written)} would be both ${was.name} and ${e.name}` });
        if (e === word) continue;
      }
      values.set(written, e);
      const name = written.replace(/^-/, "");
      const value = e.value.slice(e.negative ? 1 : 0);
      if (name.includes(".") && (value === head || value.startsWith(`${head}-`)) && joined(f, e.property, name) !== value) f.exceptions[name] ??= value.slice(head.length + 1);
      if (joined(f, e.property, written) !== e.value) f.exceptions[`${e.property} ${written}`] = e.value;
    }
    for (const [property, map] of byProperty) {
      const sets = families[home[property]!]!.values;
      const set: OverrideSet = { properties: [property], values: [...map.keys()], conditions };
      const same = sets.find((s) => s.values.join() === set.values.join() && s.conditions.join() === set.conditions.join());
      if (same === undefined) sets.push(set);
      else same.properties.push(property);
    }
  }
  return { families, clashes };
}

/** Each family's properties an override may set: the ones with a class that sets nothing else. */
export function familyProperties(catalogue: CatalogueData): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [property, e] of Object.entries(catalogue.properties))
    for (const { family } of e.shorts.length > 0 ? e.shorts.filter((s) => s.properties.length < 2) : [e]) if (family !== null) (out[family] ??= []).push(property);
  return out;
}

/** A value that an override with no condition replaces beside the plain one: the part's value under `condition` (as an override writes it, where one can), or by `axis` (the helper's prop). `variable`: the part reads it from this variable. */
export interface Loss {
  readonly condition?: string;
  readonly axis?: string;
  readonly variable?: string;
}
/** What a part varies a property by: the states and axes. In a theme with `utilities` they are `on`, beside what an override loses and `to` which override, by the sides it sets. */
export type Varied = readonly string[] | { readonly on: readonly string[]; readonly to?: Readonly<Record<string, readonly string[]>>; readonly loses?: readonly Loss[] };
/** One place a part sets a property or a variable. `place`: its key in the cascade order, the layer and the state band first. */
export interface Setting {
  readonly condition: Condition;
  readonly place: readonly number[];
}
/** A setting of a variable that a value reads. */
export type VariableSetting = Setting & { readonly variable: string };

/** A rule's settings: one per state of an `any`. `mode`: a value under a mode, which prints in the rule after its plain one. */
export function settingsOf(rule: Condition, context: Context, mode?: Condition["mode"]): Setting[] {
  const place = [...keyTuple({ condition: rule, place: placeOf(rule, context) }), mode ? 1 : 0];
  const c = { ...rule, ...(mode && { mode }) };
  return c.state?.any === undefined ? [{ place, condition: c }] : c.state.any.map((s) => ({ place, condition: { ...c, state: { all: [...(c.state!.all ?? []), s] } } }));
}

/** The longhands a property sets, a logical side as the physical one it is in a left-to-right page: a theme has no direction of its own, so for a right-to-left page a warning about one side can name the other. */
const sidesOf = (property: string): string[] => [property, ...descendants(property)].filter(isLeaf).map((l) => (/inline|block|start|end/i.test(l) && twinsOf(l, "ltr")[0]) || l);

/**
 * What an override with no condition loses of a part's property. Its class comes after the part's rules with no later state, so it replaces those under any other condition, and a hover rule survives; but a value read from a
 * variable goes with the declaration that reads it, whichever state sets the variable. `settings`: where the part sets the property, each with what sets the variables it reads.
 */
export function lossesOf(property: string, settings: readonly (Setting & { readonly reads: readonly VariableSetting[] })[], owner: string, context: Context, overrides: readonly string[]): Pick<Exclude<Varied, readonly string[]>, "to" | "loses"> | undefined {
  const sides = sidesOf(camel(property));
  const to = Object.fromEntries(overrides.map((o) => [o, sidesOf(o).filter((x) => sides.includes(x))] as const).filter(([, x]) => x.length > 0));
  const component = owner.slice("components.".length);
  const loses = new Map<string, Loss>();
  const add = (kind: "condition" | "axis", name: string, variable?: string): void => {
    if (!variable || !loses.has(kind + name)) loses.set(kind + name, { [kind]: name, ...(variable && { variable }) });
  };
  const lose = (c: Condition, variable?: string): void => {
    const { axis, within, at, ...rest } = c;
    const { axis: outer, part: _part, depth: _depth, ...read } = within ?? ({} as Within);
    let responsive = false;
    for (const a of Object.keys({ ...axis, ...outer })) {
      const r = context.axes[owner]?.[a]?.responsive;
      responsive ||= r !== undefined;
      add("axis", camel(r?.axis ?? a), variable);
    }
    const own = { ...rest, ...(!responsive && at && { at }), ...(Object.values(read).some(Boolean) && { within: { ...within, axis: undefined } }) } as Condition;
    if (Object.keys(own).length === 0) return;
    const prefix = own.within || own.has ? undefined : conditionPrefix({ ...own, state: own.state?.all } as UtilityConditions, prefixNamespace(context));
    // `within(root/hover)` reads `hover on root`
    add("condition", typeof prefix === "string" ? prefix : conditionText(own, textOptions(context, component)).replace(/^(?:within|has)\(([^/]+)\/(.+)\)$/, "$2 on $1"), variable);
  };
  /** Where both hold; undefined: nowhere, or in no one condition. */
  const both = (a: Condition, b: Condition): Condition | undefined => {
    const c = cutCondition(bare(a), bare(b), context, component);
    return typeof c === "string" || "clash" in c ? undefined : c;
  };
  for (const s of settings) {
    if (s.place[0] !== 0 || s.place[1] !== 0) continue;
    lose(s.condition);
    for (const r of s.reads) {
      // a later rule of the part's own that holds there: the variable was not read
      const read = both(s.condition, r.condition);
      const hidden = read && settings.some((o) => {
        const i = o.place.findIndex((x, j) => x !== s.place[j]);
        const c = o.place[i]! > s.place[i]! && both(read, o.condition);
        return c && conditionKey(c) === conditionKey(read);
      });
      if (!hidden && canBothMatch(s.condition, r.condition, context, component)) lose(r.condition, r.variable);
    }
  }
  return loses.size === 0 || Object.keys(to).length === 0 ? undefined : { to, loses: [...loses.values()] };
}
