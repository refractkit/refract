// M1.T0.S9: build settings for the structures golden (ADR 0006 decision 2's table). One theme, the CSS adapter alone,
// its defaults, strategy `composed` (the default).
export default {
  prefix: "st",
  themes: [{ name: "structures", theme: "./theme/structures.ts" }],
  adapters: [{ use: "css" }],
} satisfies {
  prefix?: string;
  strategy?: "composed" | "atomic";
  themes?: { name: string; theme: string; route?: "island" | "mode" }[];
  adapters?: { use: string; name?: string; [k: string]: unknown }[];
};
