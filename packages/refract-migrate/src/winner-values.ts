// What the winner comparisons share (steps 223a, 241): reading a written value of the 0.2 theme, showing it, the fake entry the comparison feeds core's merge, and the longhand test.
import type { PartEntry } from "@theme-registry/refract/query";
import { isObj } from "./path.js";
import type { Dict } from "./types.js";

export function segments(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  for (const m of path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) out.push(m[2] !== undefined ? Number(m[2]) : m[1]!);
  return out;
}
export const normalize = (k: string): string => k.replace(/[-_]/g, "").toLowerCase();
/** The written value of a declaration of a 0.2 entry (by its source path), or undefined when it is not there (a mixin's declaration). */
export function rawValue(raw: Dict, source: string, prop: string): { found: true; value: unknown } | undefined {
  let at: unknown = raw;
  for (const s of segments(source)) {
    if (at === null || typeof at !== "object") return undefined;
    at = (at as Record<string | number, unknown>)[s];
  }
  if (!isObj(at)) return undefined;
  const vars = prop.startsWith("--");
  const block = at[vars ? "vars" : "css"];
  if (!isObj(block)) return undefined;
  const key = vars
    ? Object.keys(block).find((k) => `--${k}` === prop || prop.endsWith(`.${k}`))
    : (Object.keys(block).find((k) => k === prop) ?? Object.keys(block).find((k) => normalize(k) === normalize(prop)));
  return key === undefined ? undefined : { found: true, value: block[key] };
}


export const lit = (v: unknown): unknown => (typeof v === "string" ? { kind: "literal", value: { kind: "string", value: v } } : { kind: "ref", path: "" });
export const fake = (source: string, property: string, value: unknown): PartEntry => ({ when: {}, style: {}, declarations: [{ property, value: lit(value) }], band: "base", order: 0, tier: 0, source }) as unknown as PartEntry;

/** Whether a longhand is (a longhand of) a property as written (`borderTopColor` of `borderColor`, `backgroundColor` of `background`). */
export const likeProp = (longhand: string, prop: string): boolean => {
  const [l, p] = [normalize(longhand), normalize(prop)];
  if (l === p) return true;
  const m = /(color|width|style)$/.exec(p);
  const head = m === null ? p : p.slice(0, -m[1]!.length);
  return l.startsWith(head) && (m === null || l.endsWith(m[1]!));
};

export const showValue = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v));
