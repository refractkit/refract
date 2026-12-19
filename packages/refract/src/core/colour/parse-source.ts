// The colour input parser as import-free JS text (ADR 0008 decision 6, "one source per function"; Q845): the one parser. Core's `colour/parse.ts` runs this text and words its refusals from the reason the text gives, and the derivations module prints it, so
// `retheme` reads a seed with the build's own parser. It answers the colour ({ l, c, h, alpha }, OKLCH, not mapped) or a refusal { no: code, a, b } (a short code and the offending part), and takes hex, rgb(), hsl(), oklch() and transparent.
// The CSS colour names are a table core keeps for the build and does not print (Q846): the text says `word` for any other bare word.
// The parser is made of units (Q847): the shared helpers and hex, `oklch()`, and `rgb()` and `hsl()`. `PARSE_SOURCE` has them all (core's reading of a seed, which keeps every syntax); `PARSE_SOURCE_RUNTIME`, the text the derivations module
// prints, has hex and `oklch()` only: `retheme` takes those, and the unit text is the same text.
const HEAD = String.raw`function parseColour(input) {
  const text = String(input).trim();
  const no = (code, a, b) => ({ no: code, a, b });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const rgbColour = (r, g, b, alpha) => {
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const R = lin(clamp(r, 0, 1));
    const G = lin(clamp(g, 0, 1));
    const B = lin(clamp(b, 0, 1));
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const c = Math.sqrt(x * x + y * y);
    const h = Math.atan2(y, x) * (180 / Math.PI);
    return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c, h: c < 1e-6 ? 0 : h < 0 ? h + 360 : h, alpha: clamp(alpha, 0, 1) };
  };
  const hex = (t) => {
    const d = t.slice(1);
    if (d === "") return no("hexempty");
    if (!/^[0-9a-f]+$/i.test(d)) return no("hexchar");
    if (![3, 4, 6, 8].includes(d.length)) return no("hexlen", d.length);
    const full = d.length <= 4 ? d.replace(/./g, "$&$&") : d;
    const ch = (i) => parseInt(full.slice(i * 2, i * 2 + 2), 16);
    return rgbColour(ch(0) / 255, ch(1) / 255, ch(2) / 255, full.length === 8 ? ch(3) / 255 : 1);
  };
  const tok = (s) => {
    const t = s.trim().toLowerCase();
    if (t === "none") return { n: 0, unit: "" };
    const m = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/i.exec(t);
    if (!m) return undefined;
    const unit = t.slice(m[0].length);
    return Number.isFinite(Number(m[0])) && ["", "%", "deg", "grad", "rad", "turn"].includes(unit) ? { n: Number(m[0]), unit } : undefined;
  };
  const angle = { "": 1, deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };
  const split = (inner) => {
    const s = inner.trim();
@@COMMA@@    const [main, ...rest] = s.split("/");
    if (rest.length > 1) return undefined;
    const p = main.trim().split(/\s+/);
    const alpha = rest[0] === undefined ? undefined : rest[0].trim();
    return p.length === 3 && alpha !== "" ? { parts: p, alpha, legacy: false } : undefined;
  };
  const alphaOf = (s) => {
    if (s === undefined) return 1;
    const t = tok(s);
    return !t || (t.unit !== "" && t.unit !== "%") ? undefined : clamp(t.unit === "%" ? t.n / 100 : t.n, 0, 1);
  };
  const call = (name, inner) => {
    const a = split(inner);
@@NONE@@`;
const RGB = String.raw`    if (name === "rgb" || name === "rgba") {
      if (!a) return no("args", "rgb");
      const t = a.parts.map(tok);
      if (t.some((x) => !x || (x.unit !== "" && x.unit !== "%"))) return no("chan");
      if (a.legacy && new Set(t.map((x) => x.unit === "%")).size > 1) return no("mixed");
      const al = alphaOf(a.alpha);
      if (al === undefined) return no("alpha", name, a.alpha);
      const [r, g, b] = t.map((x) => (x.unit === "%" ? x.n / 100 : x.n / 255));
      return rgbColour(r, g, b, al);
    }
`;
const HSL = String.raw`    if (name === "hsl" || name === "hsla") {
      if (!a) return no("args", "hsl");
      const [h, s, l] = a.parts.map(tok);
      if (!h || h.unit === "%") return no("hue", name, a.parts[0]);
      const pct = (x) => x !== undefined && (x.unit === "%" || (!a.legacy && x.unit === ""));
      if (!pct(s) || !pct(l)) return no("pct");
      const al = alphaOf(a.alpha);
      if (al === undefined) return no("alpha", name, a.alpha);
      const hue = ((((h.n * angle[h.unit]) % 360) + 360) % 360) / 60;
      const sat = clamp(s.n / 100, 0, 1);
      const lig = clamp(l.n / 100, 0, 1);
      const c = (1 - Math.abs(2 * lig - 1)) * sat;
      const x = c * (1 - Math.abs((hue % 2) - 1));
      const m = lig - c / 2;
      const [r, g, b] = hue < 1 ? [c, x, 0] : hue < 2 ? [x, c, 0] : hue < 3 ? [0, c, x] : hue < 4 ? [0, x, c] : hue < 5 ? [x, 0, c] : [c, 0, x];
      return rgbColour(r + m, g + m, b + m, al);
    }
`;
const OKLCH = String.raw`    if (name === "oklch") {
      if (!a || a.legacy) return no("args", "oklch");
      const [l, c, h] = a.parts.map(tok);
      if (!l || (l.unit !== "" && l.unit !== "%")) return no("okl", 0, a.parts[0]);
      if (!c || (c.unit !== "" && c.unit !== "%")) return no("okc", 0, a.parts[1]);
      if (!h || h.unit === "%") return no("hue", name, a.parts[2]);
      const al = alphaOf(a.alpha);
      if (al === undefined) return no("alpha", name, a.alpha);
      if (l.unit === "" && l.n > 1) return no("okl1", l.n, a.parts[0]);
      return { l: clamp(l.unit === "%" ? l.n / 100 : l.n, 0, 1), c: Math.max(0, c.unit === "%" ? (c.n / 100) * 0.4 : c.n), h: (((h.n * angle[h.unit]) % 360) + 360) % 360, alpha: al };
    }
`;
// the comma form (rgb(0, 170, 85), hsl(210, 50%, 40%)) belongs to the units that take it
const COMMA = String.raw`    if (s.includes(",")) {
      if (s.includes("/")) return undefined;
      const p = s.split(",").map((x) => x.trim());
      return p.length === 3 || p.length === 4 ? { parts: p.slice(0, 3), alpha: p[3], legacy: true } : undefined;
    }
`;
const NONE = String.raw`    if (a && a.legacy && [...a.parts, a.alpha === undefined ? "" : a.alpha].some((x) => x.trim().toLowerCase() === "none")) return no("none");
`;
const TAIL = String.raw`    return no("fn", name);
  };
  if (text === "") return no("empty");
  if (text.startsWith("#")) return hex(text);
  const f = /^([a-z][a-z0-9-]*)\(\s*([\s\S]*?)\s*\)$/i.exec(text);
  if (f) return call(f[1].toLowerCase(), f[2]);
  return text.toLowerCase() === "transparent" ? { l: 0, c: 0, h: 0, alpha: 0 } : no("word");
}`;
export const PARSE_SOURCE = (HEAD + RGB + HSL + OKLCH + TAIL).replace("@@COMMA@@", COMMA).replace("@@NONE@@", NONE);
export const PARSE_SOURCE_RUNTIME = (HEAD + OKLCH + TAIL).replace("@@COMMA@@", "").replace("@@NONE@@", "");
