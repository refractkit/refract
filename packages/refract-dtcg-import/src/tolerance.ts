// Edit tolerance (ADR 0009 decision 3, step 203 §2, step 211a): whether a `$value` differs from the value the profile `written` for the cell by more than the
// kind's tolerance. The tolerance absorbs a tool that re-serialises values (`0.1 + 0.2`, a colour's components rounded, a hex in another case, a colour in
// another space, `"12px"` for `{ value: 12, unit: "px" }`), not a real change. Both sides are read to one canonical form first.
type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** What a comparison saw besides "same" or "different": a px length and a rem length that are equal at 16 px per rem. */
export interface Seen {
  unit: boolean;
}
let seen: Seen = { unit: false };

/** The range of each channel of the spaces that are not converted (a step is 1/255 of it). */
const RANGES: Record<string, number[]> = { lab: [100, 125, 125], lch: [100, 150, 360] };
/** The index of the hue of each such space (a hue wraps at 360: 359.9 is 0.1 away from 0.1). */
const HUE: Record<string, number> = { lch: 2 };
/** The tolerance of the number kinds: `|Δ| > 1e-6 × max(1, |written|)` is an edit. */
const NUMBER_REL = 1e-6;
/** `dimension`: `|Δ| > 0.001` in the same unit. */
const DIMENSION_ABS = 0.001;
/** `duration`: `|Δ| > 0.5` ms (`0.0005` s). */
const DURATION_MS = 0.5;
/** `cubicBezier`: any of the four `|Δ| > 0.001`. */
const BEZIER_ABS = 0.001;
/** A rem length is this many px (the theme's `rootSize` is not in the files). */
const PX_PER_REM = 16;

const num = (a: unknown, b: unknown, tol: number): boolean => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol;
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** An alias is `{a.b}`: whitespace and a trailing `.$root` (the token that is also a group) do not tell two aliases apart. */
export const aliasOf = (v: unknown): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  if (!t.startsWith("{") || !t.endsWith("}")) return undefined;
  return t.slice(1, -1).trim().replace(/\.\$root$/, "");
};
const text = (a: unknown, b: unknown): boolean => {
  const aa = aliasOf(a);
  const bb = aliasOf(b);
  if (aa !== undefined || bb !== undefined) return aa === bb;
  return typeof a === "string" && typeof b === "string" && a.trim() === b.trim();
};

// ---- colour ------------------------------------------------------------------------------------------------------------------------------------------------

/** A colour as the main import reads it, in 8-bit sRGB (what the file will say once built), or in its own space when this module cannot convert it. */
type Rgba = { rgb: [number, number, number]; a: number };
type Other = { space: string; comps: number[]; a: number };
const to8 = (c: number): number => Math.round(Math.min(1, Math.max(0, c)) * 255);
const lin = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const delin = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const oklab = (l: number, a: number, b: number): number[] => {
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const [L, M, S] = [l_ ** 3, m_ ** 3, s_ ** 3];
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
};
const hsl = (h: number, s: number, l: number): number[] => {
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))));
};
/** Converts a colour of `space` to sRGB channels 0–1, or `undefined` for a space this module does not know. */
const toSrgb = (space: string, c: number[]): number[] | undefined => {
  switch (space) {
    case "srgb":
      return c;
    case "srgb-linear":
      return c.map(lin);
    case "display-p3": {
      const [r, g, b] = c.map(delin) as [number, number, number];
      return [1.2249401 * r - 0.2249404 * g, -0.0420569 * r + 1.0420571 * g, -0.0196376 * r - 0.0786361 * g + 1.0982735 * b].map(lin);
    }
    case "oklab":
      return oklab(c[0]!, c[1]!, c[2]!).map(lin);
    case "oklch": {
      const h = (c[2]! * Math.PI) / 180;
      return oklab(c[0]!, c[1]! * Math.cos(h), c[1]! * Math.sin(h)).map(lin);
    }
    case "hsl":
      return hsl(c[0]!, c[1]! / 100, c[2]! / 100);
    case "hwb": {
      const w = c[1]! / 100;
      const bk = c[2]! / 100;
      if (w + bk >= 1) return [w / (w + bk), w / (w + bk), w / (w + bk)];
      return hsl(c[0]!, 1, 0.5).map((x) => x * (1 - w - bk) + w);
    }
    default:
      return undefined;
  }
};
/** Whether a raw colour literal is an `oklch()` no sRGB colour equals (a colour of a wider space is read as one). */
export const outsideSrgb = (v: unknown): boolean => {
  const m = typeof v === "string" ? /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)/.exec(v) : null;
  if (m === null) return false;
  const [l, c, h] = [Number(m[1]), Number(m[2]), (Number(m[3]) * Math.PI) / 180];
  return oklab(l, c * Math.cos(h), c * Math.sin(h)).some((x) => x < -0.001 || x > 1.001);
};
const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const colourOf = (v: unknown): Rgba | Other | undefined => {
  if (typeof v === "string") {
    const m = HEX.exec(v.trim());
    if (m === null) return undefined;
    const d = m[1]!.length <= 4 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
    return { rgb: [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16)) as [number, number, number], a: d.length === 8 ? parseInt(d.slice(6, 8), 16) : 255 };
  }
  if (!isObj(v) || typeof v["colorSpace"] !== "string" || !Array.isArray(v["components"]) || v["components"].length !== 3) return undefined;
  const space = v["colorSpace"];
  const comps = v["components"].map((c) => (c === "none" ? 0 : c));
  if (!comps.every((c) => typeof c === "number")) return undefined;
  const alpha = v["alpha"] === undefined ? 1 : v["alpha"];
  if (typeof alpha !== "number") return undefined;
  const a = to8(alpha);
  // the main import trusts a valid `hex` of an sRGB colour over its components, so that is what it reads
  const hex = space === "srgb" && typeof v["hex"] === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v["hex"]) ? v["hex"] : undefined;
  if (hex !== undefined) return { rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number], a };
  const rgb = toSrgb(space, comps as number[]);
  if (rgb !== undefined) return { rgb: rgb.map(to8) as [number, number, number], a };
  return { space, comps: comps as number[], a };
};
const colour = (a: unknown, b: unknown): boolean => {
  const aliasA = aliasOf(a);
  const aliasB = aliasOf(b);
  if (aliasA !== undefined || aliasB !== undefined) return aliasA === aliasB;
  if (typeof a === "string" && colourOf(a) === undefined) return text(a, b); // a keyword
  const x = colourOf(a);
  const y = colourOf(b);
  if (x === undefined || y === undefined) return same(a, b);
  if ("rgb" in x && "rgb" in y) return x.rgb.every((c, i) => Math.abs(c - y.rgb[i]!) <= 1) && Math.abs(x.a - y.a) <= 1;
  if ("space" in x && "space" in y) {
    if (x.space !== y.space || Math.abs(x.a - y.a) > 1) return false;
    const ranges = RANGES[x.space] ?? [];
    const hue = HUE[x.space];
    return x.comps.every((c, i) => {
      let d = Math.abs(c - y.comps[i]!);
      if (i === hue) d = Math.min(d, 360 - d);
      return d <= (ranges[i] ?? 1) / 255 + 1e-9;
    });
  }
  return false;
};

// ---- the other kinds -----------------------------------------------------------------------------------------------------------------------------------

const LENGTH = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem)\s*$/;
const TIME = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(ms|s)\s*$/;
/** A `"12px"` string read as `{ value, unit }`; anything else is as it was. */
const unit = (re: RegExp, v: unknown): unknown => {
  const m = typeof v === "string" ? re.exec(v) : null;
  return m === null ? v : { value: Number(m[1]), unit: m[2] };
};
const dimension = (a0: unknown, b0: unknown): boolean => {
  const a = unit(LENGTH, a0);
  const b = unit(LENGTH, b0);
  if (!isObj(a) || !isObj(b)) return text(a, b) || (typeof a === "number" && a === b);
  if (a["unit"] === b["unit"]) return num(a["value"], b["value"], DIMENSION_ABS + 1e-9);
  const px = (d: Json): number | undefined => (typeof d["value"] !== "number" ? undefined : d["unit"] === "px" ? d["value"] : d["unit"] === "rem" ? d["value"] * PX_PER_REM : undefined);
  const [pa, pb] = [px(a), px(b)];
  if (pa === undefined || pb === undefined || Math.abs(pa - pb) > DIMENSION_ABS + 1e-9) return false;
  seen.unit = true;
  return true;
};
const number = (a: unknown, b: unknown): boolean => (typeof a === "number" ? num(a, b, NUMBER_REL * Math.max(1, Math.abs(a))) : text(a, b));
const duration = (a0: unknown, b0: unknown): boolean => {
  const a = unit(TIME, a0);
  const b = unit(TIME, b0);
  if (!isObj(a) || !isObj(b)) return text(a, b);
  if (a["unit"] !== b["unit"]) return false;
  return num(a["value"], b["value"], (a["unit"] === "s" ? DURATION_MS / 1000 : DURATION_MS) + 1e-9);
};
const bezier = (a: unknown, b: unknown): boolean => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => num(x, b[i], BEZIER_ABS + 1e-9)) : text(a, b));
const family = (a: unknown, b: unknown): boolean => {
  if (aliasOf(a) !== undefined || aliasOf(b) !== undefined) return text(a, b);
  const l = (v: unknown): unknown[] => (Array.isArray(v) ? v : [v]);
  const la = l(a);
  const lb = l(b);
  return la.length === lb.length && la.every((x, i) => text(x, lb[i]));
};
const array = (a: unknown, b: unknown, item: (x: unknown, y: unknown) => boolean): boolean => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => item(x, b[i]));

type Kind = (a: unknown, b: unknown) => boolean;
/** An object of members, each by its own kind (a member in neither is compared as it is). */
const members =
  (kinds: Record<string, Kind>): Kind =>
  (a, b) => {
    if (!isObj(a) || !isObj(b)) return text(a, b);
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) if (!(kinds[k] ?? generic)(a[k], b[k])) return false;
    return true;
  };
/** What nothing more specific says: strings trimmed, numbers by the number tolerance, arrays by position, objects by key. */
const generic: Kind = (a, b) => {
  if (typeof a === "string") return text(a, b);
  if (typeof a === "number") return number(a, b);
  if (Array.isArray(a)) return array(a, b, generic);
  if (isObj(a)) return isObj(b) && members({})(a, b);
  return same(a, b);
};
const strokeStyle: Kind = (a, b) => (isObj(a) ? members({ dashArray: (x, y) => array(x, y, dimension) })(a, b) : text(a, b));
const border: Kind = members({ color: colour, width: dimension, style: strokeStyle });
const layer = members({ color: colour, offsetX: dimension, offsetY: dimension, blur: dimension, spread: dimension });
const KINDS: Record<string, Kind> = {
  color: colour,
  dimension,
  number,
  fontWeight: number,
  duration,
  cubicBezier: bezier,
  fontFamily: family,
  strokeStyle,
  string: text,
  border,
  typography: members({ fontFamily: family, fontSize: dimension, fontWeight: number, letterSpacing: dimension, lineHeight: number }),
  shadow: (a, b) => (Array.isArray(a) ? array(a, b, layer) : layer(a, b)),
  transition: members({ duration, delay: duration, timingFunction: bezier }),
  gradient: (a, b) => array(a, b, members({ color: colour, position: number })),
};

/**
 * Whether `value` differs from `written` beyond the tolerance of the DTCG `$type` (with both sides read to one form first): a colour by more
 * than one 8-bit channel step (a hex string, a colour in another space and a `hex` that disagrees with the components are read as the main import reads
 * them), a dimension by more than 0.001 or in another unit (a px length and a rem length equal at 16 px per rem are the same, and `seen.unit` says so), a
 * number by more than 1e-6 relative, a duration by more than 0.5 ms or in another unit, a cubicBezier by more than 0.001 in any of its four, a string or a
 * family list item by item after trimming, a composite in any member by its own kind (arrays by position: a length change is an edit). An alias is compared
 * as text after trimming and dropping `.$root`; a type this table does not know is compared structurally.
 * @param flags what the comparison saw besides the answer.
 */
export const edited = (type: unknown, written: unknown, value: unknown, flags?: Seen): boolean => {
  seen = { unit: false };
  const aliased = aliasOf(written) !== undefined || aliasOf(value) !== undefined;
  const same = aliased ? text(written, value) : (typeof type === "string" ? (KINDS[type] ?? generic) : generic)(written, value);
  if (flags !== undefined) flags.unit = seen.unit;
  return !same;
};

/** A value as a person reads it: a colour as its hex, a length as `16px`, a time as `100ms`, an alias as `{…}`, anything else as JSON, cut at 60 characters. */
export const short = (v: unknown): string => {
  if (v === undefined) return "(none)";
  if (typeof v === "string") return v;
  if (isObj(v) && typeof v["hex"] === "string" && Array.isArray(v["components"])) return v["alpha"] === undefined || v["alpha"] === 1 ? String(v["hex"]) : `${String(v["hex"])}/${String(v["alpha"])}`;
  if (isObj(v) && typeof v["value"] === "number" && typeof v["unit"] === "string") return `${v["value"]}${v["unit"]}`;
  const j = JSON.stringify(v);
  return j.length > 60 ? `${j.slice(0, 57)}...` : j;
};

/** A colour or a length object: one value, not a composite to look inside. */
const measure = (v: unknown): boolean => isObj(v) && ("colorSpace" in v || ("value" in v && "unit" in v));
/**
 * What changed between two `$value`s, member by member for a composite (`shadow[0].color`, `fontSize`), as people read them; one entry with an empty `at` for a value that is one thing
 * (a colour, a length, a string, an alias, or a composite whose shape changed).
 */
export function changes(old: unknown, now: unknown): { at: string; old: string; new: string }[] {
  const out: { at: string; old: string; new: string }[] = [];
  const go = (a: unknown, b: unknown, at: string): void => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) a.forEach((x, i) => go(x, b[i], `${at}[${i}]`));
    else if (isObj(a) && isObj(b) && !measure(a) && !measure(b)) for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) go(a[k], b[k], at === "" ? k : `${at}.${k}`);
    else out.push({ at, old: short(a), new: short(b) });
  };
  go(old, now, "");
  return out.length > 0 ? out : [{ at: "", old: short(old), new: short(now) }];
}
/** The one line of what changed: `#66656b → #99636b`, or `shadow[0].color: #000000 → #ff0000` for the changed members of a composite. */
export const changeText = (old: unknown, now: unknown): { old: string; new: string; line: string } => {
  const c = changes(old, now);
  const side = (k: "old" | "new"): string => c.map((x) => (x.at === "" ? x[k] : `${x.at}: ${x[k]}`)).join("; ");
  return { old: side("old"), new: side("new"), line: c.map((x) => `${x.at === "" ? "" : `${x.at}: `}${x.old} → ${x.new}`).join("; ") };
};
