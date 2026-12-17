// M1.T1.S16: `brands` and `utilities`, shape only. No build output is traced for it (utilities are not built before M2.5, and a
// brand adds a mode block), so it sits beside the extras golden, outside the expected/ files: the grammar's shape tests read it.
// A plain object: the stand-in schema (../../types/stand-in.ts) has no `brands` or `utilities`; the real types check it in the shape test.
export default {
  format: 2,
  colors: { brand: "#0a7f5a", ink: "#1a1a1a" },
  typography: { fontFamily: { base: "Inter, sans-serif" } },
  brands: {
    blue: { colors: { brand: "#2563eb" } },
    serif: { typography: { fontFamily: { base: "Georgia, serif" } }, route: "island" },
  },
  utilities: {
    spacing: true,
    colors: { states: ["hover", "focusVisible"], at: true },
    mixins: ["colors.mixins.solid"],
    keep: ["p-4"],
  },
};
