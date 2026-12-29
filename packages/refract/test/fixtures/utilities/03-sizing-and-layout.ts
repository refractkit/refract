// Step 3 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    spacing: { xs: 4, sm: 8, md: 16, lg: 24 },
    sizes: { page: 1152, prose: 720 },
  },
  effects: { zIndex: { raised: 10, modal: 100 } },

  utilities: {
    sizing: true,
    layout: true,
  },
} satisfies RawThemeInput;
