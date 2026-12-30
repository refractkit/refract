// `utilities.mixins` (ADR 0007 decision 4, ADR 0004 decision 3): each listed mixin is one class, composed as a part that only `use`s the mixin: its `css`, `states`, `at`, `when`, pseudo-elements and what it uses itself.
// A `mode` condition stays on its rule and prints as a utility's mode prefix does (a part's is folded into a variable; a class has no part to name one after).
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { classPath, utilityClass } from "../names/utility.js";
import type { UtilityNameEntry } from "../names/utility.js";
import { isPlain } from "../schema/builder.js";
import { componentClasses, composeEntries } from "./components.js";
import type { ComposedPart, Entry } from "./components.js";
import { orderContextOf, orderEntries, readForm, siteOrder } from "./order.js";
import { findOverlaps } from "./overlap.js";
import { placeParts, pseudoContent } from "./places.js";
import type { PlacedPart } from "./places.js";
import { BANDS } from "./types.js";
import type { Context, Owner, Rule } from "./types.js";

type Dict = Record<string, unknown>;
export type Unranked = Omit<Rule, "order" | "tier">;
/** The mixin entries that landed on these owners. */
export const landed = (parts: readonly ComposedPart[]): Set<string> => new Set(parts.flatMap((p) => p.entries.flatMap((e) => e.from)));

/** The rules of the listed mixins, per layer (the four bands, then the visitor's settings): the classes in the order of the theme's mixins, each class's rules in a part's order. `parts`: the theme's, for a read of one. */
export function mixinRules(theme: Dict, names: readonly UtilityNameEntry[], entries: readonly Entry[], parts: readonly PlacedPart[], context: Context, prefix: string): { layers: Unranked[][]; messages: Message[]; from: Set<string> } {
  const layers: Unranked[][] = [[], [], [], [], []];
  const messages: Message[] = [];
  const say = (code: Code, path: string, problem: string, fix: string): void => void messages.push({ code, level: CODES[code].level, path, problem, fix });
  const listed = ((theme["utilities"] as Dict)["mixins"] ?? []) as string[];
  const mixins = entries.filter((e) => e.owner.kind === "mixin");
  const pathOf = new Map(mixins.map((e) => [e.source, e.owner.path]));
  // a component and its parts, the families' classes, then each mixin's: a second one of a name is the error
  const taken = new Map([
    ...Object.entries((theme["components"] ?? {}) as Dict).flatMap(([n, c]) => (n !== "mixins" && isPlain(c) ? componentClasses(n, c) : [])),
    ...names.map((e) => [e.value, e.token ?? `the keyword ${e.keyword}`] as const),
  ]);
  const o = orderContextOf(context);
  const classes = new Map<string, { path: string; at: string; owner: Owner }>();
  for (const path of new Set(pathOf.values())) {
    const i = listed.findIndex((x) => `${path}.`.startsWith(`${x}.`));
    if (i < 0) continue;
    const at = `utilities.mixins[${i}]`;
    const c = utilityClass(classPath(path.replace(".mixins.", ".")), "", { prefix });
    const was = taken.get(c.value);
    if (was !== undefined) say("name.clash", at, `the class ${JSON.stringify(c.name)} would be printed for ${was} and for ${path}`, "rename one of the two, or leave the mixin out of utilities.mixins");
    taken.set(c.value, path);
    classes.set(`components.${c.name}`, { path, at, owner: { kind: "utility", path: "utilities.mixins", name: c.name, selector: c.selector! } });
  }
  const { composed, messages: found } = composeEntries([...mixins, ...[...classes].map(([path, { path: used, at }]): Entry => ({ owner: { kind: "global", path }, condition: {}, declarations: [], use: [used], source: at }))], theme, context, { siteOrder: siteOrder(context) });
  // a ring of mixins is the parts' pass's error
  for (const m of found) if (m.code !== "build.mixin-cycle") messages.push({ ...m, path: m.path.replace(".use[0]", ""), fix: "a class belongs to no component: take that condition out of the mixin, or leave the mixin out of utilities.mixins" });
  messages.push(...pseudoContent(composed));
  for (const p of placeParts(composed, context)) {
    const { path, at, owner } = classes.get(p.owner.path)!;
    // each rule is told by the mixin's entry that wrote it last
    const { ordered } = orderEntries(p.entries.map((e) => ({ ...e, source: e.from[e.from.length - 1]! })), p.owner.path, undefined, o);
    // two entries of one mixin were judged with that mixin
    messages.push(...findOverlaps(ordered, p.owner.path, undefined, o, { skip: (a, b) => pathOf.get(a.source) === pathOf.get(b.source) }));
    const text = JSON.stringify(p.entries.map((e) => e.declarations));
    for (const [, v] of new Set(text.matchAll(/"kind":"local","path":"([^"]+)"/g)))
      if (!text.includes(`"property":"--${v}"`)) say("ref.local-unset", at, `${path} reads the variable ${v}, which nothing in it sets`, "give the mixin its own vars, or leave it out of utilities.mixins");
    for (const { entry: e } of ordered)
      layers[e.place.layer ? 4 : e.place.band]!.push({
        owner,
        condition: e.condition,
        band: BANDS[e.place.band]!,
        declarations: e.declarations,
        ...(e.negatesDisabled && { negatesDisabled: true as const }),
        ...(e.condition.within && { read: readForm(e.condition.within, p.owner.path, parts, o) }),
        source: e.source,
      });
  }
  // the message names the class, not the owner it was composed under
  for (const m of messages) m.problem = m.problem.replace(/components\.(\S+)/g, (x, c: string) => (classes.has(x) ? c : x));
  return { layers, messages, from: landed(composed) };
}
