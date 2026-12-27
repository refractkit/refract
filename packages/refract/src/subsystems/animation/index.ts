// animation (ADR 0008 d1): durations, delays, easings, keyframes, animations and transitions.
import { kw } from "../../core/catalogue.js";
import { easingString, literalOf, timeString } from "../../core/grammar/index.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";
import { animationTokens } from "./model.js";
import { animation as animationKind, keyframes, transition } from "./shapes.js";
import { normalizeTime, printTime, timeProblem } from "./values.js";
import { printText } from "../../core/kinds.js";

// The easing pattern is core's, shared with the structured fields' `timingFunction`.
const easing = literalOf({ string: easingString, anyText: true, numberFix: 'write an easing as a string ("ease-out", "cubic-bezier(0.2, 0, 0, 1)")' });

const scaled = { extras: keys({ scale: "other", live: true }), entryExtras: keys({ scale: "other" }) };

const TIME = { kind: "time", family: "motion" } as const;
const NONE = kw("none");

export const animation = defineSubsystem({
  key: "animation",
  catalogue: {
    transitionDuration: { ...TIME, shorts: ["duration"], domains: ["animation.duration"] },
    transitionDelay: { ...TIME, shorts: ["delay"], domains: ["animation.delay"] },
    transitionTimingFunction: { kind: "easing", family: "motion", shorts: ["ease"], domains: ["animation.easing"] },
    animation: { kind: "animation", list: true, family: "motion", shorts: ["animate"], domains: ["animation.animations"], keywords: NONE },
    transition: { kind: "transition", list: true, family: "motion", shorts: ["transition"], domains: ["animation.transitions"], keywords: NONE },
    // no short: atoms by full path (ADR 0007 d4)
    animationDuration: { kind: "time", domains: ["animation.duration"] },
    animationDelay: { kind: "time", domains: ["animation.delay"] },
    animationTimingFunction: { kind: "easing", domains: ["animation.easing"] },
    animationName: { kind: "keyframes", domains: ["animation.keyframes"] },
    transitionProperty: { kind: "string" },
  },
  kinds: {
    // a time is read in ms (Q677; `normalize` is step 7's, a print converts); a duration is never negative (the slot's `min`), a delay may be
    time: {
      literal: literalOf({ string: timeString, anyText: true, number: {} }),
      units: { base: "ms", factors: { ms: 1, s: 1000 }, bare: "refused" },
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
    duration: token("time", { hints: ["duration", "durations", "motion.duration", "motion.durations"], ...scaled, min: 0, namespace: "duration" }),
    delay: token("time", { hints: ["delay", "delays"], ...scaled, namespace: "delay" }),
    easing: token("easing", { hints: ["easing", "easings", "ease", "curve", "curves", "timing-function", "timing-functions", "motion.easing"], namespace: "ease" }),
    keyframes: token("keyframes", { hints: ["keyframes"], namespace: "animate" }),
    animations: token("animation", { hints: ["animation", "animations"], namespace: "animate" }),
    transitions: token("transition", { hints: ["transition", "transitions"], namespace: "transition" }),
  },
});
