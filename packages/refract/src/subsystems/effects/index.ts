// effects (ADR 0008 d1): shadows, gradients, blur, opacity and stacking.
import { literalOf, noString } from "../../core/grammar/index.js";
import type { IssueText } from "../../core/schema/index.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";
import { gradient, shadow } from "./shapes.js";

const opacityRange = (v: number): IssueText => ({ problem: `an opacity of ${v} is outside 0–1`, fix: "write a number from 0 to 1 (0.5)", code: "shape.out-of-range" });
const zRange = (v: number): IssueText => ({ problem: `a z-index of ${v} is not a whole number`, fix: "write a whole number (10, or -1)", code: "shape.out-of-range" });
const opacity = literalOf({ string: (s) => noString(s, "a number from 0 to 1", "write a number from 0 to 1 (0.5)"), number: { min: 0, max: 1, rangeMsg: opacityRange } });
const zIndex = literalOf({ string: (s) => noString(s, "a whole number", "write a whole number (10)"), number: { int: true, rangeMsg: zRange } });

const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true, at: true }), entryExtras: keys({ scale: "length" }) };
const scaled = { extras: keys({ scale: "other", live: true, at: true }), entryExtras: keys({ scale: "other" }) };

export const effects = defineSubsystem({
  key: "effects",
  kinds: {
    shadow,
    gradient,
    opacity: { literal: opacity, rounding: { id: "Opacity", text: "opacity steps round to 2 places" } },
    integer: { literal: zIndex, rounding: { id: "Integer", text: "whole-number steps, such as zIndex, round to an integer" } },
  },
  schema: {
    shadow: token("shadow"),
    gradient: token("gradient"),
    blur: token("length", length),
    opacity: token("opacity", scaled),
    zIndex: token("integer", scaled),
  },
});
