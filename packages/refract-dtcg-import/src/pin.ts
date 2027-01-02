// Pinning an edit (ADR 0009 decision 3, M1.T7.S5 part b): an edit `edits.ts` found and the import did not apply (the token is rebuilt from the raw theme) is written into the raw theme
// so the edit survives: a ladder step by `ladder.at`, any other cell as a literal in that cell of the token's `modes` table, or in its `base`. A pin is one line, with how to undo it.
// A pin is kept only when it is verified (Q1164): the pinned raw theme is built and its model compared, cell by cell, with the model of the unpinned import. Only the edited cells and the
// tokens that read them may differ, and each pinned cell must show its edit; a pin that does not build, moves another cell or does not show its edit is undone and its edit stays a warning.
import type { Message } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { fromDTCGValue } from "@refractkit/dtcg";
import { type Json, filesOf, hasAlias, isObj, profileOf } from "./util.js";
import { type Edit, editText } from "./edits.js";
import { changeText, edited, outsideSrgb } from "./tolerance.js";

/** One pinned edit, one line of the report. */
export interface Pin {
  /** The token's DTCG path. */
  path: string;
  /** The cell: `default`, or `<mode>=<context>` as in `Edit.cell`. */
  cell: string;
  /** The value the profile wrote for the cell, as a person reads it (`#3b82f6`, `16px`, `{colors.neutral.700}`; `(none)` for a cell a file added); for a composite, the changed members (`shadow[0].color: #000000`). */
  old: string;
  /** The value the file holds now, in the same form. */
  new: string;
  /** The sentence that undoes this pin and no other: computed against the final raw theme, it names the leaf the pin made or replaced, ``delete `colors.brand.ladder.at.600` `` or ``restore `colors.border.modes.theme.dark` to {"ref":"…"} ``; `; `-joined when it is more than one. */
  unpin: string;
}

const segments = (path: string): string[] => (path === "" ? [] : path.split("."));
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
const getAt = (root: Json, path: string): unknown => segments(path).reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), root);
/** Puts `value` at `path`, making the objects on the way. */
const setAt = (root: Json, path: string, value: unknown): void => {
  const keys = segments(path);
  let o = root;
  for (const k of keys.slice(0, -1)) {
    if (!isObj(o[k])) o[k] = {};
    o = o[k] as Json;
  }
  o[keys[keys.length - 1]!] = value;
};
/** The keys that make an object a token's entry, not a value. */
const ENTRY = ["base", "modes", "when", "ladder", "scale", "palette", "step", "harmony", "live", "unit", "fluid"];
const VALUE = ["ref", "join", "external", "var", "local", "literal"];
const isEntry = (v: unknown): v is Json => isObj(v) && ENTRY.some((k) => k in v) && !VALUE.some((k) => k in v);
const last = (path: string): string => path.slice(path.lastIndexOf(".") + 1);
const head = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf(".")));
const isAlias = (v: unknown): boolean => typeof v === "string" && v.trim().startsWith("{") && v.trim().endsWith("}");

/**
 * The sentence that undoes a change: for each place `before` and `after` differ, descended to the leaf, ``delete `path` `` when it was not there and ``restore `path` to <JSON>`` otherwise,
 * joined by `; ` (a place the pin wrote is one value: a composite is restored whole). Computed against a raw theme that holds every other pin, so it names the leaf the pin created or replaced and touches no other pin.
 */
function unpinFor(before: Json, after: Json, stops: string[]): string {
  const ops: string[] = [];
  const go = (b: unknown, a: unknown, path: string[]): void => {
    if (JSON.stringify(b) === JSON.stringify(a)) return;
    if (isObj(b) && isObj(a) && !stops.includes(path.join("."))) {
      for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) go(b[k], a[k], [...path, k]);
      return;
    }
    const where = path.join(".");
    ops.push(b === undefined ? `delete \`${where}\`` : `restore \`${where}\` to ${JSON.stringify(b)}`);
  };
  go(before, after, []);
  return ops.join("; ");
}

interface Cells {
  type: string;
  cells: string[];
  written: Json;
  /** The members the export filled in that the raw theme did not have (`letterSpacing` of a typography mixin). */
  filled: string[];
}
/** The base token of each path: its `$type` (groups above may set it) and what the profile wrote for it in each cell. */
function indexOf(resolver: Json, files: Readonly<Record<string, unknown>>): Map<string, Cells> {
  const out = new Map<string, Cells>();
  const sets = isObj(resolver["sets"]) ? (resolver["sets"] as Json) : {};
  if (!isObj(sets["base"])) return out;
  for (const name of filesOf(resolver, [{ $ref: "#/sets/base" }])) {
    let d: unknown = files[name];
    if (typeof d === "string") {
      try {
        d = JSON.parse(d);
      } catch {
        continue;
      }
    }
    if (!isObj(d)) continue;
    const go = (o: Json, prefix: string, inherited: unknown): void => {
      for (const [k, v] of Object.entries(o)) {
        if (!isObj(v) || (k.startsWith("$") && k !== "$root")) continue;
        const path = k === "$root" ? prefix.replace(/\.$/, "") : `${prefix}${k}`;
        const type = v["$type"] ?? inherited;
        if ("$value" in v) {
          const w = profileOf(v)?.["written"];
          if (isObj(w) && !out.has(path)) out.set(path, { type: String(type), cells: Object.keys(w), written: w, filled: Array.isArray(profileOf(v)?.["filled"]) ? (profileOf(v)?.["filled"] as unknown[]).map(String) : [] });
        } else go(v, `${path}.`, type);
      }
    };
    go(d, "", d["$type"]);
  }
  return out;
}

// ---- writing the pins -------------------------------------------------------------------------------------------------------------------------------

/** What writing one edit did: where, what, the sentence that undoes it, and whether it replaced something the author wrote. */
interface Written {
  edit: Edit;
  /** The edit whose write this is (the default cell's, for a cell edited to the same colour). */
  rep: Edit;
  /** The phrase for what was written, when it is not the literal itself (a number written for a length). */
  extra?: string;
  where: string;
  value: unknown;
  how: string;
  unpin: string;
  /** Every place the write put a value in (the leaf an unpin works at). */
  places: string[];
  authored: boolean;
}

const literalOf = (index: Map<string, Cells>, e: Edit): unknown => fromDTCGValue({ $type: index.get(e.path)?.type ?? "", $value: e.new } as never).value;
/** An edit's old value as a raw literal in its cell, when it is one (the colour a ladder step had). */
const oldLiteral = (index: Map<string, Cells>, path: string, cell: string): unknown => {
  const t = index.get(path);
  const w = t?.written[cell];
  return w === undefined || isAlias(w) ? undefined : fromDTCGValue({ $type: t!.type, $value: w } as never).value;
};

/** A composite without the members the export filled in: a pin adds no member the raw theme did not have (also inside a mixin's `css`). */
function withoutFilled(lit: unknown, filled: string[]): unknown {
  if (filled.length === 0 || !isObj(lit)) return lit;
  const drop = (o: Json): Json => Object.fromEntries(Object.entries(o).filter(([k]) => !filled.includes(k)));
  return isObj(lit["css"]) ? { ...lit, css: drop(lit["css"] as Json) } : drop(lit);
}

/** Whether an edit has a pin form at all, else why not (the sentence of the warning). */
function noForm(index: Map<string, Cells>, e: Edit): string | undefined {
  if (e.raw !== e.path && last(e.raw) === "harmony")
    return `a ${last(e.raw)}'s step has no pin form yet (its steps are generated, and a token of the same name would clash with it); to keep ${changeText(e.old, e.new).new}, change the ${last(e.raw)}'s settings so the step comes out as it, or write it as a token of its own and refer to that`;
  if (e.raw !== e.path && last(e.raw) === "ladder" && head(e.path) === head(e.raw) && typeof literalOf(index, e) !== "string")
    return "a ladder step's `at` takes a colour or `{ l, c, h }`, not an alias; to keep the alias, write the step as its own token";
  if (e.raw !== e.path && last(e.raw) === "scale" && !pinnable(atLiteral(literalOf(index, e))))
    return `${isAlias(e.new) ? "a scale step's `at` takes a number of px or a px/rem/em length, not an alias" : "a scale step's `at` takes a number of px or a px/rem/em length, not this value"}; to keep it, write the step as its own token, or change the scale's settings so the step comes out as it`;
  if (literalOf(index, e) === undefined) return "the new value is not one the raw theme can hold";
  return undefined;
}
/** A step a generator made, which `<generator>.at` pins: a ladder's or a scale's. */
const isStep = (e: Edit): boolean => e.raw !== e.path && ["ladder", "scale"].includes(last(e.raw)) && head(e.path) === head(e.raw);
/**
 * The parameter names of a scale's object form (the others are a factor map's steps): a copy of core's `SCALE_PARAMS`, which is not on a public entry (a package that needs only this list must not make it API); `test/pin.test.ts` reads core's list and
 * fails when the two differ.
 */
export const SCALE_PARAMS = ["curve", "ratio", "steps", "anchor", "factors", "precision", "at"];
const hasScaleParams = (v: unknown): v is Json => isObj(v) && SCALE_PARAMS.some((k) => k in v);
/** A scale pin's literal as `at` takes it (a number of px, a px/rem/em length, or for a time a number of ms): px and ms are numbers, rem and em stay the string in their own unit (a rem is never converted: the root size is the theme's). */
const PIN_LENGTH = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em)$/;
const atLiteral = (lit: unknown): unknown => {
  const m = typeof lit === "string" ? /^(-?\d*\.?\d+)(px|ms|s)$/.exec(lit) : null;
  return m === null ? lit : Math.round(Number(m[1]) * (m[2] === "s" ? 1000 : 1) * 1e6) / 1e6;
};
/** Whether a literal is one `scale.at` takes. */
const pinnable = (lit: unknown): boolean => (typeof lit === "number" && Number.isFinite(lit)) || (typeof lit === "string" && PIN_LENGTH.test(lit.trim()));

/** Writes the pins of `edits` into `raw`, in order; the edits that have no pin form are left out. */
function write(raw: Json, edits: Edit[], index: Map<string, Cells>): Written[] {
  const out: Written[] = [];
  const todo = edits.filter((e) => noForm(index, e) === undefined);
  const done = new Set<Edit>();
  for (const e of todo) {
    if (done.has(e)) continue;
    if (isStep(e)) {
      const group = todo.filter((x) => isStep(x) && x.raw === e.raw && last(x.path) === last(e.path));
      for (const x of group) done.add(x);
      out.push(...pinStep(raw, group, index));
    } else {
      done.add(e);
      const w = pinCell(raw, e, withoutFilled(literalOf(index, e), index.get(e.path)?.filled ?? []), index);
      if (w !== undefined) out.push(w);
    }
  }
  return out;
}

/** The entry object of a mode cell of a token's entry, made when it is absent (a value cell becomes `{ base: value }`). */
function cellOf(E: Json, mode: string, ctx: string): Json {
  if (!isObj(E["modes"])) E["modes"] = {};
  const m = E["modes"] as Json;
  if (!isObj(m[mode])) m[mode] = {};
  const byCtx = m[mode] as Json;
  const v = byCtx[ctx];
  if (isEntry(v)) return v;
  const cell: Json = v === undefined ? {} : { base: v };
  byCtx[ctx] = cell;
  return cell;
}
const splitCell = (cell: string): [string, string] => [cell.slice(0, cell.indexOf("=")), cell.slice(cell.indexOf("=") + 1)];

/**
 * A ladder step: the default cell's pin goes in the base, where the files resolve every context without a cell of its own to it; each context that has its own written cell and was not
 * edited to that colour is pinned back to the colour it had (a pin in the base reaches every cell). A mode cell's edit is `ladder.at` inside that cell's entry.
 * A scale step is the same with `scale.at`. A shorthand scale (`1.25`, a factor map) becomes the object form to hold the pin, and its unpin restores the shorthand whole when this pin alone made the form, so the raw theme comes back as it was;
 * when other pins share the scale each unpin names its own leaf, and the last one undone leaves `{ ratio, at: {} }` (the same model, as a ladder's `at: {}`).
 */
function pinStep(raw: Json, edited: Edit[], index: Map<string, Cells>): Written[] {
  const group = [...edited].sort((a, b) => (a.cell === "default" ? -1 : b.cell === "default" ? 1 : 0)); // the default cell's pin first: the others may be the same colour
  const first = group[0]!;
  const ladderPath = first.raw; // colors.neutral.ladder, or layout.spacing.scale
  const key = last(ladderPath) as "ladder" | "scale";
  const litOf = (v: unknown): unknown => (key === "scale" ? atLiteral(v) : v);
  const tokenPath = head(ladderPath);
  const label = last(first.path);
  const all = index.get(first.path)?.cells ?? [first.cell];
  const byCell = new Map(group.map((e) => [e.cell, e]));
  const lits = new Map(group.map((e) => [e.cell, literalOf(index, e)]));
  const out: Written[] = [];
  const entryOf = (): Json => {
    let entry = getAt(raw, tokenPath);
    if (!isEntry(entry)) {
      entry = isObj(entry) ? entry : entry === undefined ? {} : { base: entry };
      setAt(raw, tokenPath, entry);
    }
    const E = entry as Json;
    if (key === "ladder" && typeof E["ladder"] === "string") {
      // `ladder: "#6d28d9"` is the seed and the default ladder, `{ base: "#6d28d9", ladder: true }`
      const seed = E["ladder"];
      const rest = Object.entries(E).filter(([k]) => k !== "ladder");
      for (const k of Object.keys(E)) delete E[k];
      E["base"] = seed;
      E["ladder"] = true;
      for (const [k, v] of rest) if (k !== "base") E[k] = v;
    }
    return E;
  };
  const atOf = (l: Json): Json => (isObj(l["at"]) ? (l["at"] as Json) : ((l["at"] = {}) as Json));
  // a mode cell's `ladder.at` alone merges with the token's ladder (the cell reads the base ladder with that step replaced), so nothing else is copied into the cell
  // a scale's shorthand is the object form once it holds a pin (\`scale: 1.25\` is \`{ ratio: 1.25, at }\`, a factor map \`{ factors, at }\`; in a mode cell a map is merged over the token's own)
  let converted: string | undefined;
  const ladderOf = (o: Json, E?: Json, path = ""): Json => {
    if (key === "ladder") {
      if (!isObj(o["ladder"])) o["ladder"] = {};
      return o["ladder"] as Json;
    }
    let sc = o["scale"];
    if (hasScaleParams(sc)) return sc;
    if (sc === undefined) sc = {};
    else {
      converted = path;
      if (isObj(sc)) {
        // the token's own factors (a bare map, or `factors` of the object form) are what the cell's map merges over
        const base = E !== undefined && o !== E && isObj(E["scale"]) ? (hasScaleParams(E["scale"]) ? (E["scale"] as Json)["factors"] : E["scale"]) : undefined;
        const own = isObj(base) ? (base as Json) : {};
        sc = { factors: { ...own, ...sc } };
      } else sc = { ratio: sc };
    }
    o["scale"] = sc;
    return sc as Json;
  };
  const baseAt = (): Json | undefined => {
    const E = getAt(raw, tokenPath);
    const l = isObj(E) ? E[key] : undefined;
    return isObj(l) && isObj(l["at"]) ? (l["at"] as Json) : undefined;
  };
  const defaultEdit = byCell.get("default");
  const baseLit = defaultEdit === undefined ? undefined : lits.get("default");
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  for (const e of group) {
    const lit = lits.get(e.cell);
    const before = clone(raw);
    let authored: boolean;
    let how: string;
    let where: string;
    const places: string[] = [];
    if (e.cell === "default") {
      const E = entryOf();
      authored = baseAt()?.[label] !== undefined;
      atOf(ladderOf(E, undefined, ladderPath))[label] = clone(litOf(lit));
      const madeObject = converted;
      converted = undefined;
      where = `${ladderPath}.at.${label}`;
      places.push(where);
      how = "kept as a pin: the step no longer follows the seed";
      if (key === "ladder" && typeof getAt(before, tokenPath) === "object" && typeof (getAt(before, tokenPath) as Json)["ladder"] === "string") how += ` (\`ladder: "#…"\` is now \`{ base, ladder: { at } }\`)`;
      if (madeObject !== undefined) {
        how += ` (\`scale: ${JSON.stringify(getAt(before, ladderPath))}\` is now \`${JSON.stringify(getAt(raw, ladderPath))}\`)`;
        places.push(madeObject);
      }
      // the other cells that have their own value: the base pin reaches them, so each keeps the colour it had
      const kept: string[] = [];
      for (const c of all) {
        if (c === "default") continue;
        const other = byCell.get(c);
        if (other !== undefined) continue; // edited too: its own pin (or the base pin, when it is the same colour)
        const want = oldLiteral(index, e.path, c);
        if (want === undefined) continue; // no colour to pin back: the build check decides
        const [mode, ctx] = splitCell(c);
        const cell = cellOf(E, mode, ctx);
        authored = authored || (isObj(cell[key]) && isObj((cell[key] as Json)["at"]) && ((cell[key] as Json)["at"] as Json)[label] !== undefined);
        const cellPath = `${tokenPath}.modes.${mode}.${ctx}.${key}`;
        atOf(ladderOf(cell, E, cellPath))[label] = clone(litOf(want));
        places.push(`${cellPath}.at.${label}`);
        if (converted !== undefined) places.push(converted);
        converted = undefined;
        kept.push(c);
      }
      if (kept.length > 0) how += `; ${kept.join(", ")} keep${kept.length === 1 ? "s" : ""} the ${key === "scale" ? "value" : "colour"} ${kept.length === 1 ? "it" : "they"} had, pinned in ${kept.length === 1 ? "its" : "their"} own cell${kept.length === 1 ? "" : "s"}`;
    } else {
      // an edit in every cell, to the colour the default cell has, was written with the default's pin
      if (defaultEdit !== undefined && same(lit, baseLit)) {
        const w = out.find((x) => x.edit === defaultEdit);
        out.push({ edit: e, rep: defaultEdit, where: w!.where, value: lit, how: w!.how, unpin: "", places: w!.places, authored: w!.authored });
        continue;
      }
      const E = entryOf();
      const [mode, ctx] = splitCell(e.cell);
      const cell = cellOf(E, mode, ctx);
      const cellPath = `${tokenPath}.modes.${mode}.${ctx}.${key}`;
      const at = atOf(ladderOf(cell, E, cellPath));
      authored = at[label] !== undefined;
      at[label] = clone(litOf(lit));
      where = `${cellPath}.at.${label}`;
      places.push(where);
      if (converted !== undefined) places.push(converted);
      converted = undefined;
      how = `kept as a pin in ${e.cell}: the step no longer follows the seed there`;
    }
    out.push({ edit: e, rep: e, where, value: lit, how, unpin: "", places, authored });
  }
  return out;
}

/** Any other cell: a literal in that cell of the token's `modes` table, or in its `base` for `default`; written where the cell already lives (found in the raw as it is now, after any pin before). */
function pinCell(raw: Json, e: Edit, lit0: unknown, index: Map<string, Cells>): Written | undefined {
  if (lit0 === undefined) return undefined;
  let lit: unknown = lit0;
  let where = e.raw;
  let authored = false;
  let extra = "";
  /** A cell that held a number takes a number: a length in px or rem (16 px per rem, the export's own rule) becomes the number of px. */
  const held = (cur: unknown): void => {
    const m = typeof lit === "string" ? /^(-?\d*\.?\d+)(px|rem)$/.exec(lit) : null;
    if (typeof cur === "number" && m !== null) {
      const n = Math.round(Number(m[1]) * (m[2] === "rem" ? 16 : 1) * 1e6) / 1e6;
      extra = `the number ${n}${m[2] === "rem" ? ` (${String(lit)} at 16 px per rem)` : ""}`;
      lit = n;
    }
  };
  /** A token that is also a group (it has children and no grammar key): its own value is its `base`, and its `modes` sit beside the children. */
  const holds = (v: unknown, path: string): v is Json => isEntry(v) || (isObj(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => index.has(`${path}.${k}`)));
  const replace = (path: string, value: unknown): void => {
    const cur = getAt(raw, path);
    lit = value;
    if (holds(cur, path)) {
      held(cur["base"]);
      authored = cur["base"] !== undefined;
      cur["base"] = lit as never;
      where = `${path}.base`;
    } else {
      held(cur);
      authored = cur !== undefined;
      setAt(raw, path, lit);
      where = path;
    }
  };
  const done = (): Written => ({ edit: e, where, value: lit, how: "", extra, unpin: "", places: [where], authored, rep: e });
  const mi = e.raw.indexOf(".modes.");
  if (e.cell !== "default" && mi >= 0) {
    const [mode, ctx] = splitCell(e.cell);
    const tokenPath = e.raw.slice(0, mi);
    const rest = e.raw.slice(mi + ".modes.".length);
    if (rest !== `${mode}.${ctx}`) {
      replace(e.raw, lit); // `edits.ts` found the cell in the group's mode-first table: `colors.accent.modes.theme.dark.subtle`
      return done();
    }
    // the cell lives in the group's mode-first table (`colors.accent.modes.theme.dark.subtle`) when the raw has it there
    const grouped = `${head(tokenPath)}.modes.${mode}.${ctx}`;
    const table = tokenPath.includes(".") ? getAt(raw, grouped) : undefined;
    if (isObj(table) && last(tokenPath) in table) replace(`${grouped}.${last(tokenPath)}`, lit);
    else {
      let entry = getAt(raw, tokenPath);
      if (!holds(entry, tokenPath)) {
        entry = entry === undefined ? {} : { base: entry }; // a bare value (a shadow's layers too) is the entry's `base`
        setAt(raw, tokenPath, entry);
      }
      const E = entry as Json;
      if (!isObj(E["modes"])) E["modes"] = {};
      const m = E["modes"] as Json;
      if (!isObj(m[mode])) m[mode] = {};
      replace(`${tokenPath}.modes.${mode}.${ctx}`, lit);
    }
  } else if (e.raw.endsWith(".base")) {
    const entryPath = head(e.raw);
    if (getAt(raw, entryPath) === undefined) {
      setAt(raw, entryPath, { base: lit });
      where = e.raw;
    } else replace(entryPath, lit);
  } else if (e.raw.endsWith(".ladder")) {
    // the seed of a ladder: the string `ladder: "#…"`, or, after a step of it was pinned in this run, the `base` of the entry that string became
    const entryPath = head(e.raw);
    const E = getAt(raw, entryPath);
    const cur = getAt(raw, e.raw);
    if (typeof cur === "string" || !isObj(E)) replace(e.raw, lit);
    else replace(entryPath, lit);
  } else replace(e.raw, lit);
  return done();
}

// ---- checking the pins against the model --------------------------------------------------------------------------------------------------------------

type BuildFn = (raw: unknown, config?: never, options?: never) => Promise<{ model?: unknown; messages: Message[] }>;
interface View {
  error?: string;
  tokens: Map<string, { cells: Map<string, unknown>; reads: string[] }>;
}
const modeKey = (m: unknown): string => (isObj(m) ? Object.entries(m).map(([k, v]) => `${k}=${String(v)}`).sort().join(",") : JSON.stringify(m));
const condKey = (c: unknown): string => (isObj(c) && Object.keys(c).length === 1 && isObj(c["mode"]) ? modeKey(c["mode"]) : JSON.stringify(c));

/** How a pin's check reads a child theme's parent: the importer's `load`, and the file the raw theme will be written to (a relative `extends` is read from its folder). */
export interface Via {
  load: unknown;
  file?: string;
}

/** The model of a raw theme as what each token shows in each cell (the default, each override, each cell of the table), or why it does not build. */
async function viewOf(raw: Json, load: unknown): Promise<View> {
  let r: Awaited<ReturnType<BuildFn>>;
  try {
    // a raw theme with JSON's `"{path}"` aliases is built as the JSON theme it is
    const json = hasAlias(raw);
    const via = load === undefined ? {} : { load: (load as Via).load, ...((load as Via).file !== undefined && { file: (load as Via).file }) };
    r = await (build as unknown as BuildFn)(json ? { format: 2, ...raw } : raw, { prefix: "df", adapters: [] } as never, { ...via, ...(json && { json: true }) } as never);
  } catch (e) {
    return { error: `the build threw: ${(e as Error).message}`, tokens: new Map() };
  }
  const bad = r.messages.find((m) => m.level === "error");
  const model = r.model as { tokens?: Json[] } | undefined;
  if (bad !== undefined || model?.tokens === undefined) return { error: bad === undefined ? "the build gave no model" : `${bad.code} at ${bad.path}: ${bad.problem}`, tokens: new Map() };
  const tokens = new Map<string, { cells: Map<string, unknown>; reads: string[] }>();
  for (const t of model.tokens) {
    const cells = new Map<string, unknown>();
    cells.set("default", [t["kind"], t["computed"]]);
    for (const [i, o] of ((t["overrides"] as Json[] | undefined) ?? []).entries()) {
      let k = `ov:${condKey(o["condition"])}`;
      if (cells.has(k)) k += `#${i}`;
      cells.set(k, o["computed"]);
    }
    for (const c of (t["cells"] as Json[] | undefined) ?? []) cells.set(`cell:${modeKey(c["modes"])}`, c["computed"]);
    tokens.set(String(t["path"]), { cells, reads: ((t["reads"] as Json[] | undefined) ?? []).map((x) => String(x["path"])) });
  }
  return { tokens };
}

let memo: { key: string; view: View } | undefined;
const viewFor = async (raw: Json, load: unknown): Promise<View> => {
  const key = load === undefined ? JSON.stringify(raw) : undefined;
  if (key !== undefined && memo?.key === key) return memo.view;
  const view = await viewOf(raw, load);
  if (key !== undefined) memo = { key, view };
  return view;
};

/** A model's colour as a DTCG oklch colour, so it is compared as the edits are: within one 8-bit step (a colour a pin writes back as hex is the 8-bit colour the profile wrote, not the float the build made). */
const colourOf = (c: unknown): unknown => {
  const v = Array.isArray(c) ? c[1] : c;
  return isObj(v) && v["kind"] === "color" && isObj(v["value"]) ? { colorSpace: "oklch", components: [(v["value"] as Json)["l"], (v["value"] as Json)["c"], (v["value"] as Json)["h"]], alpha: (v["value"] as Json)["alpha"] } : undefined;
};
/** Whether a token shows the same in a cell in two models: exactly, or, for a colour, within that step. */
const sameCell = (a: unknown, b: unknown): boolean => {
  if (JSON.stringify(a) === JSON.stringify(b)) return true;
  const [x, y] = [colourOf(a), colourOf(b)];
  return x !== undefined && y !== undefined && !edited("color", x, y);
};

/** What a token shows in a cell key of its view: its own entry, else the same context's other kind of entry (`ov:` or `cell:`), else the token's default (a model leaves out a cell that is the default). */
function cellShown(t: { cells: Map<string, unknown> }, k: string): unknown {
  if (t.cells.has(k)) return t.cells.get(k);
  const [kind, rest] = [k.slice(0, k.indexOf(":")), k.slice(k.indexOf(":") + 1)];
  for (const other of kind === "ov" ? ["cell"] : kind === "cell" ? ["ov"] : [])
    if (t.cells.has(`${other}:${rest}`)) return t.cells.get(`${other}:${rest}`);
  return (t.cells.get("default") as unknown[])[1];
}

/** The numbers and strings of a DTCG value that a model cell must hold (a colour inside it, and a unit, are not leaves). */
function leaves(v: unknown, out: (number | string)[] = []): (number | string)[] {
  if (typeof v === "number" || (typeof v === "string" && !isAlias(v))) out.push(v); // an alias inside a composite is read from the model by what it refers to, not by its text
  else if (Array.isArray(v)) for (const x of v) leaves(x, out);
  else if (isObj(v) && !("colorSpace" in v)) for (const [k, x] of Object.entries(v)) if (k !== "unit") leaves(x, out);
  return out;
}
/** Whether a pinned cell shows the edit: a colour within the edit's 8-bit step, anything else when every number (at 16 px per rem, or in ms/s) and string of the new value is in what the model shows. */
function showsEdit(view: View, e: Edit, written: unknown): boolean {
  const t = view.tokens.get(e.path);
  if (t === undefined) return true; // a mixin is no token of the model: only the build checks it
  const got = e.cell === "default" ? cellShown(t, "default") : cellShown(t, `ov:${e.cell}`);
  if (isAlias(e.new)) {
    // an alias shows what its target shows in the same cell
    const target = view.tokens.get(String(e.new).trim().slice(1, -1).replace(/\.\$root$/, ""));
    return target === undefined || JSON.stringify(got) === JSON.stringify(e.cell === "default" ? cellShown(target, "default") : cellShown(target, `ov:${e.cell}`));
  }
  const c = colourOf(got);
  if (isObj(e.new) && "colorSpace" in e.new) return c !== undefined && !edited("color", c, e.new);
  const text = JSON.stringify(got);
  const nums: number[] = [];
  const walk = (x: unknown): void => {
    if (typeof x === "number") nums.push(x);
    else if (Array.isArray(x)) x.forEach(walk);
    else if (isObj(x)) Object.values(x).forEach(walk);
  };
  walk(got);
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
  const want = leaves(typeof written === "number" ? written : e.new);
  return want.every((x) => (typeof x === "string" ? text.includes(x) : x === 0 || nums.some((n) => [1, 16, 1 / 16, 1000, 1 / 1000].some((f) => near(n, x * f))) || new RegExp(`(^|[^\\d.])${String(x).replace(".", "\\.")}([^\\d.]|$)`).test(text))); // a number may be in a CSS text (a cubic-bezier); a zero member the model leaves out is zero
}

/** What differs between two models beyond the edited cells and the tokens that read them: `undefined` when nothing, else the cells. */
function strays(a: View, b: View, edits: Edit[], index: Map<string, Cells>): string[] {
  const edited = new Set(edits.map((e) => e.path));
  // the tokens that read an edited one, through any chain, in either model: they move as they will (an edited token that reads another edited one too)
  const free = new Set<string>();
  const reach = new Set(edited);
  for (let grew = true; grew; ) {
    grew = false;
    for (const v of [a, b])
      for (const [p, t] of v.tokens)
        if (t.reads.some((r) => reach.has(r)) && !free.has(p)) {
          free.add(p);
          reach.add(p);
          grew = true;
        }
  }
  const allowed = (e: Edit, key: string): boolean => {
    if (key === "default") return e.cell === "default";
    const parts = key.slice(key.indexOf(":") + 1).split(",");
    if (!parts.every((p) => p.includes("="))) return false;
    if (e.cell !== "default") return parts.includes(e.cell);
    const written = new Set(index.get(e.path)?.cells ?? []); // a default edit is every context without a cell of its own
    return parts.every((p) => !written.has(p));
  };
  const out: string[] = [];
  for (const p of [...new Set([...a.tokens.keys(), ...b.tokens.keys()])].sort()) {
    if (free.has(p)) continue;
    const x = a.tokens.get(p);
    const y = b.tokens.get(p);
    if (x === undefined || y === undefined) {
      out.push(p);
      continue;
    }
    const mine = edits.filter((e) => e.path === p);
    // a cell a model leaves out is the token's default there (a mode cell that merely spells it out is no change)
    const shows = (t: { cells: Map<string, unknown> }, k: string): unknown => cellShown(t, k);
    for (const k of [...new Set([...x.cells.keys(), ...y.cells.keys()])].sort())
      if (!sameCell(shows(x, k), shows(y, k)) && !mine.some((e) => allowed(e, k))) out.push(k === "default" ? p : `${p} (${k.replace(/^(ov|cell):/, "")})`);
  }
  return out;
}

/** Whether the pins of `subset` hold: the raw theme with them builds, and only the edited cells and their readers moved. Returns the reason when not. */
async function verify(raw0: Json, base: View, subset: Edit[], ctx: { index: Map<string, Cells>; load: unknown }): Promise<string | undefined> {
  const raw = clone(raw0);
  const written = write(raw, subset, ctx.index);
  if (written.length === 0) return undefined;
  const view = await viewOf(raw, ctx.load);
  if (view.error !== undefined) return `it does not build (${view.error})`;
  const covered = written.map((w) => w.edit);
  const moved = strays(base, view, covered, ctx.index);
  if (moved.length > 0) {
    const sibling = covered.length === 1 && isStep(covered[0]!) && last(covered[0]!.raw) === "ladder" && moved.some((m) => m.startsWith(`${head(covered[0]!.path)}.`) && !m.startsWith(`${covered[0]!.path}`));
    return `${sibling ? "it re-anchors the ladder (the step is the seed's own), so " : "it "}changes ${moved.length} cell${moved.length === 1 ? "" : "s"} that were not edited (${moved.slice(0, 4).join(", ")}${moved.length > 4 ? ", …" : ""})`;
  }
  for (const w of written) {
    if (!showsEdit(view, w.edit, w.value)) return `the pin at ${w.where} does not make \`${w.edit.path}\` show ${changeText(w.edit.old, w.edit.new).new} in ${w.edit.cell} (another pin of this run, or the raw theme, decides its value there)`;
  }
  for (const e of covered) {
    const t = view.tokens.get(e.path);
    const was = base.tokens.get(e.path);
    if (t !== undefined && was !== undefined && [...new Set([...t.cells.keys(), ...was.cells.keys()])].every((k) => JSON.stringify(t.cells.get(k)) === JSON.stringify(was.cells.get(k)))) return `the pin at ${e.raw} does not change \`${e.path}\` in the model`;
  }
  return undefined;
}

/** The hand-written fix of an edit that is not kept. */
const handFix = (e: Edit, why: string, child: boolean, w?: Written, advice?: string): string =>
  `${e.file} changed \`${e.path}\`, which is rebuilt from the raw theme, so the edit is not kept: ${why}. ${advice ?? `To keep it, ${w !== undefined && !why.startsWith("it does not build") ? `write ${JSON.stringify(w.value)} at \`${w.where}\`` : `change \`${e.raw}\``} in ${child ? "the child's" : "the"} raw theme by hand, in a form the build takes, and check the build`}`;

export interface PinResult {
  /** The raw theme with the verified pins in it (a copy), and without the applied edits that made it unbuildable. */
  raw: Json;
  pins: Pin[];
  /** The `import.pinned` notes and `import.pin-replaced` warnings. */
  messages: Message[];
  /** The edits that were pinned. */
  pinned: Edit[];
  /** The edits that were not, each with the fix of its `import.edit-unapplied` warning. */
  refused: Map<Edit, string>;
  /** The applied edits that were undone because the raw theme with them does not build (the profile's value is kept), each with the fix of its `import.edit-unapplied` warning. */
  reverted: Map<Edit, string>;
  /** What reading each pinned value changed. */
  read: { where: string; converted?: string[]; notes?: string[] }[];
}

/**
 * Applied edits are in the raw theme already; when it does not build, the edit that breaks it is undone (the profile's value kept), found by trying each alone and, when no one alone
 * does it, by undoing them in order until it builds. Returns the raw theme to pin into and why each undone edit was.
 */
async function undoBroken(raw0: Json, edits: Edit[], index: Map<string, Cells>, load: unknown): Promise<{ raw: Json; base: View; reverted: Map<Edit, string> }> {
  const base = await viewFor(raw0, load);
  const reverted = new Map<Edit, string>();
  const apps = edits.filter((e) => e.applied && e.readable && e.old !== undefined);
  if (base.error === undefined || apps.length === 0) return { raw: raw0, base, reverted };
  const back = (r: Json, e: Edit): Json => {
    const lit = withoutFilled(literalOf(index, { ...e, new: e.old }), index.get(e.path)?.filled ?? []);
    pinCell(r, e, lit, index);
    return r;
  };
  const why = (e: Edit): string => `the raw theme with ${changeText(e.old, e.new).new} there does not build (${base.error}), so the value the profile wrote is kept; to keep the edit, write a value the build takes in ${e.file}`;
  for (const e of apps) {
    const r = back(clone(raw0), e);
    const v = await viewFor(r, load);
    if (v.error === undefined) {
      reverted.set(e, why(e));
      return { raw: r, base: v, reverted };
    }
  }
  let r = clone(raw0);
  for (const e of apps) {
    r = back(r, e);
    reverted.set(e, why(e));
    const v = await viewFor(r, load);
    if (v.error === undefined) return { raw: r, base: v, reverted };
  }
  return { raw: raw0, base, reverted: new Map() };
}

/**
 * Pins every edit that was found, is readable and was not applied, and keeps only the pins that are verified (see the top of this file). Pins are verified together; when that fails each is
 * checked alone and the ones that hold are verified together, so the good pins stay. The result is deterministic.
 * @param raw0 the imported raw theme, or a child theme's own layer (the pin stays a delta on the parent).
 * @param load how a child theme's `extends` is read, for the check's build (as core's `load` option).
 */
export async function pinEdits(raw0: Json, edits: Edit[], resolver: Json, files: Readonly<Record<string, unknown>>, load: unknown, child: boolean, verifyRaw?: Json): Promise<PinResult> {
  const index = indexOf(resolver, files);
  const todo = edits.filter((e) => !e.applied && e.readable);
  const refused = new Map<Edit, string>();
  const cand: Edit[] = [];
  const tokenOf = (e: Edit): string => head(e.raw);
  const tokenKey = (e: Edit): string => (e.raw.includes(".modes.") ? e.raw.slice(0, e.raw.indexOf(".modes.")) : /\.(ladder|scale|base)$/.test(e.raw) ? head(e.raw) : e.raw);
  for (const e of todo) {
    const why = noForm(index, e);
    if (why !== undefined) refused.set(e, handFix(e, why, child));
    else if (child && load === undefined) refused.set(e, handFix(e, "a child theme's pin is checked against its parent, and no parent was given", child, undefined, "To keep it, pass `options.load` (how the parent theme is read, as core's `load` option) so the pin can be checked, or change the child's raw theme by hand"));
    else cand.push(e);
  }
  const fixed = await undoBroken(raw0, edits, index, load);
  const rawIn = fixed.raw;
  const empty: PinResult = { raw: rawIn, pins: [], messages: [], pinned: [], refused, reverted: fixed.reverted, read: [] };
  if (cand.length === 0) return empty;
  const ctx = { index, load };
  // the model of the import as it is: what the pins are held against (a theme that does not build has nothing to hold them to)
  // `verifyRaw`: the raw theme without the plain entries that do not build (`plainCheck`), so one bad plain value does not hold every pin back; the pins are written into the real one
  const vraw = verifyRaw !== undefined && fixed.reverted.size === 0 ? verifyRaw : rawIn;
  const base = vraw === rawIn ? fixed.base : await viewFor(vraw, load);
  if (base.error !== undefined) {
    for (const e of cand) refused.set(e, handFix(e, `the imported theme itself does not build (${base.error}), so a pin cannot be checked`, child));
    return empty;
  }
  const reasons = new Map<Edit, string>();
  // the largest set of edits that verifies, found by halving (left half first, then the right half on top of what stayed)
  const settle = async (list: Edit[], kept: Edit[], known = false): Promise<Edit[]> => {
    const why = known ? "known" : await verify(vraw, base, [...kept, ...list], ctx);
    if (why === undefined) return list;
    if (list.length === 1) {
      reasons.set(list[0]!, why);
      return [];
    }
    const mid = Math.ceil(list.length / 2);
    const left = await settle(list.slice(0, mid), kept);
    const right = await settle(list.slice(mid), [...kept, ...left]);
    return [...left, ...right];
  };
  let keep: Edit[];
  const joint = await verify(vraw, base, cand, ctx);
  if (joint === undefined) keep = cand;
  else if (cand.length === 1) {
    reasons.set(cand[0]!, joint);
    keep = [];
  } else {
    // one build for all failed: each alone (n builds), then the ones that hold alone together
    const ok: Edit[] = [];
    for (const e of cand) {
      const why = await verify(vraw, base, [e], ctx);
      if (why === undefined) ok.push(e);
      else reasons.set(e, why);
    }
    keep = ok.length <= 1 ? ok : await settle(ok, [], ok.length === cand.length);
  }
  const raw = clone(rawIn);
  const written = write(raw, keep, index);
  // each pin's unpin sentence is computed against the final raw theme, as the difference to the same raw theme without that pin: it names the leaf the pin made or replaced and touches no other pin
  const unpins = new Map<Edit, string>();
  for (const w of written) {
    if (unpins.has(w.rep)) continue;
    const mine = new Set(written.filter((x) => x.rep === w.rep).map((x) => x.edit));
    const rest = clone(rawIn);
    write(rest, keep.filter((x) => !mine.has(x)), index);
    let places = written.filter((x) => x.rep === w.rep).flatMap((x) => x.places);
    // a token that another pin writes into too shares its shape (a bare seed made into an entry, a cell made an entry): this pin's unpin then undoes its own places only, so the others stay in any order
    const others = written.some((x) => x.rep !== w.rep && tokenKey(x.edit) === tokenKey(w.edit));
    // a scale's pin names its leaf (`scale.at.lg`); the one that made the object form of a shorthand, and is alone in its token, restores the shorthand whole (the raw theme comes back as it was)
    const scale = last(w.edit.raw) === "scale";
    const made = scale ? places.filter((p) => p.endsWith(".scale")) : [];
    if (scale) places = places.filter((p) => !p.endsWith(".scale") || (!others && made.includes(p)));
    const whole = scale && !others && made.length > 0;
    const shared = (scale && !whole) || others;
    unpins.set(
      w.rep,
      whole
        ? unpinFor(rest, raw, made)
        : shared
        ? places
            .map((p) => {
              let v = getAt(rest, p);
              // a ladder's seed that no other pin leaves (a child over a parent's bare ladder): the entry needs a `base`, so it goes back to the colour the profile wrote
              const entry = getAt(raw, head(p));
              if (v === undefined && p.endsWith(".base") && isObj(entry) && "ladder" in entry) v = oldLiteral(index, w.edit.path, w.edit.cell);
              return v === undefined ? `delete \`${p}\`` : `restore \`${p}\` to ${JSON.stringify(v)}`;
            })
            .join("; ")
        : unpinFor(rest, raw, places),
    );
  }
  const attempt = write(clone(rawIn), cand.filter((e) => !keep.includes(e)), index);
  for (const e of cand) {
    if (keep.includes(e)) continue;
    // a child that has no entry of its own for a parent's bare `ladder: "#…"` cannot pin a step there: the form to write is `{ base: <the parent's seed>, ladder: { at } }`
    const bare = child && isStep(e) && last(e.raw) === "ladder" && getAt(rawIn, tokenOf(e)) === undefined && (reasons.get(e) ?? "").startsWith("it does not build");
    const seed = oldLiteral(index, tokenOf(e), "default");
    const advice = bare ? `The parent writes \`${tokenOf(e)}\` as a bare ladder. To keep it, write \`${JSON.stringify({ base: seed ?? "<the parent's seed>", ladder: { at: { [last(e.path)]: literalOf(index, e) } } })}\` at \`${tokenOf(e)}\` in the child's raw theme, and check the build` : undefined;
    const wide = index.get(e.path)?.type === "color" && outsideSrgb(literalOf(index, e));
    if (wide) refused.set(e, handFix(e, "the new colour is outside sRGB, which a pin cannot hold: a built theme lowers it to fit sRGB, so it never shows as edited", child, undefined, `To keep a colour near it, write one inside sRGB at \`${attempt.find((w) => w.edit === e)?.where ?? e.raw}\` in ${child ? "the child's" : "the"} raw theme by hand, and check the build`));
    else refused.set(e, handFix(e, reasons.get(e) ?? "it was held back with a pin that failed", child, attempt.find((w) => w.edit === e), advice));
  }
  const pins: Pin[] = [];
  const messages: Message[] = [];
  for (const w of written) {
    const e = w.edit;
    const text = changeText(e.old, e.new);
    const unpin = unpins.get(w.rep)!;
    pins.push({ path: e.path, cell: e.cell, old: text.old, new: text.new, unpin });
    const alias = isAlias(e.new);
    const literal = w.extra ? w.extra : `a literal${e.cell === "default" ? (w.where.endsWith(".base") ? " in the base" : "") : ` in ${e.cell}`}`;
    const how = w.how !== "" ? w.how : `kept as ${alias ? `the alias ${String(e.new).trim()}` : literal}${isAlias(e.old) ? ` (it was the alias ${String(e.old).trim()}${alias ? "" : ", now a literal"})` : ""}`;
    const follow = isStep(e) ? 0 : [...base.tokens].filter(([p, t]) => p.startsWith(`${e.path}.`) && t.reads.includes(e.path)).length;
    const tail = follow > 0 ? `; ${follow} token${follow === 1 ? "" : "s"} follow${follow === 1 ? "s" : ""} it (\`${e.path}.*\`)` : "";
    const said = { path: w.where, problem: `${e.path} (${e.cell}): ${text.line}, ${how}${tail} (from ${e.file})${w.authored ? "; it replaced what the raw theme had there" : ""}`, fix: unpin };
    messages.push(w.authored ? { code: "import.pin-replaced", level: "warning", ...said } : { code: "import.pinned", level: "note", ...said });
  }
  // what reading each pinned value changed (a converted colour space, a clamped position)
  const read = written.map((w) => {
    const v = fromDTCGValue({ $type: index.get(w.edit.path)?.type ?? "", $value: w.edit.new } as never) as { converted?: string[]; notes?: string[] };
    return { where: `${w.edit.path} ${w.edit.cell}`, ...(v.converted !== undefined && { converted: v.converted }), ...(v.notes !== undefined && { notes: v.notes }) };
  });
  return { raw, pins, messages, pinned: written.map((w) => w.edit), refused, reverted: fixed.reverted, read };
}

export { editText };

/**
 * A plain token has no `written`, so a value of it the build refuses (an opacity of 1.3) cannot be undone to the value the export held. Builds the raw theme and, while it fails at the path of a plain token's entry,
 * takes that entry out of a copy (`probe`) and says why; the raw theme itself keeps what the file holds. `dropped` is empty when the theme builds or the failure is not at a plain entry.
 * @param sources the raw paths the import placed from a plain token's `$value`; `roots` those that are also a group.
 */
export async function plainCheck(raw: Json, sources: readonly string[], roots: ReadonlySet<string>, load: unknown): Promise<{ probe?: Json; dropped: { source: string; error: string }[] }> {
  const dropped: { source: string; error: string }[] = [];
  let probe = raw;
  for (let i = 0; i < 50; i++) {
    const v = await viewFor(probe, load);
    if (v.error === undefined) break;
    const at = /^\S+ at (\S*): /.exec(v.error)?.[1];
    const hit = at === undefined ? undefined : [...sources].filter((p) => at === p || at.startsWith(`${p}.`)).sort((a, b) => b.length - a.length)[0];
    if (hit === undefined) return { dropped };
    if (probe === raw) probe = clone(raw);
    const keys = hit.split(".");
    if (roots.has(hit)) { // a token that is also a group: its own `base` and `modes` go, its children stay
      const entry = keys.reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), probe);
      if (!isObj(entry) || !("base" in entry || "modes" in entry)) return { dropped };
      delete entry["base"];
      delete entry["modes"];
      dropped.push({ source: hit, error: v.error });
      continue;
    }
    // the entry goes, and a group it leaves empty with it (an empty token is a build error of its own)
    for (let n = keys.length; n > 0; n--) {
      const parent = keys.slice(0, n - 1).reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), probe);
      if (!isObj(parent)) return { dropped };
      delete parent[keys[n - 1]!];
      if (Object.keys(parent).length > 0 || n === 1) break;
    }
    dropped.push({ source: hit, error: v.error });
  }
  return dropped.length > 0 ? { probe, dropped } : { dropped };
}
