// What core itself registers (ADR 0008 decisions 1, 3, 5): one hook-shaped record, so the registry's uniqueness check, the generator selection and the scale grammar read
// the same names (`registry.ts` wraps it as the pseudo-subsystem `core`). A leaf module (it imports only the function table, itself a leaf), so the grammar can read it.
// `modular` and `multiples` are built (M1.T3.S7, `generators/scale.ts`); PROVISIONAL: `fluid` is a stub until M1.T3.S15 and the catalogue's entries until M1.T3.S9; their names and the selection are real.
import { CORE_FUNCTION_SPECS } from "./functions/core-functions.js";
import { expandScale, scaleForm } from "./generators/scale.js";

const stub = (): never[] => [];

/** The `curve` a scale's data selects: written, else `multiples` when it has `factors`, else `modular` (spec 72: `scale: 1.25`, `"major-third"`, `{ ratio }`, `{ factors }`); one inference, `scaleForm`'s. */
export const scaleCurve = (data: unknown): string | undefined => scaleForm(data)?.curve ?? "modular";

export const CORE_GENERATORS = {
  modular: { for: "scale", curveOf: scaleCurve, modes: true, expand: expandScale },
  multiples: { for: "scale", curveOf: scaleCurve, modes: true, expand: expandScale },
  fluid: { for: "fluid", curveOf: () => "fluid", expand: stub }, // stub
} as const;

/** Core's four derivation functions (`multiply`, `add`, `pow`, `round`), with their arguments, kind rules and JS forms (M1.T3.S5). */
export const CORE_FUNCTIONS = CORE_FUNCTION_SPECS;

/** The base catalogue: keyword-only properties (ADR 0008 decision 3). Entries are `{}` until the catalogue's shape is built (M1.T3.S9). */
export const CORE_CATALOGUE = { display: {}, position: {}, overflow: {}, cursor: {}, "pointer-events": {} } as const;
