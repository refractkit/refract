// M1.T0.S9: the harmony clash cases. A promoted member prints `--<prefix>-colors-<source>-<member>`; any other token
// that prints the same variable is a build error naming both (ADR 0002 decision 9 "Harmony"; ADR 0008 decision 3:
// "A member clashing with another palette is an error from the hook's shape check"; Q507: the check runs on printed
// variable names, C26's one uniqueness check). Expected: ../expected/clash-messages.json.
import { defineTheme } from "../../types/builders.ts";

export default defineTheme({
  colors: {
    // an authored palette named like a member: `colors.brand-complement`
    brand: { base: "oklch(62% 0.16 255)", harmony: "complement" },
    "brand-complement": "#d97706",
    // a child of the source named like a member: `colors.info.complement` and the member `colors.info-complement`
    // both print `--hm-colors-info-complement`
    info: { base: "oklch(65% 0.1 220)", harmony: "complement", complement: "#c2410c" },
    // members renamed to ladder labels: `colors.tri-500` and the ladder step `colors.tri.500` both print
    // `--hm-colors-tri-500` (likewise 600)
    tri: { base: "oklch(60% 0.12 300)", ladder: true, harmony: { triadic: ["500", "600"] } },
  },
});
