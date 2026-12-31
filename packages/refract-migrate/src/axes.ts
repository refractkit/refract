// The axis map and the drafted map (step 215b, ADR 0009 decision 5, step 203 §4, Q1114, Q1180, Q1199-Q1204).
//
// The map is keyed by 0.1 component name (the group under `components.recipes`, whose recipes become that component's parts); each value holds only the eight fixed keys, so no axis name can clash:
//   axes       { <axis>: [<variant>, ...] }       one axis: a 0.1 variant name, or "<recipe>.<variant>" when the bare name is declared by recipes of more than one part (Q1199). All values of an axis
//                                                 are variants of recipes of one part. The list never holds the base (Q1200).
//   root       "<recipe>"                          the recipe that becomes the root part
//   rootAxis   { <axis>: [<recipe>, ...] }         for a component with no root recipe, the axis its look alternatives form (exactly one axis)
//   modifiers  { <recipe>: { part, axis?, value? } } a recipe that joins another recipe's element: an on/off axis on that recipe's part. `part` names a 0.1 recipe (Q1199). Modifiers naming the same `axis` are the values
//                                                 of one axis (Q1337): `value` defaults to the recipe name without the prefix `<part>-<axis>-` (when it has it); one value is an on/off axis named `axis`, two or more a
//                                                 valued axis whose default is `defaults[axis]` (a new name, as for `axes`). A modifier without `axis` is an on/off axis named by the recipe. `rename` applies to the values.
//   defaults   { <axis>: <name> }                  for an axis of `axes`: the name of what the 0.1 base class stood for (a new name: not in the list, unique among the axis's final names; ADR 0004 decision 1).
//                                                 An axis of two or more values needs it; one value without it is an on/off axis. For the `rootAxis` axis: the member that is the default.
//   rename     { <variant>: <new> }                a value's new name (ADR 0002 decision 12); the key takes the forms of `axes`, or names a `rootAxis` recipe
//   fromModes  { <mode>: { part } }                a registry mode only this component reads, which becomes its axis on the part of that 0.1 recipe
//   instances  { <recipe>: <child component> }     a part that is a parent's layer on a nested component's root; never drafted (the theme alone cannot tell one from a part, question 58)
// A component the map lists is taken as written (a key it leaves out means none); one it leaves out is drafted (Q1201).
// Every axis the map defines gets its carrier from the parts its values sit on in 0.1 (Q1338): the part of each variant's recipe, each modifier's part, the `fromModes` part. `{root}` writes none; one other part
// is `part` (`$part`), and its values' content is that part's own; several parts are a carrier list, each value's content under `parts` keyed by the carrier names (ADR 0004 decision 1).
// An axis name may not be one of RESERVED (`migrate.axes-reserved`).
//
// `draftAxes` writes the modifiers of one axis as siblings named `<part>-<axis>-<value>` (rule 4a, Q1339, Q1340): named deltas of the longest recipe that prefixes them, grouped by `<axis>` ('<axis>-variant' for a reserved name).
// `checkAxes(map, raw01)` returns one message per fault (an error, with the map's path and "did you mean" where a name is near). `draftAxes(raw01)` applies 203 §4's nine rules, in order, per component,
// and writes one `axis-guess` item per entry it drafts, naming the rule and the evidence. It reads the 0.1 theme as plain data and nothing else: no markup.
import { kebab } from "@refractkit/core/adapter";
import type { Locator, Message } from "@refractkit/core/build";
import { formatPath, isObj } from "./path.js";
import type { AxisMap, ComponentAxes, Dict, ReportItem, Segment } from "./types.js";

export const AXIS_KEYS = ["axes", "root", "rootAxis", "modifiers", "defaults", "rename", "fromModes", "instances"] as const;
/** The names no axis may take: they are the props of a component's helper and its markup. */
export const RESERVED = ["as", "className", "style", "children", "ref", "key", "theme", "overrides", "instance", "unlayered", "forwardedAs", "css"] as const;
/** Whether an axis name is one of RESERVED, compared in kebab form as core does (`forwardedAs` and `forwarded-as`, `CSS` and `css`, `className` and `class-name`). */
export const isReservedAxis = (axis: string): boolean => RESERVED.some((r) => kebab(r) === kebab(axis));
/** Axis rule 3: two alternatives share at least this share of their properties. */
export const JACCARD = 0.64;
/** Rules 3-4 compare sets of at least this many properties. */
export const MIN_PROPS = 2;
/** Axis rule 5: a variant set inside one of these is the part's `size`, and the default is the member the set leaves out. */
export const SCALES: readonly (readonly string[])[] = [
  ["xs", "sm", "md", "lg", "xl", "2xl"],
  ["small", "medium", "large"],
];

// A component recipe's composition fields (`library/packages/refract/src/core/unknownKeys.ts` RECIPE_PAYLOAD.components): the other keys are `css`, `vars`, `modes`, `pseudo` and the structure (states, responsive, variants).
const COMPOSITION = ["colors", "typography", "layout", "effects", "borders"];
const SIZE = /^(display|position|width|height|minwidth|minheight|maxwidth|maxheight|size|inlinesize|blocksize)$/;
const PLACEMENT = /^(position|inset[a-z]*|top|right|bottom|left|grid[a-z]*)$/;

/** A recipe that sets a typography or a font property is a text part. */
const TEXT = (r: Recipe): boolean => [...r.props].some((k) => k === "$typography" || k.startsWith("font"));
const camel = (k: string): string => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const keys = (v: unknown): string[] => (isObj(v) ? Object.keys(v) : []);
const objs = (v: unknown): Dict[] => (Array.isArray(v) ? v.filter(isObj) : []);

interface Recipe {
  name: string;
  node: Dict;
  css: Dict;
  /** The camelCased `css` keys, and `$<field>` for each composition field: the property set the axis rules compare. */
  props: Set<string>;
  variants: string[];
  /** The registry modes its conditions read, with how many entries read each (its own and its variants'). */
  reads: Map<string, number>;
  /** The first segment of every `within`, `target` and `variant` its conditions name: the recipes it refers to. */
  mentions: Set<string>;
}
/** The registry modes of a mode value or list: `"size.sm"` is mode `size`; a bare value is the theme mode. */
export function modeNames(v: unknown): string[] {
  const list = Array.isArray(v) ? v : [v];
  return list.filter((x): x is string => typeof x === "string").map((x) => (x.includes(".") ? x.slice(0, x.indexOf(".")) : "theme"));
}
/** The recipe a `within` names in this component, in its three forms: `"root"`, `"root.compact"`, `"components:rating.root[.lg]"` (another component's is not a sibling). */
function withinOf(w: string, component: string): string | undefined {
  if (w.startsWith("components:")) {
    const [c, r] = w.slice("components:".length).split(".");
    return c === component ? r : undefined;
  }
  return w.split(".")[0];
}
function recipeOf(component: string, name: string, node: Dict): Recipe {
  const css = isObj(node["css"]) ? node["css"] : {};
  const props = new Set<string>([...Object.keys(css).map(camel), ...COMPOSITION.filter((k) => node[k] !== undefined).map((k) => `$${k}`)]);
  const reads = new Map<string, number>();
  const mentions = new Set<string>();
  const scan = (owner: Dict): void => {
    for (const list of [owner["states"], owner["responsive"]])
      for (const e of objs(list)) {
        for (const m of modeNames(e["mode"])) reads.set(m, (reads.get(m) ?? 0) + 1);
        if (typeof e["within"] === "string") {
          const w = withinOf(e["within"], component);
          if (w !== undefined) mentions.add(w);
        }
        for (const k of ["variant", "target"]) if (typeof e[k] === "string") mentions.add((e[k] as string).split(".")[0]!);
      }
  };
  scan(node);
  if (isObj(node["variants"])) for (const v of Object.values(node["variants"])) if (isObj(v)) scan(v);
  return { name, node, css, props, variants: keys(node["variants"]), reads, mentions };
}
/** The components of a 0.1 theme: the groups under `components.recipes`, in source order, each with its recipes. */
export function componentsOf(raw01: unknown): Map<string, Recipe[]> {
  const out = new Map<string, Recipe[]>();
  const groups = isObj(raw01) && isObj(raw01["components"]) ? raw01["components"]["recipes"] : undefined;
  if (!isObj(groups)) return out;
  for (const [name, g] of Object.entries(groups)) if (isObj(g)) out.set(name, Object.entries(g).filter((e): e is [string, Dict] => isObj(e[1])).map(([r, n]) => recipeOf(name, r, n)));
  return out;
}

/** Every mode name outside `components` (tokens' `modes` blocks and `responsive` entries, globals): what the tokens read. */
function tokenModes(raw01: Dict): Set<string> {
  const found = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (isObj(v))
      for (const [k, x] of Object.entries(v)) {
        if (k === "mode") for (const m of modeNames(x)) found.add(m);
        walk(x);
      }
  };
  for (const [k, v] of Object.entries(raw01)) if (k !== "components") walk(v);
  return found;
}
/** The modes a theme knows: the registry's, and the ones used (tokens, recipe conditions, a part's fixed `modes`): a mode is known by use. */
export function modeRegistry(raw01: Dict): Set<string> {
  const known = tokenModes(raw01);
  const reg = raw01["modes"];
  if (Array.isArray(reg)) known.add("theme");
  else for (const k of keys(reg)) if (k !== "nesting") known.add(k);
  for (const recs of componentsOf(raw01).values())
    for (const r of recs) {
      for (const m of r.reads.keys()) known.add(m);
      for (const m of keys(r.node["modes"])) known.add(m);
    }
  return known;
}

// ---- names ----

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length]!;
}
/** The nearest of `names` to `name`, when one is near enough to be a typo: one edit for a name of three letters or fewer, else a third of its length (at least two). */
export function nearest(name: string, names: readonly string[]): string | undefined {
  let best: string | undefined;
  let d = (name.length <= 3 ? 1 : Math.max(2, Math.floor(name.length / 3))) + 1;
  for (const n of names) {
    const x = distance(name, n);
    if (x < d) {
      d = x;
      best = n;
    }
  }
  return best;
}
const list = (names: readonly string[]): string => (names.length === 0 ? "none" : names.join(", "));
/** The first of plain, standard, standard-2, ... that is not taken. */
function fresh(taken: ReadonlySet<string>): string {
  if (!taken.has("plain")) return "plain";
  if (!taken.has("standard")) return "standard";
  for (let i = 2; ; i++) if (!taken.has(`standard-${i}`)) return `standard-${i}`;
}

// ---- check ----

/** The faults of an axis map against the 0.1 theme it is for, each an error at the map's path. An empty list is a map `migrate` takes. */
export function checkAxes(map: unknown, raw01: unknown, child = false): Message[] {
  const out: Message[] = [];
  const err = (code: string, path: readonly Segment[], problem: string, fix: string): void => void out.push({ code: `migrate.axes-${code}`, level: "error", path: formatPath(path), problem, fix });
  const said = (name: string, names: readonly string[]): string => {
    const n = nearest(name, names);
    return n === undefined ? `the names are ${list(names)}` : `did you mean ${JSON.stringify(n)}?`;
  };
  if (!isObj(map)) {
    err("shape", [], "the axis map must be an object keyed by component", "write { \"<component>\": { ... } }");
    return out;
  }
  const theme = isObj(raw01) ? raw01 : {};
  const comps = componentsOf(theme);
  const modes = modeRegistry(theme);
  for (const [name, entry] of Object.entries(map)) {
    const recs = comps.get(name);
    if (recs === undefined) {
      err("unknown-component", [name], `${JSON.stringify(name)} is no component of the theme`, said(name, [...comps.keys()]));
      continue;
    }
    if (!isObj(entry)) {
      err("shape", [name], "a component's entry must be an object of the axis map's keys", `write ${JSON.stringify(name)}: { "root": "<recipe>" }, for example`);
      continue;
    }
    checkEntry(name, entry, recs, comps, modes, err, said, child);
  }
  return out;
}

type Err = (code: string, path: readonly Segment[], problem: string, fix: string) => void;
function checkEntry(name: string, entry: Dict, recs: Recipe[], comps: Map<string, Recipe[]>, modes: ReadonlySet<string>, err: Err, said: (n: string, names: readonly string[]) => string, child = false): void {
  const recipes = recs.map((r) => r.name);
  const declaring = new Map<string, string[]>();
  for (const r of recs) for (const v of r.variants) (declaring.get(v) ?? declaring.set(v, []).get(v)!).push(r.name);
  const variantNames = [...declaring.keys()];
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
  for (const k of Object.keys(entry)) if (!(AXIS_KEYS as readonly string[]).includes(k)) err("unknown-key", [name, k], `${JSON.stringify(k)} is not a key of the axis map`, said(k, AXIS_KEYS));

  // roles: the root recipe(s), the modifiers, the instances
  const roots = new Set<string>();
  if (typeof entry["root"] === "string") roots.add(entry["root"]);
  const ra = entry["rootAxis"];
  const rootAxisName = isObj(ra) && Object.keys(ra).length === 1 ? Object.keys(ra)[0]! : undefined;
  const members = rootAxisName !== undefined && strings((ra as Dict)[rootAxisName]) ? ((ra as Dict)[rootAxisName] as string[]) : [];
  for (const m of members) roots.add(m);
  const modifiers = isObj(entry["modifiers"]) ? entry["modifiers"] : {};
  const instances = isObj(entry["instances"]) ? entry["instances"] : {};
  /** The part a recipe is on: the root's, the part of the recipe a modifier joins, else its own. */
  const partOf = (r: string, depth = 0): string => {
    if (roots.has(r)) return "root";
    const m = modifiers[r];
    return depth < 6 && isObj(m) && typeof m["part"] === "string" ? partOf(m["part"], depth + 1) : r;
  };

  const recipe = (path: readonly Segment[], v: unknown): void => {
    if (typeof v !== "string") err("shape", path, "a recipe is named by a string", "write the name of one of the component's recipes");
    else if (!recipes.includes(v)) err("unknown-recipe", path, `${JSON.stringify(v)} is no recipe of ${name}`, said(v, recipes));
  };
  if (entry["root"] !== undefined && entry["rootAxis"] !== undefined) err("root-and-axis", [name, "rootAxis"], "root and rootAxis are both written", "a component has a root recipe or an axis of look alternatives: keep one");
  if (entry["root"] !== undefined) recipe([name, "root"], entry["root"]);
  if (entry["rootAxis"] !== undefined) {
    if (!isObj(ra) || Object.keys(ra).length !== 1) err("shape", [name, "rootAxis"], "rootAxis holds exactly one axis", "write { \"<axis>\": [\"<recipe>\", ...] }");
    else {
      const v = (ra as Dict)[rootAxisName!];
      if (!strings(v) || v.length === 0) err("shape", [name, "rootAxis", rootAxisName!], "an axis is a list of recipes", "write [\"<recipe>\", ...]");
      else
        v.forEach((r, i) => {
          recipe([name, "rootAxis", rootAxisName!, i], r);
          if (v.indexOf(r) !== i) err("duplicate", [name, "rootAxis", rootAxisName!, i], `${JSON.stringify(r)} is listed twice in the axis ${rootAxisName}`, "list each recipe once");
        });
    }
  }

  // a variant as written -> the (recipe, variant) pairs it names; undefined with the fault said
  const pairsOf = (path: readonly Segment[], v: string): { recipe: string; variant: string }[] | undefined => {
    const dot = v.indexOf(".");
    if (dot > 0) {
      const r = v.slice(0, dot);
      const variant = v.slice(dot + 1);
      const rec = recs.find((x) => x.name === r);
      if (rec !== undefined && rec.variants.includes(variant)) return [{ recipe: r, variant }];
      err("unknown-variant", path, `${JSON.stringify(v)} is a variant of no recipe of ${name}`, said(v, recs.flatMap((x) => x.variants.map((y) => `${x.name}.${y}`))));
      return undefined;
    }
    const by = declaring.get(v);
    // a child's patch names only the variants it changes: the map lists the axis whole, and a value the patch does not name is the parent's
    if (by === undefined && child) return [];
    if (by === undefined) {
      err("unknown-variant", path, `${JSON.stringify(v)} is a variant of no recipe of ${name}`, `${said(v, variantNames)}`);
      return undefined;
    }
    if (new Set(by.map((r) => partOf(r))).size > 1) {
      err("ambiguous-variant", path, `${JSON.stringify(v)} is declared by the recipes ${by.join(", ")}, which are on different parts`, `write ${by.map((r) => JSON.stringify(`${r}.${v}`)).join(" or ")}`);
      return undefined;
    }
    return by.map((recipe) => ({ recipe, variant: v }));
  };
  const pairKey = (p: { recipe: string; variant: string }): string => `${p.recipe}.${p.variant}`;

  // rename: written form -> new name, over the pairs it names (and a rootAxis recipe's own name)
  const renamed = new Map<string, string>();
  if (entry["rename"] !== undefined) {
    if (!isObj(entry["rename"])) err("shape", [name, "rename"], "rename is an object of old → new", "write { \"base\": \"plain\" }");
    else
      for (const [from, to] of Object.entries(entry["rename"])) {
        if (typeof to !== "string" || to === "") {
          err("shape", [name, "rename", from], "the new name is a string", "write the new value name");
          continue;
        }
        if (members.includes(from) || isObj(modifiers[from])) {
          renamed.set(`recipe:${from}`, to);
          continue;
        }
        const ps = pairsOf([name, "rename", from], from);
        if (ps !== undefined) for (const p of ps) renamed.set(pairKey(p), to);
      }
  }

  const defaults = isObj(entry["defaults"]) ? entry["defaults"] : {};
  const axes = isObj(entry["axes"]) ? entry["axes"] : {};
  const seen = new Map<string, string>(); // pair -> axis
  if (entry["axes"] !== undefined && !isObj(entry["axes"])) err("shape", [name, "axes"], "axes is an object of axis → variants", "write { \"size\": [\"sm\", \"lg\"] }");
  for (const [axis, v] of Object.entries(axes)) {
    if (rootAxisName === axis) err("axis-twice", [name, "axes", axis], `${JSON.stringify(axis)} is an axis of axes and the rootAxis`, "name them apart");
    if (!strings(v) || v.length === 0) {
      err("shape", [name, "axes", axis], "an axis is a list of 0.1 variant names", "write [\"sm\", \"lg\"]");
      continue;
    }
    const parts = new Set<string>();
    const finals: string[] = [];
    const finalRecipe: (string | undefined)[] = []; // the recipe a final came from (undefined: a child's value no recipe declares)
    v.forEach((x, i) => {
      const path = [name, "axes", axis, i];
      const ps = pairsOf(path, x);
      if (ps === undefined) return;
      if (ps.length === 0) return void (finals.push(x), finalRecipe.push(undefined));
      for (const p of ps) {
        parts.add(partOf(p.recipe));
        const was = seen.get(pairKey(p));
        if (was !== undefined) err(was === axis ? "duplicate" : "variant-twice", path, was === axis ? `${JSON.stringify(x)} is listed twice in the axis ${axis}` : `${JSON.stringify(x)} is already in the axis ${was}`, "a variant is a value of one axis");
        seen.set(pairKey(p), axis);
      }
      finals.push(renamed.get(pairKey(ps[0]!)) ?? ps[0]!.variant);
      finalRecipe.push(ps[0]!.recipe);
    });
    if (parts.size > 1) err("two-parts", [name, "axes", axis], `the axis ${axis} holds variants of two parts (${[...parts].join(", ")})`, "one axis belongs to one part: split it into two axes, or write the recipe of each value");
    // Q1357: one value name may come from several alternatives of the rootAxis (each recipe once): they are one axis value
    const dup = finals.find((f, i) => {
      const first = finals.indexOf(f);
      if (first === i) return false;
      const from = finals.flatMap((g, j) => (g === f ? [finalRecipe[j]] : []));
      return !(from.every((r) => r !== undefined && members.includes(r)) && new Set(from).size === from.length);
    });
    if (dup !== undefined) err("duplicate", [name, "axes", axis], `two values of the axis ${axis} are named ${JSON.stringify(dup)}${renamed.size > 0 ? " (after rename)" : ""}`, "rename one of them");
    const d = defaults[axis];
    const distinct = new Set(finals).size; // a name from several root alternatives is one value (Q1357)
    if (d === undefined && distinct >= 2) err("needs-default", [name, "defaults", axis], `the axis ${axis} has ${distinct} values: name the value the base class stands for`, `write "defaults": { ${JSON.stringify(axis)}: "<name>" } with a name that is none of ${list(finals)}`);
    if (d !== undefined && (typeof d !== "string" || d === "")) err("shape", [name, "defaults", axis], "a default is the name of a value", "write a name");
    else if (typeof d === "string" && (finals.includes(d) || v.includes(d))) err("default-in-axis", [name, "defaults", axis], `${JSON.stringify(d)} is already a value of the axis ${axis}: the default names the base class, a value of its own`, `write a name that is none of ${list([...new Set([...finals, ...v])])}`);
  }
  // modifiers that name an axis: its values (Q1337)
  const reserved = (path: readonly Segment[], axis: string): void => {
    if (isReservedAxis(axis)) err("reserved", path, `${JSON.stringify(axis)} is reserved: an axis cannot take it (${RESERVED.join(", ")})`, `name it ${JSON.stringify(`${axis}-variant`)}`);
  };
  const grouped = new Map<string, { recipe: string; value: string }[]>();
  for (const [r, v] of Object.entries(modifiers)) {
    if (!isObj(v)) continue;
    const ax = v["axis"];
    if (v["axis"] === undefined) {
      if (v["value"] !== undefined) err("shape", [name, "modifiers", r, "value"], "value needs an axis: it names the modifier's value of that axis", "write \"axis\": \"<axis>\" too, or remove value");
      continue;
    }
    if (typeof ax !== "string" || ax === "") {
      err("shape", [name, "modifiers", r, "axis"], "axis is the name of the axis this modifier is a value of", "write a name");
      continue;
    }
    if (v["value"] !== undefined && (typeof v["value"] !== "string" || v["value"] === "")) {
      err("shape", [name, "modifiers", r, "value"], "value is the name of the value", "write a name");
      continue;
    }
    const part = typeof v["part"] === "string" ? v["part"] : "";
    const bare = typeof v["value"] === "string" ? v["value"] : r.startsWith(`${part}-${ax}-`) && r.length > part.length + ax.length + 2 ? r.slice(part.length + ax.length + 2) : r;
    (grouped.get(ax) ?? grouped.set(ax, []).get(ax)!).push({ recipe: r, value: renamed.get(`recipe:${r}`) ?? bare });
    const fm = isObj(entry["fromModes"]) ? entry["fromModes"] : {};
    if (ax in axes || ax === rootAxisName || ax in fm || Object.entries(modifiers).some(([r2, m2]) => isObj(m2) && m2["axis"] === undefined && (renamed.get(`recipe:${r2}`) ?? r2) === ax)) {
      const other = ax in axes ? "axes" : ax === rootAxisName ? "the rootAxis" : ax in fm ? "fromModes" : "a modifier";
      err("axis-twice", [name, "modifiers", r, "axis"], `${JSON.stringify(ax)} is an axis of ${other} and of this modifier`, "name them apart");
    }
    reserved([name, "modifiers", r, "axis"], ax);
  }
  for (const [ax, list] of grouped) {
    const finals = list.map((x) => x.value);
    // one value over several parts is fine (each part's content is that value's); the same value on one part twice is not
    list.forEach((x, i) => {
      if (list.findIndex((y) => y.value === x.value && partOf(y.recipe) === partOf(x.recipe)) !== i) err("duplicate", [name, "modifiers", x.recipe, "axis"], `two modifiers of the axis ${ax} have the value ${JSON.stringify(x.value)} on the part ${partOf(x.recipe)}`, "write value (or rename) to tell them apart");
    });
    const d = defaults[ax];
    const distinct = [...new Set(finals)];
    if (distinct.length >= 2 || d !== undefined) {
      if (d === undefined) err("needs-default", [name, "defaults", ax], `the axis ${ax} has ${distinct.length} values: name the value the base class stands for`, `write "defaults": { ${JSON.stringify(ax)}: "<name>" } with a name that is none of ${distinct.join(", ")}`);
      else if (typeof d === "string" && finals.includes(d)) err("default-in-axis", [name, "defaults", ax], `${JSON.stringify(d)} is already a value of the axis ${ax}: the default names the base class, a value of its own`, `write a name that is none of ${finals.join(", ")}`);
    }
  }
  for (const a of Object.keys(axes)) reserved([name, "axes", a], a);
  if (rootAxisName !== undefined) reserved([name, "rootAxis", rootAxisName], rootAxisName);
  for (const [r, v] of Object.entries(modifiers)) if (isObj(v) && v["axis"] === undefined) reserved([name, "modifiers", r], renamed.get(`recipe:${r}`) ?? r);
  if (isObj(entry["fromModes"])) for (const m of Object.keys(entry["fromModes"])) reserved([name, "fromModes", m], m);
  if (isObj(entry["defaults"]) || entry["defaults"] === undefined) {
    for (const [axis, v] of Object.entries(defaults)) {
      if (axis in axes || grouped.has(axis)) continue;
      if (axis === rootAxisName) {
        const finals = members.map((m) => renamed.get(`recipe:${m}`) ?? m);
        if (typeof v !== "string" || (!members.includes(v) && !finals.includes(v))) err("default-not-in-axis", [name, "defaults", axis], `${JSON.stringify(v)} is not a value of the axis ${axis} (${list(members)})`, "write one of its recipes");
        continue;
      }
      err("unknown-axis", [name, "defaults", axis], `${JSON.stringify(axis)} is no axis of ${name}`, said(axis, [...Object.keys(axes), ...grouped.keys(), ...(rootAxisName !== undefined ? [rootAxisName] : [])]));
    }
  } else err("shape", [name, "defaults"], "defaults is an object of axis → name", "write { \"size\": \"md\" }");
  if (rootAxisName !== undefined) {
    const finals = members.map((m) => renamed.get(`recipe:${m}`) ?? m);
    const dup = finals.find((f, i) => finals.indexOf(f) !== i && members.indexOf(members[i]!) === i);
    if (dup !== undefined) err("duplicate", [name, "rootAxis", rootAxisName], `two members of the axis ${rootAxisName} are named ${JSON.stringify(dup)} (after rename)`, "rename one of them");
  }

  // modifiers: a recipe that joins another recipe's element
  if (entry["modifiers"] !== undefined && !isObj(entry["modifiers"])) err("shape", [name, "modifiers"], "modifiers is an object of recipe → { part }", "write { \"square\": { \"part\": \"root\" } }");
  for (const [r, v] of Object.entries(modifiers)) {
    if (!recipes.includes(r)) err("unknown-recipe", [name, "modifiers", r], `${JSON.stringify(r)} is no recipe of ${name}`, said(r, recipes));
    const p = isObj(v) ? v["part"] : undefined;
    if (typeof p !== "string") {
      err("shape", [name, "modifiers", r], "this needs { \"part\": \"<recipe>\" }", "name the 0.1 recipe whose element it joins");
      continue;
    }
    if (!recipes.includes(p)) err("unknown-recipe", [name, "modifiers", r, "part"], `${JSON.stringify(p)} is no recipe of ${name}`, said(p, recipes));
    else if (p === r) err("modifier-role", [name, "modifiers", r, "part"], `${JSON.stringify(r)} cannot join itself`, "name another recipe");
    else if (isObj(modifiers[p])) err("modifier-role", [name, "modifiers", r, "part"], `${JSON.stringify(p)} is a modifier itself: a modifier joins a part`, `name the recipe ${JSON.stringify(p)} joins`);
    if (roots.has(r)) err("modifier-role", [name, "modifiers", r], `${JSON.stringify(r)} is the root: a root is not a modifier`, "remove it from modifiers, or from root");
    if (r in instances) err("modifier-role", [name, "modifiers", r], `${JSON.stringify(r)} is both a modifier and an instance`, "a recipe has one role");
  }
  // fromModes
  if (entry["fromModes"] !== undefined && !isObj(entry["fromModes"])) err("shape", [name, "fromModes"], "fromModes is an object of mode → { part }", "write { \"position\": { \"part\": \"root\" } }");
  else if (isObj(entry["fromModes"]))
    for (const [mode, v] of Object.entries(entry["fromModes"])) {
      if (!modes.has(mode)) err("unknown-mode", [name, "fromModes", mode], `${JSON.stringify(mode)} is no mode of the theme`, said(mode, [...modes]));
      const p = isObj(v) ? v["part"] : undefined;
      if (typeof p !== "string") err("shape", [name, "fromModes", mode], "this needs { \"part\": \"<recipe>\" }", "name the 0.1 recipe that carries the axis");
      else if (!recipes.includes(p)) err("unknown-recipe", [name, "fromModes", mode, "part"], `${JSON.stringify(p)} is no recipe of ${name}`, said(p, recipes));
    }
  // instances
  if (entry["instances"] !== undefined && !isObj(entry["instances"])) err("shape", [name, "instances"], "instances is an object of recipe → child component", "write { \"item\": \"button\" }");
  for (const [r, child] of Object.entries(instances)) {
    if (!recipes.includes(r)) err("unknown-recipe", [name, "instances", r], `${JSON.stringify(r)} is no recipe of ${name}`, said(r, recipes));
    if (typeof child !== "string" || !comps.has(child)) err("unknown-child", [name, "instances", r], `${JSON.stringify(child)} is no component of the theme`, typeof child === "string" ? said(child, [...comps.keys()]) : "write the name of a component");
  }
}

// ---- draft ----

const jaccard = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => {
  const i = [...a].filter((x) => b.has(x)).length;
  const u = a.size + b.size - i;
  return u === 0 ? 1 : i / u;
};
const subset = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => [...a].every((x) => b.has(x));

export interface DraftOptions {
  /** The 0.1 theme's file, as the report names it. */
  file?: string;
  locate?: Locator;
  /** Components the draft leaves alone (the ones a given map lists). */
  skip?: ReadonlySet<string>;
}
export interface Draft {
  map: AxisMap;
  items: ReportItem[];
}

/** Drafts the axis map from the theme alone: the entries and one `axis-guess` item for each. Deterministic, in the theme's source order. */
export function draftAxes(raw01: unknown, options: DraftOptions = {}): Draft {
  const map: AxisMap = {};
  const items: ReportItem[] = [];
  if (!isObj(raw01)) return { map, items };
  const comps = componentsOf(raw01);
  // a mode that tokens read, or that two components read, is not one component's
  const readBy = new Map<string, Set<string>>();
  for (const [c, recs] of comps) for (const r of recs) for (const m of r.reads.keys()) (readBy.get(m) ?? readBy.set(m, new Set()).get(m)!).add(c);
  const byTokens = tokenModes(raw01);

  for (const [comp, recs] of comps) {
    if (options.skip?.has(comp) === true) continue;
    const entry: ComponentAxes = {};
    const guess = (rule: string, path: readonly Segment[], from: readonly Segment[], what: string, fix: string): void => {
      const line = options.locate?.(formatPath(from), "key")?.line;
      items.push({ kind: "axis-guess", path: formatPath(path), source: { ...(options.file !== undefined && { file: options.file }), ...(line !== undefined && { line }) }, what: `rule ${rule}: ${what}`, fix, entries: [] });
    };
    const compPath = ["components", comp];
    const compFrom = ["components", "recipes", comp];
    const recipeFrom = (r: string): string[] => ["components", "recipes", comp, r];
    const edit = (key: string): string => `run refract migrate <file> --draft-axes, edit axes.json (${comp}.${key}), then refract migrate <file> --axes axes.json`;
    const names = recs.map((r) => r.name);
    const root = new Set<string>();

    // rules 1-3: the root
    const named = ["root", "base", comp].find((n) => names.includes(n));
    if (recs.length === 1) {
      entry.root = recs[0]!.name;
      root.add(entry.root);
      guess("1 (one recipe)", compPath, recipeFrom(entry.root), `${JSON.stringify(entry.root)} is the component's only recipe, so it is root`, edit("root"));
    } else if (named !== undefined) {
      entry.root = named;
      root.add(named);
      guess("2 (named root)", compPath, recipeFrom(named), `the recipe ${JSON.stringify(named)} is named like a root (root, base or the component's name)`, edit("root"));
    } else {
      // rule 3: the largest group of look alternatives: every pair shares >= 0.64 of its properties (each set has two or more), none refers to another (Q1204)
      const refers = (a: Recipe, b: Recipe): boolean => a.mentions.has(b.name) || b.mentions.has(a.name);
      let best: Recipe[] = [];
      for (const seed of recs) {
        if (seed.props.size < MIN_PROPS) continue;
        const group = [seed];
        for (const r of recs) if (r !== seed && r.props.size >= MIN_PROPS && group.every((g) => jaccard(g.props, r.props) >= JACCARD && !refers(g, r))) group.push(r);
        if (group.length > best.length) best = group;
      }
      if (best.length >= 2) {
        const members = recs.filter((r) => best.includes(r)).map((r) => r.name);
        for (const n of members) root.add(n);
        entry.rootAxis = { kind: members };
        (entry.defaults ??= {})["kind"] = members[0]!;
        const rest = names.filter((n) => !root.has(n));
        guess("3 (alternatives)", compPath, compFrom, `${members.join(", ")} have no root and share at least ${JACCARD} of their properties (Jaccard) without referring to one another: one root axis kind, default ${members[0]}${rest.length > 0 ? `; ${rest.join(", ")} stay parts` : ""}`, edit("rootAxis"));
        // rule 7 on the alternatives: a recipe named base or default is renamed
        const taken = new Set(members.filter((m) => m !== "base" && m !== "default"));
        for (const m of members.filter((x) => x === "base" || x === "default")) {
          const to = fresh(taken);
          taken.add(to);
          (entry.rename ??= {})[m] = to;
          guess("7 (rename)", [...compPath, "parts", "root"], recipeFrom(m), `the alternative ${JSON.stringify(m)} is renamed ${to}${to === "plain" ? "" : "; plain was taken"}`, edit(`rename.${m}`));
        }
      }
    }

    // rule 4a (Q1339): sibling recipes: a recipe named `<P>-<axis>-<value>`, P the longest other recipe name that prefixes it, is a named delta of P; the deltas of one component sharing <axis> are the values of one axis
    const joins = new Map<string, string>();
    const sibGroups: { axis: string; from: string; members: string[]; values: string[] }[] = [];
    const siblings = new Map<string, { part: string; axis: string; value: string }>();
    for (const r of recs) {
      if (root.has(r.name)) continue;
      const p = names.filter((n) => n !== r.name && r.name.startsWith(`${n}-`)).reduce<string | undefined>((a, n) => (a === undefined || n.length > a.length ? n : a), undefined);
      if (p === undefined || (entry.rootAxis !== undefined && root.has(p))) continue; // a delta of a root alternative: its parent is an axis value, not a part
      const rest = r.name.slice(p.length + 1);
      const cut = rest.indexOf("-");
      if (cut < 1 || cut === rest.length - 1) continue;
      siblings.set(r.name, { part: p, axis: rest.slice(0, cut), value: rest.slice(cut + 1) });
    }
    // a name alone does not make a delta (`error-error-icon` is the child part icon of error): it also needs evidence that it sets a variant of P, and it is not a part itself (Q1339). Every test reads the full candidate list, so the order of the recipes does not matter.
    const key = (d: { axis: string; value: string }): string => `${d.axis}\0${d.value}`;
    const recOf = (n: string): Recipe => recs.find((x) => x.name === n)!;
    const hasChildren = (n: string): boolean => names.some((o) => o.startsWith(`${n}-`));
    const proof = new Map<string, string>();
    for (const [n, d] of siblings) {
      const rec = recOf(n);
      const parent = recOf(d.part);
      const peers = new Set([...siblings.values()].filter((o) => o.axis === d.axis).map((o) => o.value)).size;
      // its properties are a proper subset of P's (as rule 4), or the one property it swaps when it has a sibling value (label-type-nav, label-type-footer)
      if (rec.props.size >= 1 && subset(rec.props, parent.props) && (rec.props.size < parent.props.size || (rec.props.size === 1 && peers >= 2))) proof.set(n, `a property subset of ${JSON.stringify(d.part)}`);
      // a delta of the root, unless it sets a typography or a display: that is a child element named after the root (BEM: card-header, card-footer-actions)
      else if (root.has(d.part) && !TEXT(rec) && !rec.props.has("display")) proof.set(n, "a delta of the root");
    }
    const kept = new Map<string, string>();
    const skipped: string[] = [];
    const droppedParts = new Set<string>();
    for (const [n, d] of siblings) {
      if (hasChildren(n)) {
        droppedParts.add(n);
        skipped.push(`${JSON.stringify(n)} (has children: it is a part)`);
        continue;
      }
      // the same axis and value on another recipe that qualifies by itself and is no part backs a recipe that does not (collapsed-true on every part of a rail)
      const backer = [...siblings].find(([o, e]) => o !== n && key(e) === key(d) && proof.has(o) && !hasChildren(o))?.[0];
      const why = proof.get(n) ?? (backer !== undefined ? `backed by ${JSON.stringify(backer)}` : undefined);
      if (why === undefined) skipped.push(`${JSON.stringify(n)} (no evidence: not a property subset of ${JSON.stringify(d.part)}, not a delta of the root, no backing recipe)`);
      else kept.set(n, why);
    }
    for (const n of [...siblings.keys()]) if (!kept.has(n)) siblings.delete(n);
    if (skipped.length > 0) guess("4a (not drafted)", compPath, compFrom, `named like deltas (<part>-<axis>-<value>) but left as parts: ${skipped.join("; ")}`, edit("modifiers"));
    const groupsOf = new Map<string, string[]>();
    for (const [n, d] of siblings) (groupsOf.get(d.axis) ?? groupsOf.set(d.axis, []).get(d.axis)!).push(n);
    const used = new Set<string>(entry.rootAxis !== undefined ? Object.keys(entry.rootAxis) : []);
    for (const [axis, members] of groupsOf) {
      let final = axis;
      if (isReservedAxis(axis) || used.has(axis)) {
        final = `${axis}-variant`;
        for (let i = 2; used.has(final); i++) final = `${axis}-variant${i}`;
      }
      used.add(final);
      for (const n of members) {
        const d = siblings.get(n)!;
        (entry.modifiers ??= {})[n] = { part: d.part, axis: final, ...(final !== axis && { value: d.value }) };
        joins.set(n, d.part);
      }
      const values = [...new Set(members.map((n) => siblings.get(n)!.value))];
      if (values.length >= 2) (entry.defaults ??= {})[final] = fresh(new Set(values));
      sibGroups.push({ axis: final, from: axis, members, values });
    }
    // rule 4: modifiers: a recipe whose properties are a proper subset of exactly one other recipe's, with two or more properties there, that sets no display, position or size (Q1204); never one rule 4a took or dropped as a part
    const rule4 = new Map<string, string>();
    for (const r of recs) {
      if (root.has(r.name) || r.props.size < 1 || siblings.has(r.name) || droppedParts.has(r.name)) continue;
      const supers = recs.filter((o) => o !== r && o.props.size >= MIN_PROPS && subset(r.props, o.props));
      if (supers.length !== 1) continue;
      const o = supers[0]!;
      if (o.props.size === r.props.size) continue; // a mutual subset: the same properties, neither joins the other
      if ([...r.props].some((k) => SIZE.test(k.toLowerCase()))) continue;
      if (TEXT(o) && TEXT(r)) continue; // two text parts (both set a typography): the smaller one is a part of its own, not a modifier (b2bean: title, value, hint, meta); a colour-only modifier on a text part is drafted
      rule4.set(r.name, o.name);
      joins.set(r.name, o.name);
    }
    const partOf = (name: string, depth = 0): string => {
      if (root.has(name)) return "root";
      const j = joins.get(name);
      return j === undefined || depth > 5 ? name : partOf(j, depth + 1);
    };
    for (const g of sibGroups) {
      const first = g.members[0]!;
      const carriers = [...new Set(g.members.map((n) => siblings.get(n)!.part))];
      const many = g.members.length > 1;
      guess("4a (sibling recipes)", [...compPath, "parts", partOf(carriers[0]!)], recipeFrom(first), `${g.members.map((n) => JSON.stringify(n)).join(", ")} ${many ? "are named deltas" : "is a named delta"} of ${carriers.map((c) => JSON.stringify(c)).join(", ")} (<part>-${g.from}-<value>): one axis ${g.axis}, ${g.values.length > 1 ? `values ${g.values.join(", ")}, default ${JSON.stringify(entry.defaults?.[g.axis])}` : `on/off, value ${g.values[0]}`}${g.axis !== g.from ? `; ${g.from} is a reserved or taken axis name` : ""}; carriers ${carriers.join(", ")}; evidence: ${g.members.map((n) => `${JSON.stringify(n)} ${kept.get(n)}`).join(", ")}`, edit(`modifiers.${first}`));
    }
    for (const [m, to] of rule4) {
      (entry.modifiers ??= {})[m] = { part: to };
      guess("4 (an on/off switch)", [...compPath, "parts", partOf(to)], recipeFrom(m), `the properties of ${JSON.stringify(m)} are a subset of ${JSON.stringify(to)}'s only and it sets no display, position or size: an on/off axis on ${partOf(to)}`, edit(`modifiers.${m}`));
    }
    // a component with no root and no modifier matched no rule: its parts keep their variants as one axis each
    const bare = root.size === 0 && joins.size === 0;

    // rules 5-7: nested variants, their defaults and renames
    const declaring = new Map<string, string[]>();
    for (const r of recs) for (const v of r.variants) (declaring.get(v) ?? declaring.set(v, []).get(v)!).push(r.name);
    /** A variant as the map writes it: bare, unless recipes of another part declare it too. */
    const qual = (r: string, v: string): string => (!v.includes(".") && (declaring.get(v) ?? []).every((x) => partOf(x) === partOf(r)) ? v : `${r}.${v}`); // a name with a dot is written with its recipe: the map cuts a name at its first dot
    const taken = new Set<string>(used);
    const unique = (axis: string, part: string): string => {
      if (!taken.has(axis)) return axis;
      let n = `${part}-${axis}`;
      for (let i = 2; taken.has(n); i++) n = `${part}-${axis}${i}`;
      return n;
    };
    const drafted: { axis: string; base: string; recipes: string[]; part: string; values: string[] }[] = [];
    for (const r of recs) {
      if (r.variants.length === 0) continue;
      const part = partOf(r.name);
      const values = r.variants;
      const scale = SCALES.find((s) => values.length > 1 && values.every((v) => s.includes(v)));
      const onOff = !bare && values.length === 1 && values[0] !== "base" && values[0] !== "default";
      const base = bare ? "variant" : onOff ? values[0]! : scale !== undefined ? "size" : "variant";
      const how = bare ? "" : onOff ? `one variant: an on/off axis named ${JSON.stringify(base)}` : scale !== undefined ? `every value is in the scale ${scale.join(" ")}: the axis is size` : `${values.length === 1 ? "one variant named like a base" : `${values.length} variants`}: one axis named variant`;
      const same = (a: (typeof drafted)[number]): boolean => a.base === base && a.part === part && a.values.length === values.length && a.values.every((v) => values.includes(v));
      // root alternatives that share some variant names are one axis, also when one lacks a value (Q1357); a new value joins the list under the recipe's own name
      const overlap = (a: (typeof drafted)[number]): boolean => root.has(r.name) && a.part === part && a.recipes.every((x) => root.has(x)) && a.values.some((v) => values.includes(v)) && !values.some((v) => v === "base" || v === "default") && !a.values.some((v) => v === "base" || v === "default");
      const shared = drafted.find(same) ?? drafted.find((a) => a.values.length > 1 && overlap(a));
      if (shared !== undefined) {
        for (const v of values.filter((x) => !shared.values.includes(x))) {
          shared.values.push(v);
          entry.axes![shared.axis]!.push(qual(r.name, v));
        }
        shared.recipes.push(r.name);
        guess("5 (variants)", [...compPath, "parts", part], recipeFrom(r.name), `${JSON.stringify(r.name)} declares the same variants (${values.join(", ")}) as ${shared.recipes[0]}: one axis ${shared.axis}`, edit(`axes.${shared.axis}`));
        continue;
      }
      const axis = unique(base, part);
      taken.add(axis);
      drafted.push({ axis, base, recipes: [r.name], part, values });
      const written = values.map((v) => qual(r.name, v));
      if (onOff) {
        (entry.axes ??= {})[axis] = written;
        if (!bare) guess("5 (variants)", [...compPath, "parts", part], recipeFrom(r.name), how, edit(`axes.${axis}`));
        continue;
      }
      // rule 7 first: a variant named base or default is renamed (plain, else standard, ...); then rule 6: the base class gets a name of its own
      const finals = new Set(values.filter((v) => v !== "base" && v !== "default"));
      const renames: string[] = [];
      for (const v of values.filter((x) => x === "base" || x === "default")) {
        const to = fresh(finals);
        finals.add(to);
        (entry.rename ??= {})[qual(r.name, v)] = to;
        renames.push(`${JSON.stringify(v)} -> ${to}`);
      }
      let def: string | undefined;
      let missingScale = false;
      const sc = SCALES.find((s) => values.every((v) => s.includes(v)));
      if (sc !== undefined && values.length > 1) {
        const at = values.map((v) => sc.indexOf(v));
        const missing = sc.slice(Math.min(...at), Math.max(...at) + 1).filter((v) => !values.includes(v));
        if (missing.length === 1 && !finals.has(missing[0]!)) {
          def = missing[0]!;
          missingScale = true;
        }
      }
      def ??= fresh(finals);
      (entry.axes ??= {})[axis] = sc !== undefined && values.length > 1 ? [...values].sort((a, b) => sc.indexOf(a) - sc.indexOf(b)).map((v) => qual(r.name, v)) : written;
      (entry.defaults ??= {})[axis] = def;
      if (bare) continue;
      guess("5 (variants)", [...compPath, "parts", part], recipeFrom(r.name), `${how} (${values.join(", ")})`, edit(`axes.${axis}`));
      guess("6 (default)", [...compPath, "parts", part], recipeFrom(r.name), `the base class of ${JSON.stringify(r.name)} becomes the value ${JSON.stringify(def)} of the axis ${axis}${missingScale ? " (the one member of the scale the variants leave out)" : def === "plain" ? "" : "; plain was taken"}`, edit(`defaults.${axis}`));
      for (const rn of renames) guess("7 (rename)", [...compPath, "parts", part], recipeFrom(r.name), `the variant ${rn}${rn.endsWith("plain") ? "" : "; plain was taken"}`, edit(`rename`));
    }
    // Q1357: a variant the draft wrote as `<recipe>.<variant>` (another part declares the name too) names the pair of every root alternative that declares it, and a rename written for one pair goes to each of them;
    // a bare name already covers every recipe that declares it, so it is left as it is
    for (const a of drafted) {
      if (a.recipes.length < 2 || entry.rootAxis === undefined || !a.recipes.every((x) => root.has(x))) continue;
      const list = entry.axes?.[a.axis];
      if (list === undefined) continue;
      const declares = (x: string, v: string): boolean => recs.find((q) => q.name === x)?.variants.includes(v) === true;
      const split = (w: string): { r: string; v: string } | undefined => {
        const r = a.recipes.find((x) => w.startsWith(`${x}.`));
        return r === undefined ? undefined : { r, v: w.slice(r.length + 1) };
      };
      entry.axes![a.axis] = [...new Set(list.flatMap((w) => {
        const d = split(w);
        return d === undefined ? [w] : a.recipes.filter((x) => declares(x, d.v)).map((x) => `${x}.${d.v}`);
      }))];
      for (const [k, to] of Object.entries(entry.rename ?? {})) {
        const d = split(k);
        if (d !== undefined) for (const x of a.recipes) if (declares(x, d.v)) entry.rename![`${x}.${d.v}`] = to;
      }
    }
    // an unmatched component lists each of its axes too (every guess is listed)
    if (bare) {
      for (const a of drafted) guess("unmatched (variants)", [...compPath, "parts", a.part], recipeFrom(a.recipes[0]!), `the part ${a.part} keeps its variants (${a.values.join(", ")}) as one axis ${a.axis}, default ${JSON.stringify(entry.defaults?.[a.axis])}`, edit(`axes.${a.axis}`));
    }

    // rule 8: a registry mode only this component reads becomes its axis, on the recipe that reads it most
    for (const [mode, by] of readBy) {
      if (mode === "theme" || by.size !== 1 || !by.has(comp) || byTokens.has(mode)) continue;
      const readers = recs.filter((r) => r.reads.has(mode));
      const top = readers.reduce((a, b) => (b.reads.get(mode)! > a.reads.get(mode)! ? b : a));
      (entry.fromModes ??= {})[mode] = { part: top.name };
      guess("8 (one-component mode)", [...compPath, "parts", partOf(top.name)], recipeFrom(top.name), `the mode ${JSON.stringify(mode)} is read by no token and by no other component: an axis on ${partOf(top.name)}${readers.length > 1 ? ` (read by ${readers.map((r) => `${r.name} ${r.reads.get(mode)}x`).join(", ")}: the most reads win)` : ""}`, edit(`fromModes.${mode}`));
    }

    // rule 9: instances are never drafted; a part that only places itself is a candidate
    for (const r of recs) {
      if (joins.has(r.name) || root.has(r.name) || r.variants.length > 0) continue;
      const cssNames = Object.keys(r.css);
      const placed = cssNames.length > 0 && r.props.size === cssNames.length && cssNames.every((k) => PLACEMENT.test(camel(k).toLowerCase()) || (camel(k) === "display" && r.css[k] === "none"));
      if (placed) guess("9 (instance candidate)", [...compPath, "parts", partOf(r.name)], recipeFrom(r.name), `${JSON.stringify(r.name)} only places itself (${cssNames.join(", ")}): it may be a layer on a child's root; instances is never drafted, write it if so`, edit(`instances.${r.name}`));
    }

    if (bare) guess("unmatched", compPath, compFrom, `no rule matched ${comp} (${names.join(", ")}): each part keeps its variants as one axis named variant, and the component has no root`, edit("root"));
    // the entry in the map's key order
    const ordered: ComponentAxes = {};
    for (const k of AXIS_KEYS) if (entry[k] !== undefined) (ordered as Dict)[k] = entry[k];
    map[comp] = ordered;
  }
  return { map, items };
}
