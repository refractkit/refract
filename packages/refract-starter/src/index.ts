// The starter theme (ADR 0006 decision 4; M1.T8.D1, Q1050-Q1055): library-neutral foundations and their utility classes, no components.
// A theme uses it with `extends: starter` and moves the look by its seeds: `colors.brand` re-derives the accent, the neutral tint and every role.
import { adjust, alpha, contrast, ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export const starter = {
  format: 2,

  colors: {
    // the seed: Q1050 chose oklch(56% 0.19 255), which is outside sRGB (the build lowers it to 0.1844 with a warning), so the in-gamut 0.184 is written
    brand: { ladder: "oklch(56% 0.184 255)" },
    // the brand's hue, faint (lightness 55, chroma 0.19 x 0.063 = 0.012): a change of brand re-tints it. Chroma below 0.05 gets the darker neutral end.
    neutral: { base: adjust("colors.brand", { l: 55, c: 0.063 }), ladder: true },
    white: "#ffffff",
    black: "#000000",
    // the danger palette: its own red ladder (in sRGB)
    red: { ladder: "oklch(57% 0.18 27)" },
    // the shadow ink as a pair: the darkest neutral step at a low alpha in light, black at a higher one in dark (a shadow on a dark surface needs more)
    shadow: {
      soft: [alpha("colors.neutral.950", 0.1), alpha("colors.black", 0.45)],
      medium: [alpha("colors.neutral.950", 0.18), alpha("colors.black", 0.6)],
    },

    // the scrim behind a dialog: neutral ink at half in light, black at 70% in dark
    scrim: [alpha("colors.neutral.950", 0.5), alpha("colors.black", 0.7)],

    // roles, each [light, dark] over the two palettes
    text: [ref("colors.neutral.900"), ref("colors.neutral.50")],
    muted: [ref("colors.neutral.600"), ref("colors.neutral.400")],
    surface: [ref("colors.white"), ref("colors.neutral.950")],
    // light raised is white like the surface: elevation comes from the shadow and the border; dark raised is a step up
    raised: [ref("colors.white"), ref("colors.neutral.900")],
    // `border` is for dividers; `border.strong` is for the edge of a control (3:1 on the surface)
    border: { palette: "neutral", base: [200, 800], strong: [500, 600] },
    accent: {
      palette: "brand",
      base: [ref("colors.brand.600"), ref("colors.brand.400")],
      hover: [700, 300],
      pressed: [800, 200],
      subtle: [100, 900],
      "subtle-hover": [200, 800],
      "subtle-pressed": [300, 700],
      text: [800, 200],
      // judged on the base, hover and pressed together, so the pick holds on every state (Q1056)
      on: contrast(["colors.accent", "colors.accent.hover", "colors.accent.pressed"], [ref("colors.white"), ref("colors.neutral.950")]),
    },
    danger: {
      palette: "red",
      base: [ref("colors.red.600"), ref("colors.red.400")],
      hover: [700, 300],
      pressed: [800, 200],
      subtle: [100, 900],
      "subtle-hover": [200, 800],
      "subtle-pressed": [300, 700],
      text: [800, 200],
      // judged on the base, hover and pressed together, so the pick holds on every state (Q1056)
      on: contrast(["colors.danger", "colors.danger.hover", "colors.danger.pressed"], [ref("colors.white"), ref("colors.neutral.950")]),
    },
  },

  // `theme` is implied by the pairs (bound to the OS, with `scheme`); `density` is declared here, and the spacing scale's table sets its `compact` value
  modes: { density: ["comfortable", "compact"] },

  typography: {
    fontFamily: { base: "system-ui, sans-serif" },
    fontSize: { base: 16, scale: { curve: "modular", ratio: 1.2 } },
    fontWeight: { base: 400, medium: 500, semibold: 600 },
    lineHeight: { base: 1.5, snug: 1.25 },
  },

  layout: {
    spacing: {
      base: 4,
      scale: { xs: 1, sm: 2, md: 3, lg: 4, xl: 6, "2xl": 8, "3xl": 12, "4xl": 16 },
      modes: { density: { compact: { base: 3 } } },
    },
  },

  borders: {
    width: { base: 1, focus: 2 },
    style: "solid",
    offset: { base: 2 },
    radius: { sm: 4, md: 8, lg: 12, full: 9999 },
    mixins: {
      hairline: {
        css: { borderColor: ref("colors.border"), borderWidth: ref("borders.width"), borderStyle: ref("borders.style") },
      },
      "focus-ring": {
        states: {
          focusVisible: {
            css: {
              outlineWidth: ref("borders.width.focus"),
              outlineStyle: ref("borders.style"),
              outlineOffset: ref("borders.offset"),
              outlineColor: ref("colors.accent"),
            },
          },
        },
        when: [{ if: { state: "focusVisible", env: "forced-colors" }, css: { outlineColor: "Highlight" } }],
      },
    },
  },

  effects: {
    opacity: { disabled: 0.5 },
    shadow: {
      sm: { offsetY: 1, blur: 2, color: ref("colors.shadow.soft") },
      md: [
        { offsetY: 2, blur: 4, color: ref("colors.shadow.soft") },
        { offsetY: 4, blur: 12, color: ref("colors.shadow.medium") },
      ],
    },
  },

  globals: {
    reset: true,
    reducedMotion: true,
    themeSurface: { color: ref("colors.text"), background: ref("colors.surface") },
    elements: {
      body: { css: { fontSize: ref("typography.fontSize"), fontFamily: ref("typography.fontFamily"), lineHeight: ref("typography.lineHeight") } },
    },
  },

  breakpoints: true,

  // the starter set of utility classes (spacing, and background, text and border colours with hover and focus-visible). An app prints only the ones its files use.
  utilities: true,
} satisfies RawThemeInput;

export default starter;
