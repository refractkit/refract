// The overrides a part helper takes beside its props (`button({ kind: "soft" }, { padding: "lg" })`, ADR 0007 decision 7; M2.5.T3.S1): from the classes the theme's `utilities` print, one table per family, which
// `utilities/<family>.js` and the manifest hold. The runtime joins a class name from it (`<prefix><condition>:<property's short>-<value>`); `joined` is that join, and every class goes through it here: one it would
// get wrong is listed in `exceptions`. A class is reached through the CSS property it sets, so one that sets two (`size-md`, `rounded-t-md`) has no override: write both properties.
import type { CatalogueData, CatalogueDataEntry } from "../catalogue-data.js";
import { kebab } from "../names/kebab.js";
import { conditionPrefix, prefixNamespace } from "../names/prefixes.js";
import type { UtilityNameEntry } from "../names/utility.js";
import type { Context } from "../model/types.js";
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
  /** Condition as an override writes it → its prefix (`focusVisible` → `focus-visible`). */
  readonly conditions: Record<string, string>;
  /** What the join gets wrong: a value → what stands for it in the class, or `<property> <value>` → the class. */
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
  return f.exceptions[`${property} ${value}`] ?? sign + [f.properties[property], f.exceptions[name!] ?? name].filter(Boolean).join("-");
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
export function overridesOf(utilities: unknown, names: readonly UtilityNameEntry[], catalogue: CatalogueData, context: Context, tokens: ReadonlyMap<string, string>): { families: Record<string, OverrideFamily>; clashes: OverrideClash[] } {
  const families: Record<string, OverrideFamily> = {};
  const clashes: OverrideClash[] = [];
  const home: Record<string, string> = {};
  const ns = prefixNamespace(context);
  for (const [family, settings, at] of familiesOf(utilities, catalogue)) {
    const conditions: Record<string, string> = {};
    for (const { pre } of prefixesOf(settings, context, at)) {
      const prefix = conditionPrefix(pre, ns);
      if (typeof prefix !== "string" || prefix === "") continue;
      // a state by its name in the theme, any other prefix as the class has it; `base` is no condition here, so a mode value of that name is written `size=base` (a breakpoint or a state of that name has no override)
      const key = prefix === "base" ? Object.keys(pre.mode ?? {}).map((m) => `${kebab(m)}=base`)[0] : ((pre.state && ns.states!.find((s) => kebab(s) === prefix)) ?? prefix);
      if (key !== undefined) conditions[key] = prefix;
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
      const f = (families[(home[e.property] ??= family)] ??= { properties: {}, conditions: {}, exceptions: {}, values: [] });
      f.properties[e.property] ??= head;
      Object.assign(f.conditions, conditions);
      let values = byProperty.get(e.property);
      if (values === undefined) byProperty.set(e.property, (values = new Map()));
      const was = values.get(written);
      if (was !== undefined) {
        // a keyword and a token of one property, two classes (`border-dashed`, `border-style-dashed`): one value when they print the same, the token's
        const [word, token] = was.keyword !== undefined ? [was, e] : [e, was];
        if (token.token === undefined || word.keyword === undefined || tokens.get(token.token) !== entry.keywords[word.keyword]) clashes.push({ family, problem: `the override ${e.property}: ${JSON.stringify(written)} would be both ${was.name} and ${e.name}` });
        if (e === word) continue;
      }
      values.set(written, e);
      const name = written.replace(/^-/, "");
      const value = e.value.slice(e.negative ? 1 : 0);
      if (name.includes(".") && (value === head || value.startsWith(`${head}-`))) f.exceptions[name] ??= value.slice(head.length + 1);
      if (joined(f, e.property, written) !== e.value) f.exceptions[`${e.property} ${written}`] = e.value;
    }
    for (const [property, map] of byProperty) {
      const sets = families[home[property]!]!.values;
      const set: OverrideSet = { properties: [property], values: [...map.keys()], conditions: Object.keys(conditions) };
      const same = sets.find((s) => s.values.join() === set.values.join() && s.conditions.join() === set.conditions.join());
      if (same === undefined) sets.push(set);
      else same.properties.push(property);
    }
  }
  return { families, clashes };
}
