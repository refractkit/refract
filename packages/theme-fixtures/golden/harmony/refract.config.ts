// M1.T0.S9: build settings for the harmony golden (ADR 0006 decision 2's table). One theme, the CSS adapter alone,
// its defaults, strategy `composed` (the default). The clash theme (./theme/clash.ts) is built with the same settings
// and fails (expected/clash-messages.json).
export default {
  prefix: "hm",
  themes: [{ name: "harmony", theme: "./theme/harmony.ts" }],
  adapters: [{ use: "css" }],
} satisfies {
  prefix?: string;
  strategy?: "composed" | "atomic";
  themes?: { name: string; theme: string; route?: "island" | "mode" }[];
  adapters?: { use: string; name?: string; [k: string]: unknown }[];
};
