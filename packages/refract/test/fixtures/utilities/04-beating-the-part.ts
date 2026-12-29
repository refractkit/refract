// Step 4 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", muted: "#9ca3af", white: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },

  components: {
    button: {
      element: "button",
      css: { padding: ref("layout.spacing.md"), background: ref("colors.brand.600"), color: ref("colors.white") },
      states: {
        hover: { css: { background: ref("colors.brand.700") } },
        disabled: { css: { background: ref("colors.muted") } },
      },
    },
  },

  utilities: true,
} satisfies RawThemeInput;
