// Edit detection (ADR 0009 decision 3, M1.T7.S5): a cell counts as edited when its `$value` differs from the profile's `written` for it beyond the kind's
// tolerance, never by comparing with a re-derivation. The files are read here a second time and quietly: a missing or unreadable one is the main import's message.
// A token that import does not read from its `$value` (made, carrying `raw`, under a group that does, a child theme's) carries `written`; a plain token has none (Q1374): its edit is read from its `$value` and applied by the main import, and not listed here. A file written before then, with `written` on a plain token, still lists it (`applied`).
import type { Message } from "@refractkit/core/adapter";
import { fromDTCGValue } from "@refractkit/dtcg";
import { type Json, filesOf, isObj, profileOf, rootProfileOf, sourceOf } from "./util.js";
import { type Seen, aliasOf, changeText, edited } from "./tolerance.js";

/** One cell another tool changed. */
export interface Edit {
  /** The token's DTCG path (a `$root` token at its group's path). */
  path: string;
  /** The raw path the author changes to keep the edit: the token's entry (`colors.border`), its `.base` when the entry is `{ base, modes }`, the cell's `modes.<mode>.<context>` entry for a context cell, a generator for one of its steps (`colors.neutral.ladder`; the step is `path`'s last segment, pinned by `at`). */
  raw: string;
  /** The cell's key: `default`, or `<mode>=<context>` as in the profile's `written`. */
  cell: string;
  /** The `$value` the profile wrote for the cell; `undefined` when the cell is one the file added. */
  old: unknown;
  /** The `$value` the file holds now, as in the file. */
  new: unknown;
  /** The file the cell is in. */
  file: string;
  /** Whether the import takes the new value into the raw theme: a plain token's cell, read from its `$value`. Any other token is rebuilt from the raw theme, a child theme from its own layer. */
  applied: boolean;
  /** Whether the new value is one this import can read. When not, it is never applied or pinned. */
  readable: boolean;
}

const GENERATORS = ["ladder", "scale", "harmony"];
const last = (path: string): string => path.slice(path.lastIndexOf(".") + 1);
/** The `import.edited` problem of an edit: its cell, and what changed (the changed members of a composite). */
export const editText = (e: Pick<Edit, "cell" | "old" | "new" | "readable">): string => `${e.cell}: ${changeText(e.old, e.new).line}${e.readable ? "" : " (unreadable)"}`;
const SHOWN = 8;
const list = (items: string[]): string => `${items.slice(0, SHOWN).join(", ")}${items.length > SHOWN ? `, and ${items.length - SHOWN} more` : ""}`;

/** A token's cell the profile lists and the files no longer hold. */
export interface Gone {
  path: string;
  cell: string;
  /** Whether the import still has it: it is rebuilt from the profile. Else it leaves the theme. */
  rebuilt: boolean;
  /** Whether the whole token is gone (no base file holds it). */
  whole: boolean;
}

/** The one note of what the files lost: what is rebuilt, what leaves the theme, and the brands and islands whose values for a removed token went with it. */
export function goneMessage(gone: readonly Gone[], overrides: readonly string[]): Message | undefined {
  if (gone.length === 0) return undefined;
  const of = (back: boolean): string[] => gone.filter((g) => g.rebuilt === back).map((g) => `${g.path} (${g.cell})`);
  const [rebuilt, left] = [of(true), of(false)];
  const parts = [...(rebuilt.length > 0 ? [`rebuilt from the profile: ${list(rebuilt)}`] : []), ...(left.length > 0 ? [`no longer in the theme: ${list(left)}`] : []), ...(overrides.length > 0 ? [`a brand or an island can only change a token the theme has, so these values are removed too: ${list([...overrides])}`] : [])];
  return { code: "import.deleted", level: "note", path: "", problem: `${gone.length} cell${gone.length === 1 ? "" : "s"} of the profile ${gone.length === 1 ? "is" : "are"} gone from the files; ${parts.join("; ")}`, fix: "to remove a rebuilt token, remove it from the raw theme; to keep one that is no longer there, put it back in the token file, or write it in the raw theme" };
}

interface Tok {
  path: string;
  type: unknown;
  value: unknown;
  profile: Json;
  written: Json;
  source: string;
}

/** The unit of a dimension's `$value` (or of an older draft's `"16px"`); undefined for an alias or anything else. */
const unitIn = (v: unknown): string | undefined => (isObj(v) ? (typeof v["unit"] === "string" ? v["unit"] : undefined) : typeof v === "string" ? /^-?[\d.]+(px|rem)$/.exec(v)?.[1] : undefined);

/** Walks a token file, a `$type` inherited from the groups above (DTCG lets a group set it), a `$root` token at its group's path. */
function walkTyped(doc: Json, visit: { token: (path: string, t: Json, type: unknown) => void; group: (path: string, g: Json) => void }, prefix = "", inherited: unknown = doc["$type"]): void {
  for (const [k, v] of Object.entries(doc)) {
    if (!isObj(v) || (k.startsWith("$") && k !== "$root")) continue;
    const path = k === "$root" ? prefix.replace(/\.$/, "") : `${prefix}${k}`;
    const type = v["$type"] ?? inherited;
    if ("$value" in v) visit.token(path, v, type);
    else {
      visit.group(path, v);
      walkTyped(v, visit, `${path}.`, type);
    }
  }
}

/**
 * Every edited cell of the token files, in the files' order: the base set (the `default` cell), then each modifier's context files (`<mode>=<context>`), with the messages that say so: one
 * one message per cell (`import.edited`, a note, when the edit is applied; `import.edit-unapplied`, a warning, when it is not or can not be read), a summary, and the grouped notes (an alias a tool inlined, a px length written in rem,
 * a cell the files lost) and warnings (a context the profile does not know).
 * @param child whether the export is a child theme's (it imports from `own`: no edit is applied).
 */
export function editsOf(resolver: Json, files: Readonly<Record<string, unknown>>, child: boolean): { edits: Edit[]; messages: Message[]; gone: Gone[] } {
  const edits: Edit[] = [];
  const messages: Message[] = [];
  const cache = new Map<string, Json | undefined>();
  const file = (name: string): Json | undefined => {
    if (!cache.has(name)) {
      let d: unknown = files[name];
      if (typeof d === "string") {
        try {
          d = JSON.parse(d);
        } catch {
          d = undefined;
        }
      }
      cache.set(name, isObj(d) ? d : undefined);
    }
    return cache.get(name);
  };
  const toks = new Map<string, Tok>(); // the base token of each path: its profile holds `written` for every cell (a context file's token carries none)
  const carried = new Set<string>(); // raw paths whose entry a `raw` already holds
  const entries = new Map<string, unknown>(); // those entries
  const under = (source: string): boolean => [...carried].some((c) => source === c || source.startsWith(`${c}.`));
  const seen = new Set<string>(); // path + cell, the cells the files hold
  const loaded = new Set<string>(); // the cells whose file was read
  const inlined: string[] = [];
  const rem: string[] = [];
  const pending: Omit<Edit, "applied">[] = [];
  const cells: (() => void)[] = []; // the comparisons, run once every base token is known (an alias resolves to a token that may come later in a file)
  const basePaths = new Set<string>(); // every token of the base files, plain ones too
  const plainVals = new Map<string, Map<string, unknown>>(); // path -> cell -> the `$value` its file holds, for the tokens with no `written` (what an alias to one reads)
  const orphans: string[] = []; // a context file's token whose base token is gone
  const present = new Map<string, Set<string>>(); // cell -> every token its files hold
  const unread = new Set<string>(); // cells with a file the input lacks: the import says that itself
  const holds = (cell: string): Set<string> => present.get(cell) ?? present.set(cell, new Set()).get(cell)!;

  /** An alias's value in a cell: the target's `written` for it (else for the default), else its `$value`, through chains. */
  const resolve = (alias: string, cell: string, depth = 0): unknown => {
    const t = toks.get(alias);
    if (depth > 20) return undefined;
    // a plain token has no `written`: its value in a cell is the one its file holds
    const v = t === undefined ? (plainVals.get(alias)?.get(cell) ?? plainVals.get(alias)?.get("default")) : (t.written[cell] ?? t.written["default"] ?? t.value);
    if (v === undefined) return undefined;
    const next = aliasOf(v);
    return next === undefined ? v : resolve(next, cell, depth + 1);
  };
  const inline = (v: unknown, cell: string): unknown => {
    const a = aliasOf(v);
    if (a !== undefined) return resolve(a, cell) ?? v;
    if (Array.isArray(v)) return v.map((x) => inline(x, cell));
    if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, inline(x, cell)]));
    return v;
  };
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  const judge = (tok: Tok, cell: string, now: unknown, name: string, type: unknown): void => {
    const key = `${tok.path}\0${cell}`;
    if (seen.has(key)) return; // a file listed twice
    seen.add(key);
    const added = !(cell in tok.written);
    const old = tok.written[cell];
    if (!added) {
      const flags: Seen = { unit: false };
      // a tool that inlines an alias writes the value it resolves to: in the cell, through chains, member by member for a composite; that is no edit
      const was = inline(old, cell);
      if (was !== old && !same(was, old) && !edited(type, was, now)) {
        inlined.push(`${tok.path} (${cell})`);
        return;
      }
      if (!edited(type, old, now, flags)) {
        if (flags.unit) rem.push(`${tok.path} (${cell})`);
        return;
      }
    }
    const readable = fromDTCGValue({ $type: String(type), $value: now } as never).value !== undefined;
    pending.push({ path: tok.path, raw: rawPath(tok, cell), cell, old: added ? undefined : old, new: now, file: name, readable });
  };
  /** The raw entry at a raw path, when a `raw` carries it (its own, or a group above's, read down to the path). */
  const entryAt = (p: string): unknown => {
    if (entries.has(p)) return entries.get(p);
    for (const c of carried) {
      if (!p.startsWith(`${c}.`)) continue;
      let o: unknown = entries.get(c);
      for (const k of p.slice(c.length + 1).split(".")) o = isObj(o) ? o[k] : undefined;
      return o;
    }
    return undefined;
  };
  const rawPath = (tok: Tok, cell: string): string => {
    const src = tok.source;
    if (src !== tok.path && GENERATORS.includes(last(src))) return src; // a generator's step
    if (cell !== "default") {
      const at = cell.indexOf("=");
      const [m, c] = [cell.slice(0, at), cell.slice(at + 1)];
      // a cell the raw holds in its group's mode-first table (`colors.accent.modes.theme.dark.subtle`) lives there, not in a table of its own
      const g = src.slice(0, Math.max(0, src.lastIndexOf(".")));
      const table = isObj(entryAt(g)) ? ((entryAt(g) as Json)["modes"] as Json | undefined)?.[m] : undefined;
      if (src.includes(".") && isObj(table) && isObj(table[c]) && last(src) in (table[c] as Json)) return `${g}.modes.${m}.${c}.${last(src)}`;
      return `${src}.modes.${m}.${c}`;
    }
    const entry = entryAt(src);
    if (isObj(entry) && "base" in entry) return `${src}.base`;
    if (isObj(entry) && "ladder" in entry) return `${src}.ladder`;
    return src;
  };

  const sets = isObj(resolver["sets"]) ? (resolver["sets"] as Json) : {};
  if (isObj(sets["base"])) {
    for (const name of filesOf(resolver, [{ $ref: "#/sets/base" }])) {
      const doc = file(name);
      if (doc === undefined) continue;
      loaded.add("default");
      walkTyped(doc, {
        group: (path, g) => {
          const p = profileOf(g);
          if (p?.["raw"] === undefined) return;
          const at = sourceOf(g, path);
          carried.add(at);
          entries.set(at, p["raw"]);
        },
        token: (path, t, type) => {
          basePaths.add(path);
          holds("default").add(path);
          plainVals.set(path, new Map([["default", t["$value"]]]));
          const p = profileOf(t);
          // a token with no `written` is a plain one: import reads its `$value`, there is nothing to compare it with (Q1374)
          if (p === undefined || !isObj(p["written"])) return;
          const source = sourceOf(t, path);
          if (p["raw"] !== undefined) {
            carried.add(source);
            entries.set(source, p["raw"]);
          }
          const tok: Tok = { path, type, value: t["$value"], profile: p, written: p["written"], source };
          if (!toks.has(path)) toks.set(path, tok);
          cells.push(() => judge(tok, "default", t["$value"], name, type));
        },
      });
    }
  }
  // the cells the profile knows, so a context the tool renamed is told from one it did not touch
  const known = new Set([...toks.values()].flatMap((t) => Object.keys(t.written)));
  // a plain token has no `written`, so a context only plain tokens change is in no cell: a context is unmatched only when the profile knows others of its mode and one of them is gone from the resolver (a rename)
  const knownCtx = new Map<string, Set<string>>(); // mode -> the contexts some written cell names
  for (const cell of known) for (const part of cell.split(",")) { const [m, c] = part.split("="); if (m !== undefined && c !== undefined) (knownCtx.get(m) ?? knownCtx.set(m, new Set()).get(m)!).add(c); }
  const modifiers = isObj(resolver["modifiers"]) ? (resolver["modifiers"] as Json) : {};
  for (const [m, mod] of Object.entries(modifiers)) {
    if (!isObj(mod) || !isObj(mod["contexts"])) continue;
    const mode = (profileOf(mod)?.["mode"] as string | undefined) ?? m;
    for (const [ctx, refs] of Object.entries(mod["contexts"] as Json)) {
      const cell = `${mode}=${ctx}`;
      const all = filesOf(resolver, refs);
      const names = all.filter((n) => file(n) !== undefined);
      if (names.length < all.length) unread.add(cell);
      for (const name of names) walkTyped(file(name)!, { group: () => {}, token: (path) => holds(cell).add(path) });
      if (names.length === 0) continue;
      if (profileOf(mod)?.["generated"] === true) continue; // the brand modifier: its values are in the root's `brands`
      // the contexts the export declared (the modifier's profile), else (a file written before) the cells the profile knows
      const declared = profileOf(mod)?.["contexts"];
      const gone = [...(knownCtx.get(mode) ?? [])].some((c) => !(c in (mod["contexts"] as Json)));
      if (Array.isArray(declared) ? !declared.includes(ctx) : !known.has(cell) && gone) {
        messages.push({ code: "import.context-unmatched", level: "warning", path: `modifiers.${m}.contexts.${ctx}`, problem: `the context \`${ctx}\` of \`${m}\` (cell \`${cell}\`) is not one the profile wrote a value for, so its files are not compared`, fix: "keep the modifier and context names the export wrote, or add the values to the raw theme by hand" });
        continue;
      }
      loaded.add(cell);
      for (const name of names) {
        walkTyped(file(name)!, {
          group: () => {},
          token: (path, t, type) => {
            (plainVals.get(path) ?? plainVals.set(path, new Map()).get(path)!).set(cell, t["$value"]);
            const tok = toks.get(path);
            if (tok === undefined) {
              if (!basePaths.has(path) && profileOf(t) !== undefined) orphans.push(`${path} (default)`);
              return;
            }
            cells.push(() => judge(tok, cell, t["$value"], name, t["$type"] ?? type ?? tok.type));
          },
        });
      }
    }
  }

  for (const run of cells) run();

  // the profile lists every token of every cell: one its files no longer hold was deleted; a plain one whose unit is another than the export's is said, its number not being recorded
  const units: string[] = [];
  const recorded: { path: string; cell: string }[] = [];
  const listed = (node: unknown, cell: string, prefix: string): void => {
    if (!isObj(node)) return;
    for (const [k, v] of Object.entries(node)) {
      if (!k.startsWith("$")) listed(v, cell, `${prefix}${k}.`);
      else if (Array.isArray(v)) {
        for (const name of v) {
          const path = `${prefix}${String(name)}`;
          recorded.push({ path, cell });
          if (k === "$" || toks.has(path)) continue;
          const unit = unitIn(plainVals.get(path)?.get(cell));
          if (unit !== undefined && unit !== k.slice(1)) units.push(`${path} (${cell}): ${k.slice(1)} to ${unit}`);
        }
      }
    }
  };
  const record = rootProfileOf(resolver)?.["tokens"];
  if (isObj(record)) for (const [cell, tree] of Object.entries(record)) listed(tree, cell, "");

  // the edits, applied or not: a plain token's cell is read from its `$value` (the profile holds no entry for it, no origin, and no group above carries one); a child theme imports from `own`
  for (const e of pending) {
    const tok = toks.get(e.path)!;
    // a cell a context file added is read by the import (it has a `source`, or its path is the source)
    const applied = !child && e.readable && tok.profile["raw"] === undefined && tok.profile["origin"] === undefined && !under(tok.source);
    edits.push({ ...e, applied });
  }
  const done = edits.filter((e) => e.applied).length;
  if (edits.length > 0) messages.push({ code: "import.edits", level: "note", path: "", problem: `${edits.length} edit${edits.length === 1 ? "" : "s"} found: ${done} applied, ${edits.length - done} not applied`, fix: "an applied edit is in the raw theme; for each other one, change the raw theme where its message says" });
  for (const e of edits) {
    const step = e.raw !== e.path && GENERATORS.includes(last(e.raw));
    const fix = !e.readable
      ? `${e.file} holds a value this import cannot read there: it is ignored, and the raw theme keeps its own`
      : e.applied
        ? `read from ${e.file}: the raw theme takes the new value at \`${e.raw}\``
        : child
          ? `${e.file} changed \`${e.path}\`, but a child theme imports from its own layer, so the edit is not kept; to keep it, change \`${e.raw}\` in the child's raw theme`
          : `${e.file} changed \`${e.path}\`, which is rebuilt from the raw theme, so the edit is not kept; to keep it, change \`${e.raw}\` in the raw theme${step ? ` (pin the step with \`at\`)` : ""}`;
    const said = { path: e.raw, problem: editText(e), fix };
    messages.push(e.applied ? { code: "import.edited", level: "note", ...said } : { code: "import.edit-unapplied", level: "warning", ...said });
  }
  if (inlined.length > 0) messages.push({ code: "import.alias-inlined", level: "note", path: "", problem: `${inlined.length} alias${inlined.length === 1 ? " was" : "es were"} replaced by the value it resolves to (${list(inlined)}): not an edit, the alias stays`, fix: "nothing to do; to detach a token from its alias, write the new value in the raw theme" });
  if (rem.length > 0) messages.push({ code: "import.unit-changed", level: "note", path: "", problem: `${rem.length} length${rem.length === 1 ? " is" : "s are"} written in rem for px (or px for rem) at 16 px per rem (${list(rem)}): not an edit`, fix: "nothing to do" });
  if (units.length > 0) messages.push({ code: "import.unit-changed", level: "note", path: "", problem: `${units.length} length${units.length === 1 ? " has" : "s have"} another unit than the export wrote (${list(units)}): a plain token's number is not recorded, so the raw theme takes the value as the file has it`, fix: "check each one; if the length should not change, write it in the raw theme" });
  // a token or a cell that is gone, and what happens to it: the profile rebuilds a generated one, a plain one leaves the theme
  const root = rootProfileOf(resolver) ?? {};
  const owned = (path: string): boolean => path.split(".").reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), root["owners"]) !== undefined;
  const rebuilt = (path: string, cell: string): boolean => {
    if (child || (cell.startsWith("brand=") && (isObj(root["children"]) || owned("brands")))) return true;
    const t = toks.get(path);
    if (t !== undefined) return t.profile["raw"] !== undefined || t.profile["origin"] !== undefined || under(t.source);
    return !basePaths.has(path) && (under(path) || owned(path));
  };
  const gone = new Map<string, Gone>();
  const lose = (path: string, cell: string): void => {
    gone.set(`${path} (${cell})`, { path, cell, rebuilt: rebuilt(path, cell), whole: !basePaths.has(path) });
  };
  for (const { path, cell } of recorded) if (!unread.has(cell) && present.get(cell)?.has(path) !== true) lose(path, cell);
  // a file written before the profile listed its tokens: the cells `written` has, and a context file's token without its base one
  for (const path of orphans) lose(path.slice(0, path.lastIndexOf(" (")), "default");
  for (const t of toks.values()) for (const c of Object.keys(t.written)) if (loaded.has(c) && !seen.has(`${t.path}\0${c}`)) lose(t.path, c);
  return { edits, messages, gone: [...gone.values()] };
}
