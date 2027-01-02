// `{ use: "dtcg", for: "figma" }` (step 235, M2.9.T1.S6): the token files Figma's variables import takes. A collection is a folder and a mode is a file (`<collection>/<value>.tokens.json`); every file of a collection holds the same
// tokens with the same types, a colour as an sRGB object, a length in px, a time in s, a font family as one name, a weight as a number. No resolver and no profile. What Figma has no variable for is left out of every file and named.
import type { Core, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { compositesOf } from "./composites.js";
import { combos, defaultOf, extensionsOf, fileSafe, filled, isDict, modesOf, nestedAt, noAlpha, text, unknownReason, valuesOf } from "./common.js";
import type { Combo, Dict } from "./common.js";
import { WEIGHT_NUMBERS, dtcgConvert, slotValue } from "./shapes.js";

/** The kinds that have a Figma variable through DTCG's shapes. */
const CONVERTED = new Set(["color", "length", "number", "opacity", "lineHeight", "fontWeight", "fontFamily", "time"]);
/** The kinds DTCG has no type for that a Figma number or string variable holds. */
const TEXTUAL = new Set(["string", "textTransform", "ratio", "integer"]);
/** CSS's generic families, and the two system aliases: none of them names a font a design tool can load. */
const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded", "math", "emoji", "fangsong", "-apple-system", "blinkmacsystemfont"]);

const round = (n: number, places: number): number => Math.round(n * 10 ** places) / 10 ** places || (n === 0 ? 0 : n);

interface Made {
  type: string;
  value: unknown;
  /** The family list a one-name font was cut from. */
  families?: readonly string[];
}
type Converted = { ok: Made } | { why: string };

/** One value of a token in Figma's shapes, or the words for why it has none. */
const convert = (core: Core, model: ThemeModel, e: ValueEntry, rootSize: number): Converted => {
  if (e.value === undefined) {
    const why = unknownReason(core, e);
    return { why: why === "external" ? `${e.kind} read from another system's stylesheet` : why === "var" ? `${e.kind} read from a CSS variable` : `${e.kind} with a value the build cannot compute` };
  }
  const v = slotValue(model.tokens.find((t) => t.path === e.path), e.value, rootSize) as { kind: string; value?: unknown; unit?: string };
  if (TEXTUAL.has(e.kind)) {
    if (v.kind === "number" && typeof v.value === "number") return { ok: { type: "number", value: v.value } };
    if (v.kind === "string" && typeof v.value === "string" && (e.kind === "string" || e.kind === "textTransform")) return { ok: { type: "string", value: v.value } };
    return { why: e.kind };
  }
  if (!CONVERTED.has(e.kind)) return { why: e.kind };
  const bad = { why: v.kind === "length" && v.unit !== "px" && v.unit !== "rem" ? `${e.kind} in a unit with no px (em, %)` : `${e.kind} with a value Figma cannot take` };
  const r = dtcgConvert(core, v as Parameters<typeof dtcgConvert>[1], e.kind, e.derivation);
  if (!("ok" in r)) return bad;
  const { $type, $value } = r.ok;
  switch ($type) {
    case "color": return { ok: { type: "color", value: noAlpha($value) } };
    case "number": return { ok: { type: "number", value: $value } };
    case "dimension": {
      const d = $value as { value: number; unit: string };
      return { ok: { type: "dimension", value: { value: d.unit === "rem" ? round(d.value * rootSize, 4) : d.value, unit: "px" } } };
    }
    case "duration": {
      const d = $value as { value: number; unit: string };
      return { ok: { type: "duration", value: { value: d.unit === "ms" ? round(d.value / 1000, 6) : d.value, unit: "s" } } };
    }
    case "fontWeight": {
      const n = typeof $value === "number" ? $value : ({ ...WEIGHT_NUMBERS, normal: 400, bold: 700 } as Record<string, number>)[$value as string];
      return n === undefined ? bad : { ok: { type: "number", value: n } };
    }
    case "fontFamily": {
      const list = $value as string[];
      return { ok: { type: "fontFamily", value: list.find((x) => !GENERIC.has(x.toLowerCase())) ?? list[0], ...(list.length > 1 && { families: list }) } };
    }
    default: return bad;
  }
};

interface Read {
  e: ValueEntry;
  /** The entry under one combination of modes. */
  at: (combo: Combo) => { entry: ValueEntry; made: Converted };
  /** The modes that change the token's value, in registry order. */
  changedBy: string[];
}

export interface FigmaContext {
  brand?: string | undefined;
  rootSize: number;
  report: (m: { code: string; path: string; problem: string; fix: string }) => void;
}

export const printFigma = (model: ThemeModel, core: Core, ctx: FigmaContext, folder: string): { path: string; contents: string }[] => {
  // an island is not exported: its call prints nothing, and the theme's call says so
  if (ctx.brand !== undefined || model.scope !== undefined) return [];
  const modes = modesOf(model);
  const info = (m: string) => model.context.modes[m]!;
  const entries = (core.values(model) as ValueEntry[]).map((e) => filled(model, core, e, {}));
  const tokenOf = new Map(model.tokens.map((t) => [t.path, t]));
  const left = new Map<string, string[]>(); // why -> paths
  const leave = (why: string, path: string): void => void (left.get(why) ?? left.set(why, []).get(why)!).push(path);

  // 1. every token: its value under every combination of the modes it depends on, and the modes that change it
  const reads: Read[] = [];
  const baseTypes = new Map<string, string>(); // the composites' members, as the normal export types them
  for (const e of entries) {
    const vary = [...(tokenOf.get(e.path)?.vary ?? [])].filter((m) => info(m) !== undefined).sort((a, b) => info(a).order - info(b).order);
    const memo = new Map<string, { entry: ValueEntry; made: Converted }>();
    const full = (combo: Combo): Combo => Object.fromEntries(vary.map((m) => [m, combo[m] ?? defaultOf(info(m))]));
    const at = (combo: Combo): { entry: ValueEntry; made: Converted } => {
      const c = full(combo);
      const key = JSON.stringify(c);
      let hit = memo.get(key);
      if (hit === undefined) {
        const raw = vary.every((m) => c[m] === defaultOf(info(m))) ? e : core.entryAt(model, e.path, c);
        const entry = raw === undefined ? e : filled(model, core, raw, c);
        memo.set(key, (hit = { entry, made: convert(core, model, entry, ctx.rootSize) }));
      }
      return hit;
    };
    const first = at({});
    if (!("ok" in first.made)) { leave(first.made.why, e.path); continue; }
    const normal = e.value === undefined ? undefined : dtcgConvert(core, slotValue(tokenOf.get(e.path), e.value, ctx.rootSize), e.kind, e.derivation);
    if (normal !== undefined && "ok" in normal) baseTypes.set(e.path, normal.ok.$type);
    const says = (c: Combo): string => {
      const { entry, made } = at(c);
      return JSON.stringify("ok" in made ? [made.ok.value, made.ok.families, entry.alias] : made.why);
    };
    const all = combos(model, vary);
    const changedBy = vary.filter((m) => all.some((c) => c[m] !== defaultOf(info(m)) && says(c) !== says({ ...c, [m]: defaultOf(info(m)) })));
    reads.push({ e, at, changedBy });
  }

  // 2. the collections: the first mode that changes any token makes the main one, with every token no other holds
  const main = modes.map(([m]) => m).find((m) => reads.some((r) => r.changedBy.includes(m)));
  const collectionOf = (r: Read): string | undefined => (main === undefined || r.changedBy.includes(main) ? main : (r.changedBy[0] ?? main));
  const filesOf = (collection: string | undefined): { value: string; combo: Combo }[] =>
    collection === undefined ? [{ value: "default", combo: {} }] : valuesOf(info(collection)).map((v) => ({ value: String(v), combo: { [collection]: v } }));

  interface Kept { r: Read; type: string }
  const collections = new Map<string | undefined, Kept[]>(main === undefined ? [] : [[main, []]]);
  for (const r of reads) {
    const collection = collectionOf(r);
    // a value that fails, or changes type, in any file of the collection leaves the token out of all of them: Figma makes a variable only for a token every file has, with one type
    const made = filesOf(collection).map((f) => r.at(f.combo).made);
    const failed = made.find((m): m is { why: string } => !("ok" in m));
    const types = new Set(made.flatMap((m) => ("ok" in m ? [m.ok.type] : [])));
    if (failed !== undefined) leave(failed.why, r.e.path);
    else if (types.size > 1) leave(`${r.e.kind} whose type differs between modes`, r.e.path);
    else (collections.get(collection) ?? collections.set(collection, []).get(collection)!).push({ r, type: [...types][0]! });
  }

  // 3. the files. Figma reads a `.` of a name as `/` and imports only the first of two equal names: no two tokens can meet so, as the grammar refuses `.` and `/` in a name and two names that differ in case only.
  const files: { path: string; contents: string }[] = [];
  const families = new Map<string, string>(); // path -> what was kept of the list
  const inlined = new Map<string, string>(); // path -> the alias target written as its value
  const order = [...collections].sort(([a], [b]) => (a === main ? -1 : b === main ? 1 : a === undefined || b === undefined ? 0 : info(a).order - info(b).order));
  for (const [collection, kept] of order) {
    if (kept.length === 0) continue;
    const byPath = new Map(kept.map((k) => [k.r.e.path, k]));
    const parents = new Set<string>();
    for (const p of byPath.keys()) { const seg = core.segments(p); for (let i = 1; i < seg.length; i++) parents.add(seg.slice(0, i).join(".")); }
    const place = (path: string): string[] => (parents.has(path) ? [...core.segments(path), "$root"] : core.segments(path));
    for (const f of filesOf(collection)) {
      const tree = new Map<string, unknown>();
      for (const { r, type } of kept) {
        const { entry, made } = r.at(f.combo);
        const ok = (made as { ok: Made }).ok;
        let value = ok.value;
        if (ok.families !== undefined) families.set(r.e.path, `${r.e.path} keeps ${JSON.stringify(ok.value)} of ${ok.families.join(", ")}`);
        if (entry.alias !== undefined) {
          // an alias stays when its target is in the same file, with the same type and the same value there
          const target = byPath.get(entry.alias);
          const read = target === undefined ? undefined : (target.r.at(f.combo).made as { ok: Made }).ok;
          if (read !== undefined && target!.type === type && JSON.stringify(read.value) === JSON.stringify(ok.value)) value = `{${place(entry.alias).join(".")}}`;
          else inlined.set(r.e.path, entry.alias);
        }
        const extensions = extensionsOf(r.e, false);
        const leaf: Dict = { $type: type, $value: value, ...(r.e.description !== undefined && { $description: r.e.description }), ...(isDict(extensions) && { $extensions: extensions }) };
        nestedAt(tree, place(r.e.path), leaf);
      }
      files.push({ path: `${folder}${collection === undefined ? "tokens" : fileSafe(collection)}/${fileSafe(f.value)}.tokens.json`, contents: `${text(tree)}\n` });
    }
  }

  // 4. what the files do not hold, one message each
  const composites = compositesOf(model, core, { printed: baseTypes, ref: (v) => v, profile: false });
  for (const c of composites.tokens) leave(String(c.token["$type"]), c.path);
  for (const c of composites.left) leave("text or border style", c.path);
  const count = [...left.values()].reduce((n, l) => n + l.length, 0);
  if (count > 0) ctx.report({ code: "dtcg.figma-left-out", path: "tokens", problem: `${count} tokens are left out of the Figma files, which have no variable for them: ${[...left].map(([why, l]) => `${why}: ${l.join(", ")}`).join("; ")}`, fix: "nothing to do; for a unit with no px, write the token in px or rem" });

  const hidden = new Map<string, string[]>(); // "shown\0not shown" -> paths
  for (const [collection, kept] of order)
    for (const { r } of kept) {
      const not = r.changedBy.filter((m) => m !== collection);
      if (not.length === 0) continue;
      const key = `${collection!}\0${not.join(", ")}`;
      (hidden.get(key) ?? hidden.set(key, []).get(key)!).push(r.e.path);
    }
  if (hidden.size > 0) ctx.report({ code: "dtcg.figma-two-modes", path: "tokens", problem: `a Figma variable has the modes of one collection, so these tokens show one mode and stay at the other's default: ${[...hidden].map(([k, l]) => { const [shown, not] = k.split("\0"); return `${not} is not shown (the collection is ${shown}) for ${l.join(", ")}`; }).join("; ")}`, fix: "nothing to do; to show the other mode, change a token under one of them only" });

  const islands = (model.scopes ?? []).map((s) => s.name);
  if (islands.length > 0) ctx.report({ code: "dtcg.figma-islands", path: "tokens", problem: `${islands.length === 1 ? "the island" : "the islands"} ${islands.join(", ")} ${islands.length === 1 ? "is" : "are"} not in the Figma files`, fix: "to show one in Figma, build it as a theme of its own, or make it a brand (route: \"mode\")" });
  const wide = entries.filter((e) => e.when.length > 0 || (e.value as { fluid?: unknown } | undefined)?.fluid !== undefined).map((e) => e.path).filter((p) => reads.some((r) => r.e.path === p));
  if (wide.length > 0) ctx.report({ code: "dtcg.figma-width", path: "tokens", problem: `a Figma variable has no value per width, so these tokens hold their value at the narrowest width only: ${wide.join(", ")}`, fix: "nothing to do" });
  if (families.size > 0) ctx.report({ code: "dtcg.figma-font", path: "tokens", problem: `Figma takes one font name, so a list keeps its first font that is no generic family: ${[...families.values()].join("; ")}`, fix: "nothing to do; put the font you design with first" });
  if (inlined.size > 0) ctx.report({ code: "dtcg.figma-alias", path: "tokens", problem: `these aliases are written as values, since the token they read is not in the same file with the same type: ${[...inlined].map(([p, t]) => `${p} (reads ${t})`).join(", ")}`, fix: "nothing to do; in Figma they do not follow the token they read" });
  return files;
};
