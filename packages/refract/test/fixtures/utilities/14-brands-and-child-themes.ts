// Step 14 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  breakpoints: { md: 768, lg: 1024 },
  colors: { ink: "#0e1117", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },
  typography: { fontSize: { sm: 14, md: 16, lg: 20 } },
  borders: { radius: { sm: 4, md: 8, lg: 16 } },

  utilities: {
    spacing: true,
    colors: { states: ["hover", "focusVisible"] },
    radii: true,
  },

  brands: {
    ocean: { colors: { brand: { ladder: "#0369a1" } } },
  },
} satisfies RawThemeInput;
export default parent;

export const child = {
  extends: parent,
  utilities: {
    spacing: { at: ["md"] },
    typography: true,
    radii: null,
    colors: { states: ["hover"] },
  },
} satisfies RawThemePartialInput;

const quick = {
  colors: { ink: "#0e1117", surface: "#ffffff" },
  layout: { spacing: { md: 16, lg: 24 } },
  borders: { radius: { md: 8 } },
  utilities: true,
} satisfies RawThemeInput;

export const overTrue = {
  extends: quick,
  utilities: { radii: true, colors: { states: ["hover", "focusVisible", "active"] }, keep: ["p-lg"] },
} satisfies RawThemePartialInput;
