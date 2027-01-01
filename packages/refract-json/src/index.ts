// The 0.2 JSON adapter, token part (ADR 0010 decisions 5 and 10): `theme.json` = `{ version, rootSize, modes, tokens }`, keyed by path as written (Q760). Values follow DTCG 2025.10's shapes (Q779), which `@refractkit/dtcg` owns (Q1116).
// The rules half (step 167, T6.S7; step 159 §1): `registry` (what a custom renderer needs to rebuild a selector) and `rules` (`core.compose(model)`: every owner's rules, canonical conditions, bands, no class strings).
// A token prints its default `value` and nothing else; `meta: true` adds kind, description, extensions, source, alias, derivation; `modes: true` adds `values`, one entry per distinct non-default cell with the combinations (`in`) that hold it (step 250).
// Written against `@refractkit/core/adapter` only. `version: 1`: within 0.2.x fields are only added (docs/adapters/json.md, "What stays the same"). A token's breakpoint (`at`) entries print as `responsive`: `[{ condition, value }]`, each value resolved like the default.
import { CORE_STATE_MEMBERS, defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { Core, EntryValue, Expr, Rule, ScopeInfo, ThemeModel, Token, ValueEntry } from "@refractkit/core/adapter";
import { fluidText } from "@refractkit/css-print";
import type { FluidLength } from "@refractkit/css-print";
import { dtcgShape as plain, slotValue } from "@refractkit/dtcg";

type Combo = Record<string, string | boolean>;
type Json = unknown;

/** The px span of a written range (`at: { min?, max?, only? }` by breakpoint name). */
const spanOf = (model: ThemeModel, a: { min?: string; max?: string; only?: string } = {}): [number, number] => {
  const bps = model.context.breakpoints;
  const px = (n: string | undefined): number | undefined => (n === undefined ? undefined : bps.find((b) => b.name === n)?.px ?? (Number.isFinite(parseFloat(n)) ? parseFloat(n) : undefined));
  const only = a.only === undefined ? -1 : bps.findIndex((b) => b.name === a.only);
  return [px(a.min) ?? (only >= 0 ? bps[only]!.px : 0), px(a.max) ?? (only >= 0 && only + 1 < bps.length ? bps[only + 1]!.px : Infinity)];
};
const modeKey = (m: object | undefined): string => JSON.stringify(Object.entries(m ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)));
/** The mode the build makes of the brands of a theme. */
const BRAND = "brand";
/** `responsive` in the order the entries apply: wide to narrow (lower min first, then higher max), the last one that holds wins (as CSS's sorted media blocks); a container entry keeps its place. */
const byWidth = <T extends { condition: { at?: { min?: string; max?: string; only?: string } } }>(model: ThemeModel, list: T[]): T[] => {
  const slots = list.flatMap((x, i) => (x.condition.at === undefined ? [] : [i]));
  const sorted = slots.map((i) => list[i]!).sort((x, y) => { const [a, b] = [spanOf(model, x.condition.at), spanOf(model, y.condition.at)]; return a[0] - b[0] || b[1] - a[1]; });
  const out = [...list];
  slots.forEach((i, k) => (out[i] = sorted[k]!));
  return out;
};
/** How many modes a condition names, -1 when one of them has another value under the combination. */
const namedIn = (m: object | undefined, combo: Combo): number => (Object.entries(m ?? {}).every(([k, v]) => combo[k] === v) ? Object.keys(m ?? {}).length : -1);
type Wide = { condition: { mode?: Combo; at?: { min?: string; max?: string; only?: string } } } & Record<string, Json>;
/** The entry of `responsive` a reader takes for a combination at a width, by the rule the docs give (docs/adapters/json.md): of the entries that hold, the one that names more modes, then the last; one that names no mode never replaces a value of `values` (`listed`). */
const entryFor = (model: ThemeModel, list: readonly Wide[], combo: Combo, px: number, listed: boolean): Wide | undefined => {
  let best: Wide | undefined, most = listed ? 1 : 0;
  for (const x of list) {
    if (x.condition.at === undefined) continue;
    const [lo, hi] = spanOf(model, x.condition.at);
    const n = namedIn(x.condition.mode, combo);
    if (lo <= px && px < hi && n >= most) [best, most] = [x, n];
  }
  return best;
};
/**
 * `responsive` without the entries a brand can do without: for every combination and width where one is the entry a reader takes (`entryFor`), the entry it would take in its place says the same. `places`: every combination at every width
 * where something starts or ends, with what is read there when no entry holds.
 */
const needed = (model: ThemeModel, list: readonly Wide[], places: readonly { m: Combo; px: number; listed: boolean; base: string }[], held: (x: Wide) => string): Wide[] => {
  const left = new Set(list);
  const texts = new Map(list.map((x) => [x, held(x)] as const));
  const spans = new Map(list.map((x) => [x, spanOf(model, x.condition.at)] as const));
  // at each place, the entries that hold, the one a reader takes first
  const taken = new Map<Wide, { rank: Wide[]; base: string }[]>(list.map((x) => [x, []]));
  for (const { m, px, listed, base } of places) {
    const rank = list.flatMap((x, i) => {
      const [lo, hi] = spans.get(x)!;
      const n = x.condition.at !== undefined && lo <= px && px < hi ? namedIn(x.condition.mode, m) : -1;
      return n >= (listed ? 1 : 0) ? [{ x, n, i }] : [];
    }).sort((a, b) => b.n - a.n || b.i - a.i).map(({ x }) => x);
    for (const x of rank) taken.get(x)!.push({ rank, base });
  }
  for (const x of list) {
    if (x.condition.at === undefined || x.condition.mode?.[BRAND] === undefined) continue;
    left.delete(x);
    const same = taken.get(x)!.every(({ rank, base }) => {
      const now = rank.find((y) => y === x || left.has(y));
      const next = rank.find((y) => left.has(y));
      return now !== x || (next === undefined ? base : texts.get(next)) === texts.get(x);
    });
    if (!same) left.add(x);
  }
  return list.filter((x) => left.has(x));
};
/** A token's value as data. A length that grows with the width has its small end as `value` and, beside it, `fluid`: both ends, the range in px, what it follows and the `clamp()` the CSS prints. */
const valued = (core: Core, v: EntryValue, rootSize: number, kind: string): { value: Json; fluid?: Json } => {
  const value = plain(core, v, undefined, kind);
  if ((v as Partial<FluidLength>).fluid === undefined) return { value };
  const x = v as unknown as FluidLength;
  const { max, from, to, follow } = x.fluid;
  return { value, fluid: { min: value, max: { value: max, unit: x.unit }, from, to, follow: follow ?? "viewport", value: fluidText(x, rootSize) } };
};
const NON_LITERAL = new Set(["ref", "local", "external", "var"]);
/** An expression as data, literal leaves bare. */
const exprData = (core: Core, e: Expr): Json => {
  switch (e.kind) {
    case "literal": return plain(core, e.value as EntryValue);
    case "ref": return { ref: e.path };
    case "local": return { local: e.path };
    case "external": return { external: e.name };
    case "var": return { var: e.name, ...(e.fallback !== undefined && { fallback: exprData(core, e.fallback) }) };
    case "derive": return { fn: e.fn, args: e.args.map((a) => exprData(core, a)), ...(e.params && { params: e.params }) };
    case "fluid": return { fluid: { small: exprData(core, e.small), large: exprData(core, e.large), from: e.from, to: e.to, follow: e.follow ?? "viewport" } };
    case "struct": return { struct: e.layers.every((l) => Object.keys(l).join() === "value") ? "list" : e.valueKind, layers: e.layers.map((l) => Object.fromEntries(Object.entries(l).map(([k, x]) => [k, exprData(core, x)]))) };
  }
};
/** The first non-literal node, found with `core.walk`. */
const hasNonLiteral = (core: Core, e: Expr): boolean => {
  let found = false;
  core.walk(e, (n) => { if (NON_LITERAL.has(n.kind)) found = true; });
  return found;
};

/** What keeps the build from a value, through `{ ref }`s to other tokens: the first `external` or `var` it holds or reads, else a `css` literal, else a colour keyword. A token it reads is looked at as written, its width and mode entries only when that says nothing. */
const unknowable = (core: Core, e: Expr, tokenOf: Map<string, Token>, seen = new Set<string>()): "external" | "var" | "css" | "keyword" | undefined => {
  const found = new Set<string>();
  core.walk(e, (n) => {
    if (n.kind === "external" || n.kind === "var") found.add(n.kind);
    else if (n.kind === "literal") {
      const v = n.value as { kind: string; value?: unknown };
      if (v.kind === "css") found.add("css");
      else if (v.kind === "color" && typeof v.value === "string" && v.value.toLowerCase() === "currentcolor") found.add("keyword");
    } else if (n.kind === "ref" && !seen.has(n.path)) {
      seen.add(n.path);
      const t = tokenOf.get(n.path);
      if (t === undefined) return;
      let why = unknowable(core, t.value, tokenOf, seen);
      for (const o of t.overrides) why ??= unknowable(core, o.value, tokenOf, seen);
      if (why !== undefined) found.add(why);
    }
  });
  return (["external", "var", "css", "keyword"] as const).find((k) => found.has(k));
};
/** The expression a token writes for a combination, at a width when one is given: of its entries that hold, the one with the most modes, then the narrowest; undefined is the base. */
const writtenAt = (model: ThemeModel, t: Token | undefined, m: Combo, px?: number): Expr | undefined => {
  let own: Expr | undefined, best: readonly [number, number, number] = [0, 0, Infinity];
  for (const o of t?.overrides ?? []) {
    const { at } = o.condition;
    const [lo, hi] = at === undefined ? [0, Infinity] : spanOf(model, at as never);
    const n = namedIn(o.condition.mode, m);
    if (o.condition.container !== undefined || n < best[0] || (at !== undefined && (px === undefined || px < lo || px >= hi))) continue;
    if (n === best[0] && (lo < best[1] || (lo === best[1] && hi > best[2]))) continue;
    own = o.value; best = [n, lo, hi];
  }
  return own;
};
/** A plain `{ ref }` followed to what the token it names writes there, under the combination and at the width: the expression that says why there is no value. */
const readThere = (model: ThemeModel, e: Expr | undefined, tokenOf: Map<string, Token>, m: Combo, px: number, seen = new Set<string>()): Expr | undefined => {
  if (e === undefined || e.kind !== "ref" || seen.has(e.path)) return e;
  seen.add(e.path);
  const t = tokenOf.get(e.path);
  return t === undefined ? e : readThere(model, writtenAt(model, t, m, px) ?? t.value, tokenOf, m, px, seen);
};
/** The expression a chain of plain `{ ref }`s (no modifiers) ends at: the one written, when it is no reference. */
const sourceOf = (e: Expr | undefined, tokenOf: Map<string, Token>, seen = new Set<string>()): Expr | undefined => {
  if (e === undefined || e.kind !== "ref" || seen.has(e.path)) return e;
  seen.add(e.path);
  const t = tokenOf.get(e.path);
  return t === undefined ? undefined : sourceOf(t.value, tokenOf, seen);
};
/**
 * What stands in place of a `value` the build does not have: `unknown` (why), and what it is when it is that thing itself or a plain alias of it: `var` the variable, `css` the text as written, `keyword` the colour keyword.
 * A value derived from one (an `alpha` over a variable) is not the thing, so it names none.
 */
const whyUnknown = (core: Core, e: Expr | undefined, tokenOf: Map<string, Token>): { unknown: string; var?: string; css?: string; keyword?: string } => {
  const unknown = (e === undefined ? undefined : unknowable(core, e, tokenOf)) ?? "keyword";
  const src = sourceOf(e, tokenOf);
  if (src?.kind === "var") return { unknown, var: src.name };
  const v = src?.kind === "literal" ? (src.value as { kind: string; value?: unknown; text?: string }) : undefined;
  if (v?.kind === "css" && unknown === "css") return { unknown, css: v.text! };
  if (v?.kind === "color" && typeof v.value === "string" && unknown === "keyword") return { unknown, keyword: v.value };
  return { unknown };
};

/** What a token or one of its mode entries says about itself: its alias, or its derivation (only when it holds a non-literal node), and its value or why it has none. */
const describe = (core: Core, e: ValueEntry, tokenOf: Map<string, Token>, rootSize: number, written?: Expr): Record<string, Json> => {
  const out: Record<string, Json> = {};
  const d = e.derivation;
  if (e.alias !== undefined) out["alias"] = e.alias;
  else if (d !== undefined && hasNonLiteral(core, d)) out["derivation"] = exprData(core, d);
  if (e.value === undefined) {
    // the entry's own expression says why; the one written for it names it when the derivation does not
    const source = d !== undefined && unknowable(core, d, tokenOf) !== undefined ? d : (written ?? d);
    Object.assign(out, whyUnknown(core, source, tokenOf));
  } else Object.assign(out, valued(core, slotValue(tokenOf.get(e.path), e.value, rootSize), rootSize, e.kind)); // a live step as a length in its slot's unit (R-08)
  return out;
};

/** Every combination of the modes a token varies with, in the registry's order (first mode slowest); an on/off mode is `false`, `true`. */
const combos = (model: ThemeModel, path: string, vary: readonly string[]): Combo[] => {
  let out: Combo[] = [{}];
  for (const mode of vary) {
    const info = model.context.modes[mode];
    if (info === undefined) throw new Error(`json: ${path} varies with the mode "${mode}", which the model does not register`);
    const values: (string | boolean)[] = info.kind === "values" ? [...info.values] : [false, true];
    out = out.flatMap((c) => values.map((x) => ({ ...c, [mode]: x })));
  }
  return out;
};

// ---- rules and registry (step 159 §1)

const dimension = (v: { value: number; unit: string }): Json => ({ value: v.value, unit: v.unit });
/** Every combination of a list of modes, registry order, first mode slowest (an on/off mode: false, then true). */
const productOf = (model: ThemeModel, modes: readonly string[]): Combo[] => combos(model, "a varying declaration", modes);
const defaultsOf = (model: ThemeModel, modes: readonly string[]): Combo => Object.fromEntries(modes.map((m) => { const i = model.context.modes[m]!; return [m, i.kind === "values" ? i.default : false]; }));

const ruleEntry = (model: ThemeModel, core: Core, r: Rule): Record<string, Json> => {
  const { key, condition, negatesDisabled } = core.conditionOf(model, r);
  const property = (p: string): string => (p.startsWith("--") ? p : core.camel(p)); // a structural rule holds kebab names; every owner prints the camelCase the others do
  const cell = (v: NonNullable<Rule["varying"]>[number], combo: Combo): Json => {
    const leaf = core.varyingAt(v, combo);
    return leaf.kind === "value" ? { modes: combo, value: exprData(core, leaf.value) } : { modes: combo, set: false };
  };
  // a varying declaration prints at its place (`at`: before the declaration at that index, the length: last), the full product of its modes, and the cell at every mode's default as its own `value` (D5)
  const varying = (v: NonNullable<Rule["varying"]>[number]): Json => {
    const at = cell(v, defaultsOf(model, v.modes)) as Record<string, Json>;
    return { property: property(v.property), modes: [...v.modes], ...("value" in at ? { value: at["value"] } : { set: false }), values: productOf(model, v.modes).map((c) => cell(v, c)), source: v.cells[0]?.source ?? r.source };
  };
  const declarations: Json[] = [];
  const vs = r.varying ?? [];
  r.declarations.forEach((d, i) => {
    for (const v of vs) if (v.at === i) declarations.push(varying(v));
    declarations.push({ property: property(d.property), value: exprData(core, d.value), source: d.source });
  });
  for (const v of vs) if (v.at >= r.declarations.length) declarations.push(varying(v));
  return {
    // a utility rule is one class: as markup writes it, and as a selector
    ...(r.owner.kind === "utility" && { name: r.owner.name!, selector: r.owner.selector! }),
    key,
    condition,
    band: r.band,
    order: r.order,
    ...(r.use !== undefined && r.use.length > 0 && { use: [...r.use] }),
    ...(r.sets !== undefined && { sets: { ...r.sets } }),
    ...(negatesDisabled && { negatesDisabled: true }),
    ...(r.read !== undefined && { read: r.read }),
    declarations,
    source: r.source,
  };
};

/** `rules` (D1): keyed by owner path in model order; a component's parts under `parts.<part>`, every other owner a flat `rules` list; each list sorted by `order` (later wins). A utility family's rules each carry their class; their `order` ranks them across the families. */
const rulesOf = (model: ThemeModel, core: Core, rules: readonly Rule[] = core.compose(model), theme = true): Record<string, Json> => {
  const out: Record<string, Json> = {};
  const owners = new Map<string, Rule[]>();
  for (const r of rules) (owners.get(r.owner.path) ?? owners.set(r.owner.path, []).get(r.owner.path)!).push(r); // in place: a utility family holds thousands
  for (const [path, list] of owners) {
    const o = list[0]!.owner;
    const byOrder = (xs: Rule[]): Json[] => xs.map((r, i) => [r, i] as const).sort(([a, i], [b, j]) => a.order - b.order || i - j).map(([r]) => ruleEntry(model, core, r));
    const responsive = o.responsive !== undefined && o.responsive.length > 0 ? { responsive: [...o.responsive] } : {};
    if (o.kind === "part") {
      const parts: Record<string, Json> = {};
      for (const r of list) parts[r.part!] ??= [];
      for (const part of Object.keys(parts)) parts[part] = byOrder(list.filter((r) => r.part === part));
      const name = path.slice("components.".length);
      const instances = !theme ? {} : Object.fromEntries(Object.entries(model.context.instances ?? {}).filter(([k]) => k.startsWith(`${name}.`)).map(([k, v]) => [k.slice(name.length + 1), v])); // every instance part of the component, with or without rules
      out[path] = { kind: "component", parts, ...(Object.keys(instances).length > 0 && { instances }), ...responsive };
    } else out[path] = { kind: o.kind, ...(o.name !== undefined && o.kind !== "utility" && { name: o.name }), ...responsive, rules: byOrder(list) };
  }
  return out;
};

/** `registry` (D21): what a renderer needs beside `rules` to rebuild a selector. The modes are the top-level `modes`; breakpoints, containers, the state vocabulary (members, guard, native) and the component axes are the model's. */
const registryOf = (model: ThemeModel): Record<string, Json> => {
  const c = model.context;
  return {
    queryUnit: c.queryUnit,
    breakpoints: c.breakpoints.map((b) => ({ name: b.name, min: dimension(b.min), px: b.px })),
    containers: c.containers.map((k) => ({
      name: k.name,
      type: k.type,
      sizes: Object.fromEntries(Object.entries(k.sizes).map(([n, v]) => [n, dimension(v)])),
      ...(k.establishedBy !== undefined && { establishedBy: k.establishedBy.map((e) => ({ component: e.component, part: e.part })) }),
    })),
    states: c.vocabulary.states.map((s) => ({ name: s.name, core: s.core, band: s.band, position: s.position, ...(s.as !== undefined && { as: s.as }), ...(s.core && CORE_STATE_MEMBERS[s.name] !== undefined && { selectors: [...CORE_STATE_MEMBERS[s.name]!] }), ...(s.guard !== undefined && { guard: s.guard }), ...(s.native !== undefined && { native: s.native }), ...(s.members !== undefined && { members: s.members }) })),
    axes: Object.fromEntries(Object.entries(c.axes).map(([owner, axes]) => [owner, Object.fromEntries(Object.entries(axes).sort(([, a], [, b]) => a.order - b.order).map(([n, a]) => [n, { values: a.values.map(String), ...(a.default !== undefined && { default: String(a.default) }), ...(a.responsive !== undefined && { responsive: a.responsive }) }]))])),
  };
};

/** `fonts` ("JSON holds them as data"): per family in written order, its `faces` (`src` as `{ url, format }` with the URL after `fontsBase`, `weight`, `display` and the descriptors written, `preload`) and its `fallback` metrics. Only the theme's file, only with faces. */
const fontsOf = (model: ThemeModel): Json[] =>
  model.context.fontFaces.map((f) => ({
    family: f.family,
    faces: f.faces.map((x) => ({
      src: x.src.map((s) => ({ url: s.url, format: s.format })),
      weight: x.weight,
      ...(x.style !== undefined && { style: x.style }),
      ...(x.stretch !== undefined && { stretch: x.stretch }),
      display: x.display,
      ...(x.unicodeRange !== undefined && { unicodeRange: x.unicodeRange }),
      ...(x.preload !== undefined && { preload: { ...x.preload } }),
    })),
    ...(f.fallback !== undefined && { fallback: { family: f.fallback.family, local: f.fallback.local, ...(f.fallback.sizeAdjust !== undefined && { sizeAdjust: f.fallback.sizeAdjust }), ...(f.fallback.ascentOverride !== undefined && { ascentOverride: f.fallback.ascentOverride }), ...(f.fallback.descentOverride !== undefined && { descentOverride: f.fallback.descentOverride }), ...(f.fallback.lineGapOverride !== undefined && { lineGapOverride: f.fallback.lineGapOverride }) } }),
  }));

/** An island's rules (ADR 0010 decision 8), without those that only empty a page brand's variable: that is the CSS's, and this file's reader has no brand. */
const islandRules = (scope: ScopeInfo): Rule[] => (scope.rules ?? []).flatMap((r) => {
  const varying = (r.varying ?? []).filter((v) => v.cells.length > 0);
  return r.declarations.length + varying.length === 0 ? [] : [{ ...r, varying }];
});
/** Whether an island prints a file: it changes a token or a rule. */
const prints = (scope: ScopeInfo): boolean => scope.changed.length > 0 || islandRules(scope).length > 0;

export const json = defineAdapter({
  name: "json",
  api: 2,
  capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" },
  // the manifest's `outputs.<instance>` (ADR 0005 decision 2): the theme's file, and the islands' files when they print
  exports: (model) => ({ "./theme.json": "theme.json", ...((model.scopes ?? []).some(prints) && { "./scopes/*.json": "scopes/*.json" }) }),
  print(model, core, ctx) {
    const tokenOf = new Map<string, Token>(model.tokens.map((t) => [t.path, t]));
    const modes = Object.fromEntries(Object.entries(model.context.modes).sort(([, a], [, b]) => a.order - b.order).map(([name, info]) => [name, info.kind === "values" ? { values: [...info.values], default: info.default } : { values: [false, true], default: false }]));
    if (model.scope !== undefined && !prints(model.scope)) return []; // an island that changes nothing prints no file
    const meta = ctx.options["meta"] === true;
    const withModes = ctx.options["modes"] === true;
    const tokens: Record<string, unknown> = {};
    // an island's file holds what the island changes: its changed tokens, at the defaults and per mode (ADR 0010 decision 8, step 128c); the theme's holds every token
    const changed = model.scope === undefined ? undefined : new Set(model.scope.changed);
    for (const t of (core.values(model) as ValueEntry[]).filter((e) => changed === undefined || changed.has(e.path))) {
      const model_t = tokenOf.get(t.path);
      // default: the value and nothing else (a token with no computable value: why, and what it is); `meta` adds what the entry says about itself; `modes` adds the distinct non-default cells (`in`: the combinations that hold each)
      const shape = (e: ValueEntry, written?: Expr): Record<string, Json> => {
        const d = describe(core, e, tokenOf, ctx.rootSize, written);
        if (meta) return d;
        const out: Record<string, Json> = {};
        if ("value" in d) { for (const k of ["value", "fluid"]) if (k in d) out[k] = d[k]; }
        else for (const k of ["unknown", "var", "css", "keyword"]) if (k in d) out[k] = d[k]; // only what makes the value unknowable (and the variable, text or keyword it is), not metadata
        return out;
      };
      const entry: Record<string, unknown> = {};
      if (meta) {
        entry["kind"] = t.kind;
        if (t.description !== undefined) entry["$description"] = t.description;
        if (t.extensions !== undefined) entry["$extensions"] = t.extensions;
        entry["source"] = t.source;
      }
      Object.assign(entry, shape(t, model_t?.value));
      // a breakpoint entry (`at`): its condition and its value resolved as the default is (a colour as its numbers, a rem slot in rem); a mode entry is `modes`' business
      const responsive = (model_t?.overrides ?? []).filter((o) => Object.keys(o.condition).some((k) => k !== "mode"));
      // the widths of a token it reads that it has no entry of its own for (`via`): its value there, the condition naming the breakpoints (a bound no breakpoint has as its width)
      const bound = (px: number): string => model.context.breakpoints.find((b) => b.px === px)?.name ?? `${px}px`;
      // (an entry `via` the token itself repeats a mode's value at a width: `modes` has it, and the entry there wins)
      // a width entry of its own that reads a token with modes comes with one entry per combination when they differ (`combo` beyond what the model's entry names): those are not the model's own entries
      const ownKeys = new Set(responsive.filter((o) => o.condition.at !== undefined).map((o) => `${modeKey(o.condition.mode)}|${spanOf(model, o.condition.at as never).join("-")}`));
      const read = t.when.filter((w) => w.condition.kind === "at" && w.via !== t.path && (w.via !== undefined || (w.combo !== undefined && !ownKeys.has(`${modeKey(w.combo)}|${[w.condition.min ?? 0, w.condition.max ?? Infinity].join("-")}`)))).map((w) => ({
        condition: { ...(w.combo !== undefined && { mode: w.combo }), at: { ...(w.condition.min !== undefined && { min: bound(w.condition.min) }), ...(w.condition.max !== undefined && { max: bound(w.condition.max) }) } },
        ...(w.value === undefined ? whyUnknown(core, readThere(model, w.derivation ?? model_t?.value, tokenOf, w.combo ?? {}, (w.condition.kind === "at" ? w.condition.min : 0) ?? 0), tokenOf) : valued(core, slotValue(model_t, w.value, ctx.rootSize), ctx.rootSize, t.kind)),
      }));
      if (responsive.length > 0 || read.length > 0)
        entry["responsive"] = [...responsive.map((o) => {
          const c = o.computed as { kind: string; value: number; unit?: string; from?: string; fluid?: { max: number } } | undefined;
          const slot = (t.value as { kind?: string; unit?: string } | undefined)?.unit === "rem" && c?.kind === "length" && c.unit === "px" && c.from !== "literal";
          const rem = (px: number): number => Math.round((px / ctx.rootSize) * 1e4) / 1e4;
          const v = slot ? { kind: "length", value: rem(c.value), unit: "rem", ...(c.fluid !== undefined && { fluid: { ...c.fluid, max: rem(c.fluid.max) } }) } : c;
          return { condition: o.condition, ...(v === undefined ? whyUnknown(core, o.value, tokenOf) : valued(core, v as EntryValue, ctx.rootSize, t.kind)) };
        }), ...read];
      if (Array.isArray(entry["responsive"])) entry["responsive"] = byWidth(model, entry["responsive"] as { condition: { at?: { min?: string; max?: string; only?: string } } }[]);
      const vary = model_t?.vary ?? [];
      const wide = entry["responsive"] as Wide[] | undefined;
      if ((withModes && vary.length > 0) || wide !== undefined) {
        const cellAt = (m: Combo): Record<string, Json> => {
          const e = core.entryAt(model, t.path, m);
          if (e === undefined) throw new Error(`json: no entry for ${t.path} under ${JSON.stringify(m)}`);
          return shape(e, writtenAt(model, model_t, m)); // the cell's written expression (the keyword of a mode entry)
        };
        const base = JSON.stringify(cellAt(defaultsOf(model, vary)));
        const groups = new Map<string, { cell: Record<string, Json>; in: Combo[] }>();
        const all = combos(model, t.path, vary);
        const listed = new Set<Combo>(); // the combinations `values` names
        for (const m of all) {
          const cell = cellAt(m);
          const key = JSON.stringify(cell);
          if (key === base) continue;
          listed.add(m);
          const g = groups.get(key);
          if (g === undefined) groups.set(key, { cell, in: [m] });
          else g.in.push(m);
        }
        if (wide !== undefined) {
          const branded = vary.includes(BRAND);
          const held = (x: Record<string, Json>): string => JSON.stringify([x["value"], x["fluid"], x["unknown"], x["var"], x["css"], x["keyword"]]);
          const at = (m: Combo, px?: number): Record<string, Json> => {
            const v = core.valueAt(model, t.path, m, px === undefined ? undefined : { width: px });
            if (v !== undefined) return valued(core, slotValue(model_t, v, ctx.rootSize), ctx.rootSize, t.kind);
            const written = writtenAt(model, model_t, m, px) ?? model_t!.value;
            return whyUnknown(core, px === undefined ? written : readThere(model, written, tokenOf, m, px), tokenOf);
          };
          const readAt = (list: readonly Wide[], m: Combo, px: number): string => held(entryFor(model, list, m, px, listed.has(m)) ?? at(m));
          const edges = [...new Set([0, ...wide.flatMap((x) => (x.condition.at === undefined ? [] : spanOf(model, x.condition.at))), ...t.when.flatMap((w) => (w.condition.kind === "at" ? [w.condition.min ?? 0, w.condition.max ?? Infinity] : []))])].filter((x) => x < Infinity).sort((x, y) => x - y);
          // A list can't tell a value written for a mode's default value, or for another that equals the base, from the base itself, and an entry as written has one value for its whole range though the token it refers to may change in it: where the reader's rule gives another value than the token has, each combination says its value at each width instead.
          if (edges.some((px) => all.some((m) => readAt(wide, m, px) !== held(at(m, px))))) {
            // with a brand, only the combinations read wrong say theirs: a brand is one more mode, and most of its combinations are right
            const wrong = branded ? all.filter((m) => edges.some((px) => readAt(wide, m, px) !== held(at(m, px)))) : all;
            const said = wrong.flatMap((m) => {
              const own: { lo: number; hi: number; value: Record<string, Json> }[] = [];
              edges.forEach((lo, i) => {
                const [value, hi, last] = [at(m, lo), edges[i + 1] ?? Infinity, own[own.length - 1]];
                if (last !== undefined && held(last.value) === held(value)) last.hi = hi;
                else own.push({ lo, hi, value });
              });
              // the value below the first width is the combination's own, which `value` or `values` has
              return own.flatMap(({ lo, hi, value }): Wide[] => {
                // beside the entries as written, a combination says the value it has without a width too: one of them would show there
                const from = branded ? lo : lo === 0 && held(value) === held(at(m)) ? edges[1]! : lo;
                return from >= hi ? [] : [{ condition: { ...(vary.length > 0 && { mode: m }), at: { ...(from > 0 && { min: bound(from) }), ...(hi < Infinity && { max: bound(hi) }) } }, ...value }];
              });
            });
            entry["responsive"] = byWidth(model, [...wide.filter((x) => branded || x.condition.at === undefined), ...said]);
          }
          if (branded) {
            const places = all.flatMap((m) => edges.map((px) => ({ m, px, listed: listed.has(m), base: held(at(m)) })));
            const list = needed(model, entry["responsive"] as Wide[], places, held);
            if (list.length > 0) entry["responsive"] = list;
            else delete entry["responsive"];
          }
        }
        if (withModes && groups.size > 0) entry["values"] = [...groups.values()].map((g) => ({ ...g.cell, in: g.in }));
      }
      tokens[t.path] = entry;
    }
    const scope = model.scope === undefined ? {} : { route: "island", name: model.scope.name, depth: model.scope.depth };
    // the theme's file carries `registry` and `rules`; an island's has the rules it changes, when it does, and its registry is the theme's (D7)
    const own = model.scope === undefined ? [] : islandRules(model.scope);
    const rest = model.scope === undefined ? { registry: registryOf(model), rules: rulesOf(model, core) } : own.length > 0 ? { rules: rulesOf(model, core, own, false) } : {};
    // which options printed the file, when any that changes its shape is on (`meta` adds the token metadata, `modes` the per-mode `values`): a reader sees what to expect; none on is the default shape
    const printedWith = meta || withModes ? { ...(meta && { meta: true }), ...(withModes && { modes: true }) } : undefined;
    const fonts = model.scope === undefined && model.context.fontFaces.length > 0 ? fontsOf(model) : undefined;
    const { registry, ...afterTokens } = rest as { registry?: Json; rules?: Json };
    return [{ path: ctx.brand === undefined ? "theme.json" : `scopes/${ctx.brand}.json`, contents: `${JSON.stringify({ version: 1, ...scope, rootSize: ctx.rootSize, modes, ...(printedWith !== undefined && { options: printedWith }), ...(registry !== undefined && { registry }), ...(fonts !== undefined && { fonts }), tokens, ...afterTokens }, null, 2)}\n` }];
  },
});
