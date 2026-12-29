// Step 8 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768, lg: 1024 },
  colors: { ink: "#0e1117", surface: "#ffffff" },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },

  utilities: {
    spacing: { at: ["md", "lg"] },
    colors: { at: true },
  },
} satisfies RawThemeInput;
