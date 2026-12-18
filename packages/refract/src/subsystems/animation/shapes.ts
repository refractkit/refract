// The structured kinds of the animation domain (step 72 section 3): a transition, an animation and a keyframes block.
// Shapes only: the time and easing patterns are M1.T1.S15's and 73d's; defaults and printing are T3.S3's.
import { ALIAS, cssDeclarations, cssProperty, easingField, fieldRow, layerList, literalText, oneObject, structuredString, timeField, valueForms } from "../../core/grammar/index.js";
import type { LiteralResult, Source } from "../../core/grammar/index.js";
import { asExpr, isExpr, isObj, joined, joinOf, layersOf, literalOfField, problem, textPart, unsafeTextProblem } from "../../core/kinds-structured.js";
import type { JoinExpr, Layer, Part } from "../../core/kinds-structured.js";
import { cssNumberProblem, referenceName } from "../../core/kinds.js";
import { printNumber } from "../../core/kinds.js";
import type { Expr, TypedValue } from "../../core/model/types.js";
import type { KindProblem, KindSpec, NormalizeResult, PrintedBlock } from "../../core/subsystem.js";
import { normalizeTime, printTime, timeProblem } from "./values.js";
import { kebab } from "../../core/names/kebab.js";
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


// ---- the model's behaviour of the two kinds (steps 108, 108b): check, normalize, print. The grammar checks the shapes (fields, keywords, lists, the easing); a kind checks what it cannot see.

const LISTS = { property: "list" } as const;

/** The value a literal field holds, as a plain value (`{ kind, value|text }` unwrapped to its number or text), or undefined for a reference or another expression. */
const plainOf = (e: Expr | undefined): unknown => {
  const v = literalOfField(e) as { kind?: string; value?: unknown; text?: string } | undefined;
  return v === undefined ? undefined : v.kind === "css" ? v.text : v.value;
};
/** A duration field below 0: the grammar reads a time's form, not its sign. */
const durationProblem = (e: Expr | undefined, label: string): KindProblem | undefined => {
  const v = literalOfField(e);
  const bad = v === undefined ? undefined : timeProblem(v, { min: 0 });
  return bad && { problem: `${label}: ${bad.problem}`, fix: bad.fix };
};

/** Why a transition is not readable or has a duration below 0 (`"none"` and a reference pass; a delay may be negative). */
export function transitionProblem(value: unknown): KindProblem | undefined {
  const layers = layersOf(value, LISTS);
  if (layers === "none") return undefined;
  if (layers === undefined || layers.length === 0) return problem(`${JSON.stringify(value)} is not a transition`, `write a transition (${TRANSITION_EXAMPLE}), a list of them, or "none"`);
  for (const [i, layer] of layers.entries()) {
    const bad = durationProblem(layer["duration"], layers.length > 1 ? `transition ${i + 1} duration` : "the transition duration");
    if (bad) return bad;
  }
  return undefined;
}

/** A property in CSS's own spelling: `boxShadow` is `box-shadow`, `msTransform` is `-ms-transform`, `WebkitMask` is `-webkit-mask`; a `--custom` property as written. */
const cssName = (name: string): string => (name.startsWith("--") ? name : /^(Webkit|Moz|O|ms)[A-Z]/.test(name) ? `-${kebab(name)}` : kebab(name));
/** A time field as a part: a number is ms (`200` prints `200ms`, `"0.2s"` the same), CSS text as written, a reference as itself. */
const timePart = (e: Expr): Part => {
  const v = literalOfField(e);
  return v === undefined ? e : printTime(v);
};
/** A time field in ms (what step 7 writes; the token itself keeps what the theme wrote). */
const normalizeTimeField = (e: Expr): Expr => {
  if (e.kind !== "literal") return e;
  const v = normalizeTime(e.value);
  return v === e.value ? e : { kind: "literal", value: v as TypedValue };
};
/** The model's `struct` with `fn` applied to each layer; any other value as it is. */
function mapLayers(value: unknown, fn: (l: Layer) => Layer): unknown {
  if (!isObj(value) || value["kind"] !== "struct" || !Array.isArray(value["layers"])) return value;
  const layers = (value["layers"] as Layer[]).map(fn);
  return layers.every((l, i) => l === (value["layers"] as Layer[])[i]) ? value : { ...value, layers };
}
const withTimes = (l: Layer): Layer => {
  const out: Record<string, Expr> = { ...l };
  let changed = false;
  for (const k of ["duration", "delay"]) {
    const e = l[k];
    if (!e) continue;
    const n = normalizeTimeField(e);
    if (n !== e) {
      out[k] = n;
      changed = true;
    }
  }
  return changed ? out : l;
};

/** A transition's times in ms. Not run by the tokens stage (the token keeps what was written): step 7 (M1.T3.S8) runs it. */
export const normalizeTransition = (value: unknown): NormalizeResult => ({ value: mapLayers(value, withTimes) });

/**
 * Prints a transition as a join (ADR 0008 d3): `property duration timing-function delay` per transition, transitions joined with `, `. A layer that lists several properties is one transition
 * per property with the same times; a layer with no `property` prints none (CSS: all). A number is ms, a property is CSS's spelling (`box-shadow`), a reference prints as the printer prints it.
 */
export function printTransition(value: unknown): JoinExpr {
  const layers = layersOf(value, LISTS);
  if (layers === "none") return joinOf(["none"]);
  if (layers === undefined) throw new Error(`printTransition: ${JSON.stringify(value)} is not a transition`);
  const items: Part[][] = layers.flatMap((l) => {
    const prop = l["property"];
    const v = literalOfField(prop) as { kind?: string; value?: unknown } | undefined;
    const names: Part[] = !prop ? [] : v === undefined ? [prop] : (v.kind === "list" ? (v.value as string[]) : [v.value as string]).map(cssName);
    return (names.length > 0 ? names : [undefined]).map((name) => {
      const parts: Part[][] = [];
      if (name !== undefined) parts.push([name]);
      parts.push([timePart(l["duration"]!)]);
      if (l["timingFunction"]) parts.push([textPart(l["timingFunction"])]);
      if (l["delay"]) parts.push([timePart(l["delay"])]);
      return joined(parts, " ");
    });
  });
  return joinOf(joined(items, ", "));
}

/** Why an animation is not readable (one, never a list) or has a duration below 0. */
export function animationProblem(value: unknown): KindProblem | undefined {
  const layers = layersOf(value);
  if (layers === "none") return undefined;
  if (layers === undefined || layers.length !== 1) return problem(`${JSON.stringify(value)} is not an animation`, `write one animation (${ANIMATION_EXAMPLE}) or "none"`);
  return durationProblem(layers[0]!["duration"], "the animation duration");
}

/** An animation's times in ms (step 7's, as the transition's). */
export const normalizeAnimation = (value: unknown): NormalizeResult => ({ value: mapLayers(value, withTimes) });

/**
 * Prints an animation as the `animation` shorthand, a join: `name duration timing-function delay iteration-count direction fill-mode play-state`. The name is the keyframes reference, which
 * every printer prints as the token's name (`name` reference form). A delay with no duration prints `0ms` first, so the shorthand reads it as the delay. No timing function prints when
 * there is none (CSS's `ease`).
 */
export function printAnimation(value: unknown): JoinExpr {
  const layers = layersOf(value);
  if (layers === "none") return joinOf(["none"]);
  if (layers === undefined || layers.length !== 1) throw new Error(`printAnimation: ${JSON.stringify(value)} is not an animation`);
  const l = layers[0]!;
  const parts: Part[][] = [[textPart(l["keyframes"]!)]];
  if (l["duration"]) parts.push([timePart(l["duration"])]);
  else if (l["delay"]) parts.push(["0ms"]);
  if (l["timingFunction"]) parts.push([textPart(l["timingFunction"])]);
  if (l["delay"]) parts.push([timePart(l["delay"])]);
  if (l["iterationCount"]) {
    const n = plainOf(l["iterationCount"]);
    parts.push([typeof n === "number" ? printNumber(n) : textPart(l["iterationCount"])]);
  }
  for (const k of ["direction", "fillMode", "playState"]) if (l[k]) parts.push([textPart(l[k]!)]);
  return joinOf(joined(parts, " "));
}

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
                  [{ type: "string" }, cssProperty({ custom: true })],
                  // "all" is the whole set: a list of properties never holds it, and none twice
                  [
                    { type: "array" },
                    layerList(cssProperty({ custom: true, notIn: ["all"], notInMsg: () => ({ problem: '"all" is every property, so it does not sit in a list', fix: 'write property: "all", or list the properties', code: "shape.wrong-form" }) }), "properties", 'write "all"', {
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
  check: transitionProblem,
  normalize: normalizeTransition,
  print: printTransition,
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
  check: animationProblem,
  normalize: normalizeAnimation,
  print: printAnimation,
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
const isObject = isObj;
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
