// The colour kind's maths (M1.T3.S4): conversions, 0.1's gamut map, the input parser and normalize. Core's, and format-neutral: the spelling is `spell.ts`, reached through `core.spell`.
export { linearToOklab, linearToSrgb, oklabDistance, oklabToLinear, oklchToLinear, oklchToSrgb, srgbToLinear, srgbToOklch } from "./convert.js";
export type { ColourValue, Linear } from "./convert.js";
export { CLIP_TOLERANCE, clipDistance, clipRgb255, fitToSrgb, GAMUT_EPSILON, GAMUT_ITERATIONS, inGamut, mappedChroma, mapToSrgb, toRgb255 } from "./gamut.js";
export { COLOUR_MAPPED_CODE, normalizeColour, normalizeColourValue, normalizeText } from "./normalize.js";
export type { NormalizeOptions, Normalized } from "./normalize.js";
export { parseColour } from "./parse.js";
export type { ColourParse } from "./parse.js";
export { oklchPaste, oklchText } from "./text.js";
export { formatHex, formatOklch, formatRgb } from "./spell.js";
