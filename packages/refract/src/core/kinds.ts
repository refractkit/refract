// The base kinds core ships (ADR 0008 d3): colour, length, number, string. Declared without naming a domain; a
// subsystem's own `kinds` are looked up first. A kind says what its values are (its literal forms, its reserved
// names, whether a join builds one); a slot adds only its keys. M1.T3.S1 adds `check`, `print`, `fold` and
// `normalize` to the same entries.
import { anyString, lengthString, literalOf, noString } from "./grammar/literals.js";
import { RESERVED } from "./grammar/names.js";
import type { NumOptions } from "./schema/builder.js";
import type { KindSpec } from "./subsystem.js";

/** A number in a colour is a palette step: a whole number from 0 to 1000 (the ladder's labels). */
export const STEP_NUMBER: NumOptions = {
  int: true,
  min: 0,
  max: 1000,
  rangeMsg: (v) => ({ problem: `the palette step ${v} is not a whole number from 0 to 1000`, fix: 'write a whole number from 0 to 1000 (400), or a label in a string ({ step: "750a" })', code: "shape.out-of-range" }),
};

export const BASE_KINDS = {
  // A colour is a string (its patterns are M1.T1.S15's), a reference or a derivation. A number is a palette step, which
  // only a token form with `palette` holds (`{ palette: "violet", base: 400 }`): as a whole token it is an error.
  colour: {
    model: "color",
    literal: literalOf({
      string: anyString,
      anyText: true,
      number: STEP_NUMBER,
      bareNumber: {
        what: "a colour",
        fix: 'write a string ("#0a5", "oklch(51% 0.1 295)"), a reference or a derivation; a number is a palette step, written in a token that names its palette ({ palette: "violet", base: 400 })',
      },
    }),
    join: true,
    reserved: [RESERVED.colorToken],
    childReserved: [RESERVED.colorChild],
  },
  // A length string is a number with a CSS unit, 0, a function form or a keyword (M1.T1.S15); a number is px (or the slot's unit).
  length: { literal: literalOf({ string: lengthString, anyText: true, number: {} }), join: true },
  number: { literal: literalOf({ string: (s) => noString(s, "a number", "write a number"), number: {} }) },
  string: { join: true },
} as const satisfies Record<string, KindSpec>;
