// animation (ADR 0008 d1): durations, delays, easings, keyframes, animations and transitions.
import { easingString, literalOf, timeString } from "../../core/grammar/index.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";
import { animation as animationKind, keyframes, transition } from "./shapes.js";

// The easing pattern is core's, shared with the structured fields' `timingFunction`.
const easing = literalOf({ string: easingString, anyText: true, numberFix: 'write an easing as a string ("ease-out", "cubic-bezier(0.2, 0, 0, 1)")' });

const scaled = { extras: keys({ scale: "other", live: true }), entryExtras: keys({ scale: "other" }) };

export const animation = defineSubsystem({
  key: "animation",
  kinds: {
    time: { literal: literalOf({ string: timeString, anyText: true, number: {} }), base: "number", join: true, rounding: { id: "Time", text: "time steps round to whole ms", step: 1 } },
    easing: { literal: easing, join: true },
    keyframes,
    animation: animationKind,
    transition,
  },
  schema: {
    duration: token("time", scaled),
    delay: token("time", scaled),
    easing: token("easing"),
    keyframes: token("keyframes"),
    animations: token("animation"),
    transitions: token("transition"),
  },
});
