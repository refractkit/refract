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
import type { Combination } from "./states.js";
import type { Content, Merge } from "./emit.js";
import type { ComponentAxes, Ctx, Dict, Pass, Segment } from "../types.js";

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
    let merged = 0;
    let combos = 0;
    // two states at one place that set a property differently (Q1254): the combination entry with 0.1's winner, and a `done` line for it
    const tie = (list: Content[], path: readonly Segment[]): void => {
      const { combos: made, uncovered } = combinationEntries(list, aliases);
      for (const c of made) {
        list.push(c.entry);
        combos++;
        ctx.item(comboItem(c, path));
      }
      for (const u of uncovered) ctx.item({ kind: "check", path, from: u.from, what: u.text, fix: `write the entry for both, setting ${u.props.join(", ")} as ${u.winner} did in 0.1`, entries: [] });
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
        if (!isObj(items)) continue;
        const out: Dict = {};
        for (const [name, item] of Object.entries(items)) {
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
          for (const [v, delta] of Object.entries(variants)) if (isObj(delta)) one(rawVariant(item, delta, v), `${name}-${v}`, [...from, "variants", v]);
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
      if (!isObj(items)) continue;
      const map: ComponentAxes = ctx.axes?.[comp] ?? {};
      const built = component(comp, items, map, {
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
      combos += built.combos;
      for (const m of built.merges) {
        merged++;
        overlap(["components", comp], m);
      }
      listUnread(["components", comp], built.unread);
      for (const i of built.items) ctx.item(i);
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
const toContent = (e: Entry): Content => ({ cond: e.cond, ...(e.pseudo !== undefined && { pseudo: e.pseudo }), ...(e.order !== undefined && { order: e.order }), css: e.css, vars: e.vars, use: e.use, from: e.from });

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
  const partOf = (r: string, seen = new Set<string>()): string => {
    if (r === map.root || rootMembers.includes(r)) return "root";
    const m = map.modifiers?.[r];
    if (m !== undefined && !seen.has(r)) return partOf(m.part, new Set([...seen, r]));
    return r;
  };
  // the axis each `<recipe>.<variant>` is a value of
  const axisOfVariant = new Map<string, { axis: string; value: string | true }>();
  for (const [a, vals] of Object.entries(map.axes ?? {})) {
    const onOff = vals.length === 1 && defaults[a] === undefined;
    for (const v of vals) {
      const [r, bare] = v.includes(".") ? (v.split(".") as [string, string]) : [undefined, v];
      for (const rec of r !== undefined ? [r] : recipes.filter((x) => isObj((items[x] as Dict)["variants"]) && bare in ((items[x] as Dict)["variants"] as Dict))) axisOfVariant.set(`${rec}.${bare}`, { axis: a, value: onOff ? true : finalOf(rec, bare) });
    }
  }
  return { recipes, rename, defaults, rootAxisName, rootMembers, finalOf, memberName, modifierOf, partOf, axisOfVariant };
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
  const { recipes, defaults, rootAxisName, rootMembers, finalOf, memberName, modifierOf, partOf, axisOfVariant } = shape;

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
    else if (t.modifierOf(rec) !== undefined) axis[t.memberName(rec)] = true;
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
    const onOff = vals.length === 1 && defaults[a] === undefined;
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
    axisDecl.set(a, onOff ? { values: [true] } : { values: [def!, ...(finals as string[])], default: def! });
  }
  if (rootAxisName !== undefined) {
    // the default member, named by its 0.1 recipe or by its final name
    const d = defaults[rootAxisName] ?? rootMembers[0]!;
    const def = rootMembers.includes(d) ? memberName(d) : d;
    axisDecl.set(rootAxisName, { values: rootMembers.map(memberName), default: def });
  }
  for (const r of Object.keys(map.modifiers ?? {})) axisDecl.set(memberName(r), { values: [true] });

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
  for (const r of recipes) {
    const item = items[r] as Dict;
    const part = partOf(r);
    const axis: Dict = rootMembers.includes(r) ? { [rootAxisName!]: memberName(r) } : modifierOf(r) !== undefined ? { [memberName(r)]: true } : {};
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
      for (const [m, to] of Object.entries(map.modifiers ?? {})) if (m !== r && partOf(to.part) === part && isObj(items[m])) copy(items[m] as Dict, { [memberName(m)]: true });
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
      const css = Object.keys(first.css).filter((p) => rest.every((c) => p in c.css && canon(c.css[p]) === canon(first.css[p])) && !g.some((c) => usesProp(remaining(c), p)));
      const vars = Object.keys(first.vars).filter((p) => rest.every((c) => p in c.vars && canon(c.vars[p]) === canon(first.vars[p])));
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
      for (const [p, v] of Object.entries(c.css))
        if (p in baseCss && canon(baseCss[p]) === canon(v) && !usesProp(c, p)) {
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
  for (const [a, d] of axisDecl) axes[a] = d.default === undefined ? d.values : { values: [d.default, ...d.values.filter((v) => v !== d.default)], default: d.default };
  if (Object.keys(axes).length > 0) out["axes"] = axes;
  const merges: Merge[] = [];
  const partsOut: Dict = {};
  for (const p of order) {
    if (!parts.has(p)) continue;
    // the entries of the mixins the part uses (at its base or under an axis value), which 0.1 printed before the part's own
    const more = parts.get(p)!.flatMap((c) =>
      c.use.flatMap((u) => [...(look.entries?.(u) ?? [])].filter((e) => Object.keys(e.cond).length > 0).map((e) => ({ ...e, cond: isObj(c.cond["axis"]) ? { ...e.cond, axis: c.cond["axis"] } : e.cond }))),
    );
    const here = order.length === 1 ? ["components", comp] : ["components", comp, "parts", p];
    const { combos: made, uncovered } = combinationEntries(parts.get(p)!, look.aliases ?? new AliasBook(), more);
    for (const c of made) {
      parts.get(p)!.push(c.entry);
      tied++;
      itemsOut.push(comboItem(c, here));
    }
    for (const u of uncovered) itemsOut.push({ kind: "check", path: here, from: u.from, what: u.text, fix: `write the entry for both, setting ${u.props.join(", ")} as ${u.winner} did in 0.1`, entries: [] });
    const { out: content, merges: m, lost } = emit(parts.get(p)!);
    merges.push(...m);
    for (const l of lost) unread.push({ from: l.from, why: "vars or use in a pseudo block", fix: "move them to the part, or write the pseudo-element's declarations as css" });
    const instance = map.instances?.[p];
    partsOut[p] = { ...(instance !== undefined && { instance }), ...content };
  }
  if (order.length === 1 && partsOut["root"] !== undefined) Object.assign(out, partsOut["root"]);
  else out["parts"] = partsOut;
  return { out: clone(out), hoisted, swaps, withins, combos: tied, deltas, merges, unread, items: itemsOut };
}
