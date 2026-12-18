// effects (ADR 0008 d1): shadows, gradients, blur, opacity and stacking.
import { literalOf, noString } from "../../core/grammar/index.js";
import { numberOptions, subKind } from "../../core/kinds.js";
import type { SubKindData } from "../../core/kinds.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";
import { gradient, shadow } from "./shapes.js";

// each row says its limits once: the grammar's number case and the kind's check read it (one message source)
const OPACITY: SubKindData = { base: "number", what: "an opacity", min: 0, max: 1 };
const Z_INDEX: SubKindData = { base: "number", what: "a z-index", int: true };
const opacity = literalOf({ string: (s) => noString(s, "a number from 0 to 1", "write a number from 0 to 1 (0.5)"), number: numberOptions(OPACITY) });
const zIndex = literalOf({ string: (s) => noString(s, "a whole number", "write a whole number (10)"), number: numberOptions(Z_INDEX) });

const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }) };
const scaled = { extras: keys({ scale: "other", live: true }), entryExtras: keys({ scale: "other" }) };

export const effects = defineSubsystem({
  key: "effects",
  kinds: {
    shadow,
    gradient,
    opacity: { literal: opacity, ...subKind(OPACITY), rounding: { id: "Opacity", text: "opacity steps round to 2 places", step: 0.01 } },
    integer: { literal: zIndex, ...subKind(Z_INDEX), rounding: { id: "Integer", text: "whole-number steps, such as zIndex, round to an integer", step: 1 } },
  },
  schema: {
    shadow: token("shadow"),
    gradient: token("gradient"),
    blur: token("length", { ...length, min: 0 }),
    opacity: token("opacity", scaled),
    zIndex: token("integer", scaled),
  },
});
