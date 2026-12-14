// M0.T9.S1: build settings (ADR 0006 decision 2's table). Not raw-theme data: how a child reaches the page is here.
export default {
  prefix: "df",
  // strategy: "composed" (the default)
  themes: [
    { name: "diffract", theme: "./theme/theme.ts" },
    // a brand island: its own file, `data-df-brand="blue"`, depth d1 (it extends the root theme, no scoped ancestor)
    { name: "blue", theme: "./theme/brand-blue.ts", scope: "island" },
  ],
  // S2 prints CSS + the manifest package; S3 SCSS and styled-components
  adapters: [{ use: "css" }, { use: "scss" }, { use: "styled-components" }],
} satisfies {
  prefix?: string;
  strategy?: "composed" | "atomic";
  themes?: { name: string; theme: string; scope?: "island" | "mode"; selector?: string; package?: string }[];
  adapters?: { use: string; name?: string; [k: string]: unknown }[];
};
