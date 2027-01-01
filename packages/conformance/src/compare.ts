// What the checks share: the neutral value shapes a reader returns, the adapter type, and the comparison rules (colour tolerance, numbers, easing, shadows). Internal: the token form (index.ts) and the layers form (layers.ts) both import it,
// and nothing here imports either.
import Color from "colorjs.io";
import { defineAdapter } from "@refractkit/core/adapter";
import type { ConditionDescriptor, Core, EntryValue, ThemeModel } from "@refractkit/core/adapter";

/** A mode combination: only the modes named; every other mode is at its default. `{}` is the defaults. */
export type Combo = Readonly<Record<string, string | boolean>>;
/**
 * A value as read back from the adapter's files, in a neutral shape. Units: a length is in the unit of its slot as core holds it (`rem` stays `rem`), a time is in ms, a shadow's fields are px.
 * `opaque` says "a value is there, I can't read its shape": the token is checked for presence only (and counted in `presenceOnly`).
 */
export type ReadValue =
  | { type: "color"; text: string; /** the text is rounded (a few decimals): compared like hex, 1 per 8-bit channel */ lossy?: boolean }
  | { type: "length"; value: number; unit: string }
  | { type: "time"; value: number }
  | { type: "number"; value: number }
  | { type: "text"; text: string }
  | { type: "easing"; bezier: readonly [number, number, number, number] }
  | { type: "easing"; text: string }
  | { type: "fontFamily"; names: readonly string[] }
  | { type: "shadow"; layers: readonly { inset: boolean; offsetX: number; offsetY: number; blur: number; spread: number; color: string; lossy?: boolean }[] }
  | { type: "opaque" };
/** What a reader knows about the run. */
export interface ReadEnv {
  /** The build's prefix and root font size, as the model has them. */
  prefix: string;
  rootSize: number;
  /** The CSS variable the build names a token by (`core.variableName` with the build's namespaces and prefix): a CSS reader finds a token's declaration by it. */
  variableName: (path: string) => string;
  /** Every token's path and kind. */
  kinds: Readonly<Record<string, string>>;
  /** The mode registry: each mode's values and its default (booleans for an on/off mode). A reader may read the defaults from its own files instead. */
  modes: Readonly<Record<string, { values: readonly (string | boolean)[]; default: string | boolean }>>;
  /**
   * The islands the page sits inside when the reader is asked about a page inside an island (`islands: true`), outermost first (a nested island lists the one it extends, then itself): the files hold `scopes/<name>.*` beside the
   * theme's, read after them, each island's scope element nested in the last, and the modes of the combination are set on an element inside the innermost (the case the copies of the mode blocks exist for). A reader that ignores it answers for the theme.
   */
  scope?: readonly string[];
  /** A value of the brand mode set on an element above the scope chain (a page brand outside the island): the island must not take its values. */
  brandAncestor?: string;
  /**
   * The width the reader is asked about, when the suite checks a token's responsive values. The suite asks exactly the conditions `core.values()` gave you for the token (`{ kind: "at", min?, max?, unit: "px" }`, `max` exclusive), so
   * matching `min` and `max` against what you printed is enough. Answer with the entry of your files for this range. The suite also asks a token at the other breakpoint ranges of the fixture: there it takes the base value or
   * the value of an entry that covers the range, so a reader that matches exactly (and so answers the base) passes. Absent: no width, the token's base. A reader that ignores it answers the base, and the suite fails the token
   * naming the width. Tokens take breakpoints only today (a container query lives on a part).
   */
  when?: ConditionDescriptor;
}
/** The environment a reader gets for a model: one builder for the token form and the resolve form. */
export function envOf(core: Core, model: ThemeModel, kinds: ReadEnv["kinds"], prefix: string, rootSize: number): ReadEnv {
  const modes: Record<string, { values: readonly (string | boolean)[]; default: string | boolean }> = {};
  for (const [m, info] of Object.entries(model.context.modes)) modes[m] = info.kind === "values" ? { values: info.values, default: info.default } : { values: [false, true], default: false };
  return { prefix, rootSize, variableName: (p) => core.variableName(p, { prefix }), kinds, modes };
}
export interface TokenReader {
  /** The token paths the files hold (a path with no token in the model fails: a ghost). */
  names(): Iterable<string>;
  /** The name the adapter printed for the token, as printed (its spelling); undefined when the token is not in the files. */
  name(path: string): string | undefined;
  /** The token's value under the combination; undefined when the files print no value for it. Return undefined rather than throw. */
  value(path: string, combo: Combo): ReadValue | undefined;
  /** The path an alias token points at, when the files say so; checked against the model's alias when given. */
  alias?(path: string): string | undefined;
  /** A reader that drops what it cannot read (a media query it has no form for) lists it here; the suite reports each as `query form not read: …` and does not blame the adapter for the value. */
  problems?(): readonly string[];
}
export type Read = (files: Readonly<Record<string, string | Uint8Array>>, env: ReadEnv) => TokenReader;
/** The adapter under test: the object `defineAdapter` returned. */
export type AdapterUnderTest = ReturnType<typeof defineAdapter>;

// ---- comparing

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const parseColour = (text: string): Color | undefined => { try { return new Color(text); } catch { return undefined; } };
const channels = (c: Color): number[] => c.to("srgb").toGamut({ space: "srgb", method: "clip" }).coords.map((x) => Math.round((x ?? 0) * 255));
/**
 * The colour rule: hex output is within 1 per 8-bit channel (and, with 8 digits, 1/255 of alpha); any other form is within 0.05 dE on the colour module's x100 OKLab scale, alpha within 1e-4.
 */
export function colourDiffers(want: Color, gotText: string, lossy = false): string | undefined {
  const got = parseColour(gotText);
  if (!got) return `cannot read the colour ${JSON.stringify(gotText)}`;
  const dA = Math.abs((want.alpha ?? 1) - (got.alpha ?? 1));
  if (lossy || HEX.test(gotText.trim())) {
    const a = channels(want), b = channels(got);
    const ok = a.every((c, i) => Math.abs(c - b[i]!) <= 1) && dA <= 1 / 255 + 1e-9;
    return ok ? undefined : `hex differs by more than 1 per channel: ${a.join(",")} vs ${b.join(",")}, alpha ${want.alpha} vs ${got.alpha}`;
  }
  const dE = want.deltaE(got, "OK") * 100;
  return dE <= 0.05 && dA <= 1e-4 ? undefined : `dE ${dE.toFixed(3)} (limit 0.05), alpha ${want.alpha} vs ${got.alpha}`;
}
const wantColour = (core: Core, v: EntryValue): Color | undefined => {
  if (v.kind !== "color") return undefined;
  const c = (v as { value: { l: number; c: number; h: number; alpha: number } }).value;
  try { return new Color("oklch", [c.l, c.c, c.h], c.alpha); } catch { return parseColour(core.spell(v as never, "hex")); }
};
const num = (x: unknown): number | undefined => (typeof x === "number" ? x : typeof x === "object" && x !== null && typeof (x as { value?: unknown }).value === "number" ? (x as { value: number }).value : undefined);
/** Numbers compare to 1e-4, absolute, after the unit (README). */
const NUM = 1e-4;
const close = (a: number, b: number): boolean => Math.abs(a - b) <= NUM;

const KEYWORDS: Record<string, readonly [number, number, number, number]> = { ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };
/** An easing in its comparable form: four numbers when it is a cubic-bezier or one of its keywords, else its text. */
const easing = (v: string | readonly number[]): readonly number[] | string => {
  if (typeof v !== "string") return v;
  const t = v.trim().toLowerCase();
  if (KEYWORDS[t]) return KEYWORDS[t]!;
  const m = t.match(/^cubic-bezier\(([^)]*)\)$/);
  if (m) { const n = m[1]!.split(",").map((x) => Number(x.trim())); if (n.length === 4 && n.every((x) => Number.isFinite(x))) return n; }
  return t.replace(/\s+/g, " ");
};
/** A font family list: the names, split at top-level commas, quotes stripped. */
const family = (s: string): string[] => s.split(",").map((x) => x.trim().replace(/^['"]|['"]$/g, "")).filter((x) => x !== "");

/** Where a value differs from the one core holds; undefined `why` when they agree. `comparable` is false for a kind this suite only checks for presence. */
interface Grown { max: number; from: number; to: number; follow?: string }
/** A printed `clamp(<low>, <a> + <b>vw, <high>)` against the model's two ends: its bounds, what it follows, and the line's length at both ends of the range. Another spelling of a `clamp()` is there, and not read. */
function lineDiffers(w: { value: number; unit: string; fluid: Grown }, text: string): { comparable: boolean; why?: string } {
  const m = /^clamp\((-?[\d.]+)(px|rem|em), (-?[\d.]+)\2 ([+-]) ([\d.]+)(vw|cqi), (-?[\d.]+)\2\)$/.exec(text.trim());
  if (m === null) return { comparable: false };
  const { max, from, to, follow } = w.fluid;
  const k = m[2] === "px" ? 1 : 16;
  const at = (px: number): number => (Number(m[3]) * k + (Number(`${m[4]}1`) * Number(m[5]) * px) / 100) / k;
  const near = (a: number, b: number): boolean => Math.abs(a - b) * k < 0.02;
  const same = m[2] === w.unit && (m[6] === "cqi") === (follow === "container") && near(Number(m[1]), Math.min(w.value, max)) && near(Number(m[7]), Math.max(w.value, max)) && near(at(from), w.value) && near(at(to), max);
  return same ? { comparable: true } : { comparable: true, why: `${w.value}${w.unit} at ${from}px to ${max}${w.unit} at ${to}px vs ${text}` };
}
export function differs(core: Core, want: EntryValue, kind: string, got: ReadValue): { comparable: boolean; why?: string } {
  const ne = (why: string) => ({ comparable: true, why });
  const ok = { comparable: true };
  if (got.type === "opaque") return { comparable: false };
  if (kind === "easing" && want.kind === "easing") {
    const w = easing((want as { value: string }).value);
    const g = got.type === "easing" ? ("bezier" in got ? easing(got.bezier) : easing(got.text)) : got.type === "text" ? easing(got.text) : undefined;
    if (g === undefined) return ne(`wanted an easing, the files hold ${got.type}`);
    const same = typeof w === "string" || typeof g === "string" ? w === g : w.length === g.length && w.every((x, i) => close(x, g[i]!));
    return same ? ok : ne(`easing ${JSON.stringify(w)} vs ${JSON.stringify(g)}`);
  }
  if (kind === "fontFamily") {
    const w = family(String((want as { value: unknown }).value));
    const g = got.type === "fontFamily" ? [...got.names] : got.type === "text" ? family(got.text) : undefined;
    if (g === undefined) return ne(`wanted a font family, the files hold ${got.type}`);
    return w.length === g.length && w.every((x, i) => x === g[i]) ? ok : ne(`family ${JSON.stringify(w)} vs ${JSON.stringify(g)}`);
  }
  switch (want.kind) {
    case "color": {
      if (got.type !== "color") return ne(`wanted a colour, the files hold ${got.type}`);
      const w = wantColour(core, want);
      if (!w) return ne("core's colour can't be read");
      const why = colourDiffers(w, got.text, got.lossy);
      return why === undefined ? ok : ne(`colour differs (${why})`);
    }
    case "length": {
      const w = want as { value: number; unit: string; fluid?: Grown };
      // a size that grows with the width: the line between its two ends where the output knows the width (`clamp()`), else the small end
      if (w.fluid !== undefined && got.type === "text" && got.text.startsWith("clamp(")) return lineDiffers(w as { value: number; unit: string; fluid: Grown }, got.text);
      if (got.type === "number" && w.value === 0 && got.value === 0) return ok;
      if (got.type !== "length") return ne(`wanted a length, the files hold ${got.type}`);
      return close(got.value, w.value) && got.unit === w.unit ? ok : ne(`${w.value}${w.unit} vs ${got.value}${got.unit}`);
    }
    case "time": {
      const w = (want as { value: number }).value;
      return got.type === "time" && close(got.value, w) ? ok : ne(`${w}ms vs ${JSON.stringify(got)}`);
    }
    case "number": {
      const w = (want as { value: number }).value;
      return got.type === "number" && close(got.value, w) ? ok : ne(`${w} vs ${JSON.stringify(got)}`);
    }
    case "string": {
      const flat = (s: string): string => s.replace(/\s+/g, " ").trim();
      const w = flat(String((want as { value: unknown }).value));
      return got.type === "text" && flat(got.text) === w ? ok : ne(`${JSON.stringify(w)} vs ${JSON.stringify(got)}`);
    }
    default:
      break;
  }
  if (kind === "shadow" && want.kind === "shadow") {
    if (got.type !== "shadow") return ne(`wanted a shadow, the files hold ${got.type}`);
    const layers = want.value as readonly Record<string, EntryValue>[];
    if (layers.length !== got.layers.length) return ne(`${layers.length} layers vs ${got.layers.length}`);
    for (const [i, l] of layers.entries()) {
      const g = got.layers[i]!;
      const flag = l["inset"] as unknown;
      const inset = flag === true || (typeof flag === "object" && flag !== null && (flag as { value?: unknown }).value === true);
      if (inset !== g.inset) return ne(`layer ${i} inset ${inset} vs ${g.inset}`);
      for (const f of ["offsetX", "offsetY", "blur", "spread"] as const) {
        const w = l[f] === undefined ? 0 : num(l[f]);
        if (w === undefined || !close(w, g[f])) return ne(`layer ${i} ${f} ${w} vs ${g[f]}`);
      }
      const wc = l["color"] === undefined ? undefined : wantColour(core, l["color"]);
      if (!wc) return ne(`layer ${i} colour: core's colour can't be read`);
      const why = colourDiffers(wc, g.color, g.lossy);
      if (why !== undefined) return ne(`layer ${i} colour differs (${why})`);
    }
    return ok;
  }
  return { comparable: false };
}

// ---- widths

/** A width range in px, `max` exclusive; an absent bound is open. */
export interface Span { min?: number; max?: number }
/** Whether a range holds at every width of `asked` (no `asked`: every width, so only an unbounded range does). */
export const covers = (range: Span, asked: Span | undefined): boolean => (range.min ?? 0) <= (asked?.min ?? 0) && (asked?.max ?? Infinity) <= (range.max ?? Infinity);
/** A condition as a reader of a failure line reads it: `at md <= width (768px)`, with the breakpoint names the build knows. */
export function conditionText(c: ConditionDescriptor, names: Readonly<Record<number, string>> = {}): string {
  const b = (n: number): string => (names[n] !== undefined ? `${names[n]} (${n}px)` : `${n}px`);
  const range = c.min !== undefined && c.max !== undefined ? `${b(c.min)} <= width < ${b(c.max)}` : c.min !== undefined ? `width >= ${b(c.min)}` : c.max !== undefined ? `width < ${b(c.max)}` : "any width";
  return c.kind === "container" ? `in the container ${c.name} at ${range}` : `at ${range}`;
}
