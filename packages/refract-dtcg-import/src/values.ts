// What a token file written by somebody else holds in a value that the raw theme cannot take as it is: font lists with `var()` or quoted names,
// fields a composite does not have, an object of modes as a value, and a literal `var()` anywhere else.
import { type Json, isObj } from "./util.js";

/** A CSS list's entries: split on the commas outside quotes and parentheses. */
const split = (text: string): string[] => {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quote) { if (ch === quote) quote = ""; } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) { out.push(text.slice(from, i)); from = i + 1; }
  }
  out.push(text.slice(from));
  return out.map((s) => s.trim()).filter((s) => s !== "");
};
const HAS_VAR = /var\(/i;
/** A name written with its own quotes, without them (a name that holds a quote keeps them: it needs them). */
const unquote = (s: string): string => /^(['"])([^'"]+)\1$/.exec(s.trim())?.[2] ?? s;
/** The families one entry stands for: a `var()` is its fallback (none: nothing), any other entry itself without its quotes. */
const entry = (e: string): string[] => {
  if (!HAS_VAR.test(e)) return [unquote(e)];
  const m = /^var\(\s*--[^,()]*(?:,([\s\S]*))?\)$/i.exec(e.trim());
  return m?.[1] === undefined ? [] : split(m[1]).flatMap(entry);
};

export interface Families {
  /** The `fontFamily` value to read; undefined when no readable family is left. */
  value: unknown;
  /** Each `var()` entry met, with what stands in its place. */
  vars: string[];
}
/** A DTCG `fontFamily` value (a name, a CSS list as one string, or a list of names) without its `var()` entries and its names' outer quotes. */
export const families = (v: unknown): Families => {
  const vars: string[] = [];
  const read = (e: string): string[] => {
    const out = entry(e);
    if (HAS_VAR.test(e)) vars.push(`\`${e}\` ${out.length > 0 ? `read as ${out.join(", ")}` : "left out"}`);
    return out;
  };
  // an alias is not a family's name
  if (typeof v === "string" && !v.startsWith("{")) {
    const parts = split(v);
    if (!HAS_VAR.test(v) && !(parts.length === 1 && unquote(parts[0]!) !== parts[0])) return { value: v, vars };
    const out = parts.flatMap(read);
    return { value: out.length > 0 ? out : undefined, vars };
  }
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) {
    const out = (v as string[]).flatMap((x) => (x.startsWith("{") ? [x] : read(x)));
    return { value: out.length > 0 || v.length === 0 ? out : undefined, vars };
  }
  return { value: v, vars };
};

/**
 * A value with each number a tool kept in 32 bits (Figma writes `0.06` as `0.05999999865889549`) as the shortest number of the same 32 bits. A number written in full precision, or short, is as it was.
 */
export const shortNumbers = (v: unknown): unknown => {
  if (typeof v === "number") {
    if (Math.fround(v) !== v || String(v).length < 12) return v;
    for (let digits = 1; digits < 9; digits++) {
      const short = Number(v.toPrecision(digits));
      if (Math.fround(short) === v) return short;
    }
    return v;
  }
  if (Array.isArray(v)) return v.map(shortNumbers);
  return isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shortNumbers(x)])) : v;
};

/** The members DTCG 2025.10 gives each composite. */
const MEMBERS: Readonly<Record<string, readonly string[]>> = {
  typography: ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing"],
  border: ["color", "width", "style"],
  shadow: ["offsetX", "offsetY", "blur", "spread", "color", "inset"],
  transition: ["duration", "delay", "timingFunction"],
  gradient: ["color", "position"],
  strokeStyle: ["dashArray", "lineCap"],
};
/** The fields of a composite value that its type does not have, each with its value as written (a layer's or a stop's field is `1.name`). */
export const unknownFields = (type: string, value: unknown): [string, unknown][] => {
  if (!Object.prototype.hasOwnProperty.call(MEMBERS, type)) return [];
  const known = MEMBERS[type]!;
  const of = (v: unknown, at: string): [string, unknown][] => (isObj(v) && typeof v["$ref"] !== "string" ? Object.entries(v).filter(([k]) => !known.includes(k)).map(([k, x]) => [`${at}${k}`, x]) : []);
  const own = Array.isArray(value) ? value.flatMap((v, i) => of(v, `${i}.`)) : of(value, "");
  // a border's style object is a stroke style of its own
  return type === "border" && isObj(value) && isObj(value["style"]) ? [...own, ...unknownFields("strokeStyle", value["style"]).map(([k, x]): [string, unknown] => [`style.${k}`, x])] : own;
};

/** `{ "default": …, "dark": … }` as a value: a set of modes of the producer's own shape, which is no DTCG value. The mode names, or undefined. */
export const modeObject = (v: unknown): string[] | undefined => {
  if (!isObj(v) || !("default" in v) || ["$ref", "colorSpace", "components", "unit", "value"].some((k) => k in v)) return undefined;
  const names = Object.keys(v);
  return names.length > 1 ? names : undefined;
};

/** Whether a value holds a number JSON has none for (`1e400` parses to Infinity). */
export const notJson = (v: unknown): boolean => (typeof v === "number" ? !Number.isFinite(v) : v !== null && typeof v === "object" && Object.values(v).some(notJson));

/** The first string of a read value that holds `var(`. */
export const literalVar = (v: unknown): string | undefined => {
  if (typeof v === "string") return HAS_VAR.test(v) ? v : undefined;
  if (v === null || typeof v !== "object") return undefined;
  for (const x of Object.values(v as Json)) {
    const found = literalVar(x);
    if (found !== undefined) return found;
  }
  return undefined;
};
