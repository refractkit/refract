// animation (ADR 0008 d1): durations, delays, easings, keyframes, animations and transitions.
import { easingString, literalOf, timeString } from "../../core/grammar/index.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";
import { animationTokens } from "./model.js";
import { animation as animationKind, keyframes, transition } from "./shapes.js";
import { normalizeTime, printTime, timeProblem } from "./values.js";
import { printText } from "../../core/kinds.js";

// The easing pattern is core's, shared with the structured fields' `timingFunction`.
const easing = literalOf({ string: easingString, anyText: true, numberFix: 'write an easing as a string ("ease-out", "cubic-bezier(0.2, 0, 0, 1)")' });

const scaled = { extras: keys({ scale: "other", live: true }), entryExtras: keys({ scale: "other" }) };

export const animation = defineSubsystem({
  key: "animation",
  kinds: {
    // a time is read in ms (Q677; `normalize` is step 7's, a print converts); a duration is never negative (the slot's `min`), a delay may be
    time: {
      literal: literalOf({ string: timeString, anyText: true, number: {} }),
      base: "number",
      join: true,
      rounding: { id: "Time", text: "time steps round to whole ms", step: 1 },
      check: (v, s) => timeProblem(v, s),
      normalize: (v) => ({ value: normalizeTime(v) }),
      print: (v) => printTime(v),
    },
    // an easing's form is the grammar's (`easingString`); it prints as written
    easing: { literal: easing, join: true, print: (v) => printText(v) },
    keyframes,
    animation: animationKind,
    transition,
  },
  // an animation's missing duration and timingFunction read the groups' base (Q391)
  tokens: animationTokens,
  schema: {
    duration: token("time", { ...scaled, min: 0 }),
    delay: token("time", scaled),
    easing: token("easing"),
    keyframes: token("keyframes"),
    animations: token("animation"),
    transitions: token("transition"),
  },
});
