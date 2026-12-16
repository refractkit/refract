// M0.T9.S1: build settings (ADR 0006 decision 2's table). Not raw-theme data: how a child reaches the page is here.
export default {
  prefix: "df",
  // strategy: "composed" (the default)
  themes: [
    { name: "diffract", theme: "./theme/theme.ts" },
    // a brand island: its own file, `data-df-brand="blue"`, depth d1 (it extends the root theme, no scoped ancestor)
    { name: "blue", theme: "./theme/brand-blue.ts", route: "island" },
  ],
  // S2 prints CSS + the manifest package; S3 SCSS and styled-components. `forcedColors` is off by default (R-OUT-7,
  // Q247); this slice of Diffract turns it on, as Diffract does, so the goldens keep the derived focus-ring fix.
  adapters: [
    { use: "css", forcedColors: true },
    { use: "scss", forcedColors: true },
    { use: "styled-components", forcedColors: true },
  ],
} satisfies {
  prefix?: string;
  strategy?: "composed" | "atomic";
  themes?: { name: string; theme: string; route?: "island" | "mode"; selector?: string; out?: string; alias?: string; include?: string[]; package?: string; additions?: "note" | "error"; brands?: "mode" | "island" }[];
  adapters?: { use: string; name?: string; [k: string]: unknown }[];
};
