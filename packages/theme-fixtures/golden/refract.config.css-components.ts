// The CSS components-split variant's build settings: the same as refract.config.css-only.ts, with `files: "components"`
// on the css adapter (ADR 0007 decision 1): `components/<name>.css` per component, and `theme.css` without them.
// M1.T0.S10 (62c). Not raw-theme data: how the CSS reaches the page is here.
export default {
  prefix: "df",
  // strategy: "composed" (the default)
  themes: [
    { name: "diffract", theme: "./theme/theme.ts" },
    // a brand island: its own file, `data-df-brand="blue"`, depth d1; it keeps all its rules in `scopes/blue.css` (Q145)
    { name: "blue", theme: "./theme/brand-blue.ts", route: "island" },
  ],
  // CSS only, `forcedColors` on; the one difference from refract.config.css-only.ts is `files: "components"`.
  adapters: [{ use: "css", forcedColors: true, files: "components" }],
} satisfies {
  prefix?: string;
  strategy?: "composed" | "atomic";
  themes?: { name: string; theme: string; route?: "island" | "mode"; selector?: string; out?: string; alias?: string; include?: string[]; package?: string; additions?: "note" | "error"; brands?: "mode" | "island" }[];
  adapters?: { use: string; name?: string; [k: string]: unknown }[];
};
