// The pieces of the profile that carry the raw theme's own data (ADR 0009 decision 2, step 206a): the authoring form on a token or a group, the cell keys of `written`, the registry, the owners and the tokens left out.
// Everything is read from the merged raw theme the build gives the adapter (`ctx.raw`) and written verbatim, so the profile has no second grammar.
import type { ModeInfo } from "@theme-registry/refract/adapter";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);

/** The keys of an entry that make a generator: its steps are tokens of their own, so the entry sits on the group that owns them. */
export const GENERATORS = ["ladder", "scale", "harmony"] as const;
/** The `origin` a generator's token gets (a harmony member is a derived colour). */
export const ORIGIN_OF: Record<string, "ladder" | "scale" | "derived"> = { ladder: "ladder", scale: "scale", harmony: "derived" };

/** The raw theme's entry at a dotted path, or `undefined`. */
export const rawAt = (raw: Dict | undefined, path: string): unknown => {
  let at: unknown = raw;
  for (const s of path.split(".")) {
    if (!isDict(at) || !Object.prototype.hasOwnProperty.call(at, s)) return undefined;
    at = at[s];
  }
  return at;
};
const parentOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf(".")));
const lastOf = (path: string): string => path.slice(path.lastIndexOf(".") + 1);

/** The keys that make a value more than a literal: an expression, a generator or a condition. */
const FORMS = new Set(["ref", "join", "step", "var", "external", "modifiers", "ladder", "scale", "harmony", "palette", "live", "fluid", "when", "at", "container", "steps"]);
const plainLeaf = (x: unknown): boolean => (Array.isArray(x) ? x.every(plainLeaf) : isDict(x) ? Object.entries(x).every(([k, v]) => !FORMS.has(k) && plainLeaf(v)) : true);
const ENTRY_KEYS = new Set(["base", "modes", "$description", "$extensions"]);
/** A plain literal whose single-mode values the modifiers already say: a literal, or `{ base, modes }` of literals with no combination in it. Anything else rides in the profile as written. */
export const isPlain = (entry: unknown): boolean => {
  if (!isDict(entry) || !("base" in entry || "modes" in entry)) return plainLeaf(entry);
  if (!Object.keys(entry).every((k) => ENTRY_KEYS.has(k)) || !plainLeaf(entry["base"])) return false;
  const table = entry["modes"];
  if (table === undefined) return true;
  if (!isDict(table)) return false;
  return Object.values(table).every((values) => isDict(values) && Object.values(values).every((v) => !(isDict(v) && ("base" in v || "modes" in v)) && plainLeaf(v)));
};

/** A cell's key: `default` when every modifier is at its default, else `<mode>=<value>` for each one that is not, joined by `,` in registry order. */
export const cellKey = (modes: readonly (readonly [string, ModeInfo])[], cell: Readonly<Record<string, string | boolean>>): string => {
  const parts: string[] = [];
  for (const [m, info] of modes) {
    if (!(m in cell)) continue;
    const dflt = info.kind === "values" ? info.default : false;
    if (cell[m] !== dflt) parts.push(`${m}=${String(cell[m])}`);
  }
  return parts.length === 0 ? "default" : parts.join(",");
};

/** What the registry holds, as the raw theme writes it, in its own key order: modes, breakpoints, containers, states and aliases, and the two query settings. */
const REGISTRY = new Set(["modes", "breakpoints", "containers", "states", "aliases", "rootSize", "queryUnit"]);
/** The top-level keys that are owners whole. */
const OWNERS = new Set(["components", "globals", "utilities", "presets", "brands"]);
/** The keys the root profile records another way (`extends` as the root's `extends`), not the root's settings. */
const HANDLED = new Set(["extends", "themes"]);
/** The keys of a domain slice that are owners, not tokens: its foundation mixins and the layout's structure settings. */

export interface Root {
  registry: Dict;
  owners: Dict;
  /** Every other top-level key that is not a token domain (`format`, `external`, `$description`, `$extensions`, any future key), verbatim. */
  settings: Dict;
  /**
   * The key order a reader cannot infer from the files (M1.T7.S3: import gives back the same raw theme, and key order means something, ADR 0002 decision 9): `""` the raw theme's
   * top-level keys, and each token domain's keys (its tokens and groups in the files' order interleave with its owners and left-out entries, which sit at the root).
   */
  order: Record<string, string[]>;
}
/**
 * What the root carries: a deny-list, not an allow-list. Every top-level key is the registry's, an owner's, a token domain's (its tokens are in the token files; its `mixins` and structure settings are owners) or a setting.
 * @param domains the top-level keys that are token domains (the subsystems' slices).
 * @param tokenKeys `<domain>.<key>` for every key of a domain some token comes from (printed or left out).
 */
export const rootOf = (raw: Dict | undefined, domains: ReadonlySet<string>, tokenKeys: ReadonlySet<string>): Root => {
  const out: Root = { registry: {}, owners: {}, settings: {}, order: {} };
  const top: string[] = [];
  for (const [k, v] of Object.entries(raw ?? {})) {
    if (v === undefined) continue;
    top.push(k);
    if (domains.has(k) && isDict(v)) out.order[k] = Object.keys(v).filter((s) => v[s] !== undefined);
    if (REGISTRY.has(k)) out.registry[k] = v;
    else if (OWNERS.has(k)) out.owners[k] = v;
    else if (domains.has(k)) {
      if (!isDict(v)) continue;
      // a domain's key no token comes from is an owner (`mixins`, `fontFaces`, the structure settings, any later one): a deny-list, like `settings`
      const mine = Object.fromEntries(Object.entries(v).filter(([s, x]) => !s.startsWith("$") && !tokenKeys.has(`${k}.${s}`) && x !== undefined));
      if (Object.keys(mine).length > 0) out.owners[k] = mine;
    } else if (!HANDLED.has(k)) out.settings[k] = v;
  }
  if (top.length > 0) out.order = { "": top, ...out.order };
  return out;
};

/** A group's own `$description` and `$extensions` as the raw theme writes them (a group that is no token: a slice, a palette of written-out shades). */
export const headOf = (raw: Dict | undefined, group: string, isTokenKey: (path: string) => boolean = () => false): { description?: string; extensions?: Dict; settings?: Dict } => {
  const node = rawAt(raw, group);
  if (!isDict(node)) return {};
  // a slot setting beside the tokens (`unit`, ADR 0002 decision 6): a key no token comes from, whose value is no group (M1.T7.S3)
  const settings = Object.fromEntries(Object.entries(node).filter(([k, v]) => !k.startsWith("$") && k !== "base" && k !== "modes" && v !== undefined && !isDict(v) && !Array.isArray(v) && !isTokenKey(`${group}.${k}`)));
  return {
    ...(typeof node["$description"] === "string" && { description: node["$description"] }),
    ...(isDict(node["$extensions"]) && { extensions: node["$extensions"] }),
    ...(Object.keys(settings).length > 0 && { settings }),
  };
};

/** Whether the authored literal is what re-parsing the exported value gives, exactly. */
export const same = (authored: unknown, reparsed: unknown): boolean => {
  // strict: import gives a px length and a ms time back as a number, so an authored `"12px"` is not the same and rides in the profile (M1.T7.S3)
  if (Array.isArray(authored) || isDict(authored)) return JSON.stringify(authored) === JSON.stringify(reparsed);
  return authored === reparsed;
};

/** An entry with the keys of the child tokens it holds removed (a group's `base` and settings are its own; its children's entries are their tokens'). */
export const withoutChildren = (entry: unknown, children: ReadonlySet<string>): unknown =>
  isDict(entry) && ("base" in entry || "modes" in entry) ? Object.fromEntries(Object.entries(entry).filter(([k]) => !children.has(k))) : entry;

/** The literals of a plain entry: the base (or the entry itself) and each single-mode value. */
export const literalsOf = (entry: unknown): { base: unknown; modes: { mode: string; value: string; leaf: unknown }[] } => {
  if (!isDict(entry) || !("base" in entry || "modes" in entry)) return { base: entry, modes: [] };
  const table = isDict(entry["modes"]) ? entry["modes"] : {};
  return { base: entry["base"], modes: Object.entries(table).flatMap(([mode, values]) => (isDict(values) ? Object.entries(values).map(([value, leaf]) => ({ mode, value, leaf })) : [])) };
};

/**
 * The tokens left out of the token files, keyed by raw path, each with the raw entry as written; a generator's step is listed by the entry that owns it, whole, a source several tokens share once. A fact has one home:
 * an entry that sits on a token or group of the files, or inside an entry listed here, is not listed again. A composite is listed by path alone (`null`): its data is in `owners`.
 * @param homes the raw paths whose entry sits on a token or group of the token files.
 */
export const leftOutOf = (raw: Dict | undefined, sources: readonly string[], composites: readonly string[], homes: ReadonlySet<string>): Dict => {
  const keys = new Set<string>();
  for (const source of sources) {
    const s = (GENERATORS as readonly string[]).includes(lastOf(source)) && rawAt(raw, parentOf(source)) !== undefined ? parentOf(source) : source;
    if (rawAt(raw, s) !== undefined) keys.add(s);
  }
  const out: Dict = {};
  const covered = (k: string, set: ReadonlySet<string>): boolean => k.split(".").slice(0, -1).some((_, i, a) => set.has(a.slice(0, i + 1).join(".")));
  for (const k of [...keys].sort((a, b) => a.split(".").length - b.split(".").length)) {
    if (homes.has(k) || covered(k, homes) || covered(k, new Set(Object.keys(out)))) continue;
    out[k] = rawAt(raw, k);
  }
  for (const c of composites) if (!(c in out)) out[c] = null;
  return out;
};

export interface Made {
  /** Per token path: `origin` and the raw entry to carry (absent: none). */
  tokens: Map<string, { origin?: "ladder" | "scale" | "derived"; raw?: unknown }>;
  /** Per group path: the profile of the group (`source`, `raw`). */
  groups: Map<string, { source: string; raw: unknown }>;
  /** The raw paths whose entry sits on a token or group. */
  homes: Set<string>;
}

/**
 * Which tokens carry what, one home per fact (Q1123). A generator's step has its `origin` and nothing else; a derived token (a `derive` in any cell) has `origin: "derived"`. A token whose entry re-parsing its value
 * would not give back (`lossy`) carries the entry on the outermost node of the files it belongs to: the group when it has children (whole, base and settings and generator), else itself; a token under an entry that is
 * already carried holds nothing of its own.
 * @param tokens the printed tokens: path, raw source, whether a cell of it holds a derivation, whether its entry is lossy, whether it has children (its group is its path).
 */
export const madeOf = (raw: Dict | undefined, tokens: readonly { path: string; source: string; derived: boolean; lossy: boolean; root: boolean }[]): Made => {
  const out: Made = { tokens: new Map(), groups: new Map(), homes: new Set() };
  const gen = (t: { path: string; source: string }): string | undefined => (t.source !== t.path && (GENERATORS as readonly string[]).includes(lastOf(t.source)) ? lastOf(t.source) : undefined);
  const covered = (source: string): boolean => source.split(".").slice(0, -1).some((_, i, a) => out.homes.has(a.slice(0, i + 1).join(".")));
  for (const t of [...tokens].sort((a, b) => a.source.split(".").length - b.source.split(".").length)) {
    const g = gen(t);
    if (g !== undefined) {
      out.tokens.set(t.path, { origin: ORIGIN_OF[g]! });
      continue;
    }
    const mine: { origin?: "derived"; raw?: unknown } = {};
    if (t.derived) mine.origin = "derived";
    const entry = rawAt(raw, t.source);
    if (t.lossy && entry !== undefined && !covered(t.source) && !out.homes.has(t.source)) {
      out.homes.add(t.source);
      if (t.root) out.groups.set(t.path, { source: t.source, raw: entry });
      else mine.raw = entry;
    }
    if (mine.origin !== undefined || mine.raw !== undefined) out.tokens.set(t.path, mine);
  }
  return out;
};
