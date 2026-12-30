// The JS forms the derivations module prints (ADR 0008 decision 6, "one set of functions, three users"), as self-contained ESM source. The colour functions' text is the subsystem's own (`FunctionSpec.source`, which the build
// evaluates too) and comes in as `sources`; what core owns is printed here: the colour kind's map into sRGB (`colour/gamut.ts`: a copy, a test runs both over the same colours), the ladder step (the text of `adjust`
// with the ladder's three numbers) and the two scale curves (`generators/scale.ts`, a copy under the same test). A theme prints only the units its data uses (`derivationFunctions`).
import { LADDER_TABLE_SOURCE } from "../colour/ladder-table.js";
import { PARSE_SOURCE_RUNTIME } from "../colour/parse-source.js";
import type { DerivationFunction } from "../model/types.js";

const GAMUT = `function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function linearToSrgb(c) { return c >= 0.0031308 ? 1.055 * Math.pow(c, 1 / 2.4) - 0.055 : 12.92 * c; }
function oklchToLinear(l, c, h) {
  const hr = h / (180 / Math.PI);
  const a = c * Math.cos(hr);
  const b = c * Math.sin(hr);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ * l_ * l_;
  const M = m_ * m_ * m_;
  const S = s_ * s_ * s_;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}
function inGamut(lin) { return lin.every((v) => v >= -1e-6 && v <= 1 + 1e-6); }
function mapToSrgb(c) {
  const l = clamp(c.l, 0, 1);
  let chroma = c.c;
  if (!inGamut(oklchToLinear(l, c.c, c.h))) {
    let lo = 0;
    let hi = c.c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear(l, mid, c.h))) lo = mid;
      else hi = mid;
    }
    chroma = lo;
  }
  return { l, c: chroma, h: c.h, alpha: c.alpha };
}
function fitToSrgb(c) {
  const l = clamp(c.l, 0, 1);
  const dist = Math.max(...oklchToLinear(l, c.c, c.h).map((v) => { const s = linearToSrgb(v); return Math.max(0, -s, s - 1); }));
  return dist < 1 / 510 ? { l, c: c.c, h: c.h, alpha: c.alpha } : mapToSrgb(c);
}
function rgbOf(c) {
  const m = mapToSrgb(fitToSrgb(c));
  return oklchToLinear(m.l, m.c, m.h).map((v) => Math.round(linearToSrgb(clamp(v, 0, 1)) * 255));
}
/** A colour brought into sRGB: a seed (seed = true) keeps what a clip under half an 8-bit level leaves; any other colour is mapped (lightness and hue kept, chroma lowered). */
function normalize(colour, seed) { return seed ? fitToSrgb(colour) : mapToSrgb(colour); }`;

const TIDY = "function tidy(n) { return +n.toFixed(10); }";

/** The units by name: the source, the units it needs first, and the names the module exports. */
const UNITS: Readonly<Record<string, { needs?: string; source: string; exports: readonly string[] }>> = {
  "color.normalize": { source: GAMUT, exports: ["normalize"] },
  "color.parse": { needs: "color.normalize", source: PARSE_SOURCE_RUNTIME, exports: ["parseColour"] },
  "ladder.table": { source: LADDER_TABLE_SOURCE, exports: ["ladderLightness"] },
  "scale.modular": {
    source: `${TIDY}
/** A modular step in px: the base times ratio to the exponent, rounded to precision decimal places. */
function modular(base, ratio, exponent, precision) {
  const step = +Math.pow(10, -precision).toFixed(precision);
  return tidy(Math.round((base * tidy(Math.pow(ratio, exponent))) / step) * step);
}`,
    exports: ["modular"],
  },
  "scale.multiples": {
    source: `${TIDY}
/** A multiples step in px: the base times the factor, rounded to precision decimal places (4 when none is written). */
function multiples(base, factor, precision) {
  const step = +Math.pow(10, -(precision === undefined ? 4 : precision)).toFixed(precision === undefined ? 4 : precision);
  return tidy(Math.round((base * factor) / step) * step);
}`,
    exports: ["multiples"],
  },
};

/** The step of a ladder: the seed (as the build reads it, mapped by the kind's fit) with lightness `l` (0-1), the share `c` of its chroma and the hue moved by `h`: the colour function `adjust`, whose text is inside; the caller maps once at the chain's end. */
const ladderSource = (adjust: string): string => `function ladder(seed, l, c, h) {
${adjust.replace(/^/gm, "  ")}
  return adjust(normalize(seed, true), { l: l * 100, c, h });
}`;

/**
 * The units the names need, each once, a needed unit before the unit that needs it: the ones core owns (the colour map, the scales; `tidy` is shared by the two scales, so the second drops its copy), the ladder (made from the
 * text of `adjust`), and the functions whose text a subsystem owns (`sources`). A name that has no text is `missing`.
 */
export function derivationFunctions(names: readonly string[], sources: Readonly<Record<string, { readonly source?: string } | undefined>>): { functions: DerivationFunction[]; missing: string[] } {
  const out: DerivationFunction[] = [];
  const missing: string[] = [];
  const add = (name: string): void => {
    if (out.some((f) => f.name === name)) return;
    const u = UNITS[name];
    if (u !== undefined) {
      if (u.needs !== undefined) add(u.needs);
      const tidied = out.some((f) => f.source.includes(TIDY));
      out.push({ name, source: tidied ? u.source.replace(`${TIDY}\n`, "") : u.source, exports: u.exports });
      return;
    }
    // a ladder's steps are the `adjust` of the theme's functions
    const from = name === "ladder" ? "adjust" : name;
    const source = sources[from]?.source;
    if (source !== undefined) out.push({ name, source: from === name ? source : ladderSource(source), exports: [name] });
    else if (!missing.includes(from)) missing.push(from);
  };
  names.forEach(add);
  return { functions: out, missing };
}
