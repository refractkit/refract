// Golden theme B (0.1 grammar): the named tones (read by other palettes, so written; the rest dropped), a tone chained from an authored literal and one after an authored derived tone, `steps: []`, tones off,
// derived variants (darken, setL, rotateHue, adjust, alpha above 100), bare aliases in a variant and in a mode entry, tuples, a mode that changes the seed, and the ramps (a ratio, a step).
module.exports = {
  colors: {
    accent: {
      base: "#e64980",
      text: "#ffffff",
      lightenBy: 12,
      darkenBy: 15,
      variants: { hover: { modifiers: [{ darken: 8 }, { alpha: 150 }] }, light: "#faa2c1", dark: { modifiers: [{ darken: 5 }] } },
      modes: [{ mode: "dark", base: "#ff8fb3" }],
    },
    sage: { base: "#2f9e44", steps: [], modes: [{ mode: "dark", base: "#8ce99a" }] },
    quiet: {
      base: [134, 142, 150],
      tones: false,
      variants: { hover: { modifiers: [{ darken: 8 }, { alpha: 90 }] }, edge: { modifiers: [{ setL: 60 }] }, tint: { modifiers: [{ rotateHue: 40 }] }, mix: { modifiers: [{ adjust: { l: 70, c: 0.5, h: 20 } }] } },
    },
    link: {
      base: "#1c7ed6",
      variants: { hover: "#1971c2", active: { ref: "hover" } },
      modes: [{ mode: "dark", base: "#74c0fc" }, { mode: "dark", target: "active", ref: "hover" }],
    },
    wide: { base: "#0d9488", steps: [10, 500, 990] },
    chip: { ref: "colors.accent.darker" },
    tag: { ref: "colors.accent.lighter" },
    pill: { ref: "colors.sage.light" },
  },
  typography: { fontSize: { base: 16, ratio: "minor-third" } },
  layout: { spacing: { base: 4, step: 4 }, sizes: { base: 100, ratio: 1.5 } },
  animation: { duration: { base: 200, ratio: 1.5 } },
};
