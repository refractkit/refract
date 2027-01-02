// Placement (ADR 0008): which slot takes a token, by its `$type` and the slots' path hints (`@refractkit/core/slots.json`).
import slotTable from "@refractkit/core/slots.json" with { type: "json" };
import { DTCG_TYPES } from "@refractkit/dtcg";
import { hintForm } from "./names.js";

export interface Row {
  path: string;
  kind: string;
  unit?: string;
  hints: string[];
  weak: string[];
}
export const ROWS = (slotTable as { slots: Row[] }).slots;
export const rowOf = (path: string): Row | undefined => ROWS.find((r) => r.path === path);
export const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
export const domainOf = (slot: string): string => slot.split(".")[0]!;

/** The DTCG `$type` a slot's kind takes (the `colour` kind is DTCG's `color`); a `lineHeight` takes a `dimension` too. */
export const typesOf = (kind: string): string[] => {
  const base = kind === "colour" ? "color" : has(DTCG_TYPES, kind) ? DTCG_TYPES[kind] : undefined;
  return [...(base !== undefined ? [base] : []), ...(kind === "lineHeight" ? ["dimension"] : [])];
};
/**
 * Types a slot takes only on a strong hint or a `groupMapping`, because producers write them loosely (the importer's own map, not `DTCG_TYPES`): Figma writes
 * a length, a font weight and a z-index as a `number`, a font family as a `string`.
 */
const LOOSE: Record<string, readonly string[]> = { number: ["length", "fontWeight", "integer"], string: ["fontFamily"] };
export const loose = (row: Row, type: string): boolean => (LOOSE[type] ?? []).includes(row.kind);
/** Whether a slot takes a `$type`. */
export const fits = (row: Row, type: string): boolean => typesOf(row.kind).includes(type) || loose(row, type);
/** The DTCG type a value is read as in a slot: a string in a font family slot is a `fontFamily`. */
export const readAs = (row: Row | undefined, type: string): string => (row !== undefined && row.kind === "fontFamily" && type === "string" ? "fontFamily" : type);

interface Match {
  start: number;
  end: number;
}
interface Hit {
  len: number;
  slots: Map<string, Match>;
}
/** The longest whole-segment match among `rows`' hints (`pick`), with the slots that reach that length and where the first match sits. */
function longest(segs: string[], rows: Row[], pick: (r: Row) => string[]): Hit | undefined {
  let top: Hit | undefined;
  for (const row of rows)
    for (const h of pick(row)) {
      const hs = h.split(".");
      for (let i = 0; i + hs.length <= segs.length; i++) {
        if (!hs.every((s, j) => s === segs[i + j])) continue;
        if (top === undefined || hs.length > top.len) top = { len: hs.length, slots: new Map() };
        if (hs.length === top.len && !top.slots.has(row.path)) top.slots.set(row.path, { start: i, end: i + hs.length });
      }
    }
  return top;
}

/** The number of one-letter edits between two words. */
const edits = (a: string, b: string): number => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]!;
};
/** The three slots that take the type whose hints come nearest to a segment of the path, each with its nearest hint: `spacing (layout.spacing)`. */
const nearest = (segs: string[], rows: Row[]): string =>
  rows
    .flatMap((row) => {
      const scored = row.hints.map((hint) => ({ hint, far: Math.min(...segs.map((s) => edits(s, hint) / Math.max(s.length, hint.length))) }));
      scored.sort((a, b) => a.far - b.far);
      return scored.length === 0 ? [] : [{ row, ...scored[0]! }];
    })
    .sort((a, b) => a.far - b.far)
    .slice(0, 3)
    .map((x) => `\`${x.hint}\` for ${x.row.path}`)
    .join(", ");

export type Placement = ({ slot: Row } & Match) | { why: string };
/** The slot a token goes to by its `$type` and path, and where its hint sits in the path. */
export function place(type: string, segs: string[]): Placement {
  const kebabs = segs.map(hintForm);
  const rows = ROWS.filter((r) => fits(r, type));
  if (rows.length === 0) return { why: `no slot takes the $type ${type}` };
  const colour = rows.length === 1 && rows[0]!.kind === "colour";
  // a loosely typed token goes only where a strong hint names the slot (Q1151); a weak hint never does
  const strong = longest(kebabs, rows, (r) => r.hints);
  const hit = strong ?? longest(kebabs, rows.filter((r) => !loose(r, type)), (r) => r.weak);
  if (hit === undefined) return colour ? { slot: rows[0]!, start: 0, end: 0 } : { why: `no hint matched (nearest: ${nearest(kebabs, rows)})` }; // a colour needs no hint
  if (hit.slots.size > 1) return { why: `a tie between ${[...hit.slots.keys()].join(" and ")}` };
  const [path, m] = [...hit.slots][0]!;
  return { slot: rowOf(path)!, ...m };
}

/** The slot whose own path `segs` starts with (`layout.gutters`, `borders.width.sm`) and that takes the `$type`: it is the strongest hint there is. A colour needs none. */
export function slotPrefix(type: string, segs: string[]): { slot: Row; length: number } | undefined {
  for (const slot of ROWS) {
    const own = slot.path.split(".");
    if (slot.kind !== "colour" && fits(slot, type) && own.length <= segs.length && own.every((s, i) => hintForm(s) === hintForm(segs[i]!))) return { slot, length: own.length };
  }
  return undefined;
}

/** The prefix of `segs` that `groupMapping` names (the longest). */
export function mapped(segs: string[], mapping: [string[], string][]): { slot: string; at: number } | undefined {
  const kebabs = segs.map(hintForm);
  let best: { prefix: string[]; slot: string } | undefined;
  for (const [prefix, slot] of mapping) if (prefix.length <= segs.length && prefix.every((p, i) => p === kebabs[i]) && (best === undefined || prefix.length > best.prefix.length)) best = { prefix, slot };
  return best === undefined ? undefined : { slot: best.slot, at: best.prefix.length };
}

/** A DTCG composite and the slot kind whose domain holds its mixins (the slots table names the domain; the importer names none). */
export const COMPOSITE_KIND: Record<string, string> = { typography: "fontFamily", border: "strokeStyle" };
/** Words that may lead a composite's path and are dropped from the mixin's name (`typography.body` is the mixin `body`). */
export const COMPOSITE_WORDS = ["text", "type", "font", "fonts", "typographies"];
