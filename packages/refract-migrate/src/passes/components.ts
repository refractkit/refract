// The `components` pass (step 217, ADR 0009 decision 5 "Mechanical rewrites", ADR 0004 decisions 1–7, ADR 0005 decision 4, Q1184–Q1186): 0.1's recipes become 0.2's mixins and components.
//  - A domain's `recipes` → its `mixins`, one per recipe and one per recipe variant (`<recipe>-<variant>`, as 0.1 desugared it), the fields written as `css` with `ref()` (0.1's `PROPERTY_CSS_MAP`).
//  - A component recipe group → a component, by the axis map (215b: `--axes`, else the drafted map): the root recipe, or the `rootAxis` alternatives as one axis on the root; the other recipes
//    parts (an `instances` recipe an instance part, `instance: "<child>"`); a modifier recipe an on/off axis on its part; variants the values of the map's axes (`defaults` names what the base
//    class stood for); `rename` the new names; a mode only this component reads (`fromModes`) an axis. The composition fields are the part's `use`, in the order 0.1 printed the domains.
//  - Hoisting (Q1184): what every alternative of the root axis sets alike moves to the root's own content once, and an axis value's entry keeps only what differs from the part's base.
//  - Conditions (Q1185): a 0.1 state is a core state, an alias (an aria or data state no core state holds: one theme-level `states` entry, placed where 0.1 sorted it, Q1225) or an env (`conditions.ts`);
//    a `within` is 0.2's `within` on the part the axis map says (Q1226), a responsive `variant` swap is a `when` with `at` (Q1227); an orientation and a container
//    query are left out and listed. A mode block is `if: { mode }` (Q1186). Two 0.1 entries that are one 0.2 condition (`disabled` and `aria-disabled`, or one state written twice) are one entry, counted.
import { clone, isObj } from "../path.js";
import { TOKEN_DOMAINS } from "./domains.js";
import { fieldReader } from "./recipe-fields.js";
import { COMPOSITION, rawVariant, readComponentRecipe, readDomainRecipe } from "./recipes.js";
import { CORE_BANDS } from "@theme-registry/refract/build";
import { AliasBook, atCondition, CORE_STATES, scanStates, useBreakpoints, useContainers } from "./conditions.js";
import type { CondOpts } from "./conditions.js";
import type { Entry, Unread } from "./recipes.js";
import { canon, emit } from "./emit.js";
import { combinationEntries } from "./states.js";
import { axisValues } from "../parent-axes.js";
import { migrateUtilities, registerUtilityStates } from "./utilities.js";
import type { Combination } from "./states.js";
import type { Content, Merge } from "./emit.js";
import type { AxisClass, ComponentAxes, Ctx, Dict, Pass, PlanRule, Segment, WinnerPlan } from "../types.js";

const NOT_YET = "a later release of migrate converts it: rewrite it by hand in the 0.2 grammar until then";

/** A composition field's 0.1 recipe reference (`"solid.primary"`, `"solid.primary.sm"`, `"solid.primary-sm"`) → the mixin path. */
export function mixinPath(domain: string, ref: string): string | undefined {
  const segs = ref.split(".");
  if (segs.length === 2) return `${domain}.mixins.${segs[0]}.${segs[1]}`;
  if (segs.length === 3) return `${domain}.mixins.${segs[0]}.${segs[1]}-${segs[2]}`;
  return undefined;
}

export const components: Pass = {
  name: "components",
  run(ctx: Ctx) {
    const reader = fieldReader(ctx.tree, ctx.old);
    useBreakpoints(ctx.old["breakpoints"]);
    useContainers(ctx.old["containers"]);
    // the names an alias may not take: breakpoints and containers (one namespace, ADR 0007 decision 4)
    const names = (v: unknown, dflt: string[] = []): string[] => (isObj(v) ? Object.keys(v) : dflt);
    const aliases = new AliasBook([...names(ctx.old["breakpoints"], ["xs", "sm", "md", "lg", "xl"]), ...names(ctx.old["containers"])]);
    // every aria and data state the recipes read, in 0.1's order, so the alias names never depend on which recipe is read first (Q1257)
    for (const d of [...TOKEN_DOMAINS, "components"]) scanStates(isObj(ctx.old[d]) ? (ctx.old[d] as Dict)["recipes"] : undefined, aliases);
    // and the ones the utilities name, so an alias is declared once whoever reads it (Q1233)
    registerUtilityStates(ctx.old, aliases);
    aliases.finalize();
    // each mixin written, and the properties it sets (anywhere: base, states, when, pseudo), for the order checks of the components
    const mixinProps = new Map<string, Set<string>>();
    // and the entries of each (the part that uses it is checked against them)
    const mixinEntries = new Map<string, Content[]>();
    const listUnread = (base: readonly Segment[], list: readonly Unread[]): void => {
      for (const u of list) {
        ctx.item({ kind: "unmigrated", path: base, from: u.from, what: `${u.why}: left out`, fix: u.fix ?? NOT_YET, entries: [JSON.stringify(at(ctx.old, u.from))] });
      }
    };
    const overlap = (path: readonly Segment[], m: Merge): void => {
      if (m.clash.length > 0)
        ctx.item({ kind: "overlap", path, from: m.from[1], what: `${m.from.map((f) => f.join(".")).join(" and ")} are one 0.2 condition and set ${m.clash.join(", ")} differently: the later one is kept`, fix: "check the merged entry, and keep the value you mean", entries: m.from.map((f) => f.join(".")) });
    };
    // `disabled` with `aria-disabled` (and `checked` with `aria-checked`) are one 0.2 condition, which matches both attributes: when they set different properties, each entry now also applies where the other did (F3)
    const TWINS = [["aria-disabled", "disabled"], ["aria-checked", "checked"]];
    const widened = (path: readonly Segment[], m: Merge): void => {
      const es = m.from.map((f) => at(ctx.old, f)).filter(isObj);
      const states = es.map((e) => e["state"]).filter((x): x is string => typeof x === "string");
      if (states.length < 2 || !TWINS.some((t) => states.every((x) => t.includes(x)) && new Set(states).size > 1)) return;
      const props = es.map((e) => new Set(Object.keys(isObj(e["css"]) ? e["css"] : {})));
      const all = new Set(props.flatMap((x) => [...x]));
      if ([...all].every((p) => props.every((x) => x.has(p)))) return;
      ctx.item({
        kind: "changed-winner",
        path,
        from: m.from[0]!,
        what: `${states.join(" and ")} are one 0.2 condition, which matches both attributes, and they set different properties (${es.map((e, i) => `${String(states[i])}: ${[...props[i]!].join(", ")}`).join("; ")}): each now also applies where the other held, and its place among the other states is the later one's`,
        fix: "keep it if both spellings mean one control, or move the property to the state it was for with a combination entry",
        entries: m.from.map((f) => f.join(".")),
      });
    };
    let merged = 0;
    let combos = 0;
    // two states at one place that set a property differently (Q1254): the combination entry with 0.1's winner, and a `done` line for it
    const tie = (list: Content[], path: readonly Segment[]): void => {
      const { combos: made } = combinationEntries(list, aliases);
      for (const c of made) {
        list.push(c.entry);
        combos++;
        ctx.item(comboItem(c, path));
      }
    };
    // the modes the tokens declare (a token's `modes` table)
    const tokenModes = new Map<string, Set<string>>();
    const scanModes = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(scanModes);
      else if (isObj(v))
        for (const [k, x] of Object.entries(v)) {
          if (k === "modes" && isObj(x)) for (const [m, t] of Object.entries(x)) for (const val of isObj(t) ? Object.keys(t) : []) tokenModes.set(m, (tokenModes.get(m) ?? new Set()).add(val));
          if (k !== "mixins") scanModes(x);
        }
    };
    for (const d of TOKEN_DOMAINS) scanModes(ctx.tree[d]);

    // ---- domain recipes → mixins
    for (const domain of TOKEN_DOMAINS) {
      const recipes = isObj(ctx.old[domain]) ? (ctx.old[domain] as Dict)["recipes"] : undefined;
      if (!isObj(recipes)) continue;
      const mixins: Dict = {};
      let n = 0;
      for (const [group, items] of Object.entries(recipes)) {
        // `null` removes (a child over a parent): the group, or one recipe of it, is `null` at its 0.2 path
        if (items === null) {
          mixins[group] = null;
          n++;
          continue;
        }
        if (!isObj(items)) continue;
        const out: Dict = {};
        for (const [name, item] of Object.entries(items)) {
          if (item === null) {
            out[name] = null;
            n++;
            continue;
          }
          if (!isObj(item)) continue;
          const from = [domain, "recipes", group, name];
          const variants = isObj(item["variants"]) ? item["variants"] : {};
          const one = (raw: Dict, mixin: string, at: Segment[]): void => {
            const read = readDomainRecipe(domain, raw, reader, at, { aliases });
            for (const e of read.entries) if (e.target !== undefined && !(e.target in variants)) read.unread.push({ from: e.from, why: `target ${JSON.stringify(e.target)} names no variant of ${name}` });
            const list: Content[] = [{ cond: {}, css: read.css, vars: {}, use: [], from: at }, ...read.entries.filter((e) => e.target === undefined).map(toContent)];
            tie(list, [domain, "mixins", group, mixin]);
            mixinEntries.set(`${domain}.mixins.${group}.${mixin}`, list);
            const { out: m, merges } = emit(list);
            out[mixin] = Object.keys(m).length > 0 ? m : { css: {} };
            mixinProps.set(`${domain}.mixins.${group}.${mixin}`, propsIn(m));
            for (const g of merges) {
              merged++;
              overlap([domain, "mixins", group, mixin], g);
            }
            listUnread([domain, "mixins", group, mixin], read.unread);
            n++;
          };
          one(item, name, from);
          for (const [v, delta] of Object.entries(variants)) {
            if (isObj(delta)) one(rawVariant(item, delta, v), `${name}-${v}`, [...from, "variants", v]);
            else if (delta === null) out[`${name}-${v}`] = null;
          }
        }
        mixins[group] = out;
      }
      ctx.set([domain, "mixins"], mixins, [domain, "recipes"]);
      ctx.claim([domain, "recipes"]);
      ctx.rewrite("mixin", n);
    }

    // ---- component recipe groups → components
    const groups = isObj(ctx.old["components"]) ? (ctx.old["components"] as Dict)["recipes"] : undefined;
    let hoisted = 0;
    let swapped = 0;
    let within = 0;
    let deltas = 0;
    for (const [comp, items] of Object.entries(isObj(groups) ? groups : {})) {
      // `null` removes the component (a child over a parent)
      if (items === null) {
        ctx.set(["components", comp], null, ["components", "recipes", comp]);
        ctx.rewrite("component");
        continue;
      }
      if (!isObj(items)) continue;
      const map: ComponentAxes = ctx.axes?.[comp] ?? {};
      const built = component(comp, items, map, {
        ...(ctx.child && { child: true }),
        ...(ctx.readded !== undefined && { readded: ctx.readded }),
        ...(isObj(ctx.parent?.["components"]) && isObj((ctx.parent!["components"] as Dict)[comp]) && { parent: (ctx.parent!["components"] as Dict)[comp] as Dict }),
        mixin: (domain, ref) => {
          const p = mixinPath(domain, ref);
          return p !== undefined && mixinProps.has(p) ? p : undefined;
        },
        props: (path) => mixinProps.get(path) ?? new Set(),
        tokenModes,
        aliases,
        entries: (path) => mixinEntries.get(path) ?? [],
        other: (name) => {
          const g = isObj(groups) ? groups[name] : undefined;
          return isObj(g) ? { map: ctx.axes?.[name] ?? {}, items: g } : undefined;
        },
      });
      hoisted += built.hoisted;
      swapped += built.swaps;
      within += built.withins;
      deltas += built.deltas;
      ctx.axisClasses.push(...built.axisClasses);
      combos += built.combos;
      for (const m of built.merges) {
        merged++;
        overlap(["components", comp], m);
        widened(["components", comp], m);
      }
      listUnread(["components", comp], built.unread);
      for (const i of built.items) ctx.item(i);
      ctx.plan(ctx.child ? { ...built.plan, skipped: "it is a child: its recipes are patches over the parent's, so 0.1's cascade of the merged recipe is not read here" } : built.plan);
      ctx.set(["components", comp], built.out, ["components", "recipes", comp]);
      ctx.rewrite("component");
    }
    if (isObj(groups)) ctx.claim(["components", "recipes"]);
    // a mode only a component condition names (0.1 had no registry: a mode was its tokens' tables) is declared in 0.2's `modes`, its values the ones named after `normal` (Q1213);
    // a theme whose 0.1 source has its own top-level `modes` keeps it (carry; S14 reads it)
    // (a mode a token declares and a condition names a value of that no token has is listed: the registry cannot add a value to a token's table)
    const named = new Map<string, Set<string>>();
    const find = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(find);
      else if (isObj(v)) {
        const m = isObj(v["if"]) ? (v["if"] as Dict)["mode"] : undefined;
        if (isObj(m)) for (const [k, x] of Object.entries(m)) if (typeof x === "string") named.set(k, (named.get(k) ?? new Set()).add(x));
        Object.values(v).forEach(find);
      }
    };
    for (const d of TOKEN_DOMAINS) find(isObj(ctx.tree[d]) ? (ctx.tree[d] as Dict)["mixins"] : undefined);
    find(ctx.tree["components"]);
    for (const [m, vals] of named) {
      const has = tokenModes.get(m);
      const missing = has === undefined ? [] : [...vals].filter((v) => !has.has(v));
      if (missing.length > 0)
        ctx.item({ kind: "unmigrated", path: ["modes", m], what: `a recipe condition names ${missing.map((v) => `${m}.${v}`).join(", ")}, and no token's ${m} table has ${missing.length > 1 ? "them" : "it"} (0.1 matched the attribute; 0.2 checks the value)`, fix: `add ${missing.join(", ")} to a token's modes table for ${m}, or remove the condition`, entries: [] });
    }
    if (!("modes" in ctx.old)) {
      const add: Dict = {};
      for (const [m, vals] of [...named].sort(([a], [b]) => (a < b ? -1 : 1))) if (!tokenModes.has(m)) add[m] = ["normal", ...[...vals].filter((v) => v !== "normal")];
      if (Object.keys(add).length > 0) {
        ctx.set(["modes"], add);
        ctx.rewrite("mode", Object.keys(add).length);
      }
    }
    // a 0.1 top-level `states` key was never read (0.1 had none): listed, never carried
    if ("states" in ctx.old) {
      ctx.claim(["states"]);
      ctx.item({ kind: "unmigrated", path: ["states"], what: "this 0.1 key was not read (0.1 had no top-level states)", fix: aliases.size > 0 ? "merge what you need of it into the written states by hand" : "write the 0.2 states you need by hand", entries: [JSON.stringify(ctx.old["states"])] });
    }
    // 0.1's utilities block: its states read the aliases above, so it runs before they are written
    migrateUtilities(ctx, aliases);
    // the aliases, in 0.1's order (core sorts those sharing one `as` in the order they are declared, Q1258), each written from the 0.1 place that first read it
    if (aliases.size > 0) {
      const out = aliases.out();
      for (const m of aliases.list()) ctx.set(["states", m.name], out[m.name], m.from);
      ctx.rewrite("alias", aliases.size);
      for (const m of aliases.list()) {
        const short = m.attr === "data:state" && m.value !== undefined ? m.value.replace(/-+([a-z0-9])/g, (_, c: string) => c.toUpperCase()) : undefined;
        const hint = short !== undefined && CORE_STATES.has(short) ? `; the shorter form states: { ${short}: [{ data: { state: ${JSON.stringify(m.value)} } }] } adds it to the core state ${short}, which also matches [${short}] and sorts in the ${bandOf(short)} band, so ${m.source} would no longer sort last` : "";
        ctx.item({ kind: "done", path: ["states", m.name], from: m.from ?? ["states", m.name], what: `${m.source} → ${m.name}, as: ${m.as}${hint}`, fix: "", entries: [] });
      }
    }
    if (combos > 0) ctx.rewrite("combination", combos);
    if (within > 0) ctx.rewrite("within", within);
    if (swapped > 0) ctx.rewrite("swap", swapped);
    if (hoisted > 0) ctx.rewrite("hoist", hoisted);
    if (deltas > 0) ctx.rewrite("delta", deltas);
    if (merged > 0) ctx.rewrite("merge", merged);
  },
};

/** The `done` line of a combination entry. */
export function comboItem(c: Combination, path: readonly Segment[]): { kind: "done"; path: readonly Segment[]; from: readonly Segment[]; what: string; fix: string; entries: string[] } {
  const all = c.names.length === 2 ? `${c.names[0]} and ${c.names[1]}` : `${c.names.slice(0, -1).join(", ")} and ${c.names[c.names.length - 1]}`;
  return { kind: "done", path, from: c.entry.from, what: `${all}: the entry for ${c.names.length === 2 ? "both" : "all"} keeps 0.1's winner, ${c.winner} (0.2 sorts them the other way round)`, fix: "", entries: c.props.map((p) => `${p}: ${JSON.stringify(((p.startsWith("--") ? c.entry.vars : c.entry.css) as Dict)[p.replace(/^--/, "")])}`) };
}
const bandOf = (state: string): string => (Object.entries(CORE_BANDS) as [string, readonly string[]][]).find(([, l]) => l.includes(state))?.[0] ?? "base";

/** The properties a written mixin or entry sets, anywhere in it. */
function propsIn(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) for (const x of v) propsIn(x, out);
  else if (isObj(v))
    for (const [k, x] of Object.entries(v)) {
      if (k === "css" && isObj(x)) for (const p of Object.keys(x)) out.add(p);
      else propsIn(x, out);
    }
  return out;
}

const at = (o: unknown, path: readonly Segment[]): unknown => path.reduce<unknown>((x, k) => (isObj(x) || Array.isArray(x) ? (x as Record<string, unknown>)[k as string] : undefined), o);
const toContent = (e: Entry): Content => ({ cond: e.cond, ...(e.pseudo !== undefined && { pseudo: e.pseudo }), ...(e.order !== undefined && { order: e.order }), ...(e.order2 !== undefined && { order2: e.order2 }), css: e.css, vars: e.vars, use: e.use, from: e.from });

interface Built {
  out: Dict;
  hoisted: number;
  /** Responsive swaps and `within` reads written (counted for the report). */
  swaps: number;
  withins: number;
  combos: number;
  /** Axis-value declarations dropped as equal to the part's base. */
  deltas: number;
  merges: Merge[];
  unread: Unread[];
  items: Parameters<Ctx["item"]>[0][];
  /** What the winner comparison reads (223a). */
  plan: WinnerPlan;
  /** The recipes that are values of a grouped axis, for the classes map. */
  axisClasses: AxisClass[];
}

export interface Lookup {
  /** A composition field's mixin path, or undefined when no such mixin was written. */
  mixin: (domain: string, ref: string) => string | undefined;
  /** The properties a mixin sets. */
  props: (path: string) => Set<string>;
  /** The modes the tokens declare, with their values. */
  tokenModes: Map<string, Set<string>>;
  /** The theme's state aliases (Q1225). */
  aliases?: AliasBook;
  /** The places a patch put a value back over a null an earlier patch wrote (0.1 replaced the parent's whole there). */
  readded?: string[][];
  /** The theme is a child: it writes no carrier of its own for an axis the parent has (or may have). */
  child?: boolean;
  /** This component as the child's parent has it (Q1269): its axes are the ones the child's variants are values of, and the entries reading a removed value are removed. */
  parent?: Dict;
  /** The entries of a written mixin. */
  entries?: (path: string) => readonly Content[];
  /** Another component's group and axis map, for a `within` that reads it (Q1226). */
  other?: (name: string) => { map: ComponentAxes; items: Dict } | undefined;
}

/** What the axis map says of a component's recipes: the part each lands on, the final name of a value, the axis each variant is a value of. Shared by the component being written and by a `within` that reads another one. */
export function shapeOf(map: ComponentAxes, items: Dict) {
  const recipes = Object.keys(items).filter((r) => isObj(items[r]));
  const rename = map.rename ?? {};
  const defaults = map.defaults ?? {};
  const [rootAxisName, rootMembers] = Object.entries(map.rootAxis ?? {})[0] ?? [undefined, [] as string[]];
  const finalOf = (recipe: string, v: string): string => rename[`${recipe}.${v}`] ?? rename[v] ?? v;
  const memberName = (r: string): string => rename[r] ?? r;
  const modifierOf = (r: string): string | undefined => (map.modifiers?.[r] !== undefined ? r : undefined);
  // modifiers that name an axis are the values of one axis (Q1337): `value` is written, else the recipe name without `<part>-<axis>-`
  const groups = new Map<string, { recipe: string; value: string }[]>();
  for (const [r, m] of Object.entries(map.modifiers ?? {})) {
    if (m.axis === undefined) continue;
    const prefix = `${m.part}-${m.axis}-`;
    const bare = m.value ?? (r.startsWith(prefix) && r.length > prefix.length ? r.slice(prefix.length) : r);
    (groups.get(m.axis) ?? groups.set(m.axis, []).get(m.axis)!).push({ recipe: r, value: rename[r] ?? bare });
  }
  /** The axis a modifier recipe is a value of: its own on/off axis, or one value of a group. */
  const modifierAxis = (r: string): { axis: string; value: string | true } | undefined => {
    const m = map.modifiers?.[r];
    if (m === undefined) return undefined;
    if (m.axis === undefined) return { axis: rename[r] ?? r, value: true };
    return new Set(groups.get(m.axis)!.map((x) => x.value)).size === 1 && defaults[m.axis] === undefined ? { axis: m.axis, value: true } : { axis: m.axis, value: groups.get(m.axis)!.find((x) => x.recipe === r)!.value };
  };
  const partOf = (r: string, seen = new Set<string>()): string => {
    if (r === map.root || rootMembers.includes(r)) return "root";
    const m = map.modifiers?.[r];
    if (m !== undefined && !seen.has(r)) return partOf(m.part, new Set([...seen, r]));
    return r;
  };
  // the axis each `<recipe>.<variant>` is a value of
  const axisOfVariant = new Map<string, { axis: string; value: string | true }>();
  // the distinct final names of an axis's list (rename applied): one name from several root alternatives is one value (Q1357); a bare name is every recipe's that declares it
  const finalsOf = (vals: readonly string[]): string[] => [...new Set(vals.flatMap((v) => {
    const [r, bare] = v.includes(".") ? (v.split(".") as [string, string]) : [undefined, v];
    const recs = r !== undefined ? [r] : recipes.filter((x) => isObj((items[x] as Dict)["variants"]) && bare in ((items[x] as Dict)["variants"] as Dict));
    return (recs.length > 0 ? recs : [""]).map((rec) => finalOf(rec, bare));
  }))];
  for (const [a, vals] of Object.entries(map.axes ?? {})) {
    const onOff = finalsOf(vals).length === 1 && defaults[a] === undefined;
    for (const v of vals) {
      const [r, bare] = v.includes(".") ? (v.split(".") as [string, string]) : [undefined, v];
      for (const rec of r !== undefined ? [r] : recipes.filter((x) => isObj((items[x] as Dict)["variants"]) && bare in ((items[x] as Dict)["variants"] as Dict))) axisOfVariant.set(`${rec}.${bare}`, { axis: a, value: onOff ? true : finalOf(rec, bare) });
    }
  }
  // the parts each axis's values sit on in 0.1, in the order the recipes appear (Q1338)
  const carriers = new Map<string, string[]>();
  const carry = (axis: string, part: string): void => void carriers.set(axis, [...new Set([...(carriers.get(axis) ?? []), part])]);
  for (const r of recipes) {
    const m = modifierAxis(r);
    if (m !== undefined) carry(m.axis, partOf(r));
    for (const [key, a] of axisOfVariant) if (key.startsWith(`${r}.`)) carry(a.axis, partOf(r));
  }
  for (const [mode, { part }] of Object.entries(map.fromModes ?? {})) carry(mode, partOf(part));
  return { recipes, rename, defaults, rootAxisName, rootMembers, finalOf, finalsOf, memberName, modifierOf, modifierAxis, groups, carriers, partOf, axisOfVariant };
}

/** One 0.1 component group → its 0.2 component. */
export function component(comp: string, items: Dict, map: ComponentAxes, look: Lookup): Built {
  const { mixin } = look;
  const unread: Unread[] = [];
  const itemsOut: Built["items"] = [];
  const shape = shapeOf(map, items);
  let swaps = 0;
  let withins = 0;
  const swapTargets = new Set<string>();
  const readWithin = new Set<string>();
  let tied = 0;
  const { recipes, defaults, rootAxisName, rootMembers, finalOf, memberName, modifierOf, modifierAxis, groups: modGroups, carriers, partOf, axisOfVariant } = shape;

  // a 0.1 `within` ("root", "root.sm", "components:rating.root.lg") → 0.2's `within: { part, axis? }` by the axis maps (Q1226): the part the recipe lands on, the root axis value or on/off axis it is, the axis a variant is a value of
  const resolveWithin = (w: string, own: string): { ok: true; subject: Dict } | { ok: false; why: string } => {
    let name = comp;
    let rest = w;
    if (w.startsWith("components:")) {
      const body = w.slice("components:".length);
      const dot = body.indexOf(".");
      if (dot < 0) return { ok: false, why: `the within ${JSON.stringify(w)} names no part` };
      name = body.slice(0, dot);
      rest = body.slice(dot + 1);
    }
    const target = name === comp ? { shape, items } : (() => {
      const o = look.other?.(name);
      return o === undefined ? undefined : { shape: shapeOf(o.map, o.items), items: o.items };
    })();
    if (target === undefined) return { ok: false, why: `the within ${JSON.stringify(w)} names the component ${name}, which does not exist` };
    const [rec, variant, ...more] = rest.split(".");
    if (rec === undefined || more.length > 0 || !isObj(target.items[rec])) return { ok: false, why: `the within ${JSON.stringify(w)} names no recipe of ${name}` };
    const t = target.shape;
    const part = t.partOf(rec);
    if (name === comp && part === own) return { ok: false, why: `the within ${JSON.stringify(w)} names the entry's own part (${part})` };
    const axis: Dict = {};
    if (t.rootAxisName !== undefined && t.rootMembers.includes(rec)) axis[t.rootAxisName] = t.memberName(rec);
    else if (t.modifierAxis(rec) !== undefined) axis[t.modifierAxis(rec)!.axis] = t.modifierAxis(rec)!.value;
    if (variant !== undefined) {
      const a = t.axisOfVariant.get(`${rec}.${variant}`);
      if (a === undefined) return { ok: false, why: `the within ${JSON.stringify(w)}: the variant ${variant} of ${rec} is on no axis of the map` };
      axis[a.axis] = a.value;
    }
    withins++;
    if (name === comp) readWithin.add(rec);
    return { ok: true, subject: { part: name === comp ? part : `${name}.${part}`, ...(Object.keys(axis).length > 0 && { axis }) } };
  };
  const optsFor = (own: string): CondOpts => ({ ...(look.aliases !== undefined && { aliases: look.aliases }), within: (w) => resolveWithin(w, own), swap: true });
  // a responsive `variant` swap: what the sibling recipe (or `recipe.variant`) sets, which the entry sets again from its breakpoint up (Q1227)
  const swapOf = (name: string, at: (string | number)[]): { css: Dict; vars: Dict; fields: Record<string, string | null> } | undefined => {
    const [rec, v, ...more] = name.split(".");
    if (rec !== undefined && v === undefined) swapTargets.add(rec);
    const raw = rec === undefined ? undefined : items[rec];
    const delta = v === undefined || !isObj(raw) || !isObj(raw["variants"]) ? undefined : raw["variants"][v];
    if (!isObj(raw) || more.length > 0 || (v !== undefined && !isObj(delta))) {
      unread.push({ from: at, why: `the swap to ${JSON.stringify(name)} names no recipe or variant of ${comp}` });
      return undefined;
    }
    // a sibling recipe is its whole self; `recipe.variant` is the variant's own delta (the entry sits over the current value, as 0.1's did)
    const target = v === undefined ? raw : (delta as Dict);
    const { states, responsive, pseudo, variants: _v, ...flat } = target;
    if ((Array.isArray(states) ? states.length : isObj(states) ? Object.keys(states).length : 0) + (Array.isArray(responsive) ? responsive.length : 0) + (isObj(pseudo) ? Object.keys(pseudo).length : 0) > 0)
      unread.push({ from: at, why: `the states, responsive entries and pseudo-elements of ${name} are not carried to the breakpoint of the swap`, fix: `write them under the breakpoint by hand if they matter there, or, where ${name} is a value of an axis, give that axis \`$responsive: true\` and set it per breakpoint in the markup` });
    const read = readComponentRecipe(flat, at);
    return { css: read.css, vars: read.vars, fields: read.fields };
  };

  // the axes: name → { values, default } (on/off: values [true]); which recipes' variants each holds
  const axisDecl = new Map<string, { values: (string | true)[]; default?: string }>();
  for (const [a, vals] of Object.entries(map.axes ?? {})) {
    const onOff = shape.finalsOf(vals).length === 1 && defaults[a] === undefined;
    const finals = vals.map((v) => {
      const [r, bare] = v.includes(".") ? (v.split(".") as [string, string]) : [undefined, v];
      return onOff ? (true as const) : finalOf(r ?? "", bare);
    });
    let def = defaults[a];
    if (!onOff && def === undefined) {
      // no default for a valued axis: the base class is named `plain` (215b's draft rule 6), a guess the report lists
      def = (finals as string[]).includes("plain") ? `${a}-plain` : "plain";
      itemsOut.push({ kind: "axis-guess", path: ["components", comp, "axes", a], from: ["components", "recipes", comp], what: `the axis ${a} has no default: the base class is its value ${JSON.stringify(def)}`, fix: `name it in axes.json (defaults: { ${a}: "<name>" })`, entries: [] });
    }
    axisDecl.set(a, onOff ? { values: [true] } : { values: [...new Set([def!, ...(finals as string[])])], default: def! });
  }
  if (rootAxisName !== undefined) {
    // the default member, named by its 0.1 recipe or by its final name
    const d = defaults[rootAxisName] ?? rootMembers[0]!;
    const def = rootMembers.includes(d) ? memberName(d) : d;
    axisDecl.set(rootAxisName, { values: rootMembers.map(memberName), default: def });
  }
  for (const r of Object.keys(map.modifiers ?? {})) {
    const m = modifierAxis(r)!;
    if (m.value === true) {
      axisDecl.set(m.axis, { values: [true] });
      continue;
    }
    if (axisDecl.has(m.axis)) continue;
    const members = [...new Set(modGroups.get(m.axis)!.map((x) => x.value))];
    let def = defaults[m.axis];
    if (def === undefined) {
      def = members.includes("plain") ? `${m.axis}-plain` : "plain";
      itemsOut.push({ kind: "axis-guess", path: ["components", comp, "axes", m.axis], from: ["components", "recipes", comp], what: `the axis ${m.axis} has no default: the base class is its value ${JSON.stringify(def)}`, fix: `name it in axes.json (defaults: { ${m.axis}: "<name>" })`, entries: [] });
    }
    axisDecl.set(m.axis, { values: [def, ...members], default: def });
  }

  // modes only this component reads (Q1186): an axis each, its values the ones the entries name, the default `plain`
  const fromModes = new Map<string, string>();
  for (const [mode, { part }] of Object.entries(map.fromModes ?? {})) {
    fromModes.set(mode, partOf(part));
    if (look.tokenModes.has(mode))
      itemsOut.push({ kind: "axis-guess", path: ["components", comp, "axes", mode], from: ["components", "recipes", comp], what: `${mode} is an axis of ${comp} and still a mode the tokens read: two attributes where 0.1 had one`, fix: `set both, or remove ${mode} from fromModes in axes.json to keep it a mode`, entries: [] });
  }

  // the entries, every recipe's: its base under the condition that selects it (a root alternative's axis value, a modifier's on), its own entries, its variants
  type Item = Content & { part: string; recipe: string; kind: "base" | "variant" | "entry" | "filled"; fields?: Record<string, string | null>; keep?: true };
  const contents: Item[] = [];
  const nulled = new Map<string, string[]>();
  for (const r of recipes) {
    const item = items[r] as Dict;
    const part = partOf(r);
    const axis: Dict = rootMembers.includes(r) ? { [rootAxisName!]: memberName(r) } : modifierAxis(r) !== undefined ? { [modifierAxis(r)!.axis]: modifierAxis(r)!.value } : {};
    const read = readComponentRecipe(item, ["components", "recipes", comp, r], optsFor(part));
    unread.push(...read.unread);
    const withAxis = (cond: Dict, extra: Dict): Dict => (Object.keys({ ...axis, ...extra }).length > 0 ? { ...cond, axis: { ...axis, ...extra } } : cond);
    contents.push({ part, recipe: r, kind: "base", cond: withAxis({}, {}), css: read.css, vars: read.vars, use: [], fields: read.fields, ...(read.sets && { sets: read.sets }), from: ["components", "recipes", comp, r] });
    // a base entry targeted at a variant prints after the variant's own (0.1's order)
    const targetedLater: Item[] = [];
    if (map.instances?.[r] !== undefined && isObj(item["variants"]) && Object.keys(item["variants"]).length > 0)
      itemsOut.push({ kind: "axis-guess", path: ["components", comp, "parts", part], from: ["components", "recipes", comp, r, "variants"], what: `the variants of the instance part ${r} are axes of ${comp}: an attribute on the root styles every ${r} in it (0.1: the class of one)`, fix: `give the instance its own axis on ${map.instances[r]}, or keep the component axis if every ${r} changes together`, entries: Object.keys(item["variants"]) });
    // an entry as content: a swap entry sets what the swapped-to recipe sets (its composition fields as `use`), then its own declarations
    const contentOf = (e: Entry): Content | undefined => {
      if (e.swap === undefined) return toContent(e);
      const sw = swapOf(e.swap, e.from);
      if (sw === undefined) return undefined;
      swaps++;
      // 0.2 takes `use` under a state or an axis value, not under `at`: the swapped-to recipe's mixins are listed
      const used = Object.entries(sw.fields).filter(([, ref]) => typeof ref === "string").map(([d, ref]) => `${d}: ${ref}`);
      if (used.length > 0) unread.push({ from: e.from, why: `the swap to ${JSON.stringify(e.swap)} also sets ${used.join(", ")}, and 0.2 takes no \`use\` under a breakpoint`, fix: "write what those mixins set under the breakpoint (their declarations as css), or, where the swapped-to recipe is a value of an axis, give that axis `$responsive: true` and set it per breakpoint in the markup" });
      return { ...toContent(e), css: { ...sw.css, ...e.css }, vars: { ...sw.vars, ...e.vars } };
    };
    // 0.1's variants inherited the recipe's responsive entries, so a swap reached `root-sm` too and won over its own values (they printed first): where a value of an axis sets a property the swap sets, 0.2's
    // axis entry would beat the `at` entry, so the swap is written under that value too (an entry with `at` and the axis beats the axis alone)
    const swapped: { e: Entry; ec: Content }[] = [];
    for (const e of read.entries) {
      let extra: Dict = {};
      const ec = contentOf(e);
      if (ec === undefined) continue;
      if (e.target !== undefined) {
        const a = axisOfVariant.get(`${r}.${e.target}`);
        if (a === undefined) {
          unread.push({ from: e.from, why: `target ${JSON.stringify(e.target)} is no axis value of ${r}` });
          continue;
        }
        extra = { [a.axis]: a.value };
        targetedLater.push({ part, recipe: r, kind: "entry", ...ec, cond: withAxis(e.cond, extra) });
        continue;
      }
      contents.push({ part, recipe: r, kind: "entry", ...ec, cond: withAxis(e.cond, extra) });
      if (e.swap !== undefined) swapped.push({ e, ec });
    }
    for (const [v, delta] of Object.entries(isObj(item["variants"]) ? item["variants"] : {})) {
      // a child's `null` on a variant removes it: the axis value is `null` (Q1232, ADR 0002 decision 11)
      if (delta === null) {
        const gone = axisOfVariant.get(`${r}.${v}`);
        const from = ["components", "recipes", comp, r, "variants", v];
        if (gone === undefined) unread.push({ from, why: `null removes the variant ${v} of ${r}, which is on no axis of the map`, fix: `add ${r}.${v} to an axis in axes.json` });
        // a variant that is an on/off axis of its own: the axis is what goes
        else if (gone.value === true) nulled.set(gone.axis, []);
        else nulled.set(gone.axis, [...(nulled.get(gone.axis) ?? []), gone.value]);
        continue;
      }
      if (!isObj(delta)) continue;
      const a = axisOfVariant.get(`${r}.${v}`);
      const at = ["components", "recipes", comp, r, "variants", v];
      if (a === undefined) {
        unread.push({ from: at, why: `the variant ${v} of ${r} is on no axis of the map`, fix: `add ${r}.${v} to an axis in axes.json` });
        continue;
      }
      if (isObj(delta["pseudo"])) for (const [pe, b] of Object.entries(delta["pseudo"])) if (b === null) unread.push({ from: [...at, "pseudo", pe], why: `null drops the base's ::${pe} for ${v}, which 0.2 cannot remove`, fix: `move the ::${pe} block of ${r} under the other values of the axis by hand` });
      const d = readComponentRecipe(delta, at, optsFor(part));
      unread.push(...d.unread);
      contents.push({ part, recipe: r, kind: "variant", cond: withAxis({}, { [a.axis]: a.value }), css: d.css, vars: d.vars, use: [], fields: d.fields, ...(d.sets && { sets: d.sets }), from: at });
      for (const e of d.entries) {
        const ec = contentOf(e);
        if (ec !== undefined) contents.push({ part, recipe: r, kind: "entry", ...ec, cond: withAxis(e.cond, { [a.axis]: a.value }) });
      }
    }
    contents.push(...targetedLater);
    // the recipe's value of an axis (a variant), or an on/off recipe on this part (a modifier), that sets a property the swap sets: the swap is written under it too, minus what its own responsive entry at the same breakpoint
    // sets (0.1 appended that entry after the swap, so it won)
    const sets = (raw: Dict, ec: Content, at: unknown): { css: Dict; vars: Dict } => {
      const own = (k: "css" | "vars"): Set<string> => new Set(isObj(raw[k]) ? Object.keys(raw[k] as Dict) : []);
      const fromMixins = new Set(COMPOSITION.flatMap((d) => (typeof raw[d] === "string" ? [...look.props(mixin(d, raw[d] as string) ?? "")] : [])));
      const later = { css: new Set<string>(), vars: new Set<string>() };
      for (const x of Array.isArray(raw["responsive"]) ? raw["responsive"] : [])
        if (isObj(x) && typeof x["breakpoint"] === "string" && canon(atCondition(x["breakpoint"], x["query"])) === canon(at) && x["state"] === undefined && x["mode"] === undefined && x["has"] === undefined && x["within"] === undefined) {
          for (const k of isObj(x["css"]) ? Object.keys(x["css"]) : []) later.css.add(k);
          for (const k of isObj(x["vars"]) ? Object.keys(x["vars"]) : []) later.vars.add(k);
        }
      const css = Object.keys(ec.css).filter((k) => (own("css").has(k) || fromMixins.has(k)) && !later.css.has(k));
      const vars = Object.keys(ec.vars).filter((k) => own("vars").has(k) && !later.vars.has(k));
      return { css: Object.fromEntries(css.map((k) => [k, ec.css[k]])), vars: Object.fromEntries(vars.map((k) => [k, ec.vars[k]])) };
    };
    for (const { e, ec } of swapped) {
      const copy = (raw: Dict, axis: Dict): void => {
        const x = sets(raw, ec, e.cond["at"]);
        if (Object.keys(x.css).length + Object.keys(x.vars).length > 0) contents.push({ part, recipe: r, kind: "entry", keep: true, ...ec, css: x.css, vars: x.vars, use: [], cond: withAxis(e.cond, axis) });
      };
      for (const [v, delta] of Object.entries(isObj(item["variants"]) ? item["variants"] : {})) {
        const a = axisOfVariant.get(`${r}.${v}`);
        if (a !== undefined && isObj(delta)) copy(delta, { [a.axis]: a.value });
      }
      for (const [m, to] of Object.entries(map.modifiers ?? {})) if (m !== r && partOf(to.part) === part && isObj(items[m])) copy(items[m] as Dict, { [modifierAxis(m)!.axis]: modifierAxis(m)!.value });
    }
  }

  // a mode the map moves to the component: its conditions become the axis (Q1186)
  for (const c of contents) {
    const m = c.cond["mode"];
    if (!isObj(m)) continue;
    const rest: Dict = {};
    const ax: Dict = {};
    for (const [mode, v] of Object.entries(m)) (fromModes.has(mode) ? ax : rest)[mode] = v;
    if (Object.keys(ax).length === 0) continue;
    const { mode: _m, ...cond } = c.cond;
    c.cond = { ...cond, ...(Object.keys(rest).length > 0 && { mode: rest }), axis: { ...(isObj(cond["axis"]) ? cond["axis"] : {}), ...ax } };
    for (const [mode, v] of Object.entries(ax)) {
      const d = axisDecl.get(mode) ?? { values: ["plain"], default: "plain" };
      if (!d.values.includes(v as string)) d.values.push(v as string);
      axisDecl.set(mode, d);
    }
  }

  // 0.1's rules as read, for the winner comparison (223a): a copy now, before hoisting and the deltas take declarations out of the entries
  const snapshot: PlanRule[] = contents.flatMap((c, idx) => (c.pseudo !== undefined ? [] : [{ part: c.part, recipe: recipes.indexOf(c.recipe), cond: clone(c.cond), ...(c.order !== undefined && { order: c.order }), ...(c.order2 !== undefined && { order2: c.order2 }), css: { ...c.css }, vars: { ...c.vars }, from: c.from, idx }]));
  const variantPlan: WinnerPlan["variants"] = {};
  for (const [key, a] of axisOfVariant) {
    const [rec, ...rest] = key.split(".");
    const ri = recipes.indexOf(rec!);
    const raw = items[rec!];
    const vi = isObj(raw) && isObj(raw["variants"]) ? Object.keys(raw["variants"]).indexOf(rest.join(".")) : -1;
    if (ri >= 0 && vi >= 0) (((variantPlan[ri] ??= {})[a.axis] ??= {}) as Record<string, number>)[String(a.value)] = vi;
  }

  // composition fields → `use`: a field a variant replaces is each value's (the default's the base's), the rest the base's
  const fieldsAt = (c: Item): string[] =>
    COMPOSITION.flatMap((d) => {
      const ref = c.fields?.[d];
      if (ref === undefined || ref === null) return [];
      const p = mixin(d, ref);
      if (p === undefined) unread.push({ from: [...c.from, d], why: `the recipe ${d}.recipes.${ref} does not exist`, fix: "fix the reference (0.1 printed no class for it)" });
      return p === undefined ? [] : [p];
    });
  // A variant that replaces a field: 0.1 printed one class per variant with every field in domain order and the recipe's own css after them. To keep that order, every field of the base
  // moves to each value of the axis (the default's too), in domain order, and an own declaration a moved mixin also sets goes with them. Under an on/off axis, or two axes, there is no value
  // that stands for "without": listed.
  const fieldRefs = (f: Record<string, string | null> | undefined): string[] => COMPOSITION.flatMap((d) => (typeof f?.[d] === "string" ? [mixin(d, f[d]!)].filter((x): x is string => x !== undefined) : []));
  for (const base of contents.filter((c) => c.kind === "base")) {
    const baseAxis = isObj(base.cond["axis"]) ? (base.cond["axis"] as Dict) : {};
    const variants = contents.filter((c) => c.recipe === base.recipe && c.kind === "variant");
    const axisOf = (v: Item): string => Object.keys(v.cond["axis"] as Dict).find((k) => !(k in baseAxis))!;
    const replacing = variants.filter((v) => Object.keys(v.fields ?? {}).length > 0);
    if (replacing.length === 0) continue;
    const touched = [...new Set(replacing.map(axisOf))];
    const valued = touched.filter((a) => axisDecl.get(a)!.default !== undefined);
    const listed = touched.length > 1 ? touched : touched.filter((a) => axisDecl.get(a)!.default === undefined);
    for (const a of listed) {
      const fs = [...new Set(replacing.filter((v) => axisOf(v) === a).flatMap((v) => Object.keys(v.fields!)))];
      itemsOut.push({
        kind: "changed-winner",
        path: ["components", comp, "parts", base.part],
        from: base.from,
        what: touched.length > 1 ? `variants on ${touched.join(" and ")} replace ${fs.join(", ")} of ${base.recipe}: 0.2 adds each value's mixin after the base's, so the base's declarations they don't set stay` : `the on/off axis ${a} replaces ${fs.join(", ")} of ${base.recipe}: 0.2 adds its mixin after the base's, so the base's declarations it doesn't set stay${replacing.some((v) => Object.values(v.fields!).includes(null)) ? " (and a null field is not dropped)" : ""}`,
        fix: touched.length > 1 ? "check the combined values, or make the replaced field the values of one axis" : `make ${a} a two-value axis in axes.json (a value for the base: defaults: { ${a}: "<name>" })`,
        entries: fs,
      });
    }
    if (touched.length > 1 || valued.length !== 1) continue;
    const a = valued[0]!;
    const baseFields = { ...(base.fields ?? {}) };
    const clashing = new Set<string>();
    let after = contents.indexOf(base);
    for (const value of axisDecl.get(a)!.values) {
      let v = variants.find((x) => axisOf(x) === a && (x.cond["axis"] as Dict)[a] === value);
      if (v === undefined) {
        v = { part: base.part, recipe: base.recipe, kind: "filled", cond: { ...base.cond, axis: { ...baseAxis, [a]: value } }, css: {}, vars: {}, use: [], from: base.from };
        contents.splice(++after, 0, v);
      }
      v.fields = { ...baseFields, ...(v.fields ?? {}) };
      const moved = new Set(fieldRefs(v.fields).flatMap((u) => [...look.props(u)]));
      for (const [p, x] of Object.entries(base.css))
        if (moved.has(p)) {
          clashing.add(p);
          if (!(p in v.css)) v.css = { [p]: x, ...v.css };
        }
    }
    for (const p of clashing) delete base.css[p];
    base.fields = {};
    // the part's own state entries over a moved mixin's property: the order between them is 0.2's now
    const movedAll = new Set(variants.concat(contents.filter((c) => c.kind === "filled" && c.recipe === base.recipe)).flatMap((v) => fieldRefs(v.fields).flatMap((u) => [...look.props(u)])));
    for (const e of contents.filter((c) => c.kind === "entry" && c.recipe === base.recipe && !(isObj(c.cond["axis"]) && a in (c.cond["axis"] as Dict)))) {
      const both = Object.keys(e.css).filter((p) => movedAll.has(p));
      if (both.length > 0) itemsOut.push({ kind: "changed-winner", path: ["components", comp, "parts", base.part], from: e.from, what: `${both.join(", ")} under ${JSON.stringify(e.cond)} and in the mixins now used per value of ${a}: check which one wins`, fix: "move the entry under each value of the axis if the recipe's own must win", entries: both });
    }
  }
  for (const c of contents) c.use = [...c.use, ...fieldsAt(c)];
  const usesProp = (c: Item, p: string): boolean => c.use.some((u) => look.props(u).has(p));

  // hoisting (Q1184): per part, what every root alternative sets alike under the same other conditions moves to that condition without the root axis
  let hoisted = 0;
  let deltas = 0;
  if (rootAxisName !== undefined) {
    const groupsBy = new Map<string, Item[]>();
    for (const c of contents) {
      const ax = c.cond["axis"];
      if (c.part !== "root" || !isObj(ax) || !(rootAxisName in ax)) continue;
      const k = canon([c.pseudo ?? "", { ...c.cond, axis: { ...ax, [rootAxisName]: undefined } }]);
      groupsBy.set(k, [...(groupsBy.get(k) ?? []), c]);
    }
    for (const g of groupsBy.values()) {
      const values = new Set(g.map((c) => (c.cond["axis"] as Dict)[rootAxisName]));
      if (values.size !== rootMembers.length || g.length !== rootMembers.length) continue;
      const [first, ...rest] = g as [Item, ...Item[]];
      // the uses all share as a prefix (later ones would change the domain order), and the css no remaining use also sets (it would print before that mixin)
      let k = 0;
      while (k < first.use.length && rest.every((c) => c.use[k] === first.use[k])) k++;
      const use = first.use.slice(0, k);
      const remaining = (c: Item): Item => ({ ...c, use: c.use.slice(k) });
      // Q1359: an alternative's own, less specific entry (its base, `fill=full` alone) that sets the property would print after the hoisted entry (the root axis is later in `axes`) and win: the property stays conditioned on each alternative
      const otherAxes = (c: Item): Dict => Object.fromEntries(Object.entries(c.cond["axis"] as Dict).filter(([k]) => k !== rootAxisName));
      const lessSpecific = contents.filter((o) => {
        const oa = o.cond["axis"];
        if (g.includes(o) || o.part !== first.part || (o.pseudo ?? "") !== (first.pseudo ?? "") || !isObj(oa) || !(rootAxisName in oa)) return false;
        const { axis: _x, ...oc } = o.cond;
        const { axis: _y, ...fc } = first.cond;
        return canon(oc) === canon(fc) && Object.keys(oa).every((k) => k === rootAxisName || canon((oa as Dict)[k]) === canon(otherAxes(first)[k])) && Object.keys(oa).length < Object.keys(first.cond["axis"] as Dict).length;
      });
      const css = Object.keys(first.css).filter((p) => rest.every((c) => p in c.css && canon(c.css[p]) === canon(first.css[p])) && !g.some((c) => usesProp(remaining(c), p)) && !lessSpecific.some((o) => p in o.css));
      const vars = Object.keys(first.vars).filter((p) => rest.every((c) => p in c.vars && canon(c.vars[p]) === canon(first.vars[p])) && !lessSpecific.some((o) => p in o.vars));
      if (css.length + vars.length + use.length === 0) continue;
      const { [rootAxisName]: _drop, ...restAxis } = first.cond["axis"] as Dict;
      const { axis: _a, ...cond } = first.cond;
      contents.push({ part: "root", recipe: first.recipe, kind: "filled", cond: Object.keys(restAxis).length > 0 ? { ...cond, axis: restAxis } : cond, ...(first.pseudo !== undefined && { pseudo: first.pseudo }), css: Object.fromEntries(css.map((p) => [p, first.css[p]])), vars: Object.fromEntries(vars.map((p) => [p, first.vars[p]])), use, from: first.from });
      for (const c of g) {
        for (const p of css) delete c.css[p];
        for (const p of vars) delete c.vars[p];
        c.use = c.use.slice(k);
      }
      hoisted++;
    }
  }
  // an axis value keeps only its delta: a declaration equal to the part's base under the same other conditions is dropped
  for (const c of contents) {
    const ax = c.cond["axis"];
    if (!isObj(ax) || c.keep === true) continue;
    for (const key of Object.keys(ax)) {
      if (key === rootAxisName) continue;
      const { [key]: _v, ...restAxis } = ax;
      const baseCond = Object.keys(restAxis).length > 0 ? { ...c.cond, axis: restAxis } : (({ axis: _a, ...x }) => x)(c.cond);
      // the base as 0.2 will print it: every entry of that identity, merged (a later one wins)
      const bases = contents.filter((b) => b !== c && b.part === c.part && (b.pseudo ?? "") === (c.pseudo ?? "") && canon(b.cond) === canon(baseCond));
      if (bases.length === 0) continue;
      const baseCss: Dict = Object.assign({}, ...bases.map((b) => b.css));
      // kept when another entry of the same axis value sets the property otherwise (step 233: a value's plain rule prints after the base's conditioned one, so dropping the copy lets it win)
      const ownOther = (p: string, v: unknown): boolean =>
        contents.some((o) => o !== c && o.part === c.part && (o.pseudo ?? "") === (c.pseudo ?? "") && isObj(o.cond["axis"]) && canon((o.cond["axis"] as Dict)[key]) === canon(ax[key]) && p in o.css && canon(o.css[p]) !== canon(v));
      for (const [p, v] of Object.entries(c.css))
        if (p in baseCss && canon(baseCss[p]) === canon(v) && !usesProp(c, p) && !ownOther(p, v)) {
          delete c.css[p];
          deltas++;
        }
    }
  }

  // the parts, root first
  // a recipe only a responsive swap adopts (no within reads it, no axis has its variants) has its declarations under the swap's breakpoint: it is not a part
  const dead = new Set([...swapTargets].filter((r) => partOf(r) === r && !readWithin.has(r) && modifierOf(r) === undefined && map.instances?.[r] === undefined && ![...axisOfVariant.keys()].some((k) => k.startsWith(`${r}.`))));
  for (const r of dead) itemsOut.push({ kind: "done", path: ["components", comp], from: ["components", "recipes", comp, r], what: `${r} is only adopted by a responsive swap: its declarations are written under that breakpoint, so it is not a part of ${comp}`, fix: "", entries: [] });
  const parts = new Map<string, Content[]>();
  if (map.root === undefined && rootAxisName === undefined) parts.set("root", []);
  for (const c of contents) if (!dead.has(c.part)) parts.set(c.part, [...(parts.get(c.part) ?? []), c]);
  const order = ["root", ...[...parts.keys()].filter((p) => p !== "root")];
  const out: Dict = {};
  const axes: Dict = {};
  // an axis is written as a map of values (`size: { $default: "md", sm: {}, md: {} }`, components/05): the content of a value stays in the entries that read it, and a child removes a value by `null` on it
  const pAxes: Dict = isObj(look.parent?.["axes"]) ? (look.parent!["axes"] as Dict) : {};
  const valueMap = (values: readonly (string | true)[], def: string | undefined): Dict => ({ ...(def !== undefined && { $default: def }), ...Object.fromEntries(values.filter((v) => v === def).map((v) => [String(v), {}])), ...Object.fromEntries(values.filter((v) => v !== def).map((v) => [String(v), {}])) });
  for (const [a, d] of axisDecl) {
    if (nulled.has(a)) continue;
    if (look.parent !== undefined && a in pAxes) {
      // the parent has the axis: the child declares only the values the parent lacks
      const have = axisValues(pAxes[a]).values;
      const added = d.values.filter((v) => !have.includes(v));
      if (added.length > 0) axes[a] = valueMap(added, undefined);
      continue;
    }
    axes[a] = d.default === undefined ? d.values : valueMap(d.values, d.default);
  }
  // an axis a child removes values of (a variant that is `null`, Q1232): `null` on the value, the way a token is removed (child-themes/03); the parent's entries that read the value go with it
  for (const [a, values] of nulled) {
    // one line for the report: the value goes with what it holds, and with every rule of the parent that reads it (core drops those with a note)
    itemsOut.push({ kind: "done", path: ["components", comp, "axes", a], from: ["components", "recipes", comp], what: `${values.length === 0 ? `the axis ${a}` : `the axis value${values.length > 1 ? "s" : ""} ${a}=${values.join(", ")}`} ${values.length > 1 ? "are" : "is"} null: the parent's content of ${values.length === 0 ? "it" : "them"}, and any rule of the parent that reads ${values.length === 0 ? "it" : "them"}, goes with ${values.length === 0 ? "it" : "them"}`, fix: "", entries: [] });
    if (values.length === 0) {
      axes[a] = null;
      continue;
    }
    const pa = pAxes[a];
    const shape = Array.isArray(pa) || (isObj(pa) && Array.isArray(pa["values"]));
    if (look.parent !== undefined && shape) {
      // a parent that wrote the axis as a list takes the list of what stays (core removes a value by `null` only from a map of values)
      const have = axisValues(pa);
      const stays = have.values.filter((v) => !values.includes(v as string));
      axes[a] = have.default !== undefined ? { values: stays, default: have.default } : stays;
    } else axes[a] = Object.fromEntries(values.map((v) => [v, null]));
  }
  const merges: Merge[] = [];
  const partsOut: Dict = {};
  const valueContent = new Map<string, Map<string, Map<string, Dict>>>();
  const readers = new Map<string, Set<string>>();
  for (const p of order) {
    if (!parts.has(p)) continue;
    // the entries of the mixins the part uses (at its base or under an axis value), which 0.1 printed before the part's own
    const more = parts.get(p)!.flatMap((c) =>
      c.use.flatMap((u) => [...(look.entries?.(u) ?? [])].filter((e) => Object.keys(e.cond).length > 0).map((e) => ({ ...e, cond: isObj(c.cond["axis"]) ? { ...e.cond, axis: c.cond["axis"] } : e.cond }))),
    );
    const here = order.length === 1 ? ["components", comp] : ["components", comp, "parts", p];
    const { combos: made } = combinationEntries(parts.get(p)!, look.aliases ?? new AliasBook(), more);
    for (const c of made) {
      parts.get(p)!.push(c.entry);
      tied++;
      itemsOut.push(comboItem(c, here));
    }
    const { out: content, merges: m, lost, values } = emit(parts.get(p)!, (a) => axisDecl.get(a)?.default !== undefined);
    // each axis value's content, kept per part until the carriers are known (ADR 0004 decision 1, Q398, Q1338)
    for (const [a, vs] of Object.entries(values)) for (const [v, c] of Object.entries(vs)) (((valueContent.get(a) ?? valueContent.set(a, new Map()).get(a)!).get(p) ?? valueContent.get(a)!.set(p, new Map()).get(p)!) as Map<string, Dict>).set(v, c);
    for (const c of parts.get(p)!) {
      const ax = c.cond["axis"];
      if (isObj(ax)) for (const a of Object.keys(ax)) (readers.get(a) ?? readers.set(a, new Set()).get(a)!).add(p);
    }
    merges.push(...m);
    for (const l of lost) unread.push({ from: l.from, why: "vars or use in a pseudo block", fix: "move them to the part, or write the pseudo-element's declarations as css" });
    const instance = map.instances?.[p];
    partsOut[p] = { ...(instance !== undefined && { instance }), ...content };
  }
  // the carriers (Q1338): the parts the axis's values sit on in 0.1, and any part that reads it or holds a value's content; `{root}` writes none (root is the default carrier)
  const rootPlace = (a: string, onParts: Map<string, Map<string, Dict>> | undefined): void => {
    // the root carries it: the root's content directly, another part's under `parts`
    for (const [p, vs] of onParts ?? [])
      for (const [v, c] of vs) {
        const slot = (((axes[a] ??= {}) as Dict)[v] ??= {}) as Dict;
        if (p === "root") Object.assign(slot, c);
        else ((slot["parts"] ??= {}) as Dict)[p] = c;
      }
  };
  for (const a of new Set([...valueContent.keys(), ...carriers.keys()])) {
    const onParts = valueContent.get(a);
    const inParent = look.parent !== undefined && a in pAxes;
    if (nulled.has(a)) {
      rootPlace(a, onParts);
      continue;
    }
    if (look.child === true && (look.parent === undefined || inParent)) {
      // a child writes no carrier of its own: the parent's stands (read from the parent when it is known)
      const pa = inParent ? pAxes[a] : undefined;
      const pc = isObj(pa) ? (pa["part"] ?? pa["$part"]) : undefined;
      const declaredHere = carriers.get(a) ?? [];
      if (look.parent === undefined && !(declaredHere.length === 0 || (declaredHere.length === 1 && declaredHere[0] === "root")))
        itemsOut.push({ kind: "check", path: ["components", comp, "axes", a], from: ["components", "recipes", comp], what: `the axis ${a} sits on ${declaredHere.join(", ")} in 0.1, and this child's parent is not known: its content is written in root form and no carrier is written`, fix: `the carrier is the parent's (part / $part of its axis ${a}): move the content to it by hand, or migrate with --parent <the migrated parent>`, entries: [] });
      if (typeof pc === "string" && pc !== "root") {
        for (const [p, vs] of onParts ?? [])
          for (const [v, c] of vs) {
            if (p === pc) Object.assign((((axes[a] ??= {}) as Dict)[v] ??= {}) as Dict, c);
            else unread.push({ from: ["components", "recipes", comp], why: `the axis ${a} is carried by ${pc} in the parent, and this child sets its value ${v} on ${p}: that content is left out`, fix: `write it by hand under the value, or add ${p} to the parent's carriers` });
          }
      } else if (Array.isArray(pc)) {
        for (const [p, vs] of onParts ?? [])
          for (const [v, c] of vs) {
            if (pc.includes(p)) {
              const slot = (((axes[a] ??= {}) as Dict)[v] ??= {}) as Dict;
              ((slot["parts"] ??= {}) as Dict)[p] = c;
            }
            else unread.push({ from: ["components", "recipes", comp], why: `the axis ${a} is carried by ${pc.join(", ")} in the parent, and this child sets its value ${v} on ${p}: that content is left out`, fix: `write it by hand, or add ${p} to the parent's carriers` });
          }
      } else rootPlace(a, onParts);
      continue;
    }
    const declared = carriers.get(a) ?? [];
    const mine = declared.length === 0 || (declared.length === 1 && declared[0] === "root");
    const all = mine ? [] : [...new Set([...declared, ...order.filter((p) => readers.get(a)?.has(p) === true || onParts?.has(p) === true)])].filter((p) => parts.has(p));
    const valued = axisDecl.get(a)?.default !== undefined;
    if (all.length === 0) {
      rootPlace(a, onParts);
      continue;
    }
    const one = all.length === 1;
    const carrier = one ? all[0]! : all;
    for (const [p, vs] of onParts ?? [])
      for (const [v, c] of vs) {
        const slot = (((axes[a] ??= {}) as Dict)[v] ??= {}) as Dict;
        if (one) Object.assign(slot, c);
        else ((slot["parts"] ??= {}) as Dict)[p] = c;
      }
    if (valued) {
      const { $default, ...rest } = axes[a] as Dict;
      axes[a] = { ...($default !== undefined && { $default }), $part: carrier, ...rest };
    } else axes[a] = { values: [true], part: carrier };
  }
  // `null` above a variant (a child over a parent) is `null` at the 0.2 path of what it removes: a recipe is a part, `states` and `css` stay the names they have, `responsive` is `at`; a key with no 0.2 path is listed
  const nullParts: string[] = [];
  const keyPath: Record<string, string> = { css: "css" };
  for (const [name, item] of Object.entries(items)) {
    if (item === null) {
      nullParts.push(name);
      continue;
    }
    if (!isObj(item)) continue;
    for (const [k, v] of Object.entries(item)) {
      if (v !== null) continue;
      const shown = ["components", "recipes", comp, name, k];
      // the parent's own part (a flat parent has the root in its top): `states` and `css` are nulled key by key, the parent's keys (0.2 takes null on an entry, not on the group)
      const pPart = isObj(look.parent?.["parts"]) ? (look.parent!["parts"] as Dict)[name] : name === "root" || name === map.root ? look.parent : undefined;
      const held = isObj(pPart) && isObj(pPart[keyPath[k] ?? k]) ? Object.keys(pPart[keyPath[k] ?? k] as Dict) : [];
      if (keyPath[k] !== undefined && held.length > 0) {
        const part = (partsOut[name] ??= {}) as Dict;
        part[keyPath[k]!] = Object.fromEntries(held.map((x) => [x, null]));
      } else
        unread.push({ from: shown, why: `null removes ${k} of ${name} in 0.1, and 0.2 cannot remove ${k === "css" ? "css without the parent's declarations (migrate with --parent <the migrated parent>)" : `${k}: null is not accepted, and a state's block cannot be null either`}` });
    }
  }
  // a part a child removes is no carrier any more: the parent's axis it alone carried goes with it (0.1: the recipe's classes went), one it shared with another part is listed
  for (const n of nullParts)
    for (const [a, pa] of Object.entries(pAxes)) {
      const c = isObj(pa) ? (pa["part"] ?? pa["$part"]) : undefined;
      if (c === n && !(a in (map.axes ?? {}))) {
        unread.push({ from: ["components", "recipes", comp, n], why: `the axis ${a} is carried by the part ${n}, which is null, and the axis comes from modifier recipes 0.1 keeps (only the part is removed)`, fix: `remove the axis ${a} by hand if it goes with ${n}, or give it another carrier` });
      } else if (c === n) {
        axes[a] = null;
        itemsOut.push({ kind: "done", path: ["components", comp, "axes", a], from: ["components", "recipes", comp, n], what: `the axis ${a} is carried by the part ${n}, which is null: the axis goes with it`, fix: "", entries: [] });
      } else if (Array.isArray(c) && c.includes(n)) unread.push({ from: ["components", "recipes", comp, n], why: `the axis ${a} is carried by ${c.join(", ")}, and ${n} is null: its attribute is no longer written on ${n}, but the axis stays declared with ${n} as a carrier`, fix: `write the axis again by hand without ${n}` });
    }
  // something an earlier patch removed and a later one wrote again: 0.1 replaced the parent's whole there, which core says with `$replace: true` on an axis value, a part or a component (Q1276)
  let replaceComponent = false;
  const replaceParts = new Set<string>();
  for (const path of look.readded ?? []) {
    if (path[0] !== "components" || path[1] !== "recipes" || path[2] !== comp) continue;
    if (path.length === 3) replaceComponent = true;
    else if (path.length === 4) replaceParts.add(partOf(path[3]!));
    else if (path.length === 6 && path[4] === "variants") {
      const v = path[5]!;
      const a = Object.keys(pAxes).find((k) => axisValues(pAxes[k]).values.includes(v));
      const cur = a === undefined ? undefined : (axes[a] as Dict | undefined)?.[v];
      if (a !== undefined && isObj(cur) && isObj(pAxes[a]) && (pAxes[a] as Dict)[v] !== undefined) (axes[a] as Dict)[v] = { $replace: true, ...cur };
    }
  }
  if (Object.keys(axes).length > 0) out["axes"] = axes;
  // what a child's patch replaces or removes inside an item, against the parent's part (0.1: a `states` list replaces the parent's; `pseudo.before: null` removes the block; a variant's `states`/`css` null removes them)
  const parentPart = (name: string): Dict | undefined => {
    const pp = isObj(look.parent?.["parts"]) ? (look.parent!["parts"] as Dict)[name] : name === "root" || name === map.root ? look.parent : undefined;
    return isObj(pp) ? pp : undefined;
  };
  for (const [name, item] of Object.entries(items)) {
    if (!isObj(item)) continue;
    const pp = parentPart(name);
    const read = (partsOut[name] ?? {}) as Dict;
    const here = new Proxy({} as Dict, { get: (_t, k: string) => read[k], set: (_t, k: string, v) => (((partsOut[name] ??= {}) as Dict)[k] = v, true), has: (_t, k: string) => k in read });
    const cannot = (from: (string | number)[], what: string): void => void unread.push({ from, why: `${what}: core takes neither null nor $replace on a state's block, only on its declarations`, fix: "write the state with the declarations you want, or leave it" });
    if (Array.isArray(item["states"]) && pp !== undefined && isObj(pp["states"])) {
      // the child's list replaced the parent's in 0.1: each declaration of a parent state that the child's own state lacks is null (core cannot remove a state's block)
      const mine = isObj(here["states"]) ? (here["states"] as Dict) : {};
      for (const [st, blk] of Object.entries(pp["states"])) {
        if (!isObj(blk)) continue;
        const had = isObj(mine[st]) && isObj((mine[st] as Dict)["css"]) ? ((mine[st] as Dict)["css"] as Dict) : {};
        const gone = isObj(blk["css"]) ? Object.keys(blk["css"]).filter((k) => !(k in had)) : [];
        if (gone.length > 0) {
          const states = ((here["states"] ??= {}) as Dict);
          const into = ((states[st] ??= {}) as Dict);
          into["css"] = { ...Object.fromEntries(gone.map((k) => [k, null])), ...(isObj(into["css"]) ? into["css"] : {}) };
        }
        if (Object.keys(blk).some((k) => k !== "css")) cannot(["components", "recipes", comp, name, "states"], `the ${st} state of ${name} has more than declarations (${Object.keys(blk).filter((k) => k !== "css").join(", ")}), and the child's states list replaces the parent's in 0.1`);
      }
    }
    if (isObj(item["pseudo"]))
      for (const [pn, pv] of Object.entries(item["pseudo"])) {
        if (pv !== null) continue;
        const pb = isObj(pp?.["pseudo"]) ? (pp!["pseudo"] as Dict)[pn] : undefined;
        if (!isObj(pb)) {
          unread.push({ from: ["components", "recipes", comp, name, "pseudo", pn], why: `null removes the ${pn} block of ${name} in 0.1, and the parent's is not known here`, fix: "migrate with --parent <the migrated parent>" });
          continue;
        }
        const block = (((here["pseudo"] ??= {}) as Dict)[pn] ??= {}) as Dict;
        if (isObj(pb["css"])) block["css"] = Object.fromEntries(Object.keys(pb["css"]).map((k) => [k, null]));
        if (isObj(pb["when"]) || (Array.isArray(pb["when"]) && pb["when"].length > 0)) unread.push({ from: ["components", "recipes", comp, name, "pseudo", pn], why: `the parent's ${pn} block of ${name} has entries under conditions, which null cannot remove`, fix: "remove them by condition in the written theme" });
      }
    if (isObj(item["variants"]))
      for (const [v, delta] of Object.entries(item["variants"])) {
        if (!isObj(delta)) continue;
        const a = Object.keys(pAxes).find((k) => axisValues(pAxes[k]).values.includes(v));
        const pv = a === undefined ? undefined : (pAxes[a] as Dict)[v];
        if (delta["css"] === null) {
          if (a !== undefined && isObj(pv) && isObj(pv["css"])) {
            const slot = ((((axes[a] ??= {}) as Dict)[v] ??= {}) as Dict);
            slot["css"] = { ...Object.fromEntries(Object.keys(pv["css"]).map((k) => [k, null])), ...(isObj(slot["css"]) ? slot["css"] : {}) };
          } else unread.push({ from: ["components", "recipes", comp, name, "variants", v, "css"], why: `null removes the css of ${v} in 0.1, and the parent's value is not known here`, fix: "migrate with --parent <the migrated parent>" });
        }
        if (delta["states"] === null) {
          // a state's block cannot be null: each declaration of the parent's states of this value is
          const ps = isObj(pv) && isObj(pv["states"]) ? (pv["states"] as Dict) : undefined;
          if (ps === undefined) {
            if (look.parent === undefined) unread.push({ from: ["components", "recipes", comp, name, "variants", v, "states"], why: `null removes the states of ${v} in 0.1, and the parent's value is not known here`, fix: "migrate with --parent <the migrated parent>" });
          } else {
            const slot = ((((axes[a!] ??= {}) as Dict)[v] ??= {}) as Dict);
            const states = ((slot["states"] ??= {}) as Dict);
            for (const [st, blk] of Object.entries(ps)) {
              if (isObj(blk) && isObj(blk["css"])) states[st] = { css: Object.fromEntries(Object.keys(blk["css"]).map((k) => [k, null])) };
              if (isObj(blk) && Object.keys(blk).some((k) => k !== "css")) cannot(["components", "recipes", comp, name, "variants", v, "states", st], `the ${st} state of ${v} has more than declarations`);
            }
          }
        }
        if (delta["pseudo"] === null) unread.push({ from: ["components", "recipes", comp, name, "variants", v, "pseudo"], why: `null removes the pseudo-elements of ${v} in 0.1, and 0.2 takes null on a pseudo block's declarations only`, fix: "null each declaration in the written theme" });
      }
  }
  for (const n of nullParts) partsOut[n] = null;
  if (Object.keys(axes).length > 0) out["axes"] = axes;
  // a part the child writes nothing for is not written
  for (const [n, v] of Object.entries(partsOut)) if (isObj(v) && Object.keys(v).length === 0 && !replaceParts.has(n) && look.parent !== undefined) delete partsOut[n];
  for (const n of replaceParts) if (isObj(partsOut[n])) partsOut[n] = { $replace: true, ...(partsOut[n] as Dict) };
  const rootReplaced = replaceParts.has("root") && !isObj(look.parent?.["parts"]);
  if (order.length === 1 && partsOut["root"] !== undefined && nullParts.length === 0 && !isObj(look.parent?.["parts"])) Object.assign(out, partsOut["root"]);
  else if (Object.keys(partsOut).length > 0 || look.parent === undefined) out["parts"] = partsOut;
  if (replaceComponent || rootReplaced) out["$replace"] = true;
  const instancesOf: Record<string, string> = Object.fromEntries(Object.entries(partsOut).flatMap(([n, v]) => (isObj(v) && typeof v["instance"] === "string" ? [[n, v["instance"]] as [string, string]] : [])));
  const plan: WinnerPlan = {
    component: comp,
    parts: order.filter((p) => parts.has(p)),
    single: order.length === 1,
    axes: Object.fromEntries([...axisDecl].filter(([a]) => !nulled.has(a)).map(([a, d]) => [a, { values: d.values, ...(d.default !== undefined && { default: d.default }) }])),
    variants: variantPlan,
    rules: snapshot.filter((r) => !dead.has(r.part)),
    ...(Object.keys(instancesOf).length > 0 && { instances: instancesOf }),
  };
  const axisClasses: AxisClass[] = [...modGroups]
    .flatMap(([axis, list]) => list.map((x) => ({ component: comp, recipe: x.recipe, axis, value: modifierAxis(x.recipe)!.value === true ? (true as const) : x.value, part: partOf(x.recipe) })));
  return { out: clone(out), axisClasses, hoisted, swaps, withins, combos: tied, deltas, merges, unread, items: itemsOut, plan };
}
