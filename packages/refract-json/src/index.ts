// The 0.2 JSON adapter, token part (ADR 0010 decisions 5 and 10): `theme.json` = `{ version, rootSize, modes, tokens }`, keyed by path as written (Q760). Values follow DTCG 2025.10's shapes (Q779).
// Written against `@theme-registry/refract/adapter` only. Experimental until M2.1 (`version: 0`). Responsive values return with the registry (T6.S7, Q782).
import { defineAdapter, FIRST_PARTY_KINDS } from "@theme-registry/refract/adapter";
import type { Core, EntryValue, Expr, ThemeModel, ValueEntry } from "@theme-registry/refract/adapter";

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

export const json = defineAdapter({
  name: "json",
  capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" },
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
    return [{ path: ctx.brand === undefined ? "theme.json" : `scopes/${ctx.brand}.json`, contents: `${JSON.stringify({ version: 0, ...scope, rootSize: ctx.rootSize, modes, tokens }, null, 2)}\n` }];
  },
});
