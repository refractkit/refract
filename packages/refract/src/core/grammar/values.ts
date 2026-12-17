// The seven value forms (A0002.6) and the reference rule (A0002.7, R-IN-5): literal, `{ ref }`, derivation, `join`,
// `{ external }`, `{ var }`, `{ local }`, plus JSON's alias string `"{path}"` and `{ literal }`. Built per source
// (TS or JSON: only JSON reads the alias string) and per place (a token value, or a component declaration where
// `local` is allowed and a derivation is not). Each value object is atomic: a child theme replaces it whole.
// Shape only: whether a path names a token, `var(` in a literal and a literal equal to a path are the model's
// (M1.T2.S5, M1.T2.S6). Argument shapes per function are M1.T3.S0's; here an argument is any value-like data.
import { arr, atomic, bool, choice, def, nearest, num, obj, opt, rec, req, str, unknown } from "../schema/builder.js";
import type { AnyNode, Case, DefNode, IssueText, StrNode } from "../schema/builder.js";
import { name } from "./names.js";

/** Where a theme comes from: only JSON reads `"{path}"` as a reference (Q248). */
export type Source = "ts" | "json";
/** A token value (derivations allowed, no `local`) or a component declaration (`local`, no derivation). */
export type Place = "token" | "css";

const SEG = "[A-Za-z0-9][A-Za-z0-9_-]*";
/** A token path: names joined by dots. Whether it names a token is the model's check. */
export const PATH = new RegExp(`^${SEG}(\\.${SEG})*$`);
/** JSON's alias string: exactly `{` + a path + `}` (DTCG's form). */
export const ALIAS = new RegExp(`^\\{(${SEG}(?:\\.${SEG})*)\\}$`);
/** The path of an alias string, or undefined. */
export const parseAlias = (s: string): string | undefined => ALIAS.exec(s)?.[1];

/** The functions core and the colour subsystem ship (A0002.6, Q239). The `functions` hook adds to them at M2.1. */
export const FUNCTIONS = ["alpha", "contrast", "adjust", "shift", "multiply", "add", "pow", "round"] as const;

/** The value-form keys: an object with one of them is a value, never the token or entry form (A0002.5). */
export const VALUE_KEYS = ["ref", "join", "external", "var", "local", "literal"] as const;

const literalText = (v: string, source: Source): IssueText => {
  const path = parseAlias(v);
  if (path !== undefined && source === "ts") return { problem: `${JSON.stringify(v)} is JSON's alias form`, fix: `write ref(${JSON.stringify(path)})`, code: "ref.alias-in-ts" };
  return {
    problem: `${JSON.stringify(v)} reads as an alias, but ${JSON.stringify(v.slice(1, -1))} is not a token path`,
    fix: `write a path of names joined by dots (${source === "ts" ? 'ref("colors.accent")' : '"{colors.accent}"'}), or { literal: ${JSON.stringify(v)} } for the text`,
    code: "ref.alias-form",
  };
};

/** A string literal. In JSON an alias string is a reference; in TS it is an error naming `ref()`. A wholly braced non-path is an error in both. */
export const stringLiteral = (source: Source, also?: { not: RegExp; msg: (v: string) => IssueText; what: string }): StrNode => {
  const base = source === "json" ? `(?:\\{${SEG}(?:\\.${SEG})*\\}$|(?!\\{[^{}]*\\}$))` : "(?!\\{[^{}]*\\}$)";
  // `also` adds a form the string may not take (a bare name where a token is meant), with its own message.
  return str({
    pattern: new RegExp(`^${also ? `(?!(?:${also.not.source})$)` : ""}${base}`),
    what: also?.what ?? "a string",
    patternMsg: (v) => (also && new RegExp(`^(?:${also.not.source})$`).test(v) ? also.msg(v) : literalText(v, source)),
  });
};

const path = (what: string): StrNode =>
  str({
    pattern: PATH,
    what,
    patternMsg: (v) => {
      const alias = parseAlias(v);
      return alias !== undefined
        ? { problem: `${JSON.stringify(v)} has braces`, fix: `write ${JSON.stringify(alias)} (a path, no braces)` }
        : { problem: `${JSON.stringify(v)} is not a token path`, fix: "write names joined by dots (colors.neutral.900)" };
    },
  });

const DERIVATION_HERE: IssueText = {
  problem: "a derivation is not written in a declaration",
  fix: 'give it a token (colors.shade: alpha("colors.ink", 0.1)) and ref() that token here',
  code: "value.derivation-place",
};
const DERIVATION_IN_JOIN: IssueText = {
  problem: "a derived value in a join is given its own token first",
  fix: 'add a token (colors.shade: alpha("colors.ink", 0.1)) and ref() it in the join',
  code: "value.derivation-place",
};
const LOCAL_HERE: IssueText = {
  problem: "local() reads a component variable: it is written only in a component's declarations",
  fix: "write the value here, or ref() a token",
  code: "value.local-place",
};
const DERIVATION_OVER: IssueText = {
  problem: "a derivation names a theme token as its source",
  fix: 'give the external or var its own token (colors.parent: { external: "colors.brand" }), then derive over ref("colors.parent")',
  code: "value.derivation-place",
};
const EMPTY_JOIN: IssueText = { problem: "an empty join", fix: "write its parts, or a literal", code: "shape.empty" };
const VALUE = "a value: a literal, a reference, a derivation, a join, an external or a var";

export interface ValueForms {
  /** The choice cases of a value at this place, in test order; a token adds its slot's structured cases and the token form after them. */
  cases: readonly Case[];
  /** A value and nothing else (a `when` value, a `var` fallback). */
  value: DefNode;
}

const memo = new Map<string, ValueForms>();

/** The value forms for a source and a place. Each def is made once per (source, place), so an emitter meets one node per name. */
export function valueForms(source: Source, place: Place): ValueForms {
  const key = `${source}:${place}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const P = place === "css" ? "Css" : "";
  const lit = stringLiteral(source);

  const refOnly = (msg: IssueText) => atomic(obj({ ref: req(path("a token path")) }, { what: "a reference", where: "a reference", retired: { modifiers: msg } }));
  const literalObj = atomic(obj({ literal: req(str()) }, { what: "a literal", where: "a literal (keys: literal)" }));
  const external = atomic(
    obj({ external: req(path("a token path of the parent theme")) }, { what: "an external reference", where: "an external reference (keys: external)", retired: { modifiers: DERIVATION_OVER } }),
  );
  const local =
    place === "css"
      ? atomic(obj({ local: req(name()) }, { what: "a component variable", where: "a local read (keys: local)" }))
      : atomic(obj({}, { what: "a value", retired: { local: LOCAL_HERE } }));

  // A value and nothing else: the recursion point of `var` fallbacks.
  const value: DefNode = def(`${P}Value`, () => choice(cases, { expect: VALUE }), { atomic: true });
  const varName = str({
    pattern: /^--[A-Za-z0-9_-]+$/,
    what: "a custom property name",
    patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a custom property name`, fix: `write it with its dashes (${JSON.stringify(`--${v.replace(/^-*/, "")}`)})` }),
  });
  const varRef = atomic(obj({ var: req(varName), fallback: opt(value) }, { what: "a foreign variable", where: "a foreign variable (keys: var, fallback)", retired: { modifiers: DERIVATION_OVER } }));

  // An argument of a modifier: value-like data (argument shapes per function are M1.T3.S0's).
  const arg: DefNode = def(
    "ModifierArg",
    () =>
      choice(
        [
          [{ type: "string" }, lit],
          [{ type: "number" }, num()],
          [{ type: "boolean" }, bool()],
          [{ type: "array" }, arr(arg)],
          [{ has: ["ref"] }, derivation],
          [{ has: ["external"] }, external],
          [{ has: ["var"] }, varRef],
          [{ has: ["join"] }, join],
          [{ has: ["local"] }, local],
          [{ type: "object" }, rec(name(), arg)],
        ],
        { expect: "an argument: a number, a string, a reference, a list or an object of them" },
      ),
    { atomic: true },
  );
  const modifier = choice(
    FUNCTIONS.map((f): Case => [{ has: [f] }, obj({ [f]: req(arg) }, { what: `the ${f} modifier`, where: `the ${f} modifier (one function per entry)` })]),
    {
      expect: `a modifier: one function with its arguments (${FUNCTIONS.join(", ")})`,
      typeHint: (v) => {
        const keys = v !== null && typeof v === "object" && !Array.isArray(v) ? Object.keys(v) : [];
        const near = keys.length === 1 ? nearest(keys[0]!, FUNCTIONS) : undefined;
        return near ? `did you mean "${near}"?` : "write { alpha: 0.5 } (one function per entry)";
      },
    },
  );
  const derivation: AnyNode =
    place === "token"
      ? atomic(obj({ ref: req(path("a token path")), modifiers: opt(arr(modifier)) }, { what: "a reference", where: "a reference (keys: ref, modifiers)" }))
      : refOnly(DERIVATION_HERE);

  // A nested join is accepted and flattened by the build (A0002.6).
  const join: DefNode = def(
    `${P}Join`,
    () =>
      obj(
        {
          join: req(
            arr(
              choice(
                [
                  [{ type: "string" }, lit],
                  [{ type: "number" }, num()],
                  [{ has: ["join"] }, join],
                  [{ has: ["ref"] }, refOnly(DERIVATION_IN_JOIN)],
                  [{ has: ["external"] }, external],
                  [{ has: ["var"] }, varRef],
                  [{ has: ["local"] }, local],
                  [{ has: ["literal"] }, literalObj],
                ],
                { expect: `a part: a string, a number, a reference, an external, a var${place === "css" ? ", a local" : ""} or a nested join` },
              ),
              { minItems: { n: 1, msg: EMPTY_JOIN } },
            ),
          ),
        },
        { what: "a join", where: "a join (keys: join)" },
      ),
    { atomic: true },
  );

  const cases: Case[] = [
    [{ type: "string" }, lit],
    [{ type: "number" }, num()],
    // Light/dark pairs (M1.T1.S14) and list kinds (shadow layers, gradient stops: M1.T1.S8) are read loosely until then;
    // a declaration has no pair (its list values come with the property catalogue, M1.T1.S7).
    ...(place === "token" ? [[{ type: "array" }, arr(unknown())] as Case] : []),
    [{ has: ["ref"] }, derivation],
    [{ has: ["join"] }, join],
    [{ has: ["external"] }, external],
    [{ has: ["var"] }, varRef],
    [{ has: ["local"] }, local],
    [{ has: ["literal"] }, literalObj],
  ];
  const out: ValueForms = { cases, value };
  memo.set(key, out);
  return out;
}
