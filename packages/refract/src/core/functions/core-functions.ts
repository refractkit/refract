// Core's four functions (spec 72 section 4; ADR 0008 decision 3), registered by the `core` pseudo-subsystem (Q623): `multiply`, `add`, `pow`, `round`. Each is data (its argument, the kinds
// it takes and returns) and a pure JS form over plain numbers; the evaluator checks, resolves, converts a rem length to px for `round`, and wraps. A leaf: types only come in.
import type { FunctionSpec } from "../subsystem.js";

/** A float result without the binary tail (0.30000000000000004 → 0.3). */
const tidy = (n: number): number => +n.toFixed(10);

export const CORE_FUNCTION_SPECS = {
  multiply: {
    returns: "same",
    takes: ["number", "length"],
    argument: {
      form: "operand",
      kind: "number",
      ref: true,
      derivation: true,
      describe: "one operand: a number or a ref",
      fix: "write one number ({ multiply: 1.5 }), and one entry per factor: [{ multiply: 2 }, { multiply: 3 }]; a length is multiplied by a number, never by a length",
      lengthFix: "multiply takes a number: write a plain number (a length times a length is not defined)",
    },
    js: (value: number, by: number) => value * by,
  },
  add: {
    returns: "same",
    takes: ["number", "length"],
    sameUnit: true,
    argument: {
      form: "operand",
      kind: "same",
      ref: true,
      derivation: true,
      describe: "one operand: a number, a length string, a time string or a ref",
      fix: "write one operand of the value's kind ({ add: 4 }, { add: \"0.5rem\" } on a length, { add: \"50ms\" } on a time), and one entry per term",
    },
    js: (value: number, term: number) => value + term,
  },
  pow: {
    returns: "number",
    takes: ["number"],
    sourceFix: "raise a number, not a length: take the exponent of a number token, then multiply the length by it",
    argument: {
      form: "operand",
      kind: "number",
      ref: true,
      derivation: false,
      derived: "a derived exponent",
      describe: "an exponent: a number or a ref",
      fix: "write the exponent as a number ({ pow: 2 }), or a ref to a number token",
    },
    js: (value: number, exponent: number) => tidy(Math.pow(value, exponent)),
  },
  round: {
    returns: "same",
    takes: ["number", "length"],
    lengthIn: "px",
    argument: {
      form: "operand",
      kind: "number",
      ref: false,
      derivation: false,
      range: { min: 0, exclusiveMin: true },
      describe: "the step, a number above 0 (px for a length)",
      fix: "write the step as a plain number above 0: { round: 1 } is whole px for a length, whole units for a number",
      lengthFix: "round takes a plain number of px, not a length string: write { round: 4 } for 4px",
    },
    js: (value: number, step: number) => tidy(Math.round(value / step) * step),
  },
} as const satisfies Record<string, FunctionSpec>;
