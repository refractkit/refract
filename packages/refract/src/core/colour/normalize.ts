// The colour kind's normalize (ADR 0008 decision 3): a colour is brought into sRGB (lightness and hue kept, chroma lowered by 0.1's bisection; a clip under half an 8-bit
// level counts as inside) before anything derives from it. A seed that had to be mapped gets a warning naming the chroma it was lowered to and a value to paste (ADR 0011
// decision 10).
import type { KindProblem, NormalizeContext, NormalizeResult } from "../subsystem.js";
import type { ColourValue } from "./convert.js";
import { fitToSrgb } from "./gamut.js";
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

/**
 * The colour kind's `normalize`: a colour string (or the model's colour literal) is checked for the map; a seed outside sRGB reports `value.colour-mapped`. The value passes through
 * as written: the build keeps the authored text beside the resolved colour (ADR 0008 decision 3), and printers fit it again (`fitToSrgb`) so no output reads an unmapped colour.
 */
export function normalizeColourValue(value: unknown, context: NormalizeContext): NormalizeResult {
  const text = typeof value === "string" ? value : typeof value === "object" && value !== null && (value as { kind?: unknown }).kind === "color" && typeof (value as { value?: unknown }).value === "string" ? (value as { value: string }).value : undefined;
  if (text === undefined) return { value };
  const r = normalizeText(text, { seed: context.seed });
  return r.kind === "colour" && r.result.warning ? { value, messages: [r.result.warning] } : { value };
}
