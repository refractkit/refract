// The 0.2 DTCG adapter, token part (ADR 0009 decision 1; step 204, M1.T7.S1): a DTCG 2025.10 resolver document (`resolver.json`) and token files (`tokens.json`, one file per registry-mode value that changes a token).
// Written against `@theme-registry/refract/adapter` only. The value shapes are the JSON adapter's (`dtcgValue`, Q1115): one conversion. Experimental until M2.1.
// Out of this step (ADR 0009 decision 2, steps S2 and S12): the profile object beyond `{ source, name?, ids? }`, combination values, brand-mode children and islands, composites beyond what the JSON adapter maps.
import { defineAdapter, FIRST_PARTY_KINDS } from "@theme-registry/refract/adapter";
import type { Core, EntryValue, ModeInfo, ThemeModel, ValueEntry } from "@theme-registry/refract/adapter";
import { DTCG_TYPES, dtcgShape, dtcgValue } from "./shapes.js";

export { DTCG_TYPES, dtcgShape, dtcgValue };

type Combo = Record<string, string | boolean>;
type Dict = Record<string, unknown>;

const PROFILE = "com.refractkit.profile";
const FIGMA = "com.refractkit.figma";
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Map);

// ---- output text: groups are Maps, so a numeric step name ("600") keeps the model's order (a plain object would sort it first)

const text = (v: unknown, indent = ""): string => {
  const next = `${indent}  `;
  if (v instanceof Map) {
    if (v.size === 0) return "{}";
    return `{\n${[...v].map(([k, x]) => `${next}${JSON.stringify(k)}: ${text(x, next)}`).join(",\n")}\n${indent}}`;
  }
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== "object" || x === null)) return `[${v.map((x) => JSON.stringify(x)).join(", ")}]`; // a list of primitives on one line
    if (v.length === 0) return "[]";
    return `[\n${v.map((x) => `${next}${text(x, next)}`).join(",\n")}\n${indent}]`;
  }
  if (isDict(v)) {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined);
    if (keys.length === 0) return "{}";
    return `{\n${keys.map((k) => `${next}${JSON.stringify(k)}: ${text(v[k], next)}`).join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(v);
};

// ---- modes

/** The registry's modes the files are made of, in registry order: a generated mode (`brand`) is S2's. */
const modesOf = (model: ThemeModel): [string, ModeInfo][] => Object.entries(model.context.modes).filter(([, i]) => i.generated !== true).sort(([, a], [, b]) => a.order - b.order);
const valuesOf = (info: ModeInfo): (string | boolean)[] => (info.kind === "values" ? [...info.values] : [false, true]);
const defaultOf = (info: ModeInfo): string | boolean => (info.kind === "values" ? info.default : false);
/** Every combination of the modes a token varies with (registry order, first mode slowest): the cells the build can fail to know. */
const combos = (model: ThemeModel, vary: readonly string[]): Combo[] => {
  let out: Combo[] = [{}];
  for (const mode of vary) {
    const info = model.context.modes[mode];
    if (info === undefined) continue;
    out = out.flatMap((c) => valuesOf(info).map((x) => ({ ...c, [mode]: x })));
  }
  return out;
};
const binding = (info: ModeInfo): string | undefined =>
  info.kind === "values" && (info.scheme !== undefined || Object.values(info.bind ?? {}).some((b) => b.feature === "prefers-color-scheme")) ? "prefers-color-scheme" : undefined;

// ---- the tokens

interface Cell {
  /** The `$value`: the alias as `{path}`, else the converted value. */
  value: unknown;
  /** The serialized `$value`, to compare cells. */
  key: string;
  /** The DTCG `$type` of the resolved value (an alias has the type of what it reads). */
  type: string;
}

/** What makes a value-less token unprintable, found on its own (before what it reads): `external`, `var`, or `no $type` (a keyword colour, a transition). */
const unknownReason = (core: Core, e: ValueEntry): string | undefined => {
  if (e.value !== undefined) return undefined;
  let why = "no $type";
  if (e.derivation !== undefined) core.walk(e.derivation, (n) => { if (n.kind === "external" || n.kind === "var") why = n.kind; });
  return why;
};

/** A mode or value name safe in a file name: anything outside `[a-z0-9-]` as `_<hex>`. */
const fileSafe = (s: string): string => s.replace(/[^a-z0-9-]/g, (c) => `_${c.codePointAt(0)!.toString(16)}`);
/** A JSON-pointer reference token (RFC 6901). */
const pointer = (s: string): string => s.replace(/~/g, "~0").replace(/\//g, "~1");

const nestedAt = (root: Map<string, unknown>, segments: readonly string[], leaf: unknown): void => {
  let at = root;
  for (const s of segments.slice(0, -1)) {
    let g = at.get(s);
    if (!(g instanceof Map)) { g = new Map<string, unknown>(); at.set(s, g); }
    at = g as Map<string, unknown>;
  }
  at.set(segments[segments.length - 1]!, leaf);
};

/** The token's `$extensions`: the ones as written, the profile key with `source` first (name and ids as written), and the Figma id under its own key when the token carries one and the theme wrote none. */
const extensionsOf = (e: ValueEntry): Dict => {
  const written = e.extensions ?? {};
  const mine = isDict(written[PROFILE]) ? written[PROFILE] : {};
  const { source: _source, ...rest } = mine;
  const out: Dict = { ...written, [PROFILE]: { source: e.source, ...rest } };
  const ids = rest["ids"];
  if (isDict(ids) && ids["figma"] !== undefined && out[FIGMA] === undefined) out[FIGMA] = { id: ids["figma"] };
  return out;
};

/** The folder the files print in: the first instance's name (`dtcg`); a later instance already prints under its own subpath, which core adds. */
const folderOf = (ctx: { first?: boolean; name: string }): string => (ctx.first === false ? "" : `${ctx.name}/`);
const FIXES: Record<string, string> = {
  external: "its value is read from another system's stylesheet, so the build cannot compute it; it rides in the profile once the profile prints it (step S2)",
  var: "its value is a CSS variable the build does not own, so it cannot be computed; it rides in the profile once the profile prints it (step S2)",
  "no $type": "DTCG 2025.10 has no type for this value (a keyword, css text, or a kind the kind-mapping step has not added yet); it prints when one does",
};

export const dtcg = defineAdapter({
  name: "dtcg",
  capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" },
  // the package's `./<name>/*` (ADR 0009 decision 1, ADR 0010 decision 7): the resolver and its token files
  exports: (_model, _core, ctx) => (ctx.first === false ? { "./*": "*" } : { [`./${ctx.name}/*`]: `${ctx.name}/*` }),
  print(model, core, ctx) {
    // a brand or an island call prints nothing here: brand modes (a `brand` modifier) and islands (sets) are step S2's
    if (ctx.brand !== undefined || model.scope !== undefined) return [];
    const folder = folderOf(ctx);
    const tokenOf = new Map(model.tokens.map((t) => [t.path, t]));
    const entries = core.values(model) as ValueEntry[];
    const modes = modesOf(model);
    const generated = new Set(Object.entries(model.context.modes).filter(([, i]) => i.generated === true).map(([m]) => m));

    // 1. every cell of every token: at the defaults, one mode value at a time (what the files print), and the full product (what decides whether the build can know the token and print it whole)
    const base = new Map<string, Cell>();
    const single = new Map<string, Map<string, Cell>>(); // path -> "<mode>\0<value>" -> cell
    const product = new Map<string, Map<string, string>>(); // path -> combo -> cell key, over the printable modes (generated ones at their defaults)
    const reason = new Map<string, string>(); // value-less tokens: external, var or no $type (hard: every reader goes)
    const soft = new Map<string, string>(); // a cell with no DTCG type, or invalid for it: the token is out whole, an alias to it with it
    const aliasOf = new Map<string, Set<string>>(); // path -> the paths its cells alias
    const cellOf = (e: ValueEntry): { cell?: Cell; bad?: string } => {
      if (e.value === undefined) return {};
      const typed = dtcgValue(core, e.value as EntryValue, e.kind);
      if (typed === undefined) return { bad: DTCG_TYPES[e.kind] === undefined ? "no $type" : `invalid ${DTCG_TYPES[e.kind]}` };
      const value: unknown = e.alias !== undefined ? `{${e.alias}}` : typed.$value;
      return { cell: { value, key: JSON.stringify(value), type: typed.$type } };
    };
    for (const e of entries) {
      const vary = tokenOf.get(e.path)?.vary ?? [];
      let why = unknownReason(core, e);
      let bad: string | undefined;
      const aliases = new Set<string>();
      if (e.alias !== undefined) aliases.add(e.alias);
      const printable = modes.map(([m]) => m).filter((m) => vary.includes(m));
      const mine = new Map<string, Cell>();
      const prod = new Map<string, string>();
      const first = cellOf(e);
      if (first.cell !== undefined) base.set(e.path, first.cell);
      else if (first.bad !== undefined) bad ??= first.bad;
      for (const c of combos(model, vary)) {
        const at = Object.keys(c).length === 0 ? e : core.entryAt(model, e.path, c);
        if (at === undefined || at.value === undefined) { why ??= unknownReason(core, at ?? e) ?? "no $type"; continue; }
        if (at.alias !== undefined) aliases.add(at.alias);
        const r = cellOf(at);
        if (r.cell === undefined) { bad ??= r.bad; continue; }
        if (first.cell !== undefined && r.cell.type !== first.cell.type) bad ??= `invalid ${first.cell.type}`;
        if (!Object.keys(c).some((m) => generated.has(m))) prod.set(JSON.stringify(c), r.cell.key);
      }
      for (const m of printable) {
        for (const v of valuesOf(model.context.modes[m]!)) {
          if (v === defaultOf(model.context.modes[m]!)) continue;
          const at = core.entryAt(model, e.path, { [m]: v });
          const c = at === undefined ? undefined : cellOf(at).cell;
          if (c !== undefined && c.key !== first.cell?.key) mine.set(`${m}\0${String(v)}`, c);
        }
      }
      single.set(e.path, mine);
      product.set(e.path, prod);
      aliasOf.set(e.path, aliases);
      if (why !== undefined) reason.set(e.path, why);
      else if (bad !== undefined) soft.set(e.path, bad);
    }

    // 2. the tokens the build can't write: over `{ external }` or `{ var }` (or no value), every token that reads one, a token with a cell DTCG 2025.10 has no type for or that is invalid for it, and an alias to one of those
    const left = new Map<string, string>(); // path -> reason
    const hard = new Set<string>(); // left out for a value the build can't know (itself or through what it reads): every reader goes. A soft token is read only through an alias.
    const reads = (path: string): readonly string[] => (tokenOf.get(path)?.reads ?? []).map((r) => r.path);
    const out = (path: string, why: string, isHard: boolean): void => { left.set(path, why); if (isHard) hard.add(path); };
    const spread = (): void => {
      for (let changed = true; changed;) {
        changed = false;
        for (const e of entries) {
          if (left.has(e.path)) continue;
          const own = reason.get(e.path);
          if (own === "external" || own === "var") { out(e.path, own, true); changed = true; continue; }
          const via = reads(e.path).find((p) => left.has(p) && (hard.has(p) || aliasOf.get(e.path)?.has(p)));
          if (via !== undefined) { out(e.path, `reads ${via}`, hard.has(via)); changed = true; }
        }
      }
    };
    spread();
    // a value the build has no number for (a keyword colour, a transition) and a cell DTCG has no type for: one at a time, so a token that reads one is told so
    for (const e of entries) {
      if (left.has(e.path)) continue;
      if (reason.has(e.path)) out(e.path, reason.get(e.path)!, true);
      else if (soft.has(e.path)) out(e.path, soft.get(e.path)!, false);
      else continue;
      spread();
    }

    // 3. the files
    const printed = entries.filter((e) => !left.has(e.path));
    const names = new Set(printed.map((e) => e.path));
    const roots = new Set<string>(); // a token with children: DTCG's `$root` of its group
    const parents = new Set<string>();
    for (const p of names) { const seg = core.segments(p); for (let i = 1; i < seg.length; i++) parents.add(seg.slice(0, i).join(".")); }
    for (const p of names) if (parents.has(p)) roots.add(p);
    const place = (path: string): string[] => (roots.has(path) ? [...core.segments(path), "$root"] : core.segments(path));
    const ref = (value: unknown): unknown => (typeof value === "string" && value.startsWith("{") && value.endsWith("}") && roots.has(value.slice(1, -1)) ? `{${value.slice(1, -1)}.$root}` : value);
    const leaf = (e: ValueEntry, cell: Cell): Dict => ({ $type: cell.type, $value: ref(cell.value), ...(e.description !== undefined && { $description: e.description }), $extensions: extensionsOf(e) });
    const tree = new Map<string, unknown>();
    for (const e of printed) nestedAt(tree, place(e.path), leaf(e, base.get(e.path)!));
    const files: { path: string; contents: string }[] = [{ path: "tokens.json", contents: `${text(tree)}\n` }];

    const contexts: Record<string, Record<string, string>> = {};
    for (const [m, info] of modes) {
      for (const v of valuesOf(info)) {
        const changed = printed.filter((e) => single.get(e.path)?.has(`${m}\0${String(v)}`));
        if (changed.length === 0) continue;
        const group = new Map<string, unknown>();
        for (const e of changed) nestedAt(group, place(e.path), leaf(e, single.get(e.path)!.get(`${m}\0${String(v)}`)!));
        const name = `${fileSafe(m)}.${fileSafe(String(v))}.json`;
        (contexts[m] ??= {})[String(v)] = name;
        files.push({ path: name, contents: `${text(group)}\n` });
      }
    }

    const modifiers: Dict = {};
    for (const [m, info] of modes) {
      const b = binding(info);
      modifiers[m] = {
        default: String(defaultOf(info)),
        contexts: Object.fromEntries(valuesOf(info).map((v) => [String(v), contexts[m]?.[String(v)] === undefined ? [] : [{ $ref: contexts[m]![String(v)] }]])),
        $extensions: { [PROFILE]: { mode: m, ...(b !== undefined && { binding: b }) } },
      };
    }
    const resolver: Dict = {
      version: "2025.10",
      sets: { base: { sources: [{ $ref: "tokens.json" }] } },
      modifiers,
      resolutionOrder: [{ $ref: "#/sets/base" }, ...modes.map(([m]) => ({ $ref: `#/modifiers/${pointer(m)}` }))],
      $extensions: { [PROFILE]: { version: 2, prefix: ctx.prefix } },
    };
    files.unshift({ path: "resolver.json", contents: `${text(resolver)}\n` });

    // 4. what was left out, one note each (path, reason), then the count
    for (const e of entries) {
      const why = left.get(e.path);
      if (why === undefined) continue;
      const fix = why.startsWith("reads ") ? `it reads ${why.slice(6)}, which is left out too; fix that token and this one prints` : why.startsWith("invalid ") ? `its value is not valid for the DTCG type ${why.slice(8)} (px and rem dimensions only, a colour object not a keyword, a weight from DTCG's list, a cubic-bezier with x in 0 to 1); write a value DTCG accepts` : (FIXES[why] ?? "nothing to do");
      ctx.report({ code: "dtcg.left-out", path: e.source, level: "note", problem: `${e.path} is left out of the DTCG token files (${why})`, fix });
    }
    if (left.size > 0) ctx.report({ code: "dtcg.left-out-count", path: "tokens", level: "note", problem: `dtcg: ${left.size} of ${entries.length} tokens left out of the token files (each is listed above)`, fix: "nothing to do" });

    // 5. a token two modes change: a resolver reader gets the last modifier's file for the pair, and the model may say something else (a combination value). The profile carries it (step S2).
    for (const e of printed) {
      const mine = single.get(e.path)!;
      const prod = product.get(e.path)!;
      const wrong: string[] = [];
      for (const [k, key] of prod) {
        const c = JSON.parse(k) as Combo;
        const set = modes.filter(([m, info]) => m in c && c[m] !== defaultOf(info));
        if (set.length < 2) continue;
        let seen = base.get(e.path)!.key;
        for (const [m] of set) seen = mine.get(`${m}\0${String(c[m])}`)?.key ?? seen;
        if (seen !== key) wrong.push(set.map(([m]) => `${m}=${String(c[m])}`).join(","));
      }
      if (wrong.length > 0) ctx.report({ code: "dtcg.combination", path: e.source, level: "note", problem: `${e.path} has a value for a combination of modes that a resolver reader does not see: it reads the later modifier's file for ${wrong.join(" and ")}`, fix: "combination values travel in the profile (step S2); until then read the pair from theme.json, or flatten the pair into one mode" });
    }
    return files.map((f) => ({ path: `${folder}${f.path}`, contents: f.contents }));
  },
});

export default dtcg;
