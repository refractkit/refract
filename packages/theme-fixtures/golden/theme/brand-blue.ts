// M0.T9.S1: a brand island (ADR 0001 §9, ADR 0003 decision 7). A child theme: `extends` names the parent, and it
// states only what changes. Its route is not raw-theme data: refract.config.ts gives it `scope: "island"`, so it
// prints into its own file, applied by `data-df-brand="blue"` (the `themes` entry's name).
// A scoped child changes values, never structure: no new token, part, axis or mode (that would be an error).
// Diffract 0.1's blue brand file does the same: the accent role moves from violet to blue.
import { defineTheme, ref } from "../types/builders.ts";
import theme from "./theme.ts";

export default defineTheme({
  extends: theme,
  colors: {
    accent: {
      // a shorthand would set `base` only (ADR 0002 decision 11); variants merge by path
      base: ref("colors.blue.400"),
      variants: {
        hover: ref("colors.blue.300"),
        pressed: ref("colors.blue.200"),
        subtle: { base: ref("colors.blue.100"), modes: { theme: { dark: ref("colors.blue.700") } } },
        "subtle-hover": { base: ref("colors.blue.200"), modes: { theme: { dark: ref("colors.blue.600") } } },
        "subtle-pressed": { base: ref("colors.blue.300"), modes: { theme: { dark: ref("colors.blue.500") } } },
        text: { base: ref("colors.blue.700"), modes: { theme: { dark: ref("colors.blue.200") } } },
        // `on` is a contrast pick over colors.accent: not restated, it re-derives from the new base
      },
    },
  },
});
