// The structured kinds of the animation domain (step 72 section 3): a transition, an animation and a keyframes block.
// Shapes only: the time and easing patterns are M1.T1.S15's and 73d's; defaults and printing are T3.S3's.
import { ALIAS, cssDeclarations, cssProperty, easingField, fieldRow, layerList, literalText, oneObject, structuredString, timeField, valueForms } from "../../core/grammar/index.js";
import type { LiteralResult, Source } from "../../core/grammar/index.js";
import { asExpr, isExpr, literalOfField, problem, unsafeTextProblem } from "../../core/kinds-structured.js";
import type { Layer } from "../../core/kinds-structured.js";
import { cssNumberProblem, referenceName } from "../../core/kinds.js";
import type { Expr } from "../../core/model/types.js";
import type { KindProblem, KindSpec, PrintedBlock } from "../../core/subsystem.js";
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

const PROPERTY = /^([a-z][A-Za-z0-9]*|(Webkit|Moz|O)[A-Z][A-Za-z0-9]*)$/;
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const textOfField = (e: Expr | undefined): string | undefined => {
  const v = literalOfField(e) as { value?: unknown; text?: unknown } | undefined;
  return typeof v?.value === "string" ? v.value : typeof v?.text === "string" ? v.text : undefined;
};

/** The steps of a keyframes value: the model's `struct` (one layer per offset: `{ selector, declarations }`), or the block as written; undefined when it is neither. */
function stepsOf(value: unknown): { selector: string; declarations: Layer }[] | undefined {
  if (isObject(value) && value["kind"] === "struct" && Array.isArray(value["layers"])) {
    const out: { selector: string; declarations: Layer }[] = [];
    for (const l of value["layers"] as Layer[]) {
      const selector = textOfField(l["selector"]);
      const decl = l["declarations"];
      const first = decl && decl.kind === "struct" ? decl.layers[0] : undefined;
      if (selector === undefined || first === undefined) return undefined;
      out.push({ selector, declarations: first });
    }
    return out;
  }
  if (!isObject(value) || isExpr(value)) return undefined;
  const out: { selector: string; declarations: Layer }[] = [];
  for (const [selector, decl] of Object.entries(value)) {
    if (!isObject(decl)) return undefined;
    const fields: Record<string, Expr> = {};
    for (const [k, x] of Object.entries(decl)) {
      const e = asExpr(x);
      if (e === undefined) return undefined;
      fields[k] = e;
    }
    out.push({ selector, declarations: fields });
  }
  return out;
}

/** The text a declaration's value is written as, a reference standing as a placeholder (so a join's parts are read whole); undefined for an expression that is not text. */
function textOfValue(e: Expr): string | undefined {
  if (e.kind === "derive" && e.fn === "join") return e.args.map((a) => (a.kind === "literal" ? (textOfField(a) ?? "0") : "0")).join("");
  return e.kind === "literal" ? textOfField(e) : undefined;
}
/** Why a declaration's value does not print: a number a property cannot take (`rotate: 45`), or text that ends or changes the declaration. */
function valueProblem(property: string, e: Expr): KindProblem | undefined {
  const v = literalOfField(e) as { kind?: string; value?: unknown } | undefined;
  if (v?.kind === "number" && typeof v.value === "number") return cssNumberProblem(property);
  const text = textOfValue(e);
  return text === undefined ? undefined : unsafeTextProblem(text);
}

/** Why a value is not a keyframes block: one or more steps, each an offset (`from`, `to`, `N%` up to 100%, or a comma list) over one or more camelCase declarations. */
export function keyframesProblem(value: unknown): KindProblem | undefined {
  const steps = stepsOf(value);
  if (steps === undefined || steps.length === 0)
    return problem(`${JSON.stringify(value)} is not a keyframes block`, `write the steps by offset (${KEYFRAMES_EXAMPLE})`);
  for (const { selector, declarations } of steps) {
    if (!OFFSET_KEY.test(selector)) return problem(offsetMessage(selector).problem, offsetMessage(selector).fix ?? "");
    const props = Object.keys(declarations);
    if (props.length === 0) return problem(`the keyframe ${JSON.stringify(selector)} has no declarations`, "write its declarations (from: { opacity: 0 }), or remove it");
    for (const p of props) {
      if (!PROPERTY.test(p)) return problem(`${JSON.stringify(p)} in the keyframe ${JSON.stringify(selector)} is not a CSS property name`, "write a camelCase property (minHeight)");
      const bad = valueProblem(p, declarations[p]!);
      if (bad) return { problem: `${selector}.${p}: ${bad.problem}`, fix: bad.fix };
    }
  }
  return undefined;
}

/**
 * Prints a keyframes value as a block (ADR 0008 d3): the steps with their declarations as the theme wrote them (camelCase properties, values as expressions: how a property is
 * spelled and a number gets its unit is the printer's, `cssPropertyName` and `cssDeclarationValue`). `settings.path` (the token's path) and `settings.prefix` name the block,
 * the name a reference prints (`name` reference form); an alias token prints no block, its target's.
 */
export function printKeyframes(value: unknown, settings: Readonly<Record<string, unknown>> = {}): PrintedBlock {
  const steps = stepsOf(value);
  if (steps === undefined) throw new Error(`printKeyframes: ${JSON.stringify(value)} is not a keyframes block (an alias prints its target's block)`);
  const prefix = typeof settings["prefix"] === "string" ? settings["prefix"] : "";
  return {
    block: {
      ...(typeof settings["path"] === "string" && { name: referenceName(settings["path"], prefix) }),
      steps: steps.map(({ selector, declarations }) => ({
        selector: selector.replace(/\s*,\s*/g, ", "),
        declarations: Object.entries(declarations).map(([property, e]) => ({ property, value: e })),
      })),
    },
  };
}

/** A block is recognised by a key that starts as an offset (`from`, `to`, `N%`); `from` and `to` are reserved children. */
export const keyframes = {
  structured: (s: Source): readonly Case[] => [[{ hasKey: LOOKS_LIKE_OFFSET }, keyframesObj(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "keyframes block", none: false, write: `the keyframes block (${KEYFRAMES_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text]], text, pair: false, typeHint: oneObject("a keyframes block", "keyframes.fade-in, keyframes.slide") };
  },
  // A reference prints the token's name, not a variable; a mode or a scope that re-values the token is an error (ADR 0008 d3).
  reference: "name",
  revaluedFix: "a keyframes block is the theme's and is read by name; a scope or a mode changes the values the block reads (a layout.spacing token a step refs), not the block",
  check: keyframesProblem,
  print: printKeyframes,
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
