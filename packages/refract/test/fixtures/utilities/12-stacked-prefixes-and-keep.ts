// Step 12 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768, lg: 1024 },
  colors: { ink: "#0e1117", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },

  utilities: {
    spacing: true,
    colors: { states: ["hover"], at: ["md"] },

    keep: ["md:hover:bg-brand-600", "p-lg"],
  },
} satisfies RawThemeInput;
