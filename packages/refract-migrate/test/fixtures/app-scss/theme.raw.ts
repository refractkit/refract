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
    },
  },
};
