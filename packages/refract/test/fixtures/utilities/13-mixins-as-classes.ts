// Step 13 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    ink: "#0e1117",
    surface: "#ffffff",
    brand: { ladder: "#6d28d9" },
    mixins: {
      control: { css: { color: ref("colors.ink"), background: ref("colors.surface"), borderColor: ref("colors.brand.600") } },
    },
  },
  borders: {
    width: { base: 1, thick: 2 },
    mixins: {
      "focus-ring": { css: { outlineStyle: "solid", outlineWidth: ref("borders.width.thick"), outlineColor: ref("colors.brand.600") } },
    },
  },

  utilities: {
    mixins: ["colors.mixins.control", "borders.mixins.focus-ring"],
  },
} satisfies RawThemeInput;
