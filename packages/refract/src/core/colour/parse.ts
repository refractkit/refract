// The colour input parser (ADR 0002 "Colours are strings"): hex with 3, 4, 6 or 8 digits, `rgb()`/`rgba()`, `hsl()`/`hsla()` (modern and legacy comma forms,
// percentages, `none`, alpha), `oklch()` (lightness a number 0–1 or a percentage), the CSS named colours, `transparent` and `currentColor` (any case, a keyword
// that passes through). A colour parses to OKLCH without quantizing; a bad string gives a problem in the words of a message. Ported from 0.1's `colorInput.ts`,
// whose forms it keeps (0.1's results are the checks' oracle) and widens (hex 4/8, comma forms, percentages, units on hues).
import { nearest } from "../schema/builder.js";
import type { KindProblem } from "../subsystem.js";
import { DEG, srgbToOklch } from "./convert.js";
import { GAMUT_EPSILON } from "./gamut.js";
import type { ColourValue } from "./convert.js";
import { CSS_COLOR_KEYWORDS } from "./keywords.js";

const CSS_WIDE = ["inherit", "initial", "unset", "revert", "revert-layer"];
const SYSTEM_COLOURS = [
  "canvas", "canvastext", "linktext", "visitedtext", "activetext", "buttonface", "buttontext", "buttonborder", "field", "fieldtext", "highlight", "highlighttext", "selecteditem",
  "selecteditemtext", "mark", "marktext", "graytext", "accentcolor", "accentcolortext",
];

/** What a string is: a colour, the `currentColor` keyword (it passes through every output as written), or a problem. */
export type ColourParse =
  | { readonly kind: "colour"; readonly colour: ColourValue }
  | { readonly kind: "keyword"; readonly keyword: "currentColor" }
  | { readonly kind: "problem"; readonly problem: KindProblem };

const FORMS = 'write a hex colour ("#0a5", "#00aa55", with or without alpha), rgb(), hsl() or oklch(), or a CSS colour name ("rebeccapurple")';
const bad = (problem: string, fix: string = FORMS): ColourParse => ({ kind: "problem", problem: { problem, fix } });

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const NUM = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/i;
interface Tok {
  readonly n: number;
  readonly unit: string;
}
/** A number with an optional `%` or angle unit, or `none` (which reads as 0, as CSS does for a conversion), or undefined. */
function tok(s: string): Tok | undefined {
  const t = s.trim().toLowerCase();
  if (t === "none") return { n: 0, unit: "" };
  const m = NUM.exec(t);
  if (!m) return undefined;
  const unit = t.slice(m[0].length);
  return Number.isFinite(Number(m[0])) && (unit === "" || unit === "%" || unit === "deg" || unit === "grad" || unit === "rad" || unit === "turn") ? { n: Number(m[0]), unit } : undefined;
}
const ANGLE: Readonly<Record<string, number>> = { "": 1, deg: 1, grad: 0.9, rad: DEG, turn: 360 };

/** A colour from sRGB channels (0–1): a grey has no hue (its noise hue is zeroed under the map's epsilon). */
const rgbColour = (r: number, g: number, b: number, alpha: number): ColourValue => {
  const o = srgbToOklch(clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1));
  return { l: o.l, c: o.c, h: o.c < GAMUT_EPSILON ? 0 : o.h, alpha: clamp(alpha, 0, 1) };
};

function hex(text: string): ColourParse {
  const d = text.slice(1);
  if (d === "") return bad('"#" is not a hex colour: it has no digits', "write 3, 4, 6 or 8 digits after the # (#rgb, #rgba, #rrggbb, #rrggbbaa)");
  if (!/^[0-9a-f]+$/i.test(d)) return bad(`"${text}" is not a hex colour: it has a character that is not 0–9 or a–f`);
  if (![3, 4, 6, 8].includes(d.length)) return bad(`"${text}" is not a hex colour: it has ${d.length} digits`, "write 3, 4, 6 or 8 digits (#rgb, #rgba, #rrggbb, #rrggbbaa)");
  const full = d.length <= 4 ? d.replace(/./g, "$&$&") : d;
  const ch = (i: number): number => parseInt(full.slice(i * 2, i * 2 + 2), 16);
  return { kind: "colour", colour: rgbColour(ch(0) / 255, ch(1) / 255, ch(2) / 255, full.length === 8 ? ch(3) / 255 : 1) };
}

/** Splits a function's arguments: `a, b, c[, d]` (legacy) or `a b c [/ d]` (modern); undefined when the two are mixed or the count is wrong. */
function args(inner: string): { parts: string[]; alpha?: string; legacy: boolean } | undefined {
  const s = inner.trim();
  if (s.includes(",")) {
    if (s.includes("/")) return undefined;
    const p = s.split(",").map((x) => x.trim());
    return p.length === 3 || p.length === 4 ? { parts: p.slice(0, 3), ...(p.length === 4 && { alpha: p[3]! }), legacy: true } : undefined;
  }
  const [main, ...rest] = s.split("/");
  if (rest.length > 1) return undefined;
  const p = main!.trim().split(/\s+/);
  const alpha = rest[0]?.trim();
  return p.length === 3 && (alpha === undefined || alpha !== "") ? { parts: p, ...(alpha !== undefined && { alpha }), legacy: false } : undefined;
}

function alphaOf(s: string | undefined, name: string): number | ColourParse {
  if (s === undefined) return 1;
  const t = tok(s);
  if (!t || (t.unit !== "" && t.unit !== "%")) return bad(`the alpha "${s}" in ${name}() is not a number or a percentage`, "write alpha as 0–1 (0.5) or a percentage (50%)");
  return clamp(t.unit === "%" ? t.n / 100 : t.n, 0, 1);
}

const WRONG_ARGS = (name: string, want: string): ColourParse => bad(`${name}() has the wrong arguments`, `write ${want}`);

function fn(name: string, inner: string, text: string): ColourParse {
  const a = args(inner);
  if (a?.legacy && [...a.parts, a.alpha ?? ""].some((x) => x.trim().toLowerCase() === "none")) return bad(`"${text}" uses none in the comma form, where CSS does not take it`, "write the space-separated form (rgb(0 170 85 / 0.5)), or a number");
  if (name === "rgb" || name === "rgba") {
    if (!a) return WRONG_ARGS(name, "rgb(r g b), rgb(r g b / a) or rgb(r, g, b, a)");
    const t = a.parts.map(tok);
    if (t.some((x) => !x || (x.unit !== "" && x.unit !== "%"))) return bad(`"${text}" has a channel that is not a number or a percentage`, "write each channel as 0–255 or as a percentage");
    if (a.legacy && new Set(t.map((x) => x!.unit === "%")).size > 1) return bad(`"${text}" mixes numbers and percentages in the comma form`, "write all three channels as numbers, or all as percentages");
    const al = alphaOf(a.alpha, name);
    if (typeof al !== "number") return al;
    const [r, g, b] = t.map((x) => (x!.unit === "%" ? x!.n / 100 : x!.n / 255)) as [number, number, number];
    return { kind: "colour", colour: rgbColour(r, g, b, al) };
  }
  if (name === "hsl" || name === "hsla") {
    if (!a) return WRONG_ARGS(name, "hsl(h s% l%), hsl(h s% l% / a) or hsl(h, s%, l%, a)");
    const h = tok(a.parts[0]!);
    const s = tok(a.parts[1]!);
    const l = tok(a.parts[2]!);
    if (!h || h.unit === "%") return bad(`the hue "${a.parts[0]}" in ${name}() is not a number or an angle`, "write the hue as degrees (210, 210deg, 0.5turn)");
    const pct = (t: Tok | undefined): boolean => t !== undefined && (t.unit === "%" || (!a.legacy && t.unit === ""));
    if (!pct(s) || !pct(l)) {
      return bad(`"${text}" has a saturation or lightness that is not a percentage`, "write saturation and lightness as percentages (hsl(210 50% 40%))");
    }
    const al = alphaOf(a.alpha, name);
    if (typeof al !== "number") return al;
    const hue = ((((h.n * ANGLE[h.unit]!) % 360) + 360) % 360) / 60;
    const sat = clamp(s!.n / 100, 0, 1);
    const lig = clamp(l!.n / 100, 0, 1);
    const c = (1 - Math.abs(2 * lig - 1)) * sat;
    const x = c * (1 - Math.abs((hue % 2) - 1));
    const m = lig - c / 2;
    const [r, g, b] = hue < 1 ? [c, x, 0] : hue < 2 ? [x, c, 0] : hue < 3 ? [0, c, x] : hue < 4 ? [0, x, c] : hue < 5 ? [x, 0, c] : [c, 0, x];
    return { kind: "colour", colour: rgbColour(r! + m, g! + m, b! + m, al) };
  }
  if (name === "oklch") {
    if (!a || a.legacy) return WRONG_ARGS(name, "oklch(L C H) or oklch(L C H / a), separated by spaces");
    const l = tok(a.parts[0]!);
    const c = tok(a.parts[1]!);
    const h = tok(a.parts[2]!);
    if (!l || (l.unit !== "" && l.unit !== "%")) return bad(`the lightness "${a.parts[0]}" in oklch() is not a number or a percentage`, "write lightness as 0–1 (0.62) or a percentage (62%)");
    if (!c || (c.unit !== "" && c.unit !== "%")) return bad(`the chroma "${a.parts[1]}" in oklch() is not a number or a percentage`, "write chroma as a number (0.12) or a percentage (30%)");
    if (!h || h.unit === "%") return bad(`the hue "${a.parts[2]}" in oklch() is not a number or an angle`, "write the hue as degrees (295, 295deg, 0.5turn)");
    const al = alphaOf(a.alpha, name);
    if (typeof al !== "number") return al;
    if (l.unit === "" && l.n > 1) return bad(`the lightness ${a.parts[0]} in oklch() is above 1: a number is 0–1`, `write ${l.n}% (or ${l.n / 100})`);
    return { kind: "colour", colour: { l: clamp(l.unit === "%" ? l.n / 100 : l.n, 0, 1), c: Math.max(0, c.unit === "%" ? (c.n / 100) * 0.4 : c.n), h: (((h.n * ANGLE[h.unit]!) % 360) + 360) % 360, alpha: al } };
  }
  if (name === "var") return bad(`"${text}" is a CSS variable, not a colour literal`, 'read a token with ref("colors.name"), or write a colour (hex, rgb(), hsl(), oklch())');
  if (["lab", "lch", "oklab", "hwb", "color", "color-mix", "light-dark"].includes(name)) return bad(`${name}() is not a colour syntax Refract reads`, FORMS);
  return bad(`"${text}" is not a colour: ${name}() is not a colour function`, FORMS);
}

/** Parses a colour string. Whitespace around it is ignored; function names, hex digits and keywords take any case. */
export function parseColour(input: string): ColourParse {
  const text = input.trim();
  if (text === "") return bad("an empty string is not a colour");
  if (text.startsWith("#")) return hex(text);
  const f = /^([a-z][a-z0-9-]*)\(\s*([\s\S]*?)\s*\)$/i.exec(text);
  if (f) return fn(f[1]!.toLowerCase(), f[2]!, text);
  const word = text.toLowerCase();
  if (word === "currentcolor") return { kind: "keyword", keyword: "currentColor" };
  if (word === "transparent") return { kind: "colour", colour: { l: 0, c: 0, h: 0, alpha: 0 } };
  const hexOfName = CSS_COLOR_KEYWORDS[word];
  if (hexOfName) return hex(hexOfName);
  if (CSS_WIDE.includes(word)) return bad(`"${text}" is a CSS-wide keyword, not a colour`, "write a colour, or currentColor to take the text colour");
  if (SYSTEM_COLOURS.includes(word)) return bad(`"${text}" is a CSS system colour: the browser and the user's settings pick its value, so Refract cannot map it`, `write a colour literal, or { literal: "${text}" } to print it as written`);
  if (/^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(text)) return bad(`"${text}" is a hex colour without its #`, `write "#${text}"`);
  if (/^[a-z][\w-]*(?:\.[\w-]+)+$/i.test(text)) return bad(`"${text}" looks like a token path, not a colour`, `write ref("${text}") to read the token`);
  if (/^[a-z-]+$/i.test(text)) {
    const near = nearest(word, [...Object.keys(CSS_COLOR_KEYWORDS), "transparent", "currentcolor"]);
    return bad(`"${text}" is not a colour name${near ? ` (did you mean "${near}"?)` : ""}`, near ? `write "${near}", or ${FORMS}` : `${FORMS}; to read a token write ref("colors.${text}")`);
  }
  return bad(`"${text}" is not a colour`);
}
