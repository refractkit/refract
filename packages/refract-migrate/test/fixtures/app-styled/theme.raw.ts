export const raw = {
  breakpoints: { sm: 576, md: 768, lg: 1024 },
  colors: {
    ink: "#222222",
    brand: { base: "#3b7a57", text: "#ffffff", modes: [{ mode: "dark", base: "#91d0a7" }] },
    recipes: { solid: { brand: { background: "brand", color: "brand.text" } } },
  },
  layout: { spacing: { base: 16, variants: { sm: 8, md: 16 } } },
  typography: {
    fontSize: { base: 16, variants: { sm: 14 } },
    fontWeight: { base: 400, variants: { bold: 700 } },
    recipes: { text: { label: { fontSize: "sm" } } },
  },
  globals: { preset: "normalize" },
  components: {
    recipes: {
      button: {
        root: { css: { display: "inline-flex" } },
        loud: { css: { opacity: 0.9 } },
      },
      // no root: the two are one axis of the component
      pill: {
        solid: { css: { display: "inline-flex", backgroundColor: "#000000" } },
        soft: { css: { display: "inline-flex", backgroundColor: "#ffffff" } },
      },
      card: {
        root: { css: { display: "block", padding: "8px" } },
        title: { css: { fontWeight: 700 } },
      },
      chip: {
        root: { css: { display: "inline-block", padding: "4px" } },
        "root-size-sm": { css: { padding: "2px" } },
        "root-size-lg": { css: { padding: "8px" } },
        "root-line-height-tall": { css: { lineHeight: 2 } },
      },
      dropdownMenu: { item: { css: { display: "block" } } },
    },
  },
};
