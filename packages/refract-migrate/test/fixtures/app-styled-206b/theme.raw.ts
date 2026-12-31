export const raw = {
  breakpoints: { sm: 576, md: 768, lg: 1024 },
  colors: {
    ink: "#222222",
    danger: "#aa2233",
    accent: { base: "#3b5a7a", text: "#ffffff", modes: [{ mode: "dark", base: "#91b0d0" }, { mode: "light", base: "#3b5a7a" }] },
  },
  layout: { spacing: { base: 16, variants: { xs: 4, sm: 8, md: 16 } } },
  typography: {
    fontSize: { base: 16 },
    fontWeight: { base: 400, variants: { bold: 700 } },
    lineHeight: { base: 1.5 },
    fontFaces: { Acme: [{ src: "/acme.woff2", weight: 400 }] },
  },
  globals: { preset: "normalize" },
  components: {
    recipes: {
      card: {
        root: { css: { display: "block", padding: "8px" } },
        title: { css: { fontWeight: 700 } },
      },
      button: {
        primary: { css: { display: "inline-flex", backgroundColor: "#000000" } },
        secondary: { css: { display: "inline-flex", backgroundColor: "#ffffff" } },
      },
    },
  },
};
