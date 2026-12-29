// Step 15 of the utilities examples, without its comments (`utility-rules.test.ts` reads the examples themselves when they are there).
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput, RawThemePartialInput } from "@refractkit/core";

const parent = {
  breakpoints: { md: 768, lg: 1024 },
  containers: { card: { sizes: { sm: 280, md: 440 } } },
  modes: { size: ["sm", "md", "lg"] },
  states: { loading: [{ data: "loading" }] },

  colors: {
    ink: ["#0e1117", "#f3f4f6"],
    muted: "#6b7280",
    surface: ["#ffffff", "#0b1020"],
    white: "#ffffff",
    brand: { ladder: "#6d28d9" },
    mixins: {
      control: { css: { color: ref("colors.ink"), background: ref("colors.surface"), borderColor: ref("colors.brand.600") } },
    },
  },
  layout: { spacing: { xs: 4, sm: 8, md: 16, lg: 24 }, sizes: { page: 1152, prose: 720 } },
  typography: { fontSize: { sm: 14, md: 16, lg: 20 }, fontFamily: { base: "system-ui, sans-serif", mono: "ui-monospace, monospace" }, lineHeight: { tight: 1.2, normal: 1.5 } },
  borders: {
    width: { base: 1, thick: 2 },
    radius: { sm: 4, md: 8, lg: 16 },
    mixins: {
      "focus-ring": { css: { outlineStyle: "solid", outlineWidth: ref("borders.width.thick"), outlineColor: ref("colors.brand.600") } },
    },
  },
  effects: {
    shadow: { sm: { offsetY: 1, blur: 2, color: alpha("colors.ink", 0.1) }, md: { offsetY: 4, blur: 12, color: alpha("colors.ink", 0.15) } },
    opacity: { strong: 0.8, faint: 0.4 },
    zIndex: { raised: 10, modal: 100 },
  },
  animation: { duration: { base: 200, scale: { fast: 0.6, slow: 1.6 } } },

  components: {
    button: {
      element: "button",
      css: { padding: ref("layout.spacing.md"), background: ref("colors.brand.600"), color: ref("colors.white") },
      states: {
        hover: { css: { background: ref("colors.brand.700") } },
        disabled: { css: { background: ref("colors.muted") } },
      },
      when: [{ if: { env: "reduced-motion" }, css: { opacity: ref("effects.opacity.strong") } }],
    },
  },

  utilities: {
    spacing: { include: { properties: ["p", "px", "m", "gap"], tokens: ["sm", "md", "lg"] }, at: true, containers: ["card/md"], modes: ["size=sm"], env: ["rtl"] },
    colors: {
      states: ["hover", "focusVisible", "pressed", "loading", "aria-busy", "data-state=open", "group-hover"],
      env: ["forced-colors", "print"],
      at: ["md"],
      modes: ["dark"],
      exclude: ["white"],
    },
    radii: true,
    sizing: true,
    layout: true,
    typography: true,
    borders: true,
    interaction: true,
    shadows: { states: ["hover"] },
    opacity: { env: ["reduced-motion"] },
    motion: true,
    mixins: ["colors.mixins.control", "borders.mixins.focus-ring"],
  },

  brands: {
    ocean: { colors: { brand: { ladder: "#0369a1" } } },
    ember: { colors: { brand: { ladder: "#c2410c" } } },
  },
} satisfies RawThemeInput;
export default parent;

export const child = {
  extends: parent,
  utilities: { colors: { at: ["lg"] } },
} satisfies RawThemePartialInput;
