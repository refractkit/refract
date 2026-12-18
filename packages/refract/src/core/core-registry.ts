// What core itself registers (ADR 0008 decisions 1, 3, 5): one hook-shaped record, so the registry's uniqueness check, the generator selection and the scale grammar read
// the same names (`registry.ts` wraps it as the pseudo-subsystem `core`). A leaf module: it imports nothing, so the grammar can read it.
// PROVISIONAL: the implementations are stubs (marked) until the steps that build them (M1.T3.S7 scale, S8 functions, S9 catalogue); only the names and the selection are real.
const stub = (): never[] => [];
const notYet = (): never => {
  throw new Error("not built yet (M1.T3.S8)");
};

/** The `curve` a scale's data selects: written, else `multiples` when it has `factors`, else `modular` (spec 72: `scale: 1.25`, `"major-third"`, `{ ratio }`, `{ factors }`). */
export const scaleCurve = (data: unknown): string | undefined =>
  data !== null && typeof data === "object" && !Array.isArray(data) ? ((data as Record<string, unknown>)["curve"] as string | undefined) ?? ("factors" in data ? "multiples" : "modular") : "modular";

export const CORE_GENERATORS = {
  modular: { for: "scale", curveOf: scaleCurve, expand: stub }, // stub
  multiples: { for: "scale", curveOf: scaleCurve, expand: stub }, // stub
  fluid: { for: "fluid", curveOf: () => "fluid", expand: stub }, // stub
} as const;

export const CORE_FUNCTIONS = {
  multiply: { returns: "number", js: notYet }, // stub
  add: { returns: "number", js: notYet }, // stub
  pow: { returns: "number", js: notYet }, // stub
  round: { returns: "number", js: notYet }, // stub
} as const;

/** The base catalogue: keyword-only properties (ADR 0008 decision 3). Entries are `{}` until the catalogue's shape is built (M1.T3.S9). */
export const CORE_CATALOGUE = { display: {}, position: {}, overflow: {}, cursor: {}, "pointer-events": {} } as const;
