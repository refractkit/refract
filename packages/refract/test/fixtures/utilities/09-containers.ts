// Step 9 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput } from "@refractkit/core";

export default {
  containers: { card: { sizes: { sm: 280, md: 440 } } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },

  utilities: {
    spacing: { containers: ["card/md"] },
  },
} satisfies RawThemeInput;
