// The utilities golden: one family per kind (colour, spacing, type, border, layout, effect) and, across them, one class of each prefix kind. Each family is narrowed, so the printed sheet stays readable.
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768, lg: 1024 },
  containers: { card: { sizes: { md: 440 } } },
  modes: { size: ["sm", "md"] },
  colors: { ink: ["#0e1117", "#f3f4f6"], surface: "#ffffff" },
  layout: { spacing: { md: 16, lg: 24 } },
  typography: { fontSize: { lg: 20 } },
  borders: { radius: { md: 8 } },
  effects: { opacity: { faint: 0.4 } },

  utilities: {
    // states of two bands, data, aria, group, mode: theme is bound to the visitor's scheme (a media copy), size is not
    colors: {
      include: { properties: ["backgroundColor"], tokens: ["colors.ink"] },
      states: ["hover", "disabled", "data-state=open", "aria-busy", "group-hover"],
      modes: ["dark", "size=md"],
    },
    // breakpoints, a container, a direction; marginTop brings the negative classes
    spacing: { include: { properties: ["padding", "paddingInline", "marginTop"] }, at: ["md", "lg"], containers: ["card/md"], env: ["rtl"] },
    typography: { include: { properties: ["fontSize"], tokens: ["typography.fontSize.lg"] }, env: ["print"] },
    radii: { include: { properties: ["borderRadius"] } },
    layout: { include: { properties: ["display"] } },
    opacity: { env: ["reduced-motion"] },
  },
} satisfies RawThemeInput;
