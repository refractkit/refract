// The overrides a part helper takes beside its props (`button({ kind: "soft" }, { padding: "lg" })`, ADR 0007 decision 7; M2.5.T3.S1): from the classes the theme's `utilities` print, one table per family, which
// `utilities/<family>.js` and the manifest hold. The runtime joins a class name from it (`<prefix><condition>:<property's short>-<value>`); `joined` is that join, and every class goes through it here: one it would
// get wrong is listed in `exceptions`. A class is reached through the CSS property it sets, so one that sets two (`size-md`, `rounded-t-md`) has no override: write both properties.
import type { CatalogueData, CatalogueDataEntry } from "../catalogue-data.js";
import { camel } from "../names/index.js";
import { kebab } from "../names/kebab.js";
import { conditionPrefix, prefixNamespace } from "../names/prefixes.js";
import type { UtilityNameEntry } from "../names/utility.js";
import { cutCondition } from "../model/components.js";
import { conditionKey, conditionText } from "../model/condition.js";
import { overlapsHorizontal } from "../model/longhands.js";
import { keyTuple } from "../model/order.js";
import { canBothMatch } from "../model/overlap.js";
import { bare } from "../model/paint.js";
import { holds, placeOf, POINTER, textOptions } from "../model/places.js";
import type { Condition, Context, Within } from "../model/types.js";
import { familiesOf, prefixesOf } from "../model/utilities.js";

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
export function overridesOf(utilities: unknown, names: readonly UtilityNameEntry[], catalogue: CatalogueData, context: Context, tokens: ReadonlyMap<string, string>): { families: Record<string, OverrideFamily>; clashes: OverrideClash[]; conditions: Map<string, Condition> } {
  const all = new Map<string, Condition>([["base", {}]]);
  const families: Record<string, OverrideFamily> = {};
  const clashes: OverrideClash[] = [];
  const home: Record<string, string> = {};
  const ns = prefixNamespace(context);
  // in the catalogue's order, so where a property of two families sits never follows how the theme lists them
  for (const [family, settings, at] of familiesOf(utilities, catalogue).sort((a, b) => catalogue.families.indexOf(a[0]) - catalogue.families.indexOf(b[0]))) {
    /** As the class has it before the colon. `base` means none in an override, so a condition of that name says what it is (`size=base`, `at=base`, `state=base`). */
    const conditions: string[] = [];
    const based: string[] = [];
    for (const { pre, condition } of prefixesOf(settings, context, at)) {
      const prefix = conditionPrefix(pre, ns);
      if (typeof prefix !== "string" || prefix === "") continue;
      const spelled = prefix === "base" ? `${pre.mode ? kebab(Object.keys(pre.mode)[0]!) : pre.at ? "at" : "state"}=base` : prefix;
      if (spelled !== prefix) based.push(spelled);
      conditions.push(spelled);
      all.set(spelled, condition);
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
  return { families, clashes, conditions: all };
}

/** Each family's properties an override may set: the ones with a class that sets nothing else. */
export function familyProperties(catalogue: CatalogueData): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [property, e] of Object.entries(catalogue.properties))
    for (const { family } of e.shorts.length > 0 ? e.shorts.filter((s) => s.properties.length < 2) : [e]) if (family !== null) (out[family] ??= []).push(property);
  return out;
}

/** What an override replaces beside the plain value: the part's value under a condition, or by an axis (its prop). `under`: the override's conditions that replace it; `variable`: the part reads it from this variable, which the condition sets. */
export interface Loss {
  readonly condition?: string;
  readonly axis?: string;
  readonly under: string[];
  readonly variable?: string;
}
/** `by`: the properties an override can set that share a longhand with this one. */
export interface Overridden {
  readonly by: string[];
  readonly loses: Loss[];
}
/** The properties the theme's overrides set, and their conditions as written. */
export interface OverrideFacts {
  readonly properties: readonly string[];
  readonly conditions: ReadonlyMap<string, Condition>;
}
/** One place a part sets a property. `place`: its key in the cascade order; its first two numbers are its layer's, which decide against an override. */
export interface Setting {
  readonly condition: Condition;
  readonly place: readonly number[];
}
/** A setting that `variable` is read from. */
export type Read = Setting & { readonly variable: string };
const placed = (condition: Condition, context: Context): readonly number[] => keyTuple({ condition, place: placeOf(condition, context) });
/** `a` sorts after `b`, by the first `n` numbers. */
const after = (a: readonly number[], b: readonly number[], n = a.length): boolean => {
  const i = a.findIndex((x, j) => x !== b[j]);
  return i >= 0 && i < n && a[i]! > b[i]!;
};
/** A part's condition as it prints: one per state of an `any`, and the hover and active ones not on a disabled element where the part styles `disabled`. `mode`: the values of a mode-dependent declaration. */
export function settingsOf(rule: Condition, disabled: boolean, context: Context, mode?: Condition["mode"]): Setting[] {
  // a value under a mode prints in its rule, after the rule's plain one
  const place = [...placed(rule, context), mode === undefined ? 0 : 1];
  const c = mode === undefined ? rule : { ...rule, mode };
  return (c.state?.any ?? [undefined]).map((one) => {
    const all = [...(c.state?.all ?? []), ...(one === undefined ? [] : [one])];
    const not = disabled && !all.includes("disabled") && all.some((s) => holds(s, context.vocabulary.states).some((h) => POINTER.includes(h)));
    return { place, condition: all.length > 0 ? { ...c, state: { all, ...(not && { not: ["disabled"] }) } } : c };
  });
}

/**
 * What an override of a part's property loses. A class beats the part's rules of its own state band and the ones before it (its layer comes after theirs), so a later state survives; but a value read from a
 * variable goes with the declaration that reads it, whichever state sets the variable. What the part's own later rule hides under the override's condition was not there to lose.
 * `settings`: where the part sets the property, each with what sets the variables it reads.
 */
export function overriddenOf(property: string, settings: readonly (Setting & { readonly reads: readonly Read[] })[], owner: string, context: Context, facts: OverrideFacts): Overridden | undefined {
  const by = facts.properties.filter((p) => overlapsHorizontal(p, camel(property)));
  if (by.length === 0) return undefined;
  const component = owner.slice("components.".length);
  const and = (...cs: Condition[]): Condition | undefined =>
    cs.reduce<Condition | undefined>((a, b) => {
      const c = a && cutCondition(a, bare(b), context, component);
      return typeof c === "object" && !("clash" in c) ? (c as Condition) : undefined;
    }, {});
  /** `b` holds wherever `a` does. */
  const implies = (a: Condition | undefined, b: Condition): boolean => {
    const c = a && and(a, b);
    return c !== undefined && conditionKey(c) === conditionKey(a!);
  };
  const same = (a: Condition, b: Condition): boolean => implies(a, b) && implies(b, a);
  const meet = (a: Condition, b: Condition): boolean => canBothMatch(a, b, context, component);
  const loses = new Map<string, { condition?: string; axis?: string; under: string[]; variable?: string }>();
  const add = (kind: "condition" | "axis", name: string, under: readonly string[], variable?: string): void => {
    if (under.length === 0) return;
    const was = loses.get(`${kind} ${name}`);
    if (was === undefined) loses.set(`${kind} ${name}`, { [kind]: name, under: [...under], ...(variable !== undefined && { variable }) });
    else {
      for (const u of under) if (!was.under.includes(u)) was.under.push(u);
      if (variable === undefined) delete was.variable;
    }
  };
  /** The value `x` sets is lost under those conditions, but where one of its `peers` (a later rule, or another state of its own list) shows anyway. */
  const lose = (x: Setting, peers: readonly Setting[], under: readonly [string, Condition][], variable?: string): void => {
    const names = under.filter(([, w]) => meet(w, x.condition) && !peers.some((o) => (after(o.place, x.place) || (o !== x && o.place === x.place)) && implies(and(w, x.condition), o.condition)));
    const { axis, within, at, ...rest } = bare(x.condition);
    const { axis: outer, ...read } = within ?? ({} as Within);
    let responsive = false;
    for (const a of Object.keys({ ...axis, ...outer })) {
      const r = context.axes[owner]?.[a]?.responsive;
      if (r !== undefined) responsive = true;
      add("axis", camel(r?.axis ?? a), names.map(([n]) => n), variable);
    }
    const own = { ...rest, ...(at !== undefined && !responsive && { at }), ...(Object.keys(read).some((k) => k !== "part" && k !== "depth") && { within: read }) } as Condition;
    if (Object.keys(own).length === 0) return;
    // where the override's own condition is the narrower one, this value is the one it means to replace
    add("condition", [...facts.conditions].find(([, w]) => same(w, own))?.[0] ?? conditionText(own, textOptions(context, component)), names.filter(([, w]) => !implies(w, own)).map(([n]) => n), variable);
  };
  for (const s of settings) {
    const under = [...facts.conditions].filter(([, w]) => !after(s.place, placed(w, context), 2) && meet(w, s.condition));
    lose(s, settings, under);
    for (const r of s.reads)
      if (meet(r.condition, s.condition)) lose(r, s.reads.filter((o) => o.variable === r.variable), under.filter(([, w]) => !settings.some((o) => after(o.place, s.place) && implies(and(w, s.condition, r.condition), o.condition))), r.variable);
  }
  return loses.size === 0 ? undefined : { by, loses: [...loses.values()] };
}
