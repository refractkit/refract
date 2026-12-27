// The literal forms of the simple kinds (step 72 section 1, 73d): a keyword list, a number range, an easing, a free
// string. A kind's slot passes `literalOf(…)` to `token(kind, { literal })`; it replaces the string, number and list
// cases of the shared value forms, and every reference form stays as it was. Built once per source. Shape only.
import { nearest, num, reads, str } from "../schema/builder.js";
import type { AnyNode, Case, ChoiceOptions, IssueText, NumOptions } from "../schema/builder.js";
import { ALIAS, literalPathText, literalText, PATH_LIKE, stringLiteral } from "./values.js";
import type { Source } from "./values.js";

const ALIAS_BODY = ALIAS.source.slice(1, -1);
const BRACED = /^\{[^{}]*\}$/;
const ALIAS_TS = "`{${string}}`";

const memo = <T>(make: (s: Source) => T): ((s: Source) => T) => {
  const m = new Map<Source, T>();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) m.set(s, (v = make(s)));
    return v;
  };
};

const list = (words: readonly string[]): string => words.join(", ");

/**
 * A string checked against `body` (a regex source matching the whole string). In JSON an alias string is a reference;
 * in TS a braced string is an error naming `ref()`. `msg` is the error for any other string.
 */
export const literalString = (source: Source, o: { body: string; what: string; msg: (v: string) => IssueText; tsType: string }) =>
  reads("literal", str({
    pattern: new RegExp(`^(?:${o.body}${source === "json" ? `|${ALIAS_BODY}` : ""})$`),
    what: o.what,
    patternMsg: (v) => (BRACED.test(v) ? literalText(v, source) : PATH_LIKE.test(v) ? literalPathText(v, source) : o.msg(v)),
    tsType: source === "json" ? `${o.tsType} | ${ALIAS_TS}` : o.tsType,
  }));

const alt = (words: readonly string[]): string => words.map((w) => w.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")).join("|");
const quoted = (words: readonly string[]): string => words.map((w) => JSON.stringify(w)).join(" | ");

/** One of `words`; a near miss names the nearest word. */
export const keywordString = (source: Source, words: readonly string[], what: string) =>
  literalString(source, {
    body: alt(words),
    what,
    tsType: quoted(words),
    msg: (v) => {
      const near = nearest(v, words);
      return { problem: `${JSON.stringify(v)} is not ${what}`, fix: near ? `did you mean "${near}"? (allowed: ${list(words)})` : `write one of: ${list(words)}` };
    },
  });

/** No string form: a JSON alias passes, any other string says what to write instead. */
export const noString = (source: Source, what: string, write: string) =>
  literalString(source, { body: "(?!)", what, tsType: "never", msg: (v) => ({ problem: `${JSON.stringify(v)} is a string: this slot takes ${what}`, fix: write }) });

/** A non-empty string (`fontFamily`'s stack). */
export const nonEmptyString = (source: Source, what: string, write: string) =>
  literalString(source, {
    body: "(?!\\{[^{}]*\\}$)(?=[\\s\\S]*\\S)[\\s\\S]*",
    what,
    tsType: "string",
    msg: (v) => ({ problem: `${JSON.stringify(v)} is an empty string`, fix: write }),
  });

// ---- easing

const N = "-?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)";
/** A number from 0 to 1 (the x of a cubic-bezier). */
const X = "(?:0(?:\\.[0-9]*)?|1(?:\\.0*)?|\\.[0-9]+)";
const PCT = `${N}%`;
const EASING_WORDS = ["linear", "ease", "ease-in", "ease-out", "ease-in-out", "step-start", "step-end"] as const;
const STEP_POSITIONS = ["jump-start", "jump-end", "jump-none", "jump-both", "start", "end"] as const;
// a linear() stop: a number with up to two percentages, the number first or last
const LINEAR_STOP = `(?:${N}(?:\\s+${PCT}){0,2}|${PCT}(?:\\s+${PCT})?\\s+${N})`;
const EASING_BODY = [
  alt(EASING_WORDS),
  `cubic-bezier\\(\\s*${X}\\s*,\\s*${N}\\s*,\\s*${X}\\s*,\\s*${N}\\s*\\)`,
  // jump-none needs two steps or more: one step has nothing between its ends
  `steps\\(\\s*[1-9][0-9]*\\s*(?:,\\s*(?:${alt(STEP_POSITIONS.filter((p) => p !== "jump-none"))})\\s*)?\\)`,
  "steps\\(\\s*(?:[2-9]|[1-9][0-9]+)\\s*,\\s*jump-none\\s*\\)",
  `linear\\(\\s*${LINEAR_STOP}(?:\\s*,\\s*${LINEAR_STOP})+\\s*\\)`,
].join("|");

/** An easing: a keyword, `cubic-bezier(x1, y1, x2, y2)`, `steps(n[, position])` or `linear(…)`. The `animation.easing` slot and the structured fields read this one. */
export const easingString = memo((source) =>
  literalString(source, {
    body: EASING_BODY,
    what: "an easing",
    tsType: `${quoted(EASING_WORDS)} | (string & {})`, // Q574: `string` in TS; the pattern stays in the check and the JSON Schema
    msg: (v) => {
      const args = /^cubic-bezier\(([^()]*)\)$/.exec(v)?.[1]?.split(",").map((a) => a.trim());
      if (args && args.length === 4 && args.every((a) => /^-?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(a)) && [0, 2].some((i) => Number(args[i]) < 0 || Number(args[i]) > 1))
        return { problem: `${JSON.stringify(v)} has an x outside 0–1: the x of a cubic-bezier is from 0 to 1`, fix: "write x1 and x2 from 0 to 1 (only the y values may go beyond, for an overshoot)" };
      if (/^cubic-bezier\(/.test(v)) return { problem: `${JSON.stringify(v)} is not a cubic-bezier`, fix: 'cubic-bezier takes four numbers ("cubic-bezier(0.2, 0, 0, 1)")' };
      if (/^steps\([^,)]*,\s*jump-none\s*\)$/.test(v)) return { problem: `${JSON.stringify(v)} has one step with jump-none`, fix: "jump-none needs 2 steps or more: write steps(2, jump-none), or another position" };
      if (/^steps\(/.test(v)) return { problem: `${JSON.stringify(v)} is not a steps easing`, fix: `write steps(n) or steps(n, <position>) with n a whole number from 1 (positions: ${list(STEP_POSITIONS)})` };
      if (/^linear\(/.test(v)) return { problem: `${JSON.stringify(v)} is not a linear() easing`, fix: 'write two stops or more, each a number and up to two percentages ("linear(0, 0.25 40%, 1)")' };
      const near = nearest(v, EASING_WORDS);
      return {
        problem: `${JSON.stringify(v)} is not an easing`,
        fix: near ? `did you mean "${near}"? (allowed: ${list(EASING_WORDS)}, cubic-bezier(…), steps(…), linear(…))` : `write one of: ${list(EASING_WORDS)}, cubic-bezier(x1, y1, x2, y2), steps(n), linear(…)`,
      };
    },
  }),
);

// ---- aspect ratio

const POSITIVE = "(?=[0.]*[1-9])(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)";
/** `"w / h"`: two positive numbers around a slash, spaces optional. */
export const ratioString = memo((source) =>
  literalString(source, {
    body: `\\s*${POSITIVE}\\s*\\/\\s*${POSITIVE}\\s*`,
    what: "a ratio",
    tsType: "`${number} / ${number}` | `${number}/${number}`",
    msg: (v) => ({ problem: `${JSON.stringify(v)} is not a ratio`, fix: 'write two positive numbers around a slash ("16 / 9"), or one number (1.5)' }),
  }),
);

// ---- length and time (M1.T1.S15)

/** The CSS length units a length string may end in. */
export const LENGTH_UNITS = [
  "px", "rem", "em", "%", "vw", "vh", "vi", "vb", "vmin", "vmax", "svw", "svh", "lvw", "lvh", "dvw", "dvh", "svmin", "svmax", "lvmin", "lvmax", "dvmin", "dvmax",
  "cqw", "cqh", "cqi", "cqb", "cqmin", "cqmax", "ch", "ex", "cap", "ic", "lh", "rlh", "rex", "rch", "fr", "pt", "pc", "cm", "mm", "in", "Q",
] as const;
/** The CSS time units. */
export const TIME_UNITS = ["ms", "s"] as const;
/** Keywords a length string may be (the sizes and borders a length slot holds). */
const LENGTH_KEYWORDS = ["auto", "none", "normal", "stretch", "thin", "medium", "thick", "fit-content", "min-content", "max-content", "inherit", "initial", "unset", "revert", "revert-layer"] as const;
// Any `<ident>(…)` function passes (`minmax(0, 1fr)`, `fit-content(20rem)`, `anchor-size(width)`): what it computes is the browser's.
// Parentheses balance to four levels, which a regex (and so JSON Schema) can say.
const GROUP = ((): string => {
  let inner = "[^()]*";
  for (let i = 0; i < 3; i++) inner = `(?:[^()]|\\(${inner}\\))*`;
  return inner;
})();
const FUNCTION_BODY = `-?[A-Za-z][A-Za-z0-9-]*\\(${GROUP}\\)`;
const DIM = "[+-]?(?:[0-9]+(?:\\.[0-9]+)?|\\.[0-9]+)";
const NUMBER_ONLY = /^[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/;
const withUnit = (v: string): { n: string; unit: string; spaced: boolean } | undefined => {
  const m = /^([+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+))(\s*)([A-Za-z%]+)$/.exec(v.trim());
  return m ? { n: m[1]!, unit: m[3]!, spaced: m[2] !== "" } : undefined;
};
const sentence = (parts: string[]): string => (parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} or ${parts[parts.length - 1]!}`);
const dimension = (units: readonly string[], what: string, o: { zero: boolean; keywords: readonly string[]; number: string; quoted: (n: string) => string; /** Keywords the pattern takes but the message does not suggest (a slot may refuse them). */ unlisted?: readonly string[] }) =>
  memo((source: Source) => {
    const body = [`${DIM}(?:${alt(units)})`, ...(o.zero ? ["[+-]?0"] : []), FUNCTION_BODY, ...(o.keywords.length > 0 ? [alt(o.keywords)] : [])].join("|");
    const unitList = `${units.slice(0, 7).join(" ")}${units.length > 7 ? " …" : ""}`;
    return literalString(source, {
      body,
      what,
      // The string is `string` in TS (Q574): the pattern stays in the check and the JSON Schema. Keywords are completion hints.
      tsType: o.keywords.length > 0 ? `${quoted(o.keywords)} | (string & {})` : "string",
      msg: (v) => {
        const escape = `write { literal: ${JSON.stringify(v)} } to print it as written`;
        if (NUMBER_ONLY.test(v.trim())) return { problem: `${JSON.stringify(v)} is a number in quotes, not ${what}`, fix: o.quoted(v.trim()) };
        const bad = withUnit(v);
        const known = bad && units.includes(bad.unit);
        if (bad && known && bad.spaced) return { problem: `${JSON.stringify(v)} has a space before its unit`, fix: `did you mean "${bad.n}${bad.unit}"?` };
        const near = bad && !known ? nearest(bad.unit, units) : undefined;
        const write = sentence([
          `write a number with a unit (${unitList})`,
          ...(o.zero ? ["0"] : []),
          `a function (${["calc()", "clamp()", "min()", "max()", "var()", "env()"].join(", ")}, any name(…))`,
          ...(o.keywords.length > 0 ? [`a keyword (${o.keywords.filter((k) => !o.unlisted?.includes(k)).slice(0, 4).join(", ")}, …)`] : []),
          escape,
        ]);
        return { problem: `${JSON.stringify(v)} is not ${what}`, fix: near && bad ? `did you mean "${bad.n}${near}"? (${write})` : write };
      },
    });
  });

/** A length string: a number with a CSS length unit, `0`, a function form (`calc(`, `clamp(`, …) or a keyword (`auto`, `none`, …). */
export const lengthString = dimension(LENGTH_UNITS, "a length", { zero: true, keywords: LENGTH_KEYWORDS, unlisted: ["auto", "none", "normal", "stretch", "thin", "medium", "thick", "fit-content", "min-content", "max-content"], number: "length", quoted: (n) => `write the number ${n}, or "${n}px" with a unit` });
/** A line height string: a length or `normal`; a bare number is a number, not a string. */
export const lineHeightString = dimension(LENGTH_UNITS, "a line height", { zero: true, keywords: ["normal"], number: "line height", quoted: (n) => `write the number ${n} (printed bare), or a number with a unit ("${n}rem")` });
/** A time string: a number with `ms` or `s`, or a function form. */
export const timeString = dimension(TIME_UNITS, "a time", { zero: false, keywords: [], number: "time", quoted: (n) => `write "${n}ms" with a unit, or the number ${n} (milliseconds)` });

// ---- the literal option

export interface LiteralSpec {
  /** The string case, for a source. */
  string: (source: Source) => AnyNode;
  /** The number case, with the bounds; absent: a number is an error saying `numberFix`. */
  number?: NumOptions;
  /** The fix for a number where the slot takes none. */
  numberFix?: string;
  /** The fix for a list where the slot takes none (a font stack is one string, not a pair); absent: a list is the light/dark pair. */
  listFix?: string;
  /**
   * A number is a value only inside a token form (a colour's palette step, `{ palette: "violet", base: 400 }`): written
   * as the whole token (`colors.brand: 42`) it is an error saying `fix`.
   */
  bareNumber?: { what: string; fix: string };
  /** The text of `{ literal }` is any string (the slot's string case is not a closed set). Default: the string case checks it. */
  anyText?: true;
}

/** What a kind's `literal` hands the token form: its own plain cases, and how the rest of the value forms follow them. */
export interface LiteralResult {
  /** The kind's own string and number cases; reference forms stay the shared ones. A list case only where the kind is a list kind. */
  cases: readonly Case[];
  /** The fix for a value no case takes (a number where the slot takes none, a list where it is not a form). */
  typeHint?: ChoiceOptions["typeHint"];
  /** `false`: the slot has no light/dark pair (a list kind has its list, the others say why). Default: the pair of the slot's own values. */
  pair?: false;
  /** See `LiteralSpec.bareNumber`. */
  bareNumber?: { what: string; fix: string };
  /** The node `{ literal }` holds: absent, any string (the escape for text that reads as an alias). */
  text?: AnyNode;
}

/**
 * The `literal` of a simple kind: its string case, its number case (or none). A light/dark pair is two items of these
 * (the token form builds it, `token.ts`; which mode each is, is the model's (M1.T2)). One function per kind, so slots of one
 * kind share their types.
 */
export const literalOf = (spec: LiteralSpec): ((source: Source) => LiteralResult) => {
  const make = memo((source: Source): LiteralResult => {
    const string = spec.string(source);
    const cases: Case[] = [[{ type: "string" }, string]];
    if (spec.number) cases.push([{ type: "number" }, num(spec.number)]);
    const { numberFix, listFix } = spec;
    const hint = (v: unknown): string | undefined => (typeof v === "number" && !spec.number ? numberFix : Array.isArray(v) ? listFix : undefined);
    return { cases, ...((numberFix || listFix) && { typeHint: hint }), ...(listFix && { pair: false as const }), ...(!spec.anyText && { text: string }), ...(spec.bareNumber && { bareNumber: spec.bareNumber }) };
  });
  return make;
};

/** Any string (a length, a stack): the shared string literal. */
export const anyString = (source: Source): AnyNode => stringLiteral(source);
