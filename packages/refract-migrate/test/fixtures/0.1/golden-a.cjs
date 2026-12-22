// Golden theme A (0.1 grammar): the numeric ladder with the theme's range, authored pins (a literal, an `adjust` without lightness, `setL`), harmony, a mode that changes the seed and sets one step itself,
// a font size from an `algorithm`, and the forced `none` of spacing. See test/golden/generate.cjs for how its 0.1 values were produced.
module.exports = {
  colors: {
    lightness: [96, 10],
    brand: {
      base: "#6d28d9",
      text: "#ffffff",
      steps: [50, 100, 300, 500, 700, 900, 950],
      harmony: "complement",
      variants: {
        50: { modifiers: [{ adjust: { c: 0.4 } }] },
        300: { modifiers: [{ setL: 72 }] },
        900: "#1e1b4b",
      },
      modes: [
        { mode: "dark", base: "#a78bfa", text: "#0b0820" },
        { mode: "dark", target: "900", base: "#0b0820" },
      ],
    },
    sage: { base: "#2f9e44", steps: [100, 500, 900], variants: { hover: { ref: "500", modifiers: [{ darken: 6 }, { alpha: 150 }] } }, modes: [{ mode: "dark", base: "#8ce99a" }] },
  },
  typography: {
    fontSize: { base: 16, ratio: "major-third", algorithm: (base, key, step) => base * Math.pow(1.25, step), precision: 4 },
  },
  layout: {
    spacing: { base: 4, step: 4, steps: { xs: 1, sm: 2, md: 4 } },
  },
};
