// The child theme a call of `retheme` stands for, written from the raw theme alone: every value without a width is replaced (one value everywhere; of a pair the second in the mode's other value), and a value the theme writes for a width stays where it holds.
import type { R } from "./brand-oracle.ts";

const isObj = (v: unknown): v is R => v !== null && typeof v === "object" && !Array.isArray(v);
const VALUE = ["ref", "var", "external", "join", "literal", "local", "step", "offsetX", "stops", "property"];
/** An entry with keys of its own (`base`, `at`, `modes`, `ladder`, …), not a value. */
export const isForm = (v: unknown): v is R => isObj(v) && !VALUE.some((k) => k in v);
type Bps = Record<string, number>;
const bound = (b: unknown, bps: Bps): number => bps[String(b)] ?? Number.parseFloat(String(b));
/** The px range of an `at` condition: a name is from there up. */
export const rangeOf = (at: unknown, bps: Bps): [number, number] => (isObj(at) ? [at["min"] === undefined ? 0 : bound(at["min"], bps), at["max"] === undefined ? Infinity : bound(at["max"], bps)] : [bound(at, bps), Infinity]);

export interface Won { keys: number; range: [number, number]; value: unknown; wide: boolean }
/** What a token form says at one place, by the rule for the winner: the most modes, then the narrower width, then the first written. */
export function winnerAt(form: R, values: Record<string, unknown>, px: number, bps: Bps): Won | undefined {
  let best: Won | undefined;
  const read = (f: R, keys: number): void => {
    const list: Omit<Won, "keys">[] = [
      // (an entry with a ladder or a scale and no value has the token's own)
      ...(["base", "ladder", "scale", "fluid"].some((k) => k in f) ? [{ range: [0, Infinity] as [number, number], value: f["base"] ?? form["base"], wide: false }] : []),
      ...Object.entries((f["at"] ?? {}) as R).map(([k, value]) => ({ range: rangeOf(k, bps), value, wide: true })),
      ...((f["when"] ?? []) as R[]).map((w) => ({ range: rangeOf(w["if"]["at"], bps), value: w["value"], wide: true })),
    ];
    for (const x of list) {
      if (px < x.range[0] || px >= x.range[1]) continue;
      if (best === undefined || keys > best.keys || (keys === best.keys && (x.range[0] > best.range[0] || (x.range[0] === best.range[0] && x.range[1] < best.range[1])))) best = { keys, ...x };
    }
    for (const [m, table] of Object.entries((f["modes"] ?? {}) as R)) for (const [v, e] of Object.entries(table as R)) if (String(values[m]) === v) read(isForm(e) ? e : { base: e }, keys + 1);
  };
  read(form, 0);
  return best;
}

/** The settings beside the value of the entry with the most modes that holds in a combination, one with values for widths only counted (`wide`) or not. */
function settingsAt(form: R, combo: Record<string, string>, wide: boolean): R {
  let best: { keys: number; settings: R } = { keys: 0, settings: {} };
  const read = (f: unknown, keys: number): void => {
    if (keys > best.keys && (wide || !isForm(f) || ["base", "ladder", "scale", "fluid"].some((k) => k in f))) best = { keys, settings: isForm(f) ? Object.fromEntries(["ladder", "scale", "fluid"].flatMap((k) => (f[k] === undefined ? [] : [[k, f[k]]]))) : {} };
    if (isForm(f)) for (const [m, table] of Object.entries((f["modes"] ?? {}) as R)) for (const [v, e] of Object.entries(table as R)) if (combo[m] === v) read(e, keys + 1);
  };
  read(form, 0);
  return best.settings;
}
export interface Pair { mode: string; other: string; value: unknown }
/** The child's form of a token written as `raw`: `value` for each value without a width, with a pair the second one wherever the mode has its other value. Undefined for a pair no child says: an entry with values for widths only has the plain ladder at those and the one of the entry below it elsewhere, and with a value of its own it has one ladder. */
export function childOf(raw: unknown, value: unknown, bps: Bps): R;
export function childOf(raw: unknown, value: unknown, bps: Bps, pair?: Pair): R | undefined;
export function childOf(raw: unknown, value: unknown, bps: Bps, pair?: Pair): R | undefined {
  const form: R = isForm(raw) ? raw : { base: raw };
  const inOther = (combo: Record<string, string>): boolean => pair !== undefined && combo[pair.mode] === pair.other;
  const walk = (f: R, combo: Record<string, string>): R => {
    const modes = Object.fromEntries(
      Object.entries((f["modes"] ?? {}) as R).flatMap(([m, table]) => {
        const cells = Object.entries(table as R).flatMap(([v, e]) => {
          const made = walk(isForm(e) ? e : { base: e }, { ...combo, [m]: v });
          return Object.keys(made).length > 0 ? [[v, made]] : [];
        });
        return cells.length > 0 ? [[m, Object.fromEntries(cells)]] : [];
      }),
    );
    return { ...(("base" in f || f === form) && { base: inOther(combo) ? pair!.value : value }), ...(Object.keys(modes).length > 0 && { modes }) };
  };
  const out = walk(form, {});
  if (pair === undefined) return out;

  // the other value where the theme writes none without a width: it is written, with the width values that hold there
  const listed: Record<string, Set<string>> = {};
  const list = (f: R): void => {
    for (const [m, table] of Object.entries((f["modes"] ?? {}) as R)) for (const [v, e] of Object.entries(table as R)) { (listed[m] ??= new Set()).add(v); if (isForm(e)) list(e); }
  };
  list(form);
  let combos: Record<string, string>[] = [{ [pair.mode]: pair.other }];
  for (const [m, values] of Object.entries(listed)) if (m !== pair.mode) combos = combos.flatMap((c) => [c, ...[...values].map((v) => ({ ...c, [m]: v }))]);
  /** The keys of a combination in the order the theme nests them. */
  const pathOf = (f: unknown, keys: string[], combo: Record<string, string>): string[] | undefined => {
    if (keys.length === 0) return [];
    for (const m of keys) {
      const e = (f as R | undefined)?.["modes"]?.[m]?.[combo[m]!];
      const rest = e === undefined ? undefined : pathOf(e, keys.filter((k) => k !== m), combo);
      if (rest !== undefined) return [m, ...rest];
    }
    return undefined;
  };
  const names = Object.entries(bps).sort((a, b) => a[1] - b[1]);
  for (const combo of combos) {
    const keys = Object.keys(combo);
    const path = pathOf(form, keys, combo);
    const own = path?.reduce<unknown>((f, m) => (f as R)["modes"][m][combo[m]!], form);
    if (own !== undefined && (!isForm(own) || "base" in own)) continue;
    const settings = settingsAt(form, combo, true);
    if (JSON.stringify(settings) !== JSON.stringify(settingsAt(form, combo, false))) return undefined;
    // (an entry holds for the values of the other modes the theme names none of: those it names have a combination of their own)
    const when = [["", 0] as [string, number], ...names].flatMap(([min, px], i) => {
      const won = winnerAt(form, combo, px, bps);
      return won?.wide === true && !(own !== undefined && won.keys === keys.length) ? [{ if: { at: names[i] === undefined ? min : { ...(min !== "" && { min }), max: names[i]![0] } }, value: won.value }] : [];
    });
    let at = out;
    for (const m of path ?? keys) at = ((at["modes"] ??= {})[m] ??= {})[combo[m]!] ??= {};
    // a new entry has the ladder or the scale of the one that held there
    Object.assign(at, own === undefined && settings, { base: pair.value }, when.length > 0 && { when });
  }
  return out;
}
