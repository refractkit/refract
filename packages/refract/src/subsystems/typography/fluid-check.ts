// The zoom check of a fluid font size (ADR 0002 decision 9, Q477): text that follows the window grows less than the page when a reader zooms in, so a step whose ends are more than 2.5
// times apart can't reach 200% of its size (WCAG 1.4.4). Zooming in narrows the window, so a size that shrinks as the window grows gets larger on top of the zoom, and is never at risk. Only the tokens that are fluid themselves: one that reads a step is the step's.
import { message } from "../../core/messages/make.js";
import type { Computed } from "../../core/model/types.js";
import type { CheckSpec } from "../../core/subsystem.js";

const LIMIT = 2.5;
const ratioOf = (c: Computed | undefined): number => {
  const v = c as { value?: unknown; fluid?: { max: number } } | undefined;
  return v?.fluid === undefined || typeof v.value !== "number" || v.value <= 0 ? 1 : v.fluid.max / v.value;
};

export const fluidZoom: CheckSpec = {
  sort: "build",
  // the theme's run holds each brand's values, as entries of the token
  run: ({ model, brand }) =>
    brand !== undefined
      ? []
      : model.tokens.flatMap((t) => {
          if (!t.path.startsWith("typography.fontSize.") || ![t, ...t.overrides].some((x) => x.value.kind === "fluid")) return [];
          const all: [number, Readonly<Record<string, unknown>>][] = [[ratioOf(t.computed), {}], ...t.overrides.map((o): [number, Readonly<Record<string, unknown>>] => [ratioOf(o.computed), o.condition.mode ?? {}]), ...(t.cells ?? []).map((c): [number, Readonly<Record<string, unknown>>] => [ratioOf(c.computed), c.modes])];
          const [worst, modes] = all.reduce((a, b) => (b[0] > a[0] ? b : a));
          if (worst <= LIMIT) return [];
          const where = Object.entries(modes).map(([m, v]) => `${m} ${String(v)}`).join(", ");
          return [message("value.fluid-zoom", t.path, `the ends of ${t.path} are ${+worst.toFixed(2)} times apart${where && ` (${where})`}: text that follows the window barely grows when a reader zooms in, and past ${LIMIT} times it can't reach 200% (WCAG 1.4.4)`, `bring the ends closer: a smaller large end (fluid: { base, ratio }), or a larger base`)];
        }),
};
