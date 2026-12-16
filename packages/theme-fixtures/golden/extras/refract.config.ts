// M1.T0.S6: build settings for the extras golden (ADR 0006 decision 2's table). One theme, the CSS adapter alone,
// its defaults (`forcedColors` off, R-OUT-7, Q247), strategy `composed` (the default).
export default {
  prefix: "ex",
  themes: [{ name: "extras", theme: "./theme/extras.ts" }],
  adapters: [{ use: "css" }],
} satisfies {
  prefix?: string;
  strategy?: "composed" | "atomic";
  themes?: { name: string; theme: string; route?: "island" | "mode" }[];
  adapters?: { use: string; name?: string; [k: string]: unknown }[];
};
