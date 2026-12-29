// Step 2 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import type { RawThemeInput } from "@refractkit/core";

export default {
  borders: { radius: { sm: 4, md: 8, lg: 16 } },

  utilities: {
    radii: true,
  },
} satisfies RawThemeInput;
