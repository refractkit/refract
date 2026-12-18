// The colour kind's normalize (ADR 0008 decision 3): a colour is brought into sRGB (lightness and hue kept, chroma lowered by 0.1's bisection; a clip under half an 8-bit
// level counts as inside) before anything derives from it. A seed that had to be mapped gets a warning naming the chroma it was lowered to and a value to paste (ADR 0011
// decision 10).
import type { KindProblem, NormalizeContext, NormalizeResult } from "../subsystem.js";
import type { ColourValue } from "./convert.js";
import { fitToSrgb, mapToSrgb } from "./gamut.js";
import { parseColour } from "./parse.js";
import { oklchPaste, oklchText, round } from "./text.js";

/** The code of the warning for a seed outside sRGB (registered in `messages/codes.ts`). */
export const COLOUR_MAPPED_CODE = "value.colour-mapped";

export interface NormalizeOptions {
  /** The colour is a seed (an authored literal): a mapped seed returns the warning. */
  readonly seed?: boolean;
  /** The text the author wrote, echoed in the warning (else the colour is spelled as `oklch()`). */
  readonly text?: string;
}
export interface Normalized {
  readonly colour: ColourValue;
  /** The map lowered the chroma: the build counts these ("124 colours mapped into sRGB"). */
  readonly mapped: boolean;
  /** A seed was mapped: the message's code, problem and fix. */
  readonly warning?: KindProblem & { readonly code: typeof COLOUR_MAPPED_CODE };
}

/** Brings a colour into sRGB; for a seed that was mapped, also the warning. */
export function normalizeColour(colour: ColourValue, options: NormalizeOptions = {}): Normalized {
  const out = fitToSrgb(colour);
  const mapped = out.c !== colour.c;
  if (!mapped || !options.seed) return { colour: out, mapped };
  return {
    colour: out,
    mapped,
    warning: {
      code: COLOUR_MAPPED_CODE,
      problem: `the seed ${options.text ?? oklchText(colour)} is outside sRGB; the build lowers its chroma from ${round(colour.c, 4)} to ${round(out.c, 4)} (lightness and hue kept)`,
      fix: `write ${oklchPaste(colour)} to keep the seed inside sRGB, or accept the lowered chroma`,
    },
  };
}

/** Parses a string and normalizes it: the colour, or the problem a `check` reports. `currentColor` has no value to map and comes back as a keyword. */
export function normalizeText(text: string, options: NormalizeOptions = {}): { readonly kind: "colour"; readonly result: Normalized } | { readonly kind: "keyword"; readonly keyword: "currentColor" } | { readonly kind: "problem"; readonly problem: KindProblem } {
  const p = parseColour(text);
  return p.kind === "colour" ? { kind: "colour", result: normalizeColour(p.colour, { text, ...options }) } : p;
}

export const isColourValue = (v: unknown): v is ColourValue => typeof v === "object" && v !== null && ["l", "c", "h", "alpha"].every((k) => typeof (v as Record<string, unknown>)[k] === "number");

/** The colour kind's `parse`: a colour text as the model's colour value (`currentColor` has none to read). */
export function parseColourValue(text: string): { readonly value: unknown } | { readonly problem: KindProblem } {
  const p = parseColour(text);
  if (p.kind === "colour") return { value: p.colour };
  if (p.kind === "problem") return { problem: p.problem };
  return { problem: { problem: `${p.keyword} has no colour value to read`, fix: "write a colour literal (hex, rgb(), hsl(), oklch(), a name)" } };
}

/**
 * The colour kind's `normalize`. A colour string (or the model's colour literal) that is a seed is checked for the map: one outside sRGB reports `value.colour-mapped`, and the value
 * passes through as written (the build keeps the authored text beside the resolved colour, ADR 0008 decision 3; printers fit it again with `fitToSrgb`). A resolved colour (the
 * kind's own form, `ColourValue`, or a string read with `seed: false`) is returned mapped into sRGB, the one map every result goes through (a function's result, once, at the end of its chain).
 */
export function normalizeColourValue(value: unknown, context: NormalizeContext): NormalizeResult {
  if (isColourValue(value)) {
    const n = normalizeColour(value, { seed: context.seed });
    // a derived colour (a function's result, a ladder step, a harmony member) is mapped strictly: the half-8-bit-level tolerance is for literals, which a printer's four decimals can nudge (Q671)
    if (context.seed) return n.warning ? { value, messages: [n.warning] } : { value };
    const m = mapToSrgb(value);
    return m.c !== value.c ? { value: m, mapped: true } : { value: m };
  }
  const text = typeof value === "string" ? value : typeof value === "object" && value !== null && (value as { kind?: unknown }).kind === "color" && typeof (value as { value?: unknown }).value === "string" ? (value as { value: string }).value : undefined;
  if (text === undefined) return { value };
  const r = normalizeText(text, { seed: context.seed });
  if (!context.seed) return r.kind === "colour" ? { value: r.result.colour, ...(r.result.mapped && { mapped: true as const }) } : { value };
  return r.kind === "colour" && r.result.warning ? { value, messages: [r.result.warning] } : { value };
}
