// The DTCG shapes 0.1's profile reader works with (a port of `library/packages/refract/src/dtcg/types.ts`, the parts the reader reads: DTCG 2025.10 and the 2024 draft's string values).

/** The colour spaces the DTCG 2025.10 Color module defines. */
export type DTCGColorSpace = "srgb" | "srgb-linear" | "hsl" | "hwb" | "lab" | "lch" | "oklab" | "oklch" | "display-p3" | "a98-rgb" | "prophoto-rgb" | "rec2020" | "xyz-d65" | "xyz-d50";

/** A DTCG 2025.10 colour: three components in `colorSpace` (`"none"` = a missing component). */
export type DTCGColorObject = {
  colorSpace: DTCGColorSpace;
  components: [number | "none", number | "none", number | "none"];
  alpha?: number;
  /** Optional 6-digit hex fallback for tools that can't read the colour space. */
  hex?: string;
};

export type DTCGTokenType = "color" | "dimension" | "fontFamily" | "fontWeight" | "duration" | "cubicBezier" | "number" | "typography" | "shadow" | "border" | "transition" | "strokeStyle" | "gradient";

/** A DTCG document: groups and tokens, read as plain JSON. */
export type DTCGDocument = Record<string, unknown>;
