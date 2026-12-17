// The literal forms of the simple kinds (step 72 section 1, 73d): a keyword list, a number range, an easing, a free
// string. A kind's slot passes `literalOf(…)` to `token(kind, { literal })`; it replaces the string, number and list
// cases of the shared value forms, and every reference form stays as it was. Built once per source. Shape only.
import { nearest, num, str } from "../schema/builder.js";
import type { AnyNode, Case, ChoiceOptions, IssueText, NumOptions } from "../schema/builder.js";
import { ALIAS, literalText, stringLiteral } from "./values.js";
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
  str({
    pattern: new RegExp(`^(?:${o.body}${source === "json" ? `|${ALIAS_BODY}` : ""})$`),
    what: o.what,
    patternMsg: (v) => (BRACED.test(v) ? literalText(v, source) : o.msg(v)),
    tsType: source === "json" ? `${o.tsType} | ${ALIAS_TS}` : o.tsType,
  });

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
const EASING_WORDS = ["linear", "ease", "ease-in", "ease-out", "ease-in-out", "step-start", "step-end"] as const;
const STEP_POSITIONS = ["jump-start", "jump-end", "jump-none", "jump-both", "start", "end"] as const;
const EASING_BODY = [
  alt(EASING_WORDS),
  `cubic-bezier\\(\\s*${N}\\s*,\\s*${N}\\s*,\\s*${N}\\s*,\\s*${N}\\s*\\)`,
  `steps\\(\\s*[1-9][0-9]*\\s*(?:,\\s*(?:${alt(STEP_POSITIONS)})\\s*)?\\)`,
  "linear\\([^()]*\\S[^()]*\\)",
].join("|");

/** An easing: a keyword, `cubic-bezier(x1, y1, x2, y2)`, `steps(n[, position])` or `linear(…)`. The `animation.easing` slot and the structured fields read this one. */
export const easingString = memo((source) =>
  literalString(source, {
    body: EASING_BODY,
    what: "an easing",
    tsType: `${quoted(EASING_WORDS)} | \`cubic-bezier(\${string})\` | \`steps(\${string})\` | \`linear(\${string})\``,
    msg: (v) => {
      if (/^cubic-bezier\(/.test(v)) return { problem: `${JSON.stringify(v)} is not a cubic-bezier`, fix: 'cubic-bezier takes four numbers ("cubic-bezier(0.2, 0, 0, 1)")' };
      if (/^steps\(/.test(v)) return { problem: `${JSON.stringify(v)} is not a steps easing`, fix: `write steps(n) or steps(n, <position>) with n a whole number from 1 (positions: ${list(STEP_POSITIONS)})` };
      if (/^linear\(/.test(v)) return { problem: `${JSON.stringify(v)} is not a linear() easing`, fix: 'write the stops inside the parentheses ("linear(0, 0.25, 1)")' };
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
