// Step 6 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 } },
  effects: { opacity: { strong: 0.8, faint: 0.4 } },

  components: {
    button: {
      element: "button",
      css: { padding: ref("layout.spacing.md"), background: ref("colors.brand.600") },
      when: [{ if: { env: "reduced-motion" }, css: { opacity: ref("effects.opacity.strong") } }],
    },
  },

  utilities: {
    opacity: { env: ["reduced-motion"] },
    colors: { env: ["forced-colors", "print"] },
    spacing: { env: ["rtl"] },
  },
} satisfies RawThemeInput;
