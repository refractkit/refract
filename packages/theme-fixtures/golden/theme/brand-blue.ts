// M0.T9.S1: a brand island (ADR 0001 §9, ADR 0003 decision 7). A child theme: `extends` names the parent, and it
// states only what changes. Its route is not raw-theme data: refract.config.ts gives it `route: "island"`, so it
// prints into its own file, applied by `data-df-brand="blue"` (the `themes` entry's name).
// A scoped child changes values, never structure: no new token, part, axis or mode (that would be an error).
// Diffract 0.1's blue brand file does the same: the accent role moves from violet to blue, here through `palette`.
// This is the file route, kept to show it. For the simple case (values only, no extra file) a theme names its brands
// in a top-level `brands: { blue: { colors: { accent: { base: … } } } }` key (Q277, ADR 0003 decision 7).
import { defineTheme } from "../types/builders.ts";
import theme from "./theme.ts";

export default defineTheme({
  extends: theme,
  // one line: the accent role's steps (base, hover, subtle, text and the dark entry) follow the new palette (Q299).
  // `on` is a contrast pick over colors.accent: it re-derives from the new base.
  colors: { accent: { palette: "blue" } },
});
