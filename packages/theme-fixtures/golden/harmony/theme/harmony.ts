// M1.T0.S9: the harmony golden. 0.1's related-hue schemes (R-CORE-2, ADR 0002 decision 9 "Harmony"), one palette per
// scheme, hand-traced to the records (expected/TRACE.md). Typed against the stand-in schema (../../types/stand-in.ts)
// until M1.T1's schema.
//
// Covers: the five schemes with 0.1's members and rotations, the object form (renamed members), a member promoted
// to a palette of its own (`colors.<source>-<member>`, Q266) that takes the source's ladder, the pins that carry
// (`{ l, c, h }`) and the one that doesn't (a plain colour, Q353), and members that the gamut map lowers.
// The clash case (a promoted name equal to an authored palette) is ./clash.ts.
import { defineTheme } from "../../types/builders.ts";

export default defineTheme({
  colors: {
    // complement (180°). The default ladder plus pins (`ladder: { at }`): the member gets its own ladder, with the
    // `{ l, c }` pin at 100 following its own seed; the plain-colour pin at 900 stays on `brand` (Q353).
    brand: {
      base: "oklch(62% 0.16 255)",
      ladder: { at: { 100: { l: 95, c: 0.4 }, 900: "#1e1b4b" } },
      harmony: "complement",
    },
    // analogous (∓30°): analogous1, analogous2. No ladder, so each member is one colour.
    accent: { base: "oklch(70% 0.12 150)", harmony: "analogous" },
    // split-complement (150°, 210°): split1, split2.
    info: { base: "oklch(65% 0.1 220)", harmony: "split-complement" },
    // triadic (120°, 240°), the object form: the members renamed in order (triadic1 → mint, triadic2 → coral).
    tri: { base: "oklch(60% 0.12 300)", harmony: { triadic: ["mint", "coral"] } },
    // tetradic (90°, 180°, 270°): tetradic1, complement, tetradic2.
    quad: { base: "oklch(55% 0.1 20)", harmony: "tetradic" },
  },
});
