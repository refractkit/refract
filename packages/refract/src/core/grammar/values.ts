// The seven value forms (A0002.6) and the reference rule (A0002.7, R-IN-5): literal, `{ ref }`, derivation, `join`,
// `{ external }`, `{ var }`, `{ local }`, plus JSON's alias string `"{path}"` and `{ literal }`. Built per source
// (TS or JSON: only JSON reads the alias string) and per place (a token value, or a component declaration where
// `local` is allowed and a derivation is not). Each value object is atomic: a child theme replaces it whole.
// Shape only: whether a path names a token, `var(` in a literal and a literal equal to a path are the model's
// (M1.T2.S5, M1.T2.S6). Argument shapes per function: step 72 section 4.
import { arr, choice, def, nearest, num, obj, oneOf, opt, reads, req, str } from "../schema/builder.js";
import type { AnyNode, Case, CheckSink, DefNode, IssueText, NumOptions, Path, StrNode } from "../schema/builder.js";
import type { PathSegment } from "../schema/path.js";
import { CORE_FUNCTIONS } from "../core-registry.js";
import type { ArgumentSpec, FunctionSpec, RangeSpec } from "../subsystem.js";
import { name } from "./names.js";
import { hasOwn } from "../is-obj.js";

/** Where a theme comes from: only JSON reads `"{path}"` as a reference. */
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

// ---- the functions the grammar reads (M1.T3.S5, Q623)
// The modifier case is built from the function table (core's four and every subsystem's, `rawThemeOf` installs them), one `argument` schema per function; the grammar holds no
// function name and no argument shape of its own. A function with no `argument` has no shape to check and is not a case.

/** Every function the grammar has been composed with, by name (the model reads a function's argument form from here). */
const KNOWN: Record<string, FunctionSpec> = { ...CORE_FUNCTIONS };
let active: Readonly<Record<string, FunctionSpec>> = CORE_FUNCTIONS;

/** Installs the function table the next compositions read (core's and the subsystems'); called by `rawThemeOf`. */
export function useFunctions(table: Readonly<Record<string, FunctionSpec>>): void {
  active = table;
  Object.assign(KNOWN, table);
}

/** How a function's argument becomes the model's `derive`: `operand` is one value (`args: [base, operand]`), `params` an object of numbers, `candidates` a list or `{ candidates, method? }`. A function with no schema reads as `operand`. */
export function deriveShape(fn: string): "operand" | "params" | "candidates" {
  const form = hasOwn(KNOWN, fn) ? KNOWN[fn]!.argument?.form : undefined;
  return form === "keys" ? "params" : form === "candidates" ? "candidates" : "operand";
}

/** The value-form keys: an object with one of them is a value, never the token or entry form. */
export const VALUE_KEYS = ["ref", "join", "external", "var", "local", "literal"] as const;

export const literalText = (v: string, source: Source): IssueText => {
  const path = parseAlias(v);
  if (path !== undefined && source === "ts") return { problem: `${JSON.stringify(v)} is JSON's alias form`, fix: `write ref(${JSON.stringify(path)})`, code: "ref.alias-in-ts" };
  return {
    problem: `${JSON.stringify(v)} reads as an alias, but ${JSON.stringify(v.slice(1, -1))} is not a token path`,
    fix: `write a path of names joined by dots (${source === "ts" ? 'ref("colors.accent")' : '"{colors.accent}"'}), or { literal: ${JSON.stringify(v)} } for the text`,
    code: "ref.alias-form",
  };
};

/** A string that is the path of a token written where a value goes (`colors.ink`, not `ink`): path-shaped, whether or not the theme has the token. */
export const PATH_LIKE = /^[A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9][A-Za-z0-9_-]*)+$/;
/** The one message for a token path written as a string, in the spelling of the source; its `edit` is the reference. Shared by the shape check of a typed slot and the model's literal pass. */
export const literalPathText = (v: string, source: Source): IssueText => ({
  problem: `${JSON.stringify(v)} is a token path written as a string, and a string is a literal`,
  fix: `write ${source === "ts" ? `ref(${JSON.stringify(v)})` : `{ "ref": ${JSON.stringify(v)} } or ${JSON.stringify(`{${v}}`)}`} to read the token; for the text itself write { literal: ${JSON.stringify(v)} }`,
  code: "ref.literal-path",
  edit: { value: { ref: v } },
});

/** A string literal. In JSON an alias string is a reference; in TS it is an error naming `ref()`. A wholly braced non-path is an error in both. */
export const stringLiteral = (source: Source, also?: { not: RegExp; msg: (v: string) => IssueText; what: string }): StrNode => {
  const base = source === "json" ? `(?:\\{${SEG}(?:\\.${SEG})*\\}$|(?!\\{[^{}]*\\}$))` : "(?!\\{[^{}]*\\}$)";
  // `also` adds a form the string may not take (a bare name where a token is meant), with its own message.
  const node = str({
    pattern: new RegExp(`^${also ? `(?!(?:${also.not.source})$)` : ""}${base}`),
    what: also?.what ?? "a string",
    patternMsg: (v) => (also && new RegExp(`^(?:${also.not.source})$`).test(v) ? also.msg(v) : literalText(v, source)),
  });
  return source === "json" ? reads("alias", node) : reads("literal", node);
};

/** A token path; `ts` marks the `ref` of a value object, typed by the generated `TokenPath` (an `external` path is the parent's: `ts` false). */
export const tokenPath = (what: string, ts = true): StrNode => {
  const node = str({
    pattern: PATH,
    what,
    tsPath: ts,
    patternMsg: (v) => {
      const alias = parseAlias(v);
      return alias !== undefined
        ? { problem: `${JSON.stringify(v)} has braces`, fix: `write ${JSON.stringify(alias)} (a path, no braces)` }
        : { problem: `${JSON.stringify(v)} is not a token path`, fix: "write names joined by dots (colors.neutral.900)" };
    },
  });
  // a `ref` names a token of this theme; an `external` path (`ts` false) is the parent's, not a read here
  return ts ? reads("token", node) : node;
};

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

const pairText = (n: number): IssueText => ({
  problem: `a light/dark pair has two values, got ${n}`,
  fix: "write both ([light, dark]), or put the values in a modes table (modes: { theme: { dark: … } })",
  code: "shape.wrong-form",
});
/** A light/dark pair: exactly two items, each `item` (the slot's own value, never a token form). Which mode they are is the model's. */
export const pairOf = (item: AnyNode) => reads("pair", arr(item, { minItems: { n: 2, msg: pairText }, maxItems: { n: 2, msg: pairText } }));

/** The properties whose list is written as one string, and the joiner (the others: "write one string"). */
const JOINERS: Readonly<Record<string, string>> = {
  margin: " ", padding: " ", inset: " ", gap: " ", borderRadius: " ", borderWidth: " ",
  transitionProperty: ", ", fontFamily: ", ", willChange: ", ",
};
const listFix = (v: readonly unknown[], property: PathSegment | undefined): string => {
  const joiner = typeof property === "string" && hasOwn(JOINERS, property) ? JOINERS[property] : undefined;
  if (joiner === undefined) return `${typeof property === "string" ? `${property} takes` : "this property takes"} one string, not a list: write one string`;
  const joined = v.every((x) => typeof x === "string" || typeof x === "number") ? ` (${JSON.stringify(v.join(joiner))})` : "";
  return `write one string with the items joined by ${JSON.stringify(joiner)}${joined}; only boxShadow, textShadow, backgroundImage, transition and animation take a list`;
};

/** A structured kind as the composed slices describe it: where its token lives, what a value is called, its identifying names and fields. */
export interface StructuredHint {
  where: string;
  noun: string;
  names: readonly string[];
  fields: readonly string[];
}
/**
 * What a `css` declaration says of a structured value where a value is expected: the hints are data of the composed slices (`SlotTable.structured`), carried on the
 * grammar's root (`hints`) and read from the check's sink. No hints (a node checked on its own): no hint text. Hints only; the check never reads them.
 */
const structuredFix = (v: unknown, sink: CheckSink | undefined): string | undefined => {
  const structured = (sink?.hints as readonly StructuredHint[] | undefined) ?? [];
  if (!isPlainObject(v)) return undefined;
  const keys = Object.keys(v);
  const hit = structured.find((h) => keys.some((k) => h.names.includes(k))) ?? structured.find((h) => keys.some((k) => h.fields.includes(k)));
  return hit ? `${/^[aeiou]/.test(hit.noun) ? "an" : "a"} ${hit.noun} is a token: add it under ${hit.where} and ref() it` : undefined;
};
const isPlainObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

export interface ValueForms {
  /** The choice cases of a value at this place, in test order; a token adds its slot's structured cases and the token form after them. */
  cases: readonly Case[];
  /** A value and nothing else (a `when` value, a `var` fallback). */
  value: DefNode;
  /** The shared forms by themselves, for a structured field that takes some of them (a shadow's `blur`: `ref`, `var`, `external`; no derivation, no `join`). */
  parts: {
    /** `{ ref }` with `modifiers` where the place allows a derivation (a token), else a reference alone. */
    ref: AnyNode;
    /** `{ ref }` alone, named `name` in the emitted types: `modifiers` is an error with this text. One def per name. */
    refOnly: (name: string, msg: IssueText, hint?: string) => AnyNode;
    external: AnyNode;
    var: AnyNode;
    /** The join value (a string-valued kind takes it). */
    join: AnyNode;
    /** One entry of a reference's `modifiers` list (a derivation function). */
    modifier: AnyNode;
    /** `{ literal }` with any text (a slot with its own string check builds its own). */
    literal: AnyNode;
  };
}

const memo = new Map<string, ValueForms>();

/** The value forms for a source and a place. Each def is made once per (source, place), so an emitter meets one node per name. */
export function valueForms(source: Source, place: Place): ValueForms {
  const key = `${source}:${place}:${Object.entries(active).filter((e) => e[1].argument).map((e) => e[0]).join(",")}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const P = place === "css" ? "Css" : "";
  const lit = stringLiteral(source);

  // Each shared form is a named def, so the emitted types write it once and every slot refers to it (Q567).
  const atomDef = (n: string, make: () => AnyNode) => def(n, make as () => never, { atomic: true });
  const refOnly = (n: string, msg: IssueText, hint?: string) => atomDef(n, () => obj({ ref: req(tokenPath("a token path")) }, { what: "a reference", where: "a reference", retired: { modifiers: msg }, ...(hint !== undefined && { typeHint: () => hint }) }));
  const literalObj = atomDef("Literal", () => obj({ literal: req(reads("literal-escaped", str())) }, { what: "a literal", where: "a literal (keys: literal)" }));
  const external = atomDef("External", () =>
    obj({ external: req(tokenPath("a token path of the parent theme", false)) }, { what: "an external reference", where: "an external reference (keys: external)", retired: { modifiers: DERIVATION_OVER } }),
  );
  const local =
    place === "css"
      ? atomDef("CssLocal", () => obj({ local: req(reads("local", name())) }, { what: "a component variable", where: "a local read (keys: local)" }))
      : atomDef("LocalDenied", () => obj({}, { what: "a value", retired: { local: LOCAL_HERE } }));

  // A value and nothing else: the recursion point of `var` fallbacks.
  // In a declaration a list is not a value form: only the list properties take one (`css.ts`), so any other says the string form.
  const listHint = (v: unknown, path: Path, sink?: CheckSink): string | undefined => {
    if (place !== "css") return undefined;
    if (Array.isArray(v)) return listFix(v, path[path.length - 1]);
    return structuredFix(v, sink);
  };
  const value: DefNode = def(`${P}Value`, () => choice(cases, { expect: VALUE, typeHint: listHint }), { atomic: true });
  const varName = reads("var-name", str({
    pattern: /^--(?!_)[A-Za-z0-9_-]+$/,
    tsType: "`--${string}`",
    what: "a custom property name",
    patternMsg: (v) => v.startsWith("--_")
      ? { problem: `${JSON.stringify(v)} starts with "--_", which the build reserves for the variables it generates`, fix: `read a component variable with local(${JSON.stringify(v.slice(3))}), or a theme token with ref(); a foreign variable is named without the underscore`, code: "name.reserved" }
      : ({ problem: `${JSON.stringify(v)} is not a custom property name`, fix: `write it with its dashes (${JSON.stringify(`--${v.replace(/^-*/, "")}`)})` }),
  }));
  const varRef = atomDef(`${P}Var`, () => obj({ var: req(varName), fallback: opt(value) }, { what: "a foreign variable", where: "a foreign variable (keys: var, fallback)", retired: { modifiers: DERIVATION_OVER } }));

  // The argument shapes come from the function table (`argument.form`): one set of schemas, codes and texts for the grammar and the evaluator.
  const argHint = (what: string, listFix?: string) => (v: unknown): string | undefined => {
    if (Array.isArray(v)) return listFix;
    const k = v !== null && typeof v === "object" ? Object.keys(v as object)[0] : undefined;
    return k && (["var", "external", "join", "local"] as string[]).includes(k)
      ? `give the ${k === "join" ? "join" : k} its own token (colors.parent: { ${k}: … }) and write ref() of that token here`
      : `write ${what}`;
  };
  const argAlias = (what: string) => {
    const node = str({
      pattern: source === "json" ? ALIAS : /^(?!)/,
      what,
      patternMsg: (v) => (/^\{[^{}]*\}$/.test(v) ? literalText(v, source) : { problem: `${JSON.stringify(v)} is a string, not ${what}`, fix: `write ${what}` }),
      tsType: source === "json" ? "`{${string}}`" : "never",
    });
    return source === "json" ? reads("alias", node) : node;
  };
  const refAlone = (n: string, msg: IssueText) => atomDef(n, () => obj({ ref: req(tokenPath("a token path")) }, { what: "a reference", where: "a reference (keys: ref)", retired: { modifiers: msg } }));
  const cap = (f: string): string => f[0]!.toUpperCase() + f.slice(1);
  const numOf = (r: RangeSpec | undefined): NumOptions => ({ ...(r?.min !== undefined && (r.exclusiveMin ? { gt: r.min } : { min: r.min })), ...(r?.max !== undefined && { max: r.max }) });
  const functions = Object.entries(active).filter((e): e is [string, FunctionSpec & { argument: ArgumentSpec }] => e[1].argument !== undefined);
  const argNode = (fn: string, schema: ArgumentSpec): DefNode => {
    const N = cap(fn);
    if (schema.form === "keys") {
      const keys = Object.keys(schema.keys);
      return atomDef(`${N}Arg`, () =>
        obj(Object.fromEntries(Object.entries(schema.keys).map(([k, r]) => [k, opt(num(numOf(r)))])), {
          what: schema.describe,
          where: `${schema.describe.replace(/:.*/, "")} (keys: ${keys.join(", ")})`,
          minProps: { n: 1, msg: { problem: `an empty ${fn} argument`, fix: `write at least one of ${keys.join(", ")}`, code: "shape.empty" } },
        }),
      );
    }
    if (schema.form === "candidates") {
      const own: IssueText = { problem: `a ${fn} candidate is a reference or a colour, not a derivation`, fix: "give the derived colour its own token and ref() it", code: "value.derivation-place" };
      const candidate = atomDef(`${N}Candidate`, () =>
        choice(
          [
            [{ type: "string" }, lit],
            [{ has: ["ref"] }, refAlone(`${N}CandidateReference`, own)],
          ],
          { expect: "a candidate: a reference or a colour", typeHint: argHint("a reference or a colour") },
        ),
      );
      const list = atomDef(`${N}Candidates`, () => arr(candidate, { minItems: { n: schema.min, msg: { problem: `${fn} needs at least ${schema.min} candidates`, fix: 'write two or more, such as [ref("colors.white"), "#111"]', code: "shape.empty" } } }));
      return atomDef(`${N}Arg`, () =>
        choice(
          [
            [{ type: "array" }, list],
            [{ type: "object" }, obj({ candidates: req(list), method: opt(oneOf([...schema.methods])), over: opt(atomDef(`${N}Over`, () => arr(refAlone(`${N}OverReference`, { problem: `a ${fn} background is a token`, fix: "give the derived colour its own token and ref() it", code: "value.derivation-place" }), { minItems: { n: 1, msg: { problem: `${fn}.over is empty`, fix: "list the other backgrounds as refs, or drop over", code: "shape.empty" } } }))) }, { what: `${fn} options`, where: `${fn} options (keys: candidates, method, over)` })],
          ],
          { expect: schema.describe },
        ),
      );
    }
    // operand: a number, an alias string (a length string where the operand takes the source's kind), a reference, a nested derivation where the schema allows one
    const own: IssueText = { problem: `${schema.derived ?? "a derived value"} gets its own token`, fix: "add a token for it and ref() it here", code: "value.derivation-place" };
    return atomDef(`${N}Arg`, () => {
      const cases: Case[] = [[{ type: "number" }, num(numOf(schema.range))]];
      if (schema.ref || schema.kind === "same") cases.push([{ type: "string" }, schema.kind === "same" ? lit : argAlias(schema.describe)]);
      if (schema.ref || schema.derivation) cases.push([{ has: ["ref"] }, schema.derivation ? derivation : refAlone(`${N}Reference`, own)]);
      return cases.length === 1 ? cases[0]![1] : choice(cases, { expect: schema.describe, typeHint: argHint(schema.describe, schema.fix) });
    });
  };
  const modifier = def("Modifier", () => choice(
    functions.map(([f, spec]): Case => [{ has: [f] }, obj({ [f]: req(argNode(f, spec.argument)) }, { what: `the ${f} modifier`, where: `the ${f} modifier (one function per entry)` })]),
    {
      expect: `a modifier: one function with its arguments (${functions.map(([f]) => f).join(", ")})`,
      typeHint: (v) => {
        const keys = v !== null && typeof v === "object" && !Array.isArray(v) ? Object.keys(v) : [];
        const near = keys.length === 1 ? nearest(keys[0]!, functions.map(([f]) => f)) : undefined;
        return near ? `did you mean "${near}"?` : "write { alpha: 0.5 } (one function per entry)";
      },
    },
  ));
  const derivation: AnyNode =
    place === "token"
      ? atomDef("Derivation", () => obj({ ref: req(tokenPath("a token path")), modifiers: opt(arr(modifier)) }, { what: "a reference", where: "a reference (keys: ref, modifiers)" }))
      : refOnly("CssReference", DERIVATION_HERE);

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
                  [{ has: ["ref"] }, refOnly("JoinReference", DERIVATION_IN_JOIN)],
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
    // A light/dark pair is two values (the slot's own forms replace this one in a slot with its own literal check); a
    // declaration has no pair (its list values come with the property catalogue, M1.T1.S7).
    ...(place === "token" ? [[{ type: "array" }, pairOf(def(`${P}PairItem`, () => choice(cases.filter(([t]) => !("type" in t && t.type === "array")), { expect: VALUE }), { atomic: true }))] as Case] : []),
    [{ has: ["ref"] }, derivation],
    [{ has: ["join"] }, join],
    [{ has: ["external"] }, external],
    [{ has: ["var"] }, varRef],
    [{ has: ["local"] }, local],
    [{ has: ["literal"] }, literalObj],
  ];
  const out: ValueForms = { cases, value, parts: { ref: derivation, refOnly, external, var: varRef, join, modifier, literal: literalObj } };
  memo.set(key, out);
  return out;
}
