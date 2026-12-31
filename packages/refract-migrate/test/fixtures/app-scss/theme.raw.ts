export const raw = {
  breakpoints: { sm: 576, md: 768 },
  colors: { ink: "#222222", brand: "#3b7a57" },
  layout: { spacing: { base: 16, variants: { sm: 8, md: 16 } } },
  typography: { fontSize: { base: 16, variants: { sm: 14 } }, recipes: { text: { label: { fontSize: "sm" } } } },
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
      chip: {
        root: { css: { display: "inline-block", padding: "4px" } },
        "root-size-sm": { css: { padding: "2px" } },
        "root-size-lg": { css: { padding: "8px" } },
      },
    },
  },
};
