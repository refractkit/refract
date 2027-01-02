// The 0.2 DTCG adapter, token part (ADR 0009 decision 1; step 204, M1.T7.S1): a DTCG 2025.10 resolver document (`theme.resolver.json`) and token files (`base.tokens.json`, one file per registry-mode value that changes a token).
// Written against `@refractkit/core/adapter` only. The value shapes are the JSON adapter's (`dtcgValue`, Q1115): one conversion. Experimental until M2.1.
// The kinds ADR 0008 maps (step 205, M1.T7.S12): time, easing, shadow, stroke style, transition, gradient, and the typography and border composites from foundation mixins; `fromDTCGValue` is the way back, for the importer.
// The profile (ADR 0009 decision 2, step 206a, M1.T7.S2 part a): on a token or a group the raw entry, its `origin` and the value `written` in each cell; at `sets.base` of theme.resolver.json the registry, the tokens left out and the owners, from `ctx.raw`.
// The relatives (ADR 0009 decision 1, step 206b, M1.T7.S2 part b): the brand-mode brands are the contexts of one more modifier, `brand`, after the registry's; an island is a set of its own; a child theme exports merged, the root profile
// recording `extends` and the child's own layer verbatim (`own`), each token `from` ("child": the layer wrote its entry or its generator's); `partial: true` writes what the child wrote and what derives from it, an overlay on the parent's export.
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { Core, EntryValue, Expr, ModeInfo, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { DTCG_TYPES, dtcgConvert, dtcgShape, dtcgValue, fromDTCGValue, slotValue } from "./shapes.js";
import { compositesOf } from "./composites.js";
import { childrenOf, wrote } from "./children.js";
import type { From } from "./children.js";
import { GENERATORS, cellKey, headOf, isPlain, leftOutOf, literalsOf, madeOf, rawAt, rootOf, same, withoutChildren } from "./profile.js";

export { DTCG_TYPES, dtcgConvert, dtcgShape, dtcgValue, fromDTCGValue, slotValue };
export type { DtcgResult, FromDtcg } from "./shapes.js";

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

/** The order import writes a token entry's keys in. */
const ENTRY_ORDER = ["base", "modes", "$description", "$extensions"];
/** Whether `keys` are in the order `ranking` gives them (a key it doesn't name ranks first). */
const inOrder = (keys: readonly string[], ranking: readonly string[]): boolean => keys.every((k, i) => i === 0 || ranking.indexOf(keys[i - 1]!) <= ranking.indexOf(k));
/** The modes the files are made of, in registry order: the theme's own, then the generated `brand` mode of its brand-mode brands (its contexts are the brands). */
const modesOf = (model: ThemeModel): [string, ModeInfo][] => Object.entries(model.context.modes).sort(([, a], [, b]) => a.order - b.order);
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
  /** What rides in the token's profile with this value (a transition's `property`, a gradient's `type`, `angle`, `shape`, `position`). */
  profile?: Dict;
}

/** The kinds whose fields can read a token: those print as aliases. */
const STRUCTS = new Set(["transition", "gradient", "shadow"]);
/** The paths a structured value's fields read (a transition's duration, a gradient stop's colour): they print as aliases. */
const refsOf = (x: Expr | undefined, out: Set<string>): void => {
  if (x === undefined) return;
  if (x.kind === "ref") out.add(x.path);
  else if (x.kind === "struct") for (const layer of x.layers) for (const f of Object.values(layer)) refsOf(f, out);
};

/** A struct's value rebuilt from its expression: a literal as it is, a reference as the token's value under the same modes. `undefined` when a field cannot be known (a derivation, a variable). */
const rebuild = (model: ThemeModel, core: Core, x: Expr, combo: Combo): EntryValue | undefined => {
  if (x.kind === "literal") return x.value as EntryValue;
  if (x.kind === "ref") return core.valueAt(model, x.path, combo);
  if (x.kind !== "struct") return undefined;
  const layers: Record<string, EntryValue>[] = [];
  for (const l of x.layers) {
    const layer: Record<string, EntryValue> = {};
    for (const [k, f] of Object.entries(l)) {
      const v = rebuild(model, core, f, combo);
      if (v === undefined) return undefined;
      layer[k] = v;
    }
    layers.push(layer);
  }
  return { kind: x.valueKind, value: layers } as unknown as EntryValue;
};
/** A transition or a gradient whose value core did not compute (a field that reads a `cubic-bezier()` easing is CSS text to a token adapter): the entry with its value rebuilt from the tokens it reads. */
const filled = (model: ThemeModel, core: Core, e: ValueEntry, combo: Combo): ValueEntry => {
  if (e.value !== undefined || e.derivation === undefined || (e.kind !== "transition" && e.kind !== "gradient")) return e;
  if (e.derivation.kind === "ref") { // an alias of one: the value of the token it reads
    const target = core.entryAt(model, e.derivation.path, combo);
    const value = target === undefined ? undefined : filled(model, core, target, combo).value;
    return value === undefined ? e : { ...e, value };
  }
  const value = rebuild(model, core, e.derivation, combo);
  return value === undefined ? e : { ...e, value };
};

/** What makes a value-less token unprintable, found on its own (before what it reads): `external`, `var`, or `no $type` (a keyword colour). */
const unknownReason = (core: Core, e: ValueEntry): string | undefined => {
  if (e.value !== undefined) return undefined;
  let why = "no $type";
  if (e.derivation !== undefined) core.walk(e.derivation, (n) => { if (n.kind === "external" || n.kind === "var") why = n.kind; });
  // a transition or a gradient whose fields read a value the build cannot compute (core gave none, and rebuilding it from what it reads failed)
  if (why === "no $type" && (e.kind === "transition" || e.kind === "gradient") && e.derivation?.kind === "struct") why = "value not computed";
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

/**
 * The token's `$extensions`: the ones as written, the Figma id under its own key when the token carries one and the theme wrote none, and, with the profile on, the profile key (`source` first, only when it is not the token's own path;
 * then the kind's own fields: a transition's `property`; name and ids as written). `undefined` when there is nothing to write.
 */
const extensionsOf = (e: ValueEntry, withProfile: boolean, kindFields?: Dict, made?: Dict): Dict | undefined => {
  const written = e.extensions ?? {};
  const mine = isDict(written[PROFILE]) ? written[PROFILE] : {};
  const { source: _source, ...rest } = mine;
  const { [PROFILE]: _profile, ...author } = written;
  const out: Dict = withProfile ? { ...written } : author;
  if (withProfile) {
    const profile: Dict = { ...(e.source !== e.path && { source: e.source }), ...kindFields, ...rest, ...made };
    if (Object.keys(profile).length > 0) out[PROFILE] = profile;
    else delete out[PROFILE];
  }
  const ids = rest["ids"];
  if (isDict(ids) && ids["figma"] !== undefined && out[FIGMA] === undefined) out[FIGMA] = { id: ids["figma"] };
  return Object.keys(out).length === 0 ? undefined : out;
};

/** A colour object with its `alpha` left out when it is 1 (DTCG's default), anywhere in a value. */
const noAlpha = (v: unknown): unknown => (Array.isArray(v) ? v.map(noAlpha) : isDict(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => !(k === "alpha" && x === 1 && "colorSpace" in v)).map(([k, x]) => [k, noAlpha(x)])) : v);

/** The type every token below a group shares (`undefined`: they differ, or there is none). */
const typeBelow = (node: Map<string, unknown>): string | undefined => {
  const types = new Set<string | undefined>();
  for (const v of node.values()) {
    if (v instanceof Map) types.add(typeBelow(v));
    else if (isDict(v) && "$value" in v) types.add(typeof v["$type"] === "string" ? v["$type"] : undefined);
  }
  return types.size === 1 ? [...types][0] : undefined;
};
const dropTypes = (node: Map<string, unknown>): void => {
  for (const v of node.values()) {
    if (v instanceof Map) dropTypes(v);
    else if (isDict(v) && "$value" in v) delete v["$type"];
  }
};
/**
 * DTCG 2025.10 lets a group set the `$type` its tokens inherit: the topmost group whose tokens, all the way down, share one type holds it (first in the group), and those tokens leave theirs out. The file's root keeps its tokens' own.
 * Changes `node` in place.
 */
const hoistTypes = (node: Map<string, unknown>): void => {
  for (const v of node.values()) {
    if (!(v instanceof Map)) continue;
    const type = typeBelow(v);
    if (type === undefined) { hoistTypes(v); continue; }
    dropTypes(v);
    const rest = [...v];
    v.clear();
    v.set("$type", type);
    for (const [k, x] of rest) v.set(k, x);
  }
};

/** The folder the files print in: the first instance's name (`dtcg`); a later instance already prints under its own subpath, which core adds. */
const folderOf = (ctx: { first?: boolean; name: string }): string => (ctx.first === false ? "" : `${ctx.name}/`);
const FIXES = (withProfile: boolean): Record<string, string> => ({
  external: `its value is read from another system's stylesheet, so the build cannot compute it; ${withProfile ? "it rides in the root profile's `leftOut`, with its raw entry" : "with `profile: true` it rides in the root profile's `leftOut`, with its raw entry"}`,
  var: `its value is a CSS variable the build does not own, so it cannot be computed; ${withProfile ? "it rides in the root profile's `leftOut`, with its raw entry" : "with `profile: true` it rides in the root profile's `leftOut`, with its raw entry"}`,
  "value not computed": "a field of this transition or gradient reads a value the build cannot compute (a derivation of an unknown value, a variable), so the whole value is unknown; write literals or references to known tokens",
  "no $type": "DTCG 2025.10 has no type for this value (a keyword, css text, a steps() or linear() easing, a stroke style of none, hidden or auto, a list of transitions or gradients); write one it has",
});

/** Every kind: the capability list core checks a token's kind against (`includes`). The adapter prints what DTCG has a type for and leaves the rest out with `no $type`, a kind another package registers included, so no kind fails the instance. */
class EveryKind extends Array<string> {
  override includes(): boolean {
    return true;
  }
}
const everyKind = EveryKind.from(FIRST_PARTY_KINDS);

export const dtcg = defineAdapter({
  name: "dtcg",
  api: 2,
  // every code this adapter reports, with the level its reports take
  codes: {
    "dtcg.combination": { level: "note", doc: "#dtcg.combination" },
    "dtcg.field-dropped": { level: "note", doc: "#dtcg.field-dropped" },
    "dtcg.left-out": { level: "note", doc: "#dtcg.left-out" },
    "dtcg.left-out-count": { level: "note", doc: "#dtcg.left-out-count" },
    "dtcg.near-composite": { level: "note", doc: "#dtcg.near-composite" },
    "dtcg.partial-alias": { level: "note", doc: "#dtcg.partial-alias" },
    "dtcg.partial-no-parent": { level: "note", doc: "#dtcg.partial-no-parent" },
    "dtcg.partial-registry": { level: "note", doc: "#dtcg.partial-registry" },
    "dtcg.partial-removed": { level: "note", doc: "#dtcg.partial-removed" },
  },
  capabilities: { kinds: everyKind, cascade: "tokens" },
  // the package's `./<name>/*` (ADR 0009 decision 1, ADR 0010 decision 7): the resolver and its token files
  exports: (_model, _core, ctx) => (ctx.first === false ? { "./*": "*" } : { [`./${ctx.name}/*`]: `${ctx.name}/*` }),
  print(model, core, ctx) {
    // an island's call (a brand call: the island's own model) prints its set and nothing else: every token at its values, the theme's call lists it in the resolver
    const island = ctx.brand !== undefined || model.scope !== undefined;
    const withProfile = ctx.options["profile"] === true; // plain DTCG 2025.10 by default (Q1373); `profile: true` adds Refract's profile, for a lossless import
    const folder = folderOf(ctx);
    const tokenOf = new Map(model.tokens.map((t) => [t.path, t]));
    const entries = (core.values(model) as ValueEntry[]).map((e) => filled(model, core, e, {}));
    const modes = modesOf(model);

    // 1. every cell of every token: at the defaults, one mode value at a time (what the files print), and the full product (what decides whether the build can know the token and print it whole)
    const base = new Map<string, Cell>();
    const single = new Map<string, Map<string, Cell>>(); // path -> "<mode>\0<value>" -> cell
    const product = new Map<string, Map<string, string>>(); // path -> combo -> cell key, over the modes the token varies with
    const reason = new Map<string, string>(); // value-less tokens: external, var or no $type (hard: every reader goes)
    const soft = new Map<string, string>(); // a cell with no DTCG type, or invalid for it: the token is out whole, an alias to it with it
    const aliasOf = new Map<string, Set<string>>(); // path -> the paths its cells alias
    const derivedAt = new Set<string>(); // paths with a derivation in some cell
    const order = (m: string): number => model.context.modes[m]?.order ?? 0;
    const isDerive = (x: Expr | undefined): boolean => { let found = false; if (x !== undefined) core.walk(x, (n) => { if (n.kind === "derive") found = true; }); return found; };
    const cellOf = (e: ValueEntry): { cell?: Cell; bad?: string } => {
      if (e.value === undefined) return {};
      const r = dtcgConvert(core, slotValue(tokenOf.get(e.path), e.value as EntryValue, ctx.rootSize), e.kind, e.derivation); // a live step is a length in its slot's unit (R-08)
      if (!("ok" in r)) return { bad: r.why };
      const typed = r.ok;
      const value: unknown = e.alias !== undefined ? `{${e.alias}}` : typed.$value;
      const profile = e.alias === undefined ? typed.profile : undefined; // an alias leaves the kind's own fields to the token it reads
      return { cell: { value, key: JSON.stringify(profile === undefined ? value : [value, profile]), type: typed.$type, ...(profile !== undefined && { profile }) } };
    };
    for (const e of entries) {
      const vary = [...(tokenOf.get(e.path)?.vary ?? [])].sort((a, b) => order(a) - order(b)); // registry order, so the cells key and list in it
      if (isDerive(e.derivation)) derivedAt.add(e.path);
      let why = unknownReason(core, e);
      let bad: string | undefined;
      const aliases = new Set<string>();
      if (e.alias !== undefined) aliases.add(e.alias);
      if (STRUCTS.has(e.kind)) refsOf(e.derivation, aliases);
      const printable = modes.map(([m]) => m).filter((m) => vary.includes(m));
      const mine = new Map<string, Cell>();
      const prod = new Map<string, string>();
      const first = cellOf(e);
      if (first.cell !== undefined) base.set(e.path, first.cell);
      else if (first.bad !== undefined) bad ??= first.bad;
      for (const c of combos(model, vary)) {
        const raw = Object.keys(c).length === 0 ? e : core.entryAt(model, e.path, c);
        const at = raw === undefined ? undefined : filled(model, core, raw, c);
        if (at === undefined || at.value === undefined) { why ??= unknownReason(core, at ?? e) ?? "no $type"; continue; }
        if (at.alias !== undefined) aliases.add(at.alias);
        if (isDerive(at.derivation)) derivedAt.add(e.path);
        if (STRUCTS.has(e.kind)) refsOf(at.derivation, aliases);
        const r = cellOf(at);
        if (r.cell === undefined) { bad ??= r.bad; continue; }
        if (first.cell !== undefined && r.cell.type !== first.cell.type) bad ??= `invalid ${first.cell.type}`;
        prod.set(JSON.stringify(c), r.cell.key);
      }
      for (const m of printable) {
        for (const v of valuesOf(model.context.modes[m]!)) {
          if (v === defaultOf(model.context.modes[m]!)) continue;
          const raw = core.entryAt(model, e.path, { [m]: v });
          const at = raw === undefined ? undefined : filled(model, core, raw, { [m]: v });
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
    const aliased = (value: unknown): unknown =>
      typeof value === "string" ? (value.startsWith("{") && value.endsWith("}") && roots.has(value.slice(1, -1)) ? `{${value.slice(1, -1)}.$root}` : value) : Array.isArray(value) ? value.map(aliased) : isDict(value) ? Object.fromEntries(Object.entries(value).map(([k, x]) => [k, aliased(x)])) : value;
    const ref = (value: unknown): unknown => noAlpha(aliased(value));
    const leaf = (e: ValueEntry, cell: Cell, made?: Dict): Dict => {
      const extensions = extensionsOf(e, withProfile, cell.profile, made);
      return { $type: cell.type, $value: ref(cell.value), ...(e.description !== undefined && { $description: e.description }), ...(extensions !== undefined && { $extensions: extensions }) };
    };
    // the profile on a token and a group (step 206a): the raw entry where re-parsing the value would not give it back, the `origin` of a made token and the value it exports in each cell a file prints (`written`)
    const asCell = (c: Cell): Parameters<typeof fromDTCGValue>[0] => ({ $type: c.type, $value: ref(c.value), ...(c.profile !== undefined && { $extensions: { [PROFILE]: c.profile } }) });
    /** Whether the authored literal comes back from the cell's value. */
    const back = (authored: unknown, c: Cell | undefined): boolean => {
      if (c === undefined) return false;
      const r = fromDTCGValue(asCell(c));
      return r.value !== undefined && same(authored, r.value);
    };
    const printedSources = printed.filter((e) => !(e.source !== e.path && (GENERATORS as readonly string[]).includes(e.source.slice(e.source.lastIndexOf(".") + 1))));
    const kids = new Map<string, Set<string>>(); // raw path -> the names of the child tokens written under it
    for (const e of printedSources) { const i = e.source.lastIndexOf("."); if (i > 0) (kids.get(e.source.slice(0, i)) ?? kids.set(e.source.slice(0, i), new Set()).get(e.source.slice(0, i))!).add(e.source.slice(i + 1)); }
    // a child theme: whether the child wrote a token (its generator's group for a made step); `from` is on every token of a child theme and nowhere else (an island's call reads the theme's raw, not its own)
    const layers = ctx.layers;
    const ownRaw = layers?.own as Dict | undefined;
    const own = island ? undefined : ownRaw;
    const isGen = (e: { path: string; source: string }): boolean => e.source !== e.path && (GENERATORS as readonly string[]).includes(e.source.slice(e.source.lastIndexOf(".") + 1));
    const groupOf = (e: { path: string; source: string }): string => (isGen(e) ? e.source.slice(0, e.source.lastIndexOf(".")) : e.source);
    // the tokens under a raw entry, every one of them (a token left out is a token of its own too)
    const allKids = new Map<string, Set<string>>();
    for (const e of entries) if (!isGen(e)) { const i = e.source.lastIndexOf("."); if (i > 0) (allKids.get(e.source.slice(0, i)) ?? allKids.set(e.source.slice(0, i), new Set()).get(e.source.slice(0, i))!).add(e.source.slice(i + 1)); }
    const fromTok = (e: { path: string; source: string }): From | undefined => (ownRaw === undefined ? undefined : wrote(ownRaw, groupOf(e), allKids.get(groupOf(e)), isGen(e)) ? "child" : "parent");
    const partial = ctx.options["partial"] === true;
    if (partial && own === undefined && !island) ctx.report({ code: "dtcg.partial-no-parent", path: "tokens", problem: "partial: true on a theme that extends nothing: every token is the theme's own, so all of them are written", fix: "remove partial, or use it on a child theme (one with extends)" });
    const wantsPartial = partial && ownRaw !== undefined;
    // a partial export is an overlay (Q1134): a registry or settings key the child's layer changes moves values the files cannot tell, so every token is written; a removal has no token-file form, so it is noted
    const unitKeys = (v: unknown, at: string, depth: number): string[] => (!isDict(v) || depth > 3 ? [] : Object.entries(v).flatMap(([k, x]) => (k === "unit" ? [`${at}.unit`] : unitKeys(x, `${at}.${k}`, depth + 1))));
    const movers = wantsPartial ? [...["rootSize", "queryUnit", "modes", "breakpoints"].filter((k) => ownRaw![k] !== undefined), ...Object.entries(ownRaw!).flatMap(([k, v]) => (k === "brands" ? [] : unitKeys(v, k, 1)))] : [];
    const goneAt = (v: unknown, at: string, depth: number): string[] => (!isDict(v) || depth > 6 ? [] : Object.entries(v).flatMap(([k, x]) => (x === null ? [`${at}.${k}`] : k.startsWith("$") ? [] : goneAt(x, `${at}.${k}`, depth + 1))));
    const gone = wantsPartial && !island ? Object.entries(ownRaw!).flatMap(([k, v]) => (k === "brands" || k === "themes" ? [] : goneAt(v, k, 1))) : [];
    if (movers.length > 0 && !island) ctx.report({ code: "dtcg.partial-registry", path: "tokens", problem: `the child's layer sets ${movers.join(", ")}, which moves values the token files do not show: every token is written`, fix: "read the root's registry and own for what changed; an overlay on the parent's export is complete" });
    if (gone.length > 0) ctx.report({ code: "dtcg.partial-removed", path: "tokens", problem: `the child's layer removes ${gone.join(", ")}: a token file cannot say a token is gone`, fix: "an overlay reader takes the removals from the root's own (a null entry), not from the token files" });
    const children = childrenOf(model, layers?.children);
    const modeNames = modesOf(model).map(([m]) => m);
    const lossy = (e: ValueEntry): boolean => {
      const entry = rawAt(ctx.raw, e.source);
      if (entry === undefined) return false;
      const own = withoutChildren(entry, kids.get(e.source) ?? new Set());
      const struct = STRUCTS.has(e.kind) && isDict(own) && !("base" in own || "modes" in own);
      if (struct) return !back(own, base.get(e.path));
      if (!isPlain(own)) return true;
      // import writes a leaf token with no mode cells as the bare literal: a leaf written `{ base: v }` alone rides in the profile (M1.T7.S3)
      if (isDict(own) && !roots.has(e.path) && Object.keys(own).every((k) => k === "base")) return true;
      // import writes an entry's keys as `base`, `modes`, `$description`, `$extensions`, the modes in registry order and each mode's values in
      // its order (a group that is a token: its order rides in the root's `order`); an entry written in another order rides in the profile
      if (isDict(own)) {
        if (!roots.has(e.path) && !inOrder(Object.keys(own).filter((k) => own[k] !== undefined), ENTRY_ORDER)) return true;
        const table = own["modes"];
        if (isDict(table)) {
          if (!inOrder(Object.keys(table), modeNames)) return true;
          for (const [m, cells] of Object.entries(table)) {
            const info = model.context.modes[m];
            if (isDict(cells) && info !== undefined && !inOrder(Object.keys(cells), valuesOf(info).map(String))) return true;
          }
        }
      }
      const lit = literalsOf(own);
      if (!back(lit.base, base.get(e.path))) return true;
      // a mode entry the files cannot show (equal to the base) or write differently comes back from no file
      return lit.modes.some((m) => !back(m.leaf, single.get(e.path)?.get(`${m.mode}\0${m.value}`)));
    };
    const made = madeOf(ctx.raw, printed.map((e) => ({ path: e.path, source: e.source, derived: derivedAt.has(e.path), lossy: lossy(e), root: roots.has(e.path) })));
    const carriedBy = (source: string): boolean => core.segments(source).some((_, i, sg) => made.homes.has(sg.slice(0, i + 1).join(".")));
    const madeOn = (e: ValueEntry): Dict | undefined => {
      if (island) return undefined;
      const m = made.tokens.get(e.path);
      const from = fromTok(e);
      // `written` is for edit detection (M1.T7.S5, Q1161): the default and each single-mode context a file prints (a combination is in no file, so no tool can edit it), only where import does not read the `$value`
      // (Q1374): a made token, a token carrying `raw`, a member of a group that carries it, and a child theme's token (imported from `own`). A plain token's edit is read from its `$value`, so its value is never written twice.
      if (m === undefined && from === undefined && !carriedBy(e.source)) return undefined;
      const written = { default: ref(base.get(e.path)!.value), ...Object.fromEntries([...(single.get(e.path) ?? [])].map(([k, c]) => { const [mode, v] = k.split("\0"); return [cellKey(modes, { [mode!]: model.context.modes[mode!]!.kind === "values" ? v! : v === "true" }), ref(c.value)]; })) };
      return { ...(m?.raw !== undefined && { raw: m.raw }), ...(m?.origin !== undefined && { origin: m.origin }), written, ...(from !== undefined && { from }) };
    };
    // the heads of the groups: a group's `$description` and `$extensions` as written, and the raw entry that sits on it
    const heads = new Map<string, { description?: string; extensions?: Dict; settings?: Dict; own?: { source: string; raw: unknown } }>();
    // a partial export writes the tokens the child wrote, the groups they sit in and the files that have any
    // a partial file holds the tokens the child wrote and the ones whose value derives from them (a colour with an alpha over a token the child set), which the overlay would otherwise leave stale
    const childTokens = wantsPartial ? new Set(printed.filter((e) => fromTok(e) === "child").map((e) => e.path)) : new Set<string>();
    const derives = new Set<string>();
    for (let changed = wantsPartial; changed;) {
      changed = false;
      for (const e of printed) {
        if (childTokens.has(e.path) || derives.has(e.path)) continue;
        if (reads(e.path).some((r) => (childTokens.has(r) || derives.has(r)) && !aliasOf.get(e.path)?.has(r))) { derives.add(e.path); changed = true; }
      }
    }
    // a brand's or an island's file keeps the cells the child wrote for it, on a parent's token too, and the tokens that derive from them there; a `themes` child of this theme is the theme's own, whole
    const cellOf_ = (e: ValueEntry, name: string): boolean => children[name] !== undefined || wrote(ownRaw!, `brands.${name}.${groupOf(e)}`, allKids.get(groupOf(e)), isGen(e));
    /** The tokens of `among` that read, other than by an alias, a token of `seed` or one of those already found: what a changed token leaves stale in a context. */
    const derivedFrom = (seed: ReadonlySet<string>, among: readonly ValueEntry[]): Set<string> => {
      const found = new Set<string>();
      for (let changed = true; changed;) {
        changed = false;
        for (const e of among) {
          if (seed.has(e.path) || found.has(e.path)) continue;
          if (reads(e.path).some((r) => (seed.has(r) || found.has(r)) && !aliasOf.get(e.path)?.has(r))) { found.add(e.path); changed = true; }
        }
      }
      return found;
    };
    const islandName = ctx.brand ?? model.scope?.name ?? "";
    const changedHere = island ? printed.filter((e) => model.scope?.changed.includes(e.path)) : [];
    const islandCells = new Set(changedHere.filter((e) => cellOf_(e, islandName)).map((e) => e.path));
    const islandSeed = new Set([...islandCells, ...childTokens, ...derives]);
    const islandKept = new Set([...islandCells, ...derivedFrom(islandSeed, changedHere)]);
    // an island the child's layer names is written whole: the parent's export may not have the set to overlay it on
    const brandsOwn = ownRaw?.["brands"];
    const islandWhole = island && (children[islandName] !== undefined || (isDict(brandsOwn) && isDict(brandsOwn[islandName])));
    const inFiles = wantsPartial && movers.length === 0 && !islandWhole ? printed.filter((e) => childTokens.has(e.path) || derives.has(e.path) || islandKept.has(e.path)) : printed;
    const kept = new Set(inFiles.map((e) => e.path));
    // an island's partial file can dangle too (a child token that aliases a token the island's changes do not touch), so its call reports as well, naming the island
    // a partial file keeps an alias as it is: it resolves on the parent's export (the overlay, ADR 0009 decision 1), and says so when the target is not in the files, so a reader of the file alone is not left with an unexplained dangling alias
    if (wantsPartial && inFiles.length < printed.length) {
      const dangling = inFiles.flatMap((e) => [...(aliasOf.get(e.path) ?? [])].filter((t) => !kept.has(t)).map((t) => `${e.path} -> ${t}`));
      if (dangling.length > 0) ctx.report({ code: "dtcg.partial-alias", path: "tokens", problem: `${island ? `the island ${islandName}'s partial file` : "a partial export"} keeps ${dangling.length === 1 ? "an alias" : `${dangling.length} aliases`} to ${dangling.length === 1 ? "a token" : "tokens"} the files do not hold (${dangling.slice(0, 5).join(", ")}${dangling.length > 5 ? `, and ${dangling.length - 5} more` : ""}): the alias resolves on the parent's export, not in these files alone`, fix: "read the files on top of the parent's export, or export without partial so the files hold every token" });
    }
    // a brand's cells of the main call: the cells the child wrote and what derives from them in that brand
    const brandKept = new Map<string, Set<string>>();
    const inBrand = (e: ValueEntry, v: string): boolean => {
      let k = brandKept.get(v);
      if (k === undefined) {
        const cells = printed.filter((x) => cellOf_(x, v));
        const seed = new Set([...cells.map((x) => x.path), ...childTokens, ...derives]);
        k = new Set([...cells.map((x) => x.path), ...derivedFrom(seed, printed)]);
        brandKept.set(v, k);
      }
      return k.has(e.path);
    };
    // F2: a token the child replaced writes its cell in every mode file, even one equal to its base: the parent's file may have a cell the child dropped
    const replaced = (e: ValueEntry): boolean => {
      if (!wantsPartial || fromTok(e) !== "child") return false;
      let at: unknown = ownRaw;
      for (const seg of groupOf(e).split(".")) {
        if (!isDict(at)) return false;
        if (at["$replace"] === true) return true;
        at = at[seg];
      }
      return isDict(at) && at["$replace"] === true;
    };
    const cellIn = (e: ValueEntry, m: string, v: string): Cell | undefined => {
      const mine = single.get(e.path)?.get(`${m}\0${v}`);
      if (mine !== undefined || m === "brand" || !replaced(e)) return mine;
      const raw = core.entryAt(model, e.path, { [m]: valuesOf(model.context.modes[m]!).find((x) => String(x) === v) as string | boolean });
      const at = raw === undefined ? undefined : filled(model, core, raw, { [m]: valuesOf(model.context.modes[m]!).find((x) => String(x) === v) as string | boolean });
      return at === undefined ? undefined : cellOf(at).cell;
    };
    const tokenPrefixes = new Set(model.tokens.flatMap((t) => { const sg = core.segments(t.source ?? t.path); return sg.map((_, i) => sg.slice(0, i + 1).join(".")); }));
    const isTokenKey = (p: string): boolean => tokenPrefixes.has(p);
    for (const e of island ? [] : inFiles) {
      const seg = core.segments(e.path);
      for (let i = 1; i <= seg.length; i++) {
        const g = seg.slice(0, i).join(".");
        if (heads.has(g) || (i === seg.length && !roots.has(e.path))) continue;
        const own = made.groups.get(g);
        const head = names.has(g) ? {} : headOf(ctx.raw, g, isTokenKey); // a group that is a token has its description on the token
        if (own !== undefined || head.description !== undefined || head.extensions !== undefined || head.settings !== undefined) heads.set(g, { ...head, ...(own !== undefined && { own }) });
        else heads.set(g, {});
      }
    }
    const tree = new Map<string, unknown>();
    const grouped = new Set<string>();
    // the tokens with no `written` (plain ones), so an import can tell one that was deleted or whose unit changed: a tree of names, each group's own under `$`, and a dimension's under `$px` or `$rem`
    const plain = new Map<string, unknown>();
    const unitOf = (c: Cell | undefined): string | undefined => (c?.type === "dimension" && isDict(c.value) ? (c.value["unit"] as string) : undefined);
    const addPlain = (e: ValueEntry): void => {
      // the unit only when every cell a file prints has it: an import compares each one with it
      const unit = unitOf(base.get(e.path));
      const key = unit !== undefined && [...(single.get(e.path)?.values() ?? [])].every((c) => unitOf(c) === unit) ? `$${unit}` : "$";
      const seg = core.segments(e.path);
      let at = plain;
      for (const s of seg.slice(0, -1)) at = (at.get(s) ?? at.set(s, new Map()).get(s)) as Map<string, unknown>;
      ((at.get(key) ?? at.set(key, []).get(key)) as string[]).push(seg[seg.length - 1]!);
    };
    for (const e of inFiles) {
      // a group's own keys go first in it, before the first token that sits in the group
      const seg = core.segments(e.path);
      for (let i = 1; i <= seg.length; i++) {
        const g = seg.slice(0, i).join(".");
        const h = heads.get(g);
        if (h === undefined || grouped.has(g) || (i === seg.length && !roots.has(e.path))) continue;
        grouped.add(g);
        if (h.description !== undefined) nestedAt(tree, [...core.segments(g), "$description"], h.description);
        const author = h.extensions === undefined ? undefined : Object.fromEntries(Object.entries(h.extensions).filter(([k]) => withProfile || k !== PROFILE));
        const groupProfile = withProfile && (h.own !== undefined || h.settings !== undefined);
        if ((author !== undefined && Object.keys(author).length > 0) || groupProfile) nestedAt(tree, [...core.segments(g), "$extensions"], { ...author, ...(groupProfile && { [PROFILE]: { ...(isDict(h.extensions?.[PROFILE]) ? h.extensions![PROFILE] : {}), ...(h.own !== undefined && { ...(h.own.source !== g && { source: h.own.source }), raw: h.own.raw }), ...(h.own === undefined && h.settings !== undefined && { settings: h.settings }) } }) });
      }
      const madeHere = madeOn(e);
      if (withProfile && madeHere === undefined) addPlain(e);
      nestedAt(tree, place(e.path), leaf(e, base.get(e.path)!, madeHere));
    }
    // the composites (ADR 0008 decision 3): a foundation mixin whose properties are a typography's or a border's fields, one more token at the mixin's path, its members aliases
    const composites = compositesOf(model, core, { printed: new Map(printed.map((e) => [e.path, base.get(e.path)!.type])), ref, profile: withProfile });
    for (const c of composites.tokens) {
      if (wantsPartial && !wrote(ownRaw!, c.path)) continue;
      const ext = c.token["$extensions"] as Dict | undefined; // a composite's profile carries its own `origin` and `written`, and whether the child wrote the mixin (`from`)
      nestedAt(tree, core.segments(c.path), ownRaw === undefined || ext === undefined ? c.token : { ...c.token, $extensions: { ...ext, [PROFILE]: { ...(ext[PROFILE] as Dict), from: wrote(ownRaw, c.path) ? "child" : "parent" } } });
    }
    hoistTypes(tree);
    if (island) return [{ path: `${folder}island.${fileSafe(ctx.brand ?? model.scope?.name ?? "")}.tokens.json`, contents: `${text(tree)}\n` }];
    const files: { path: string; contents: string }[] = [{ path: "base.tokens.json", contents: `${text(tree)}\n` }];

    const contexts: Record<string, Record<string, string>> = {};
    for (const [m, info] of modes) {
      for (const v of valuesOf(info)) {
        const changed = printed.filter((e) => (!wantsPartial || kept.has(e.path) || (m === "brand" && inBrand(e, String(v)))) && cellIn(e, m, String(v)) !== undefined);
        if (changed.length === 0) continue;
        const group = new Map<string, unknown>();
        for (const e of changed) nestedAt(group, place(e.path), leaf(e, cellIn(e, m, String(v))!));
        const name = `${fileSafe(m)}.${fileSafe(String(v))}.tokens.json`;
        (contexts[m] ??= {})[String(v)] = name;
        hoistTypes(group);
        files.push({ path: name, contents: `${text(group)}\n` });
      }
    }

    const modifiers: Dict = {};
    for (const [m, info] of modes) {
      const b = binding(info);
      modifiers[m] = {
        default: String(defaultOf(info)),
        contexts: Object.fromEntries(valuesOf(info).map((v) => [String(v), contexts[m]?.[String(v)] === undefined ? [] : [{ $ref: contexts[m]![String(v)] }]])),
        ...(withProfile && { $extensions: { [PROFILE]: { mode: m, ...(info.generated !== true && { contexts: valuesOf(info).map(String) }), ...(b !== undefined && { binding: b }), ...(info.generated === true && { generated: true }) } } }),
      };
    }
    const sourceOf = new Map(entries.map((e) => [e.path, e.source]));
    const sources = [...new Set([...left.keys()].map((p) => sourceOf.get(p) ?? p))];
    const domains = new Set(model.tokens.map((t) => (t.source ?? t.path).split(".")[0]!)); // the slices the model has tokens of: the subsystems', never named here
    const tokenKeys = new Set(model.tokens.map((t) => (t.source ?? t.path).split(".").slice(0, 2).join(".")));
    const rootOwn = rootOf(ctx.raw, domains, tokenKeys);
    const leftOut = leftOutOf(ctx.raw, sources, composites.left.map((c) => c.path), made.homes);
    // a group no file has a node for (all its tokens left out) still has its head: a domain's `$description`, `$extensions` and settings go
    // with its owners, a deeper group goes into `leftOut` whole, in the place of its members (M1.T7.S3)
    if (!island) {
      const inFileGroups = new Set(inFiles.flatMap((e) => { const sg = core.segments(e.source); return sg.map((_, i) => sg.slice(0, i + 1).join(".")); }));
      const groups = [...new Set(model.tokens.flatMap((t) => { const sg = core.segments(t.source ?? t.path); return sg.slice(0, -1).map((_, i) => sg.slice(0, i + 1).join(".")); }))];
      for (const g of groups.sort((a, b) => core.segments(a).length - core.segments(b).length)) {
        const sg = core.segments(g);
        if (inFileGroups.has(g) || sg.some((_, i) => made.groups.has(sg.slice(0, i + 1).join(".")))) continue;
        if (Object.keys(leftOut).some((k) => g === k || g.startsWith(`${k}.`))) continue;
        const ownedBy = rootOwn.owners[sg[0]!];
        if (sg.length > 1 && isDict(ownedBy) && ownedBy[sg[1]!] !== undefined) continue;
        const head = headOf(ctx.raw, g, isTokenKey);
        if (head.description === undefined && head.extensions === undefined && head.settings === undefined) continue;
        if (sg.length === 1) {
          const into = (rootOwn.owners[g] ??= {}) as Dict;
          if (head.description !== undefined) into["$description"] = head.description;
          if (head.extensions !== undefined) into["$extensions"] = head.extensions;
          Object.assign(into, head.settings);
          continue;
        }
        const entries = Object.entries(leftOut);
        const at = entries.findIndex(([k]) => k.startsWith(`${g}.`));
        for (const k of Object.keys(leftOut)) delete leftOut[k];
        const kept = entries.filter(([k]) => !k.startsWith(`${g}.`));
        const place = at < 0 ? kept.length : entries.slice(0, at).filter(([k]) => !k.startsWith(`${g}.`)).length;
        for (const [k, v] of [...kept.slice(0, place), [g, rawAt(ctx.raw, g)] as [string, unknown], ...kept.slice(place)]) leftOut[k] = v;
      }
    }
    // a group below a domain whose key order an import would not give back (M1.T7.S3): import writes a group's `$description`,
    // `$extensions` and settings (`unit`), then its own `base`, then its keys in the order the files print them, the left-out ones in `leftOut` order, the rest in written order, and its own `modes` last
    if (!island) {
      const fileKeys = new Map<string, string[]>();
      for (const e of inFiles) {
        const sg = core.segments(e.source);
        for (let i = 2; i < sg.length; i++) {
          const g = sg.slice(0, i).join(".");
          const list = fileKeys.get(g) ?? fileKeys.set(g, []).get(g)!;
          if (!list.includes(sg[i]!)) list.push(sg[i]!);
        }
      }
      // the left-out entries come back after the files' tokens, in the order `leftOut` lists them
      const leftKeys = new Map<string, string[]>();
      for (const path of Object.keys(leftOut)) {
        const sg = core.segments(path);
        for (let i = 2; i < sg.length; i++) {
          const g = sg.slice(0, i).join(".");
          const list = leftKeys.get(g) ?? leftKeys.set(g, []).get(g)!;
          if (!list.includes(sg[i]!)) list.push(sg[i]!);
        }
      }
      for (const g of leftKeys.keys()) if (!fileKeys.has(g)) fileKeys.set(g, []);
      const carriedGroup = (g: string): boolean => core.segments(g).some((_, i, sg) => made.groups.has(sg.slice(0, i + 1).join("."))); // its raw rides whole: its order with it
      for (const [g, printedKeys] of fileKeys) {
        if (carriedGroup(g)) continue;
        const node = rawAt(ctx.raw, g);
        if (!isDict(node)) continue;
        const written = Object.keys(node).filter((k) => node[k] !== undefined);
        const settings = Object.keys((names.has(g) ? {} : headOf(ctx.raw, g, isTokenKey)).settings ?? {});
        const predicted = ["$description", "$extensions", ...settings, "base"].filter((k) => written.includes(k));
        for (const k of [...printedKeys, ...(leftKeys.get(g) ?? [])]) if (written.includes(k) && k !== "modes" && !predicted.includes(k)) predicted.push(k);
        for (const k of written) if (!predicted.includes(k) && k !== "modes") predicted.push(k);
        if (written.includes("modes")) predicted.push("modes"); // a group's own `modes` after its children
        if (predicted.join("\0") !== written.join("\0")) rootOwn.order[g] = written;
      }
    }
    const resolver: Dict = {
      version: "2025.10",
      // an island is a set of its own, complete, and not in the resolution order (a reader loads it by name)
      sets: { base: { sources: [{ $ref: "base.tokens.json" }], ...(withProfile && { $extensions: { [PROFILE]: { version: 2, prefix: ctx.prefix, ...(own !== undefined && typeof layers?.extends === "string" && { extends: layers.extends }), ...(own !== undefined && layers?.extends === true && { extendsImported: true }), ...(wantsPartial && { partial: true }), ...(Object.keys(children).length > 0 && { children }), ...(Object.keys(rootOwn.registry).length > 0 && { registry: rootOwn.registry }), ...(Object.keys(leftOut).length > 0 && { leftOut }), ...(Object.keys(rootOwn.owners).length > 0 && { owners: rootOwn.owners }), ...(Object.keys(rootOwn.settings).length > 0 && { settings: rootOwn.settings }), ...(Object.keys(rootOwn.order).length > 0 && { order: rootOwn.order }), ...(plain.size > 0 && { plain }), ...(own !== undefined && { own }) } } }) }, ...Object.fromEntries((model.scopes ?? []).map((sc) => [`island.${sc.name}`, { sources: [{ $ref: `island.${fileSafe(sc.name)}.tokens.json` }] }])) },
      modifiers,
      resolutionOrder: [{ $ref: "#/sets/base" }, ...modes.map(([m]) => ({ $ref: `#/modifiers/${pointer(m)}` }))],
    };
    files.unshift({ path: "theme.resolver.json", contents: `${text(resolver)}\n` });

    // 4. what was left out, one note each (path, reason), then the count
    for (const e of entries) {
      const why = left.get(e.path);
      if (why === undefined) continue;
      const viaLeft = reads(e.path).find((p) => left.has(p));
      const fix = why.startsWith("reads ") ? `it reads ${why.slice(6)}, which is left out too; fix that token and this one prints` : why.startsWith("invalid ") ? `its value is not valid for the DTCG type ${why.slice(8)} (px and rem dimensions only, a colour object not a keyword, a weight from DTCG's list, a cubic-bezier with x in 0 to 1); write a value DTCG accepts` : (FIXES(withProfile)[why] ?? "nothing to do");
      ctx.report({ code: "dtcg.left-out", path: e.source, problem: `${e.path} is left out of the DTCG token files (${why}${why === "no $type" && viaLeft !== undefined ? `; it reads ${viaLeft}, which is left out too` : ""})`, fix });
    }
    // a composite that has its shape and cannot be written counts as a token left out; a near one is said once, with what it lacks
    for (const c of composites.left) ctx.report({ code: "dtcg.left-out", path: c.path, problem: `${c.path} is left out of the DTCG token files (${c.why})`, fix: c.fix });
    for (const c of composites.near) ctx.report({ code: "dtcg.near-composite", path: c.path, problem: `${c.path} sets part of a ${c.type} and lacks ${c.missing.join(", ")}, so it is not exported as one`, fix: `set ${c.missing.join(", ")} to export it as a DTCG ${c.type}` });
    // plain DTCG 2025.10's gradient is its stops only: the type, angle, shape and position ride in the profile, so a plain file says once per token what it does not carry; a transition has no `property` field, so its `property` rides there too
    // a size that grows with the width has one dimension in DTCG: its small end, said once for a scale
    if (!withProfile) {
      const grown = new Map<string, string[]>();
      for (const e of printed) if ((e.value as { fluid?: unknown } | undefined)?.fluid !== undefined && e.alias === undefined) grown.set(e.source, [...(grown.get(e.source) ?? []), e.path]);
      for (const [path, list] of grown) ctx.report({ code: "dtcg.field-dropped", path, problem: `${list.length > 1 ? `${list.length} sizes (${list.join(", ")}) grow` : `${list[0]} grows`} with the width, which a DTCG 2025.10 dimension cannot say: the plain file holds the small end`, fix: "export with `profile: true` so the profile carries the range and the large end, or leave it if the small end is enough" });
    }
    if (!withProfile)
      for (const e of printed) {
        if (e.kind === "transition") {
          if ([base.get(e.path), ...(single.get(e.path)?.values() ?? [])].some((c) => c?.profile?.["property"] !== undefined)) ctx.report({ code: "dtcg.field-dropped", path: e.source, problem: `${e.path} is a transition with a property, which DTCG 2025.10's transition (duration, delay, timingFunction) cannot carry: the plain file holds the timing`, fix: "export with `profile: true` so the profile carries it, or leave it if the timing is enough" });
          continue;
        }
        if (e.kind !== "gradient") continue;
        const dropped = new Set<string>();
        for (const c of [base.get(e.path), ...(single.get(e.path)?.values() ?? [])]) for (const k of ["type", "angle", "shape", "position"]) if (c?.profile?.[k] !== undefined && !(k === "type" && c.profile[k] === "linear")) dropped.add(k);
        if (dropped.size > 0) ctx.report({ code: "dtcg.field-dropped", path: e.source, problem: `${e.path} is a gradient with ${[...dropped].join(", ")}, which DTCG 2025.10's gradient (stops only) cannot carry: the plain file holds its stops`, fix: "export with `profile: true` so the profile carries it, or leave it if the stops are enough" });
      }
    const total = left.size + composites.left.length;
    if (total > 0) ctx.report({ code: "dtcg.left-out-count", path: "tokens", problem: `dtcg: ${total} of ${entries.length + composites.tokens.length + composites.left.length} tokens left out of the token files (each is listed above)`, fix: "nothing to do" });

    // 5. a token two modes change: a resolver reader gets the last modifier's file for the pair, and the model may say something else (a combination value). The profile carries it (the token's raw `modes` table).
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
      if (wrong.length > 0) {
        const brandPair = wrong.some((w) => w.split(",").some((x) => x.startsWith("brand=")));
        ctx.report({ code: "dtcg.combination", path: e.source, problem: `${e.path} has a value for a combination of modes that a resolver reader does not see: it reads the later modifier's file for ${wrong.join(" and ")}`, fix: withProfile ? (brandPair ? "the profile carries the pair (a brand's entry is verbatim in the root's `owners.brands`, the token's own pairs in its `raw` `modes` table), so a profile reader restores it; a reader without the profile can read it from theme.json printed with `modes: true`, or you can flatten the pair into one mode" : "the profile carries the pair (the token's `raw` has its `modes` table), so a profile reader restores it; a reader without the profile can read the pair from theme.json with `modes: true`, or you can flatten the pair into one mode") : "with `profile: true` the profile carries the pair, so a profile reader restores it; without it, read the pair from theme.json printed with `modes: true`, or flatten the pair into one mode" });
      }
    }
    return files.map((f) => ({ path: `${folder}${f.path}`, contents: f.contents }));
  },
});

export default dtcg;
