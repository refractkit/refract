// Step 10 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768, lg: 1024 },
  colors: { ink: ["#0e1117", "#f3f4f6"], surface: ["#ffffff", "#0b1020"] },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },
  modes: { size: ["sm", "md", "lg"] },

  utilities: {
    colors: { modes: ["dark"] },
    spacing: { modes: ["size=sm", "size=md"] },
  },
} satisfies RawThemeInput;
