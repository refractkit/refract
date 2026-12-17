// The structured kinds of the animation domain (step 72 section 3): a transition, an animation and a keyframes block.
// Shapes only: the time and easing patterns are M1.T1.S15's and 73d's; defaults and printing are T3.S3's.
import { ALIAS, cssDeclarations, cssProperty, easingField, fieldRow, layerList, literalText, oneObject, structuredString, timeField, valueForms } from "../../core/grammar/index.js";
import type { LiteralResult, Source } from "../../core/grammar/index.js";
import type { KindSpec } from "../../core/subsystem.js";
import { choice, def, num, obj, oneOf, opt, rec, reads, req, str } from "../../core/schema/index.js";
import type { Case, DefNode, IssueText } from "../../core/schema/index.js";

const memo = <T>(make: (s: Source) => T): ((s: Source) => T) => {
  const m = new Map<Source, T>();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) m.set(s, (v = make(s)));
    return v;
  };
};

const TRANSITION_EXAMPLE = '{ property: "opacity", duration: 200 }';
const ANIMATION_EXAMPLE = '{ keyframes: "fade-in", duration: 200 }';
const KEYFRAMES_EXAMPLE = "{ from: { opacity: 0 }, to: { opacity: 1 } }";

// ---- transition

const transitionObj = memo(
  (s): DefNode =>
    def(
      "Transition",
      () =>
        obj(
          {
            // a camelCase CSS property (checked by cssProperty()), a non-empty list of them, or "all"
            property: opt(
              choice(
                [
                  [{ type: "string" }, cssProperty()],
                  // "all" is the whole set: a list of properties never holds it, and none twice
                  [
                    { type: "array" },
                    layerList(cssProperty({ notIn: ["all"], notInMsg: () => ({ problem: '"all" is every property, so it does not sit in a list', fix: 'write property: "all", or list the properties', code: "shape.wrong-form" }) }), "properties", 'write "all"', {
                      unique: (v) => ({ problem: `the property ${JSON.stringify(v)} is listed twice`, fix: "list each property once" }),
                    }),
                  ],
                ],
                { expect: 'a CSS property (camelCase), a list of them or "all"' },
              ),
            ),
            duration: req(timeField(s), "a transition has a duration (duration: 200)"),
            timingFunction: opt(easingField(s)),
            delay: opt(timeField(s)),
          },
          { what: "a transition", where: "a transition (keys: property, duration, timingFunction, delay)" },
        ),
      { atomic: true },
    ),
);

/** A transition is recognised by its required `duration`, the one reserved name (`delay` stays a free token name). */
export const transition = {
  structured: (s: Source): readonly Case[] => [[{ has: ["duration"] }, transitionObj(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "transition", none: true, write: `the transition object (${TRANSITION_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text], [{ type: "array" }, layerList(transitionObj(s), "transitions", 'write "none"')]], text };
  },
  reserved: [fieldRow("transition", ["property", "duration", "timingFunction", "delay"], ["duration"], "duration", TRANSITION_EXAMPLE)],
} satisfies KindSpec;

// ---- animation

const NAME = "[A-Za-z0-9][A-Za-z0-9_-]*";
/** A keyframes name (a keyframes token's name), or in JSON an alias. */
const keyframesName = (s: Source) =>
  reads("link:animation.keyframes", str({
    pattern: new RegExp(`^(?:${NAME}${s === "json" ? `|${ALIAS.source.slice(1, -1)}` : ""})$`),
    what: "a keyframes name",
    patternMsg: (v): IssueText =>
      /^\{[^{}]*\}$/.test(v) ? literalText(v, s) : { problem: `${JSON.stringify(v)} is not a keyframes name`, fix: 'write the name of a keyframes token ("fade-in"), or a reference to it', code: "name.invalid" },
  }));

const animationObj = memo((s): DefNode => {
  const { parts } = valueForms(s, "token");
  const noMods: IssueText = { problem: "a derivation is for colours: this field takes a reference alone", fix: "write the keyframes name, or ref() the keyframes token", code: "value.derivation-place" };
  return def(
    "Animation",
    () =>
      obj(
        {
          keyframes: req(
            choice(
              [
                [{ type: "string" }, keyframesName(s)],
                [{ has: ["ref"] }, parts.refOnly("KeyframesReference", noMods)],
                [{ has: ["external"] }, parts.external],
                [{ has: ["var"] }, parts.var],
              ],
              { expect: "a keyframes name or a reference" },
            ),
            'an animation names its keyframes (keyframes: "fade-in")',
          ),
          duration: opt(timeField(s)),
          timingFunction: opt(easingField(s)),
          delay: opt(timeField(s)),
          iterationCount: opt(
            choice(
              [
                [{ type: "number" }, num({ min: 0, rangeMsg: (v) => ({ problem: `an iteration count of ${v} is below 0`, fix: 'write a number from 0, or "infinite"', code: "shape.out-of-range" }) })],
                [{ type: "string" }, oneOf(["infinite"] as const)],
              ],
              { expect: 'a number from 0 or "infinite"' },
            ),
          ),
          direction: opt(oneOf(["normal", "reverse", "alternate", "alternate-reverse"] as const)),
          fillMode: opt(oneOf(["none", "forwards", "backwards", "both"] as const)),
          playState: opt(oneOf(["running", "paused"] as const)),
        },
        { what: "an animation", where: "an animation (keys: keyframes, duration, timingFunction, delay, iterationCount, direction, fillMode, playState)" },
      ),
    { atomic: true },
  );
});

/** An animation is recognised by its required `keyframes`. One, never a list; `"none"` switches it off (`animation: none`, Q566). */
export const animation = {
  structured: (s: Source): readonly Case[] => [[{ has: ["keyframes"] }, animationObj(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "animation", none: true, write: `the animation object (${ANIMATION_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text]], text, pair: false, typeHint: oneObject("an animation", "animations.fade, animations.slide") };
  },
  reserved: [fieldRow("animation", ["keyframes", "duration", "delay", "timingFunction", "iterationCount", "direction", "fillMode", "playState"], ["keyframes"], "keyframes", ANIMATION_EXAMPLE)],
} satisfies KindSpec;

// ---- keyframes

/** `from`, `to` or a percentage from 0 to 100, or a comma list of them (`"0%, 100%"`). */
const OFFSET = "(?:from|to|(?:100(?:\\.0+)?|[1-9]?[0-9](?:\\.[0-9]+)?)%)";
const OFFSET_KEY = new RegExp(`^${OFFSET}(?:\\s*,\\s*${OFFSET})*$`);
/** What makes an object a keyframes block: a key that starts as an offset (a wrong one such as `120%` is then its error). */
const LOOKS_LIKE_OFFSET = /^(?:from|to|[0-9.]+%)(?:\s*,|\s*$)/;

const offsetMessage = (v: string): IssueText => ({
  problem: `${JSON.stringify(v)} is not a keyframe offset`,
  fix: /^[0-9.]+%$/.test(v) ? "write a percentage from 0% to 100%" : 'write from, to, a percentage (50%) or a list of them ("0%, 100%")',
});
const offsetKey = str({ pattern: OFFSET_KEY, what: "an offset", patternMsg: offsetMessage });

const keyframesObj = memo(
  (s): DefNode =>
    def(
      "Keyframes",
      () => {
        const step = def("KeyframeStep", () =>
          cssDeclarations(s, {
            what: "the declarations of a keyframe",
            minProps: { n: 1, msg: { problem: "an empty keyframe", fix: "write its declarations (from: { opacity: 0 }), or remove it", code: "shape.empty" } },
          }),
        );
        return rec(offsetKey, step, { what: "a keyframes block (offset → declarations)" });
      },
      { atomic: true },
    ),
);

/** A block is recognised by a key that starts as an offset (`from`, `to`, `N%`); `from` and `to` are reserved children. */
export const keyframes = {
  structured: (s: Source): readonly Case[] => [[{ hasKey: LOOKS_LIKE_OFFSET }, keyframesObj(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "keyframes block", none: false, write: `the keyframes block (${KEYFRAMES_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text]], text, pair: false, typeHint: oneObject("a keyframes block", "keyframes.fade-in, keyframes.slide") };
  },
  // A child of a keyframes token holding only keys that are no field: an offset gone wrong (`spin: { start: { opacity: 1 } }`), not a group too deep.
  childHint: (keys: string[]): IssueText => offsetMessage(keys[0]!),
  reserved: [
    {
      names: ["from", "to"],
      why: "an offset of the keyframes kind",
      messages: Object.fromEntries(
        ["from", "to"].map((n) => [n, { problem: `"${n}" is a keyframe offset, not a name`, fix: `a keyframes value is one block (${KEYFRAMES_EXAMPLE}); name the token another way` }]),
      ),
    },
  ],} satisfies KindSpec;
