// M1.T0.S9: the structures golden. Layout's structure settings (ADR 0002 decision 13 "Structure settings", ADR 0008
// decision 3 `structures`, ADR 0005 decision 8), one of each, hand-traced to the records (expected/TRACE.md). Typed
// against the stand-in schema (../../types/stand-in.ts) until M1.T1's schema.
//
// Covers: the column seed `columns: { size, gap }` (spans 1…size and offsets 0…size − 1 at every width and from each
// breakpoint up), stacks (the defaults, a row with a `when` entry, `inline`), a grid with a `when` entry, and a
// `fixed` container capped by a breakpoint name, with a `when` entry and a `fluid` child value. `size: 4` keeps the
// column rules short; the rule is the same at 12.
import { defineTheme, ref } from "../../types/builders.ts";

export default defineTheme({
  // Declared, so no "implied by use" note (Q490). Min widths in px.
  breakpoints: { sm: 640, md: 768, lg: 1024 },

  layout: {
    spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6 } },
    gutters: { sm: "12px", md: "24px" },
    sizes: { wide: "90rem" },

    // The column seed (R-CORE-2, 0.1 parity): a row of 4 tracks and its columns. A single ref sets both gaps.
    columns: { size: 4, gap: ref("layout.gutters.md") },

    stacks: {
      // every default: direction column, no gap
      column: {},
      // a row that wraps, and turns into a column below sm (0.1's `responsive` list is the `when`)
      bar: {
        direction: "row",
        align: "center",
        justify: "space-between",
        wrap: "wrap",
        gap: ref("layout.spacing.md"),
        when: [{ if: { at: { max: "sm" } }, direction: "column", align: "stretch" }],
      },
      // inline-flex
      chip: { direction: "row", inline: true, gap: ref("layout.spacing.xs") },
    },

    grids: {
      cards: {
        templateColumns: "repeat(auto-fill, minmax(12rem, 1fr))",
        gap: ref("layout.spacing.md"),
        when: [{ if: { at: "md" }, templateColumns: "repeat(3, minmax(0, 1fr))" }],
      },
    },

    // `fixed` steps through the breakpoint widths, capped at `md`; the inset grows from lg. `wide` is a value of the
    // container's own axis (data-st-container-variant): fluid up to a size token, the inset inherited (Q279, Q364).
    container: {
      base: "fixed",
      inset: ref("layout.spacing.md"),
      maxWidth: "md",
      when: [{ if: { at: "lg" }, inset: ref("layout.spacing.lg") }],
      wide: { base: "fluid", maxWidth: ref("layout.sizes.wide") },
    },
  },
});
