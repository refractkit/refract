/** P1 step 12's sets (flip-lab `LADDER_MODES`, `scratch/probes-0.2/p1-harness/lab12.mjs`): the modes and values the padding ladder was timed on, in registry order. `theme` is the mode that is never padded. One copy: the printer test in refract-css and the WebKit timing script in browser-tests both read it. */
export const LADDER: Readonly<Record<string, readonly string[]>> = {
  palette: ["standard", "pastel"],
  theme: ["light", "dark"],
  tone: ["accent", "neutral", "danger", "info", "success", "warning"],
  hue: ["neutral", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink"],
  density: ["comfortable", "compact", "spacious"],
};
/** The `hue01` set: 0.1's hue flip, nine hues. */
export const HUE01: Readonly<Record<string, readonly string[]>> = { hue: LADDER["hue"]! };
export const PADDING_SETS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = { ladder: LADDER, hue01: HUE01 };
