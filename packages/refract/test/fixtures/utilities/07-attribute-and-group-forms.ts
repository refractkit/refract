// Step 7 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },

  states: {
    loading: [{ data: "loading" }],
  },

  utilities: {
    colors: {
      states: [
        "loading",
        "aria-busy",
        "data-state=open",
        "group-hover",
        "group-expanded",
      ],
    },
  },
} satisfies RawThemeInput;
