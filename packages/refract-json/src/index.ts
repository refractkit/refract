// The 0.2 JSON adapter, token part (ADR 0010 decisions 5 and 10): `theme.json` = `{ version, rootSize, modes, tokens }`, keyed by path as written (Q760). Values follow DTCG 2025.10's shapes (Q779).
// The rules half (step 167, T6.S7; step 159 §1): `registry` (what a custom renderer needs to rebuild a selector) and `rules` (`core.compose(model)`: every owner's rules, canonical conditions, bands, no class strings).
// Written against `@theme-registry/refract/adapter` only. Experimental until M2.1 (`version: 0`). A token's responsive (`at`, `container`) entries are not printed yet: only defaults (follow-up, ADR 0010 decision 5, Q782).
import { CORE_STATE_MEMBERS, defineAdapter, FIRST_PARTY_KINDS } from "@theme-registry/refract/adapter";
import type { Core, EntryValue, Expr, Rule, ThemeModel, ValueEntry } from "@theme-registry/refract/adapter";

type Combo = Record<string, string | boolean>;
type Json = unknown;

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
/** The numeric fields of a shadow are lengths in px (a bare number in the model). */
const PX_FIELDS = new Set(["offsetX", "offsetY", "blur", "spread"]);
/** The numeric time fields of a transition or an animation are milliseconds. */
const MS_FIELDS = new Set(["duration", "delay"]);
const KEYWORD_EASING: Record<string, number[]> = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };

/** `a, 'B c', d` to `["a", "B c", "d"]`: split at the commas outside quotes and parentheses. */
const families = (text: string): string[] => {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let from = 0;
  for (const [i, ch] of [...text].entries()) {
    if (quote) { if (ch === quote) quote = ""; } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) { out.push(text.slice(from, i)); from = i + 1; }
  }
  out.push(text.slice(from));
  return out.map((s) => s.trim().replace(/^(['"])(.*)\1$/, "$2")).filter((s) => s !== "");
};

/** A colour as DTCG 2025.10 holds it: sRGB components 0-1 (4 decimals), the alpha as a number, and the opaque hex. */
const raw = (v: EntryValue): unknown => (v as { value?: unknown }).value;
const colour = (core: Core, v: EntryValue): Json => {
  if (typeof raw(v) !== "object" || raw(v) === null) return raw(v); // a keyword colour (`currentColor`): the keyword itself
  const rgb = core.spell(v, "rgb");
  const nums = (rgb.match(/-?\d*\.?\d+(?:e-?\d+)?%?/g) ?? []).map((s) => (s.endsWith("%") ? parseFloat(s) / 100 : parseFloat(s)));
  const scale = /%/.test(rgb) || nums.slice(0, 3).every((n) => n <= 1) ? 1 : 255;
  const hex = core.spell(v, "hex").slice(0, 7);
  return { colorSpace: "srgb", components: nums.slice(0, 3).map((n) => round4(n / scale)), alpha: (raw(v) as { alpha: number }).alpha, hex };
};

/** A value as plain JSON in DTCG's shapes; a structured value recurses over its fields. */
const plain = (core: Core, v: EntryValue, field?: string, kind?: string): Json => {
  if (kind === "fontFamily" && typeof raw(v) === "string") return families(raw(v) as string);
  switch (v.kind) {
    case "color": return colour(core, v);
    case "css": return { css: (v as { text: string }).text }; // opaque CSS text (F1, D4): calc(), clamp(), a join's text part
    case "length": case "time": return { value: v.value, unit: (v as { unit: string }).unit };
    case "number": return field !== undefined && PX_FIELDS.has(field) ? { value: v.value, unit: "px" } : field !== undefined && MS_FIELDS.has(field) ? { value: v.value, unit: "ms" } : v.value;
    case "easing": {
      const text = String(v.value).trim();
      const m = /^cubic-bezier\(([^)]*)\)$/.exec(text);
      if (m) return m[1]!.split(",").map((s) => parseFloat(s));
      return KEYWORD_EASING[text] ?? text;
    }
    default: {
      const x = (v as { value: unknown }).value;
      if (!Array.isArray(x)) return x;
      return x.map((el: unknown) => (el !== null && typeof el === "object" && "kind" in el ? plain(core, el as EntryValue) : Object.fromEntries(Object.entries(el as Record<string, EntryValue>).map(([k, f]) => [k, plain(core, f, k)]))));
    }
  }
};

const NON_LITERAL = new Set(["ref", "local", "external", "var"]);
/** An expression as data, literal leaves bare (Q783). */
const exprData = (core: Core, e: Expr): Json => {
  switch (e.kind) {
    case "literal": return plain(core, e.value as EntryValue);
    case "ref": return { ref: e.path };
    case "local": return { local: e.path };
    case "external": return { external: e.name };
    case "var": return { var: e.name, ...(e.fallback !== undefined && { fallback: exprData(core, e.fallback) }) };
    case "derive": return { fn: e.fn, args: e.args.map((a) => exprData(core, a)), ...(e.params && { params: e.params }) };
    case "struct": return { struct: e.valueKind, layers: e.layers.map((l) => Object.fromEntries(Object.entries(l).map(([k, x]) => [k, exprData(core, x)]))) };
  }
};
/** The first non-literal node, found with `core.walk`. */
const hasNonLiteral = (core: Core, e: Expr): boolean => {
  let found = false;
  core.walk(e, (n) => { if (NON_LITERAL.has(n.kind)) found = true; });
  return found;
};

/** What a token or one of its mode entries says about itself: its alias, or its derivation (only when it holds a non-literal node), or what makes it unknowable. */
const describe = (core: Core, e: ValueEntry, written?: Expr): Record<string, Json> => {
  const out: Record<string, Json> = {};
  const d = e.derivation;
  if (e.alias !== undefined) out["alias"] = e.alias;
  else if (d !== undefined && hasNonLiteral(core, d)) out["derivation"] = exprData(core, d);
  if (e.value === undefined) {
    let why = "keyword";
    if (d !== undefined) core.walk(d, (n) => { if (n.kind === "external" || n.kind === "var") why = n.kind; });
    out["unknown"] = why;
    if (why === "keyword" && out["derivation"] === undefined) { const k = d ?? written; if (k !== undefined) out["derivation"] = exprData(core, k); }
  } else out["value"] = plain(core, e.value, undefined, e.kind);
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

/** `rules` (D1): keyed by owner path in model order; a component's parts under `parts.<part>`, every other owner a flat `rules` list; each list sorted by `order` (later wins). */
const rulesOf = (model: ThemeModel, core: Core): Record<string, Json> => {
  const out: Record<string, Json> = {};
  const owners = new Map<string, Rule[]>();
  for (const r of core.compose(model)) owners.set(r.owner.path, [...(owners.get(r.owner.path) ?? []), r]);
  for (const [path, list] of owners) {
    const o = list[0]!.owner;
    const byOrder = (xs: Rule[]): Json[] => xs.map((r, i) => [r, i] as const).sort(([a, i], [b, j]) => a.order - b.order || i - j).map(([r]) => ruleEntry(model, core, r));
    const responsive = o.responsive !== undefined && o.responsive.length > 0 ? { responsive: [...o.responsive] } : {};
    if (o.kind === "part") {
      const parts: Record<string, Json> = {};
      for (const r of list) parts[r.part!] ??= [];
      for (const part of Object.keys(parts)) parts[part] = byOrder(list.filter((r) => r.part === part));
      const name = path.slice("components.".length);
      const instances = Object.fromEntries(Object.entries(model.context.instances ?? {}).filter(([k]) => k.startsWith(`${name}.`)).map(([k, v]) => [k.slice(name.length + 1), v])); // every instance part of the component, with or without rules
      out[path] = { kind: "component", parts, ...(Object.keys(instances).length > 0 && { instances }), ...responsive };
    } else out[path] = { kind: o.kind, ...(o.name !== undefined && { name: o.name }), ...responsive, rules: byOrder(list) };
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

export const json = defineAdapter({
  name: "json",
  capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" },
  // the manifest's `outputs.<instance>` (ADR 0005 decision 2): the theme's file, and the islands' files when they print
  exports: (model) => ({ "./theme.json": "theme.json", ...((model.scopes ?? []).some((x) => x.changed.length > 0) && { "./scopes/*.json": "scopes/*.json" }) }),
  print(model, core, ctx) {
    const tokenOf = new Map(model.tokens.map((t) => [t.path, t]));
    const modes = Object.fromEntries(Object.entries(model.context.modes).sort(([, a], [, b]) => a.order - b.order).map(([name, info]) => [name, info.kind === "values" ? { values: [...info.values], default: info.default } : { values: [false, true], default: false }]));
    if (model.scope !== undefined && model.scope.changed.length === 0) return []; // an island that changes nothing prints no file
    const tokens: Record<string, unknown> = {};
    // an island's file holds what the island changes: its changed tokens, at the defaults and per mode (ADR 0010 decision 8, step 128c); the theme's holds every token
    const changed = model.scope === undefined ? undefined : new Set(model.scope.changed);
    for (const t of (core.values(model) as ValueEntry[]).filter((e) => changed === undefined || changed.has(e.path))) {
      const model_t = tokenOf.get(t.path);
      const entry: Record<string, unknown> = { kind: t.kind };
      if (t.description !== undefined) entry["$description"] = t.description;
      if (t.extensions !== undefined) entry["$extensions"] = t.extensions;
      entry["source"] = t.source;
      Object.assign(entry, describe(core, t, model_t?.value));
      const vary = model_t?.vary ?? [];
      if (vary.length > 0) {
        entry["values"] = combos(model, t.path, vary).map((m) => {
          const e = core.entryAt(model, t.path, m);
          if (e === undefined) throw new Error(`json: no entry for ${t.path} under ${JSON.stringify(m)}`);
          return { modes: m, ...describe(core, e) };
        });
      }
      tokens[t.path] = entry;
    }
    const scope = model.scope === undefined ? {} : { route: "island", name: model.scope.name, depth: model.scope.depth };
    // the theme's file carries `registry` and `rules`; an island's file carries neither: the model holds no per-island rule difference to print (D7, step 162 Open 2), and the registry is the theme's
    const rest = model.scope === undefined ? { registry: registryOf(model), rules: rulesOf(model, core) } : {};
    const { registry, ...afterTokens } = rest;
    return [{ path: ctx.brand === undefined ? "theme.json" : `scopes/${ctx.brand}.json`, contents: `${JSON.stringify({ version: 0, ...scope, rootSize: ctx.rootSize, modes, ...(registry !== undefined && { registry }), tokens, ...afterTokens }, null, 2)}\n` }];
  },
});
