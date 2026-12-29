// Step 11 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", muted: "#6b7280", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },
  typography: { fontSize: { sm: 14, md: 16, lg: 20 }, lineHeight: { tight: 1.2, normal: 1.5 } },
  borders: { radius: { sm: 4, md: 8, lg: 16 } },

  utilities: {
    colors: {
      include: { properties: ["bg", "text"], tokens: ["ink", "brand"] },
      states: ["hover"],
    },
    spacing: {
      include: { properties: ["p", "px"] },
      exclude: ["xs"],
    },
    typography: { include: { tokens: { fontSize: ["sm", "md"], lineHeight: ["tight"] } } },
    radii: { include: ["sm", "md"] },
  },
} satisfies RawThemeInput;
