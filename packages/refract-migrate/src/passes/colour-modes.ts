// The colour table of step 216a (Q1205): where a mode changes a palette's seed, 0.1 kept every colour generated or derived from it at its default-mode value (unless `shadesFollowModes`), and 0.2 derives
// each from the mode's seed. This reads the colours as written in 0.2, once with the sources frozen at their default (0.1) and once live (0.2), for every cell some `modes` table names, and lists each colour
// that moved: ladder steps, named tones, derived variants, harmony members, alpha variants, tones chained from authored ones and the tokens of other palettes deriving from the palette. A colour a mode
// entry of that mode gives itself is the same in both, so it is never a row.
import { adjustCol, deltaE, hexCol, parseColour, shiftCol } from "../colour.js";
import type { Col } from "../colour.js";
import { isObj } from "../path.js";
import { HARMONY_DEGREES } from "./values-colour.js";
import type { ColourChange, Dict } from "../types.js";

interface Cell {
  mode: string;
  value: string;
}
const GRAMMAR = ["base", "modes", "when", "ladder", "harmony", "palette", "live", "$description", "$extensions"];

export interface ModeRows {
  rows: ColourChange[];
  /** The tokens that derive from a seed a mode changes and could not be measured (a keyword, `hsl()`, `oklch()`). */
  unmeasured: { token: string; cell: string; pin: string }[];
}

export function modeRows(colors: Dict): ModeRows {
  const cells: Cell[] = [];
  const seen = new Set<string>();
  const addCell = (mode: string, value: string): void => {
    if (!seen.has(`${mode}\n${value}`)) {
      seen.add(`${mode}\n${value}`);
      cells.push({ mode, value });
    }
  };
  const scan = (t: unknown): void => {
    if (!isObj(t)) return;
    if (isObj(t["modes"])) for (const [m, vals] of Object.entries(t["modes"])) if (isObj(vals)) for (const v of Object.keys(vals)) addCell(m, v);
    for (const [k, x] of Object.entries(t)) if (!GRAMMAR.includes(k)) scan(x);
  };
  for (const t of Object.values(colors)) scan(t);

  /** How many entries of the cell's tables a live read found: none means the colour does not depend on the cell. */
  let hits = 0;
  /** Whether a read went through a derivation (a function, a ladder step, a harmony member): only those can move. */
  let derived: boolean;
  const member = (name: string): { source: string; deg: number } | undefined => {
    for (const [p, t] of Object.entries(colors)) {
      if (!isObj(t) || t["harmony"] === undefined || !name.startsWith(`${p}-`)) continue;
      const deg = HARMONY_DEGREES(t["harmony"]).get(name.slice(p.length + 1));
      if (deg !== undefined) return { source: p, deg };
    }
    return undefined;
  };
  const refName = (r: string): [string, string | undefined] => {
    const p = r.startsWith("colors.") ? r.slice(7) : r;
    const at = p.indexOf(".");
    return at < 0 ? [p, undefined] : [p.slice(0, at), p.slice(at + 1)];
  };

  /** The colour of a written value (a literal, a reference, a derivation). `live`: derivations read the cell's value of their source (0.2); otherwise the default's (0.1). */
  function ofValue(v: unknown, cell: Cell | undefined, live: boolean, depth: number): Col | undefined {
    if (depth > 12) return undefined;
    if (typeof v === "string") return parseColour(v);
    if (!isObj(v) || typeof v["ref"] !== "string") return undefined;
    const [name, key] = refName(v["ref"]);
    const mods = v["modifiers"];
    if (mods === undefined) return value(name, key, cell, live, depth + 1);
    derived = true;
    let c = value(name, key, live ? cell : undefined, live, depth + 1);
    if (c === undefined) return undefined;
    for (const m of mods as Dict[]) {
      if (typeof m["shift"] === "number") c = shiftCol(c, m["shift"]);
      else if (isObj(m["adjust"])) c = adjustCol(c, m["adjust"] as { l?: number; c?: number; h?: number });
      else if (typeof m["alpha"] === "number") c = { rgb: c.rgb, a: m["alpha"] };
      else return undefined;
    }
    return c;
  }
  /** What a mode's table gives a token in a cell: the entry's value for the base, or for a child by the child's own table or the entry's key. */
  function own(tok: Dict, key: string | undefined, cell: Cell | undefined): unknown {
    if (cell === undefined) return undefined;
    const entry = isObj(tok["modes"]) && isObj(tok["modes"][cell.mode]) ? (tok["modes"][cell.mode] as Dict)[cell.value] : undefined;
    if (key === undefined) {
      if (entry === undefined) return undefined;
      return isObj(entry) && typeof entry["ref"] !== "string" ? entry["base"] : entry;
    }
    if (isObj(entry) && typeof entry["ref"] !== "string" && entry[key] !== undefined) return entry[key];
    // a ladder step the entry pins itself
    const pin = isObj(entry) && isObj(entry["ladder"]) && isObj(entry["ladder"]["at"]) ? entry["ladder"]["at"][key] : undefined;
    if (pin !== undefined) return pin;
    const kid = tok[key];
    if (isObj(kid) && isObj(kid["modes"]) && isObj(kid["modes"][cell.mode])) {
      const e = (kid["modes"][cell.mode] as Dict)[cell.value];
      return isObj(e) && typeof e["ref"] !== "string" ? e["base"] : e;
    }
    return undefined;
  }
  function value(name: string, key: string | undefined, cell: Cell | undefined, live: boolean, depth: number): Col | undefined {
    const tok = colors[name];
    const m = tok === undefined ? member(name) : undefined;
    if (m !== undefined) {
      derived = true;
      const src = value(m.source, undefined, live ? cell : undefined, live, depth + 1);
      return key === undefined && src !== undefined ? adjustCol(src, { h: m.deg }) : undefined;
    }
    if (typeof tok === "string") return key === undefined ? parseColour(tok) : undefined;
    if (!isObj(tok)) return undefined;
    const given = own(tok, key, cell);
    if (given !== undefined) {
      if (live) hits++;
      return ofValue(given, cell, live, depth);
    }
    if (key === undefined) return ofValue(tok["base"] !== undefined ? tok["base"] : typeof tok["ref"] === "string" ? tok : undefined, cell, live, depth);
    const kid = tok[key];
    if (kid !== undefined) return ofValue(isObj(kid) && typeof kid["ref"] !== "string" ? kid["base"] : kid, cell, live, depth);
    // a ladder step
    const ladder = tok["ladder"];
    if (isObj(ladder) && /^\d+$/.test(key) && Array.isArray(ladder["labels"]) && (ladder["labels"] as number[]).includes(Number(key))) {
      const at = isObj(ladder["at"]) ? ladder["at"][key] : undefined;
      if (typeof at === "string") return parseColour(at);
      derived = true;
      const seed = value(name, undefined, live ? cell : undefined, live, depth + 1);
      if (seed === undefined) return undefined;
      if (isObj(at)) return adjustCol(seed, at as { l?: number; c?: number; h?: number });
      const [hi, lo] = Array.isArray(ladder["lightness"]) ? (ladder["lightness"] as number[]) : [100, 0];
      return adjustCol(seed, { l: Math.round((hi! - (Number(key) / 1000) * (hi! - lo!)) * 100) / 100 });
    }
    return undefined;
  }

  const rows: ColourChange[] = [];
  const unmeasured: ModeRows["unmeasured"] = [];
  const tokens: { path: string; name: string; key?: string; pin: (c: Cell) => string }[] = [];
  const pinAt = (path: string) => (c: Cell): string => `${path}.modes.${c.mode}.${c.value}`;
  for (const [name, tok] of Object.entries(colors)) {
    if (!isObj(tok) && typeof tok !== "string") continue;
    tokens.push({ path: `colors.${name}`, name, pin: pinAt(`colors.${name}`) });
    if (isObj(tok)) {
      for (const k of Object.keys(tok)) if (!GRAMMAR.includes(k)) tokens.push({ path: `colors.${name}.${k}`, name, key: k, pin: pinAt(`colors.${name}.${k}`) });
      const ladder = tok["ladder"];
      if (isObj(ladder) && Array.isArray(ladder["labels"])) for (const l of ladder["labels"] as number[]) tokens.push({ path: `colors.${name}.${l}`, name, key: String(l), pin: (c) => `colors.${name}.modes.${c.mode}.${c.value}.ladder.at.${l}` });
      if (tok["harmony"] !== undefined) for (const m of HARMONY_DEGREES(tok["harmony"]).keys()) tokens.push({ path: `colors.${name}-${m}`, name: `${name}-${m}`, pin: pinAt(`colors.${name}-${m}`) });
    }
  }
  for (const t of tokens) {
    for (const cell of cells) {
      // a colour a mode's table gives itself is the same in 0.1 and 0.2
      if (isObj(colors[t.name]) && own(colors[t.name] as Dict, t.key, cell) !== undefined) continue;
      hits = 0;
      derived = false;
      const c2 = value(t.name, t.key, cell, true, 0);
      if (hits === 0 || !derived) continue;
      const c1 = value(t.name, t.key, cell, false, 0);
      const label = `${cell.mode}=${cell.value}`;
      if (c1 === undefined || c2 === undefined) {
        unmeasured.push({ token: t.path, cell: label, pin: t.pin(cell) });
        continue;
      }
      rows.push({ token: t.path, cell: label, from: hexCol(c1), to: hexCol(c2), deltaE: deltaE(c1.rgb, c2.rgb), pin: t.pin(cell) });
    }
  }
  return { rows, unmeasured };
}
