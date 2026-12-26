// The fields of a structured value (A0002.7, Q382; step 72 section 3): a length, a colour, a time and an easing field,
// and the slot literals shared by the structured kinds. Each is built once per source. Shape only: the length, time and easing
// string patterns are `literals.ts`'s, and whether a reference names a token of the right
// kind is the model's.
import { arr, choice, def, num, str } from "../schema/builder.js";
import type { AnyNode, ArrOptions, Case, ChoiceOptions, DefNode, IssueText } from "../schema/builder.js";
import { ALIAS, literalText, valueForms } from "./values.js";
import type { Source } from "./values.js";
import type { ReservedRow } from "./names.js";
import { parseColour } from "../colour/parse.js";
import { easingString, lengthString, timeString } from "./literals.js";

const memo = <T>(make: (s: Source) => T): ((s: Source) => T) => {
  const m = new Map<Source, T>();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) m.set(s, (v = make(s)));
    return v;
  };
};

const ALIAS_BODY = ALIAS.source.slice(1, -1);
const BRACED = /^\{[^{}]*\}$/;
const spell = (source: Source, path: string): string => (source === "ts" ? `ref(${JSON.stringify(path)})` : JSON.stringify(`{${path}}`));

const NO_DERIVATION: IssueText = {
  problem: "a derivation is for colours: this field takes a reference alone",
  fix: "give the derived value its own token and ref() that token here",
  code: "value.derivation-place",
};

/** The reference forms with no derivation: `{ ref }`, `{ external }`, `{ var }`. */
const refCases = (source: Source): Case[] => {
  const { parts } = valueForms(source, "token");
  return [
    [{ has: ["ref"] }, parts.refOnly("FieldReference", NO_DERIVATION)],
    [{ has: ["external"] }, parts.external],
    [{ has: ["var"] }, parts.var],
  ];
};

const field = (name: string, what: string, scalar: (s: Source) => Case[]) =>
  memo((s) => def(name, () => choice([...scalar(s), ...refCases(s)], { expect: what }), { atomic: true }));

/** A length: a number (px), a string (a length), or `ref`, `var`, `external`. */
export const lengthField = field("LengthField", "a length: a number, a string, a reference, an external or a var", (s) => [
  [{ type: "number" }, num()],
  [{ type: "string" }, lengthString(s)],
]);

/** A length that CSS forbids below 0 (a shadow's `blur`): a number from 0, a string, or `ref`, `var`, `external`. */
export const blurField = field("BlurField", "a length from 0: a number, a string, a reference, an external or a var", (s) => [
  [{ type: "number" }, num({ min: 0, rangeMsg: (v) => ({ problem: `a blur of ${v} is below 0`, fix: "write a length from 0 (blur: 2)", code: "shape.out-of-range" }) })],
  [{ type: "string" }, lengthString(s)],
]);

/** A time: a number or a string (a time), or `ref`, `var`, `external`. */
export const timeField = field("TimeField", "a time: a number, a string, a reference, an external or a var", (s) => [
  [{ type: "number" }, num()],
  [{ type: "string" }, timeString(s)],
]);

/** An easing: a string (its pattern is 73d's) or `ref`, `var`, `external`. */
export const easingField = field("EasingField", "an easing: a string, a reference, an external or a var", (s) => [[{ type: "string" }, easingString(s)]]);

export const KEYWORDS = ["transparent", "currentColor"] as const;

/** A colour: `{ ref }` with or without `modifiers` (Q382), `var`, `external`, or a keyword; any other string is an error. */
export const colorField = memo(
  (source): DefNode =>
    def(
      "ColorField",
      () => {
        const { parts } = valueForms(source, "token");
        const text = (v: string): IssueText =>
          BRACED.test(v)
            ? literalText(v, source)
            : v === "inherit"
              ? { ...(parseColour(v) as { problem: IssueText }).problem, code: "shape.wrong-form" }
              : {
                problem: `${JSON.stringify(v)} is a literal colour in a structured field`,
                fix: `give it a token (colors.ink: ${JSON.stringify(v)}) and write ${spell(source, "colors.ink")}, or use ${KEYWORDS.join(", ")}`,
                code: "shape.wrong-form",
              };
        const word = str({
          pattern: new RegExp(`^(?:${KEYWORDS.join("|")}${source === "json" ? `|${ALIAS_BODY}` : ""})$`),
          what: "a colour keyword",
          patternMsg: text,
          tsType: KEYWORDS.map((k) => JSON.stringify(k)).join(" | "),
        });
        return choice(
          [
            [{ type: "string" }, word],
            [{ has: ["ref"] }, parts.ref],
            [{ has: ["external"] }, parts.external],
            [{ has: ["var"] }, parts.var],
          ],
          { expect: `a colour: a reference (with modifiers), an external, a var or one of ${KEYWORDS.join(", ")}` },
        );
      },
      { atomic: true },
    ),
);

/**
 * The string case of a structured slot. 0.1 wrote these kinds as CSS strings: they are gone, so a string is `"none"`
 * (where the kind has it) or, in JSON, an alias; anything else says what to write instead.
 */
export const structuredString = (source: Source, o: { kind: string; none: boolean; write: string }) =>
  str({
    pattern: new RegExp(`^(?:${o.none ? "none" : "(?!)"}${source === "json" ? `|${ALIAS_BODY}` : ""})$`),
    what: o.none ? 'the string "none"' : "a reference",
    patternMsg: (v): IssueText =>
      BRACED.test(v)
        ? literalText(v, source)
        : { problem: `a CSS string is not ${/^[aeiou]/.test(o.kind) ? "an" : "a"} ${o.kind}: ${JSON.stringify(v)}`, fix: `write ${o.write}${o.none ? ', or "none"' : ""}`, code: "shape.old-spelling" },
    tsType: [...(o.none ? ['"none"'] : []), ...(source === "json" ? ["`{${string}}`"] : [])].join(" | ") || "never",
  });

/** A list is no form on a slot whose kind is one object (an animation, a keyframes block): each gets its own name. `example` is two such names. */
export const oneObject = (what: string, example: string): ChoiceOptions["typeHint"] => (v) => (Array.isArray(v) ? `${what} is one object; give each its own name (${example})` : undefined);

/** A non-empty list of `item`: a slot's list of layers. */
export const layerList = (item: AnyNode, what: string, write: string, o: Omit<ArrOptions, "minItems"> = {}) =>
  arr(item, { ...o, minItems: { n: 1, msg: { problem: `an empty list of ${what}`, fix: `list at least one, or ${write}`, code: "shape.empty" } } });

/**
 * The reserved-names row of a structured kind: `reserved` are its identifying keys (the ones that make an object a
 * value of the kind: a token may not be named so), `fields` all its field names, each with a message that says what a
 * value needs (Q564: a field such as `inset` or `delay` stays a free token name).
 */
export const fieldRow = (kind: string, fields: readonly string[], reserved: readonly string[], needs: string, example: string, noun = kind): ReservedRow => ({
  names: reserved,
  noun,
  why: `a field of the ${kind} kind`,
  field: true,
  messages: Object.fromEntries(fields.map((n) => [n, { problem: `"${n}" is a field of the ${kind} kind`, fix: `a ${kind} value is one object with ${needs} (${example}); to name a token, pick another name` }])),
});
