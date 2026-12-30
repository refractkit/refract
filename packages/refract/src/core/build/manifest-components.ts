// `manifest.json`: components, elements and structures (ADR 0005 decision 2, `components.<name>` and `elements`; decision 8, `structures`; step 159 §2 for `styles.properties`; plan M1.T6.S9).
// Written by core from the model, the raw theme and the naming helper, whatever adapters are configured: the class side (a part's class string) comes from an adapter's `markup` hook when one prints it, else it is
// the anchor (composed, ADR 0005 decision 3). Every list is in the composed list's entry order (the mixins' contributions, then the part's own blocks in step 139 §1.2's expansion order), never the cascade's.
import { isPlain } from "../schema/builder.js";
import { attributeName, camel, className, componentVarName, kebab, mixinVarName, modeAttributeName, variableName } from "../names/index.js";
import { structureName } from "../names/structure.js";
import { composeEntries, readAxis } from "../model/components.js";
import { conditionKey, conditionText } from "../model/condition.js";
import { longhandsOf } from "../model/longhands.js";
import { bare } from "../model/paint.js";
import { siteOrder } from "../model/order.js";
import { stateRank, textOptions } from "../model/places.js";
import type { AxisInfo, Condition, Context, Declaration, Expr, Rule, SetsRef, ThemeModel, Token, Varying } from "../model/types.js";
import { walkExpr } from "./adapter-core.js";
import { overriddenOf, settingsOf } from "./overrides.js";
import type { Overridden, OverrideFacts, Read as VariableRead, Setting } from "./overrides.js";

type Dict = Record<string, unknown>;
const PROFILE = "com.refractkit.profile";

/** One entry of a part's composed list: its condition, its declarations (the mixins' first) and the declarations that depend on a mode, each at its place among them. */
export interface Item {
  readonly condition: Condition;
  readonly declarations: readonly Declaration[];
  readonly varying: readonly Varying[];
  readonly sets?: SetsRef;
}
const tokensOf = (model: ThemeModel): Map<string, Token> => new Map(model.tokens.map((t) => [t.path, t]));
const keyOf = (path: string, part: string | undefined): string => `${path}\u0000${part ?? ""}`;

/** Every part's and structure's composed list, by owner path and part: as the model holds them, with each `use` folded in as `compose` folds it, but in the composed list's order (not sorted by the cascade). */
export function listsOf(model: ThemeModel): Map<string, Item[]> {
  const groups = new Map<string, Rule[]>();
  for (const r of model.rules) if (r.owner.kind === "part" || r.owner.kind === "structural") groups.set(keyOf(r.owner.path, r.part), [...(groups.get(keyOf(r.owner.path, r.part)) ?? []), r]);
  const plain = (r: Rule): Item => ({ condition: bare(r.condition), declarations: r.declarations, varying: r.varying ?? [], ...(r.sets && { sets: r.sets }) });
  const composed = new Map<string, readonly { condition: Condition; declarations: readonly Declaration[] }[]>();
  if (model.rules.some((r) => r.use !== undefined && r.owner.kind === "part")) {
    const entries = model.rules.filter((r) => r.owner.kind === "mixin" || r.owner.kind === "part").map((r) => ({ owner: r.owner, ...(r.part !== undefined && { part: r.part }), condition: bare(r.condition), declarations: r.declarations, ...(r.use && { use: r.use }), ...(r.sets && { sets: r.sets }), source: r.source }));
    for (const p of composeEntries(entries, {}, model.context, { siteOrder: siteOrder(model.context) }).composed) if (p.owner.kind === "part") composed.set(keyOf(p.owner.path, p.part), p.entries);
  }
  const out = new Map<string, Item[]>();
  for (const [k, rules] of groups) {
    const es = rules.some((r) => r.use !== undefined) ? composed.get(k) : undefined;
    if (es === undefined) {
      out.set(k, rules.map(plain));
      continue;
    }
    const byId = new Map(rules.map((r) => [conditionKey(bare(r.condition)), r] as const));
    const seen = new Set<string>();
    const items = es.map((e): Item => {
      const id = conditionKey(e.condition);
      const r = byId.get(id);
      seen.add(id);
      if (r === undefined) return { condition: bare(e.condition), declarations: e.declarations, varying: [] };
      // the mixins' declarations first (those the part's own do not replace), then the part's own; a varying keeps its place among them (as `compose` folds)
      const replaced = new Set([...r.declarations.map((d) => d.property), ...(r.varying ?? []).filter((v) => v.base !== undefined).map((v) => v.property)]);
      const mixed = e.declarations.filter((d) => !r.declarations.includes(d) && !replaced.has(d.property));
      return { condition: bare(r.condition), declarations: [...mixed, ...r.declarations], varying: (r.varying ?? []).map((v) => ({ ...v, at: v.at + mixed.length })), ...(r.sets && { sets: r.sets }) };
    });
    out.set(k, [...items, ...rules.filter((r) => !seen.has(conditionKey(bare(r.condition)))).map(plain)]);
  }
  return out;
}

/** What a part reads, a part's `requires`, and the modes it reacts to, gathered while its properties are listed. */
interface Read {
  readonly modes: Set<string>;
  readonly within: string[];
  readonly has: string[];
  /** The states the part's own conditions name, as written. */
  readonly states: Set<string>;
}

interface Env {
  readonly model: ThemeModel;
  readonly prefix: string;
  readonly tokens: ReadonlyMap<string, Token>;
  /** Whether a kind's references print its name (no variable): such a reference is no read. */
  readonly named: (kind: string) => boolean;
  readonly lists: ReadonlyMap<string, readonly Item[]>;
  /** The build's variable namespaces: a token's variable, and a path-form `external` name. */
  readonly namespaces: Readonly<Record<string, string>>;
  readonly overrides?: OverrideFacts;
}
/** What a part varies one property by: the states and axes, then what an override of it loses (a theme with `utilities`). */
export type Varied = (string | Overridden)[];
/** Where a component sets a variable (its path) or fixes a mode (`mode <name>`), a part's condition read from another part as a `within`. */
type Vars = ReadonlyMap<string, readonly { readonly part: string; readonly condition: Condition; readonly settings: readonly Setting[]; readonly exprs: readonly Expr[] }[]>;

/** A variable an expression reads, named as the CSS family prints it (a token's, a component variable, an `external`, a `var`); first-seen order. */
function readsOf(e: Expr, env: Env, out: string[]): void {
  const add = (v: string): void => void (out.includes(v) || out.push(v));
  walkExpr(e, (x) => {
    const n = x as Expr;
    if (n.kind === "ref") {
      if (!env.named(env.tokens.get(n.path)?.kind ?? "")) add(variableName(n.path, { prefix: env.prefix, namespaces: env.namespaces }));
    } else if (n.kind === "local") {
      const p = n.path.split(".");
      add(p[1] === "mixins" ? mixinVarName(p[2]!, p.slice(3).join("."), { prefix: env.prefix }) : componentVarName(p[1]!, p.slice(2).join("."), { prefix: env.prefix }));
    } else if (n.kind === "external") add(n.name.startsWith("--") ? n.name : variableName(n.name, env.model.context.external === undefined ? { namespaces: env.namespaces } : { prefix: env.model.context.external.prefix, namespaces: env.namespaces }));
    else if (n.kind === "var") add(n.name);
    return undefined;
  });
}

/** A condition as the manifest's C13 string: a breakpoint value of a responsive axis reads `<bp>:<axis>=<value>` (the generated `size-md` is the attribute, not the axis). */
export function textOf(c: Condition, owner: string, context: Context): string {
  const component = owner.startsWith("components.") ? owner.slice("components.".length) : undefined;
  const info = Object.entries(c.axis ?? {}).flatMap(([k, v]) => (context.axes[owner]?.[k]?.responsive === undefined ? [] : [[k, v, context.axes[owner]![k]!.responsive!] as const]))[0];
  if (info === undefined) return conditionText(c, textOptions(context, component));
  const { at: _at, ...rest } = c;
  const axis: Record<string, string> = { ...rest.axis };
  delete axis[info[0]];
  axis[info[2].axis] = info[1];
  return `${info[2].breakpoint}:${conditionText({ ...rest, axis }, textOptions(context, component))}`;
}
/** The axes (by their written name) a condition reads: its own and its `within`'s. */
const axesIn = (c: Condition, owner: string, context: Context): string[] =>
  [...Object.keys(c.axis ?? {}), ...Object.keys(c.within?.axis ?? {})].map((k) => context.axes[owner]?.[k]?.responsive?.axis ?? k);

interface Style {
  states: string[];
  aria: string[];
  data: string[];
  properties: Record<string, { conditions: string[]; axes: string[]; reads: string[]; setBy?: Record<string, { part: string; condition: string }[]>; overridden?: Overridden }>;
}

/** `styles` of one part or structure from its composed list, and what it asked of the markup (`read`). `vars`: where the component sets its variables, for `setBy` (D8). */
function styleOf(items: readonly Item[], owner: string, env: Env, read: Read, vars: Vars, extra: string[] = [], varies?: Record<string, Varied>, variables: (exprs: readonly Expr[]) => VariableRead[] = () => []): Style {
  const context = env.model.context;
  const rank = stateRank(context);
  const states = new Set<string>();
  const aria = new Set<string>();
  const data = new Set<string>();
  const props = new Map<string, { conditions: string[]; axes: Set<string>; reads: string[]; locals: Set<string> }>();
  // what a part varies each property by, for the component module (ADR 0005 decision 4): the states (a `within`/`has` condition whole) and the axes, in the order the composed list first sets the property under one
  const by = new Map<string, { on: string[]; axes: Set<string> }>();
  const disabled = stylesDisabled(items);
  const placed = new Map<string, (Setting & { reads: VariableRead[] })[]>();
  for (const it of items) {
    const c = it.condition;
    for (const s of [...(c.state?.all ?? []), ...(c.state?.any ?? []), ...(c.state?.not ?? [])]) {
      states.add(s);
      read.states.add(s);
    }
    for (const k of Object.keys(c.aria ?? {})) aria.add(`aria-${k}`);
    for (const k of Object.keys(c.data ?? {})) data.add(`data-${k}`);
    for (const m of Object.keys(c.mode ?? {})) read.modes.add(m);
    if (c.within?.part !== undefined) read.within.push(c.within.part);
    if (c.has?.part !== undefined) read.has.push(c.has.part);
    for (const k of Object.keys(it.sets ?? {})) read.modes.add(k);
    const text = textOf(c, owner, context);
    const add = (property: string, cond: string, exprs: readonly Expr[], mode?: Condition["mode"]): void => {
      // a component variable's value is no property, but what it reads still makes the part react to a mode
      if (property.startsWith("--")) {
        for (const e of exprs) walkExpr(e, (x) => (((x as Expr).kind === "ref" && (env.tokens.get((x as { path: string }).path)?.vary ?? []).forEach((m) => read.modes.add(m))), undefined));
        return;
      }
      const p = props.get(kebab(property)) ?? { conditions: [], axes: new Set<string>(), reads: [], locals: new Set<string>() };
      props.set(kebab(property), p);
      if (!p.conditions.includes(cond)) p.conditions.push(cond);
      const ax = axesIn(c, owner, context);
      for (const a of ax) p.axes.add(a);
      const on = c.within !== undefined || c.has !== undefined ? [text] : [...(c.state?.all ?? []), ...(c.state?.any ?? []), ...(c.state?.not ?? [])].map(kebab);
      // the axes the part itself carries: one it reads from another part is in the condition form (`within(root/size=sm)`) and never bare
      const own = Object.keys(c.axis ?? {}).map((a) => context.axes[owner]?.[a]?.responsive?.axis ?? a);
      if (on.length + own.length > 0) {
        const v = by.get(kebab(property)) ?? { on: [], axes: new Set<string>() };
        by.set(kebab(property), v);
        for (const t of on) if (!v.on.includes(t)) v.on.push(t);
        for (const a of own) v.axes.add(a);
      }
      // a pseudo-element is another box: no override reaches it
      if (env.overrides !== undefined && c.pseudo === undefined) placed.set(kebab(property), [...(placed.get(kebab(property)) ?? []), ...settingsOf(c, disabled, context, mode).map((s) => ({ ...s, reads: variables(exprs) }))]);
      for (const e of exprs) {
        readsOf(e, env, p.reads);
        walkExpr(e, (x) => {
          const n = x as Expr;
          if (n.kind === "local") p.locals.add(n.path);
          if (n.kind === "ref") for (const m of env.tokens.get(n.path)?.vary ?? []) read.modes.add(m);
          return undefined;
        });
      }
    };
    // the properties in the composed order, a varying one at its place; a varying's base is its plain value, each cell its own mode condition
    const at = (i: number): void => {
      for (const v of it.varying)
        if (v.at === i) {
          if (v.base !== undefined) add(v.property, text, [v.base]);
          for (const cell of v.cells) add(v.property, textOf({ ...c, mode: cell.mode }, owner, context), [cell.value], cell.mode);
          for (const m of v.modes) read.modes.add(m);
        }
    };
    it.declarations.forEach((d, i) => {
      at(i);
      add(d.property, text, [d.value]);
    });
    at(it.declarations.length);
  }
  for (const e of extra) if (!props.has(e)) props.set(e, { conditions: ["base"], axes: new Set(), reads: [], locals: new Set() });
  const properties: Style["properties"] = {};
  const first = [...extra, ...[...props.keys()].filter((k) => !extra.includes(k))];
  for (const k of first) {
    const p = props.get(k)!;
    const setBy: Record<string, { part: string; condition: string }[]> = {};
    for (const l of p.locals) {
      const p2 = l.split(".");
      // set under a state (Q967): its own, a `within`'s or a `has`'s
      const by = p2[1] === "mixins" ? [] : (vars.get(l) ?? []).filter(({ condition: c }) => [c.state, c.within?.state, c.has?.state, c.within?.has?.state].some((x) => x?.all || x?.any)).map((x) => ({ part: x.part, condition: textOf(x.condition, owner, context) }));
      if (by.length > 0) setBy[componentVarName(p2[1]!, p2.slice(2).join("."), { prefix: env.prefix })] = by;
    }
    properties[k] = { conditions: p.conditions, axes: orderedAxes(p.axes, owner, context), reads: p.reads, ...(Object.keys(setBy).length > 0 && { setBy }) };
  }
  if (varies !== undefined) {
    // in the composed entry order, as the manifest has them (Q969); a property whose longhands an equally varying overlapping property covers is left out (D9): the warning compares by longhand sets
    const all = [...props.keys()].flatMap((k): [string, string[], Overridden | undefined][] => {
      const lost = env.overrides && overriddenOf(k, placed.get(k) ?? [], owner, context, env.overrides);
      const v = by.get(k);
      return v === undefined && lost === undefined ? [] : [[k, v === undefined ? [] : [...v.on, ...orderedAxes(v.axes, owner, context)], lost]];
    });
    const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x) => b.includes(x));
    const covered = (k: string, l: readonly string[], i: number, lost?: Overridden): boolean =>
      all.some(([o, m, n], j) => j !== i && same(l, m) && JSON.stringify(n?.loses) === JSON.stringify(lost?.loses) && [...longhandsOf(camel(k))].every((x) => longhandsOf(camel(o)).has(x)) && (longhandsOf(camel(o)).size > longhandsOf(camel(k)).size || j < i));
    all.forEach(([k, l, lost], i) => {
      if (covered(k, l, i, lost)) return;
      varies[k] = [...l, ...(lost === undefined ? [] : [lost])];
      if (lost !== undefined) properties[k]!.overridden = lost;
    });
  }
  return { states: [...states].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1)).map(kebab), aria: [...aria], data: [...data], properties };
}
/** The part has a `disabled` entry, so its hover and active rules are written for an element that is not (`placeParts`). */
const stylesDisabled = (items: readonly Item[]): boolean => items.some((it) => it.condition.pseudo === undefined && it.condition.state?.all?.includes("disabled") === true);
const orderedAxes = (names: ReadonlySet<string>, owner: string, context: Context): string[] =>
  [...names].sort((a, b) => (context.axes[owner]?.[a]?.order ?? 0) - (context.axes[owner]?.[b]?.order ?? 0));

const profile = (source: string, raw: unknown): Dict => {
  const ext = isPlain(raw) ? (raw as Dict) : {};
  const mine = isPlain(ext[PROFILE]) ? (ext[PROFILE] as Dict) : {};
  const { source: _s, ...rest } = mine;
  return { ...ext, [PROFILE]: { source, ...rest } };
};
const described = (raw: Dict): Dict => (typeof raw["$description"] === "string" ? { $description: raw["$description"] } : {});
const valueOf = (v: string | number | boolean): string | boolean => (typeof v === "boolean" ? v : String(v));

/** An axis of a component or an element: its attribute, values, default and, with `carriers`, the parts that carry it; a responsive one lists its breakpoints' attributes. */
function axisEntry(name: string, info: AxisInfo, component: string, axes: Readonly<Record<string, AxisInfo>>, prefix: string, carriers?: readonly string[]): Dict {
  const responsive = Object.entries(axes).filter(([, a]) => a.responsive?.axis === name).map(([k, a]) => [a.responsive!.breakpoint, attributeName(component, k, { prefix })] as const);
  return {
    attribute: attributeName(component, name, { prefix }),
    values: info.values.map(valueOf),
    default: info.default === undefined ? null : valueOf(info.default),
    ...(carriers !== undefined && { parts: carriers }),
    ...(responsive.length > 0 && { responsive: Object.fromEntries(responsive) }),
  };
}
const ownAxes = (axes: Readonly<Record<string, AxisInfo>> | undefined): [string, AxisInfo][] =>
  Object.entries(axes ?? {}).filter(([, a]) => a.responsive === undefined).sort(([, a], [, b]) => a.order - b.order);
/** A carrier's attributes: each axis it carries, then each breakpoint's attribute of the responsive ones (the axes in order inside a breakpoint). */
function attributesOf(axes: readonly (readonly [string, Dict])[]): string[] {
  const bps = [...new Set(axes.flatMap(([, a]) => Object.keys((a["responsive"] as Dict | undefined) ?? {})))];
  return [...axes.map(([, a]) => a["attribute"] as string), ...bps.flatMap((bp) => axes.flatMap(([, a]) => ((a["responsive"] as Dict | undefined)?.[bp] === undefined ? [] : [(a["responsive"] as Dict)[bp] as string])))];
}

/** The attributes a part reads through the theme's own attribute states: each alias it names, member by member, as attribute to the values it may carry (`aria: "busy"` is `aria-busy="true"`; a presence-only `data` member has none). Core states stay out; a preset's come with presets. */
function stateAttributesOf(names: ReadonlySet<string>, context: Context): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const put = (attribute: string, value?: string): void => {
    const list = (out[attribute] ??= []);
    if (value !== undefined && !list.includes(value)) list.push(value);
  };
  for (const st of context.vocabulary.states) {
    if (st.core || !names.has(st.name)) continue;
    for (const m of st.members ?? [])
      for (const [kind, v] of [["aria", m.aria], ["data", m.data]] as const) {
        if (v === undefined) continue;
        if (typeof v === "string") put(`${kind}-${v}`, kind === "aria" ? "true" : undefined);
        else if (Array.isArray(v)) for (const n of v as string[]) put(`${kind}-${n}`, kind === "aria" ? "true" : undefined);
        else for (const [n, x] of Object.entries(v as Record<string, string | undefined>)) put(`${kind}-${n}`, x ?? (kind === "aria" ? "true" : undefined));
      }
  }
  return out;
}

/** Every place a component sets a variable or fixes a mode, by part. */
function varsOf(parts: readonly string[], owner: string, env: Env): Vars {
  const out = new Map<string, { part: string; condition: Condition; settings: Setting[]; exprs: Expr[] }[]>();
  for (const part of parts) {
    const items = env.lists.get(keyOf(owner, part)) ?? [];
    for (const { condition: c, declarations, varying, sets } of items) {
      const add = (key: string, exprs: Expr[], mode?: Condition["mode"]): void =>
        void out.set(key, [...(out.get(key) ?? []), { part, condition: mode === undefined ? c : { ...c, mode }, settings: c.pseudo === undefined && env.overrides ? settingsOf(c, stylesDisabled(items), env.model.context, mode) : [], exprs }]);
      for (const d of declarations) if (d.property.startsWith("--")) add(d.property.slice(2), [d.value]);
      for (const v of varying)
        if (v.property.startsWith("--")) {
          if (v.base !== undefined) add(v.property.slice(2), [v.base]);
          for (const cell of v.cells) add(v.property.slice(2), [cell.value], cell.mode);
        }
      for (const m of Object.keys(sets ?? {})) add(`mode ${m}`, []);
    }
  }
  return out;
}
/** What sets, under a condition, a variable that a part's value reads (through other variables too). */
function variablesIn(exprs: readonly Expr[], part: string, vars: Vars, component: string, env: Env): VariableRead[] {
  const out: VariableRead[] = [];
  const seen = new Set<string>();
  const read = (es: readonly Expr[], from?: string): void => {
    for (const e of es)
      walkExpr(e, (x) => {
        const n = x as Expr;
        if (n.kind !== "local" && n.kind !== "ref") return undefined;
        const names: string[] = [];
        readsOf(n, env, names);
        const variable = from ?? names[0];
        for (const key of n.kind === "local" ? [n.path] : (env.tokens.get(n.path)?.vary ?? []).map((m) => `mode ${m}`)) {
          if (variable === undefined || seen.has(key)) continue;
          seen.add(key);
          for (const s of vars.get(key) ?? []) {
            for (const { condition, place } of s.settings) {
              const { state, aria, axis, data, ...rest } = condition;
              const own = { ...(state && { state }), ...(aria && { aria }), ...(axis && { axis }), ...(data && { data }) };
              const c = s.part === part || Object.keys(own).length === 0 ? condition : ({ ...rest, within: { part: `${component}.${s.part}`, ...own } } as Condition);
              if (Object.keys(c).length > 0) out.push({ condition: c, place, variable });
            }
            read(s.exprs, variable);
          }
        }
        return undefined;
      });
  };
  read(exprs);
  return out;
}

/** `components`. `classes`: part (`button.root`) to its class string from an adapter, else the anchor. */
export function componentsOf(model: ThemeModel, raw: Dict, prefix: string, named: (kind: string) => boolean, classes: Readonly<Record<string, string>>, lists: ReadonlyMap<string, readonly Item[]>, varies?: Map<string, Record<string, Varied>>, namespaces: Readonly<Record<string, string>> = {}, overrides?: OverrideFacts): Dict {
  const context = model.context;
  const env: Env = { model, prefix, tokens: tokensOf(model), named, lists, namespaces, ...(overrides && { overrides }) };
  const out: Dict = {};
  const comps = isPlain(raw["components"]) ? (raw["components"] as Dict) : {};
  for (const [name, c] of Object.entries(comps)) {
    if (name === "mixins" || !isPlain(c)) continue;
    const owner = `components.${name}`;
    const base = owner;
    const own = ["axes", "nests", "parts", "$description", "$extensions"];
    const parts: [string, Dict, string][] = isPlain(c["parts"]) ? Object.entries(c["parts"] as Dict).filter((e): e is [string, Dict] => isPlain(e[1])).map(([p, v]) => [p, v, `${base}.parts.${p}`]) : [["root", Object.fromEntries(Object.entries(c).filter(([k]) => !own.includes(k))), base]];
    const vars = varsOf(parts.map(([p]) => p), owner, env);
    const axes = ownAxes(context.axes[owner]);
    const axisRaw = isPlain(c["axes"]) ? (c["axes"] as Dict) : {};
    const carriersOf = (a: string): string[] => readAxis(axisRaw[a]).carriers;
    const modes = new Set<string>();
    const partsOut: Dict = {};
    const containers: Dict = {};
    const sets: Dict = {};
    const establishes = context.containers.flatMap((k) => (k.establishedBy ?? []).filter((e) => e.component === name || e.component === owner).map((e) => [e.part, k.name] as const));
    for (const [p, rawPart, source] of parts) {
      const items = env.lists.get(keyOf(owner, p)) ?? [];
      const read: Read = { modes, within: [], has: [], states: new Set() };
      const mine = establishes.filter(([part]) => part === p).map(([, k]) => k);
      const vary: Record<string, Varied> = {};
      const style = styleOf(items, owner, env, read, vars, mine.length > 0 ? ["container"] : [], vary, (exprs) => variablesIn(exprs, p, vars, name, env));
      varies?.set(`${name}.${p}`, vary);
      if (mine.length > 0) containers[p] = mine;
      const setting = items.flatMap((it) => (it.sets === undefined ? [] : [it.sets]));
      if (setting.length > 0) sets[p] = Object.fromEntries(setting.flatMap((s) => Object.entries(s)).map(([k, v]) => [k, v === true ? true : kebab(String(v))]));
      const carried = axes.filter(([a]) => carriersOf(a).includes(p)).map(([a, info]) => [a, axisEntry(a, info, name, context.axes[owner]!, prefix)] as const);
      partsOut[p] = {
        anchor: className(name, { prefix, part: p }),
        className: classes[`${name}.${p}`] ?? className(name, { prefix, part: p }),
        styles: style,
        attributes: attributesOf(carried),
        requires: { ...(read.within[0] !== undefined && { within: read.within[0].startsWith(`${name}.`) ? read.within[0].slice(name.length + 1) : read.within[0] }), ...(read.has[0] !== undefined && { has: read.has[0].startsWith(`${name}.`) ? read.has[0].slice(name.length + 1) : read.has[0] }) },
        element: typeof rawPart["element"] === "string" || isPlain(rawPart["element"]) ? rawPart["element"] : null,
        stateAttributes: stateAttributesOf(read.states, context),
        ...(typeof rawPart["instance"] === "string" && { instance: rawPart["instance"] }),
        ...described(rawPart),
        $extensions: profile(source, rawPart["$extensions"]),
      };
    }
    const reacting = Object.entries(context.modes).filter(([k, m]) => modes.has(k) && m.generated !== true).sort(([, a], [, b]) => a.order - b.order);
    for (const [, part] of Object.entries(partsOut)) (part as { attributes: string[] }).attributes.push(...reacting.map(([k]) => modeAttributeName(k, { prefix })));
    out[name] = {
      ...described(c),
      $extensions: profile(base, c["$extensions"]),
      parts: partsOut,
      axes: Object.fromEntries(axes.map(([a, info]) => [a, axisEntry(a, info, name, context.axes[owner]!, prefix, carriersOf(a))])),
      modes: Object.fromEntries(reacting.map(([k, m]) => [k, m.kind === "onOff" ? [false, true] : m.values.map(kebab)])),
      sets,
      containers,
    };
  }
  return out;
}

/** `elements`: the global elements that name themselves and have axes, by name. */
export function elementsOf(model: ThemeModel, raw: Dict, prefix: string): Dict {
  const out: Dict = {};
  const g = raw["globals"];
  const els = isPlain(g) && isPlain(g["elements"]) ? (g["elements"] as Dict) : {};
  for (const [selector, e] of Object.entries(els)) {
    if (!isPlain(e) || typeof e["name"] !== "string") continue;
    const registry = model.context.axes[`globals.elements.${selector}`];
    const axes = ownAxes(registry);
    if (axes.length === 0) continue;
    const entries = axes.map(([a, info]) => [a, axisEntry(a, info, e["name"] as string, registry!, prefix)] as const);
    out[e["name"]] = { selector, attributes: attributesOf(entries), axes: Object.fromEntries(entries), ...described(e), $extensions: profile(`globals.elements.${selector}`, e["$extensions"]) };
  }
  return out;
}

/** `structures.<domain>.<setting>.<name>`: the model's `layout.structures.columns.row` is grouped by kind first; `container` has no name level. */
export function structuresOf(model: ThemeModel, prefix: string, named: (kind: string) => boolean, lists: ReadonlyMap<string, readonly Item[]>, namespaces: Readonly<Record<string, string>> = {}): Dict {
  const env: Env = { model, prefix, tokens: tokensOf(model), named, lists, namespaces };
  const context = model.context;
  const out: Dict = {};
  const owners = new Map<string, Rule[]>();
  for (const r of model.rules) if (r.owner.kind === "structural") owners.set(r.owner.path, [...(owners.get(r.owner.path) ?? []), r]);
  for (const [path, rules] of owners) {
    const [domain, , kind, leaf] = path.split(".") as [string, string, string, string | undefined];
    const anchor = structureName(kind, leaf);
    const items = env.lists.get(keyOf(path, undefined)) ?? [];
    const read: Read = { modes: new Set(), within: [], has: [], states: new Set() };
    const style = styleOf(items, path, env, read, new Map());
    const responsive = new Set(rules[0]!.owner.responsive ?? []);
    const values = new Map<string, string[]>();
    const bps = new Map<string, Set<string>>();
    for (const it of items)
      for (const [a, v] of Object.entries(it.condition.axis ?? {})) {
        values.set(a, [...new Set([...(values.get(a) ?? []), v])]);
        if (responsive.has(a) && it.condition.at?.min !== undefined) bps.set(a, new Set([...(bps.get(a) ?? []), it.condition.at.min]));
      }
    const order = context.breakpoints.map((b) => b.name);
    const axes = [...values].map(([a, vs]) => [a, { attribute: attributeName(anchor, a, { prefix }), values: vs, default: null, ...(bps.has(a) && { responsive: Object.fromEntries(order.filter((b) => bps.get(a)!.has(b)).map((b) => [b, attributeName(anchor, `${a}-${b}`, { prefix })])) }) } as Dict] as const);
    const one = {
      anchor: className(anchor, { prefix }),
      className: className(anchor, { prefix }),
      styles: style,
      attributes: attributesOf(axes),
      requires: {},
      element: null,
      stateAttributes: {},
      axes: Object.fromEntries(axes),
      $extensions: profile(rules[0]!.source.replace(/\.when\[\d+\]$/, ""), undefined),
    };
    const group = (out[domain!] ??= {}) as Dict;
    if (leaf === undefined) group[kind] = one;
    else ((group[kind] ??= {}) as Dict)[leaf] = one;
  }
  return out;
}
