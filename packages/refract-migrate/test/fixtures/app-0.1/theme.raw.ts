export const raw = {
  breakpoints: { sm: 576, md: 768, lg: 1024 },
  colors: { ink: "#111111", muted: "#666666", brand: { base: "#4c6ef5", text: "#fff", modes: [{ mode: "dark", base: "#91a7ff" }] },
    recipes: { solid: { brand: { background: "brand", color: "brand.text" } } } },
  layout: { spacing: { base: 16, variants: { sm: 8, md: 16 } } },
  typography: { fontSize: { base: 16, variants: { sm: 14 } } },
  globals: { preset: "normalize" },
  components: {
    recipes: {
      buttons: {
        primary: { colors: "solid.brand", css: { display: "inline-flex" }, states: [{ state: "hover", css: { opacity: 0.8 } }] },
        secondary: { css: { display: "inline-flex", opacity: 0.9 } },
      },
      dropdownMenu: { item: { css: { display: "block" } } },
    },
  },
  utilities: {
    spacing: { families: ["padding", "margin"], states: ["hover", "peer-focus"], breakpoints: true },
    colors: { families: { background: true, text: true } },
  },
};
