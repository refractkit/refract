// The token form (A0002.5, A0003.3): a value (the shorthand for `{ base }`) or `{ base?, modes?, when?, …extras,
// …children }`; a child is a value or `{ base, modes?, when?, $description?, $extensions? }` with no children of its
// own; a mode table is mode → value → entry, and an entry is a value or `{ base?, modes?, when?, …generator keys }`,
// recursive. A group's entry may carry its children's values (mode-first, Q236); that a child named there exists
// beside the group's base, and that no value is set in both places, are the model's (M1.T2.S4).
// The discriminator: an object with a value-form key is a value; any other object is the token or entry form.
import { atomic, choice, def, num, obj, opt, reads, rec, req, str, testHolds } from "../schema/builder.js";
import type { Issue, NumOptions, RefineIssue } from "../schema/builder.js";
import { tokenWhen } from "./conditions.js";
import { fluidReference } from "./fluid.js";
import type { AnyNode, Case, DefNode, IssueText, ObjNode, Path, Prop, StrNode } from "../schema/builder.js";
import type { LiteralResult } from "./literals.js";
import { marked } from "./marks.js";
import { META } from "./meta.js";
import { kebab } from "../names/index.js";
import { invalid, name, RESERVED, tokenName } from "./names.js";
import type { ReservedRow } from "./names.js";
import { pairOf, valueForms, VALUE_KEYS } from "./values.js";
import type { Source } from "./values.js";
import { isObj } from "../is-obj.js";

export type Props = Readonly<Record<string, AnyNode | Prop>>;

/** What a slot adds to core's token form (A0002.5: a kind's keys come from its subsystem's slice), resolved for a source by `core/subsystem.ts`. */
export interface Slot {
  /** The prefix of the slot's type names (`Color` → `ColorToken`, `ColorEntry`): domains with one slot share its types. */
  name: string;
  /** Keys of the token form beside `base`, `modes`, `when` (`ladder`, `live`, `palette`, `scale`, `unit`). */
  extras?: Props;
  /** Keys of a child token in token form beside its five (`live` on a colour child). */
  childExtras?: Props;
  /** Keys of a mode entry beside `base`, `modes`, `when` (a generator's data under a mode: `ladder`, `scale`). */
  entryExtras?: Props;
  /** Cases read as a value before the token form: an object in the shape of the slot's structured kind (a shadow layer). */
  structured?: readonly Case[];
  /**
   * The slot's own plain cases (`"none"`, a list of layers), replacing the string, number and list cases of the shared
   * forms; `typeHint` is the fix for a value no case takes; the light/dark pair is built from them (`LiteralResult`).
   */
  literal?: LiteralResult;
  /** The slot's values may be steps of a named scale: `{ step }` is a value form, and a number or a step needs the key `needs` in its token (A0002.5). */
  steps?: StepSpec;
  /** Extras whose value is the slot's child token (`on`): a value, or `{ base, modes?, when?, at? }`; also written in a mode entry. */
  asChild?: readonly string[];
  /** The kind's name, for messages. */
  kind?: string;
  /** The model's name for the kind, when it is not `kind` (`color` for `colour`). */
  model?: string;
  /** Keys of the token that are settings of how it reads (`live`, `unit`, the key naming a palette), not generators. */
  settings?: readonly string[];
  /** Set where the kind's values are not strings (a keyword, a number, a structured value): a `join` there is an error. Absent: a join is a value. */
  noJoin?: true;
  /** What a child holding only keys of the kind's own gets, instead of "one level too deep" (the kind's message for a misplaced field or offset). */
  childHint?: (keys: string[], path: Path) => IssueText | undefined;
  /** Extra reserved-name rows for the slot's token, child and entry names (the colour extras `palette`, `step`, `harmony`). */
  reserved?: readonly ReservedRow[];
  /** The message for a reserved key the slot doesn't take (`fontWeight takes no scale`), by the key and the path it was written at. */
  denied?: (v: string, path: Path) => IssueText | undefined;
  /** A scaled length slot: a reference in its values may carry `fluid` (one token between two steps, Q486). */
  fluid?: true;
  /** The key of the token's seed (`ladder`): a bare value over a token written with it re-seeds (ADR 0002 d9, Q351). */
  seed?: string;
  /** The key of the seed's settings object where a merge keeps the parent's first seed over a re-seed (see `ObjOptions.seedKeep`). */
  seedKeep?: string;
  seedKeepWith?: (parentSettings: unknown, parentSeed: string) => Readonly<Record<string, unknown>> | undefined;
  /** Extra reserved-name rows for a child's and an entry's names only (the colour extra `on`: `colors.on` stays an ordinary token). */
  childReserved?: readonly ReservedRow[];
}

/** What a slot says of its steps: the token key that names the scale, the message when it is missing, the bounds of a step number. */
export interface StepSpec {
  needs: string;
  problem: string;
  fix: string;
  number: NumOptions;
}

const CORE = ["base", "modes", "when"] as const;
/** A child named like one of the slot's own keys (`scale`, `ladder`) gets the near-key warning only when what it holds has the form that key takes (a number is not a `scale` object, so `stale: 0.6` is a token). A misspelt core key (`mode`, `bsae`) warns whatever it holds. */
const nearFitsOf = (extras: Record<string, AnyNode | Prop>) => (near: string, v: unknown): boolean => {
  const x = extras[near];
  const node = x && "node" in x ? (x as Prop).node : (x as AnyNode | undefined);
  if (node === undefined) return true;
  const issues: Issue[] = [];
  node.check(v, [], issues);
  return issues.length === 0;
};
const VALUE = "a value: a literal, a reference, a derivation, a join, an external or a var";

export interface TokenNodes {
  token: DefNode;
  child: DefNode;
  entry: DefNode;
  childEntry: DefNode;
}

const WHEN_RANGE: IssueText = { problem: "", fix: 'write when: [{ if: { at: { min: "md" } }, value: … }] (a range is a when entry)', code: "name.invalid" };
const BASE_KEY = { problem: 'the value below every breakpoint is the token\'s base, not an at key', fix: "write base: … beside at" };
/** A breakpoint key of an `at` map: a name; a container query, a range or a length is refused with where it goes (A0004.4, Q366). */
const atKey = reads("at-key", str({
  pattern: /^(?![0-9.]+(?:px|rem|em|vw)?$)[A-Za-z0-9][A-Za-z0-9_-]*$/,
  what: "a breakpoint name",
  notIn: ["base", ...RESERVED.everyName.names],
  notInMsg: (v) => (v === "base" ? { ...BASE_KEY, code: "name.reserved" } : { problem: `${JSON.stringify(v)} is reserved here`, fix: "rename it", code: "name.reserved" }),
  patternMsg: (v) =>
    v.startsWith("@")
      ? { problem: `${JSON.stringify(v)} is a container query, and a token's at map holds breakpoints only`, fix: `a container query lives on a part (at: { ${JSON.stringify(v)}: … } on a part)`, code: "name.invalid" }
      : /^[<>]/.test(v) || /^[0-9.]+(?:px|rem|em|vw)?$/.test(v)
        ? /^[0-9.]+(?:px|rem|em|vw)?$/.test(v)
          ? { problem: `${JSON.stringify(v)} is a width, and a token's at key is a breakpoint name`, fix: "declare it: breakpoints: { tablet: 700 }, then at: { tablet: … }", code: "name.invalid" }
          : { ...WHEN_RANGE, problem: `${JSON.stringify(v)} is a range, and an at key is a breakpoint name` }
        : invalid(v),
}));

/** The `at` key of a slot that reserves names (typography's `fontFaces`): those names get the reserved-name text. */
const atKeyOf = (rows: readonly ReservedRow[]): StrNode => {
  const reserved = rows.flatMap((r) => r.names.map((n) => [n, r.messages?.[n]] as const));
  const names = reserved.map(([n]) => n);
  return str({
    ...atKey.opts,
    notIn: [...(atKey.opts.notIn ?? []), ...names],
    notInMsg: (v, path) => {
      const hit = reserved.find(([n]) => kebab(n) === kebab(v))?.[1];
      return hit ? { ...hit, code: hit.code ?? "name.reserved" } : atKey.opts.notInMsg!(v, path);
    },
  });
};

const memo = new WeakMap<Slot, Map<Source, TokenNodes>>();
/** The slot each token node was made for: the model's default walk (M1.T2.S4) finds a theme's tokens by the grammar's own marks, not by domain names. */
const SLOTS = new WeakMap<AnyNode, Slot>();
/** The slot a grammar node is the token form of, or undefined for any other node. */
export const slotOfToken = (n: AnyNode): Slot | undefined => SLOTS.get(n);

// Q550: an empty form is an error in a theme; a child theme may write `{}` (it changes nothing).
const empty = (problem: string, fix: string) => ({ n: 1, msg: { problem, fix, code: "shape.empty" } satisfies IssueText, inPartial: false as const });
const EMPTY_ENTRY = empty("an empty mode entry", "write the value under this mode, or remove it");

/** A mode table: mode → value → entry (ADR 0003 decision 3). */
const modesOf = (entry: AnyNode): ObjNode =>
  reads("mode", rec(
    name(),
    rec(name(), entry, { kebabUnique: true, what: "the values of a mode (value → entry)", minProps: empty("an empty mode", 'add a value (theme: { dark: "#111" }), or remove it') }),
    { kebabUnique: true, what: "a modes table (mode → value → entry)", minProps: empty("an empty modes table", 'add mode → value → entry (modes: { theme: { dark: "#111" } }), or remove it') },
  ));

/** Q549: a child holding only names is a group one level too deep (depth is token → child). */
const tooDeep = (keys: string[], path: readonly (string | number)[]): IssueText => {
  const own = String(path[path.length - 1]);
  const shown = keys.slice(0, 3).map((k) => JSON.stringify(`${own}-${k}`));
  return {
    problem: `${JSON.stringify(own)} holds ${keys.length === 1 ? "a name" : "names"} (${keys.slice(0, 3).join(", ")}${keys.length > 3 ? ", …" : ""}): a child has no children of its own (depth is token → child)`,
    fix: `write them on the token as ${shown.join(", ")}${keys.length > 3 ? ", …" : ""}, or give ${JSON.stringify(own)} a base`,
    code: "shape.too-deep",
  };
};

/** A child holding a structured kind's field but not its required key (`fade: { property: "opacity" }`): the kind's own message, not "too deep". */
const fieldHint = (slot: Slot, keys: string[], path: Path): IssueText | undefined => {
  const own = slot.childHint?.(keys, path);
  if (own) return own;
  for (const r of slot.reserved ?? []) {
    if (!r.field) continue;
    const k = keys.find((x) => r.messages?.[x]);
    if (k) return { ...r.messages![k]!, code: "shape.wrong-form" };
  }
  return undefined;
};

/** A child holding a key that only a token owns (`hover: { palette: "violet" }`): the reserved-name text, not "one level too deep". */
const ownKey = (slot: Slot, keys: string[]): IssueText | undefined => {
  for (const r of [...(slot.reserved ?? []), ...(slot.childReserved ?? [])]) {
    if (r.field) continue;
    const k = keys.find((x) => r.messages?.[x]);
    if (k) return { ...r.messages![k]!, code: r.messages![k]!.code ?? "name.reserved" };
  }
  return undefined;
};

/** `{ join }` on a kind whose values are not strings (Q565): an error with the fix. */
const joinDenied = (kind: string): IssueText => ({
  problem: `a ${kind} value is not a string, so a join does not build it`,
  fix: "write the value, or ref() a token",
  code: "shape.wrong-form",
});

const isStep = (v: unknown): boolean => typeof v === "number" || (isObj(v) && "step" in v && !VALUE_KEYS.some((k) => k in v));

/**
 * The places of a colour token that hold a step without the token naming a palette (the token's `base`, a pair, its `modes`
 * entries, `when` and `at` values, its children and theirs). Resolving a step against the palette is the model's.
 */
function stepsNeedingScale(steps: StepSpec, extraKeys: readonly string[]): (v: Record<string, unknown>) => readonly RefineIssue[] {
  const own = new Set<string>(["base", "modes", "when", "at", "$description", "$extensions", ...extraKeys]);
  return (token) => {
    if (token[steps.needs] !== undefined) return [];
    const text: IssueText = { problem: steps.problem, fix: steps.fix, code: "shape.wrong-form" };
    const out: RefineIssue[] = [];
    const value = (v: unknown, path: (string | number)[]): void => {
      if (Array.isArray(v)) v.forEach((x, i) => value(x, [...path, i]));
      else if (isStep(v)) out.push({ path, text });
      else if (isObj(v) && !VALUE_KEYS.some((k) => k in v)) form(v, path);
    };
    const form = (f: Record<string, unknown>, path: (string | number)[]): void => {
      if (f["base"] !== undefined) value(f["base"], [...path, "base"]);
      if (isObj(f["modes"]))
        for (const [m, vs] of Object.entries(f["modes"])) if (isObj(vs)) for (const [n, e] of Object.entries(vs)) value(e, [...path, "modes", m, n]);
      if (Array.isArray(f["when"])) f["when"].forEach((w, i) => isObj(w) && w["value"] !== undefined && value(w["value"], [...path, "when", i, "value"]));
      if (isObj(f["at"])) for (const [k, x] of Object.entries(f["at"])) value(x, [...path, "at", k]);
      for (const [k, x] of Object.entries(f)) if (!own.has(k) && x !== undefined) value(x, [...path, k]);
    };
    form(token, []);
    return out;
  };
}

/**
 * A mode entry that carries children's values (mode-first, Q236) on a token with no base of its own: the grammar refuses it (ADR 0003
 * decision 3: the children a mode entry names must exist beside the group's base). A token whose seed key holds a value has a base.
 */
function modeFirstNeedsBase(slot: Slot, own: readonly string[], tokenKeys: readonly string[]): (v: Record<string, unknown>) => readonly RefineIssue[] {
  const isValueObj = (e: Record<string, unknown>): boolean => VALUE_KEYS.some((k) => k in e) || (slot.steps !== undefined && "step" in e) || slot.structured?.some(([t]) => testHolds(t, e)) === true;
  return (token) => {
    if (token["base"] !== undefined && token["base"] !== null) return [];
    if (slot.seed !== undefined && token[slot.seed] !== undefined) return [];
    // a group of named steps with no base takes the table on the group (Q1379): each key must be a child, which the build checks (build.token-mode-adds)
    if (Object.keys(token).some((k) => token[k] !== undefined && !own.includes(k) && !tokenKeys.includes(k) && !k.startsWith("$"))) return [];
    const out: RefineIssue[] = [];
    const entry = (e: unknown, path: (string | number)[]): void => {
      if (!isObj(e) || isValueObj(e) || e["base"] !== undefined) return; // an entry with its own base is a value of the token; the build checks its children
      for (const [k, x] of Object.entries(e)) {
        if (x === undefined) continue;
        if (k === "modes" && isObj(x)) {
          for (const [m, vs] of Object.entries(x)) if (isObj(vs)) for (const [n, c] of Object.entries(vs)) entry(c, [...path, "modes", m, n]);
        } else if (!own.includes(k) && !["$description", "$extensions"].includes(k))
          out.push({ path: [...path, k], text: { problem: `${k} is written under a mode, but this token has no base: its children are not a group a mode can reach`, fix: `give the token a base (the group's own value), or write ${k}'s values in its own modes table`, code: "shape.wrong-form" } });
      }
    };
    if (isObj(token["modes"])) for (const [m, vs] of Object.entries(token["modes"])) if (isObj(vs)) for (const [n, c] of Object.entries(vs)) entry(c, ["modes", m, n]);
    return out;
  };
}

/** The token nodes of a slot for a source. Made once per (slot, source): slots that share a resolved `Slot` share its types. */
export function tokenNodes(slot: Slot, source: Source): TokenNodes {
  const bySlot = memo.get(slot) ?? new Map<Source, TokenNodes>();
  memo.set(slot, bySlot);
  const hit = bySlot.get(source);
  if (hit) return hit;
  const P = slot.name;
  const forms = valueForms(source, "token");
  const own = slot.literal;
  // A slot with its own literal check, or one that takes no join, builds its own value def; the others share the one def of the forms.
  const custom = Boolean(own || slot.structured || slot.noJoin || slot.steps || slot.fluid);
  const fromForms = (c: Case): Case => {
    const t = c[0];
    if ("has" in t && t.has.includes("join") && slot.noJoin) return [t, atomic(obj({}, { what: "a value", retired: { join: joinDenied(slot.kind ?? "this") } }))];
    // `{ literal }` goes through the slot's own string check (Q565), unless that check takes any text.
    if ("has" in t && t.has.includes("literal") && own?.text) return [t, def(`${P}Literal`, () => obj({ literal: req(reads("literal-escaped", own.text!)) }, { what: "a literal", where: "a literal (keys: literal)" }), { atomic: true })];
    if ("has" in t && t.has.includes("ref") && slot.fluid) return [t, fluidReference(forms, source)];
    return c;
  };
  const listCase = (c: Case): boolean => "type" in c[0] && c[0].type === "array";
  const plain = (c: Case): boolean => "type" in c[0] && (c[0].type === "string" || c[0].type === "number" || c[0].type === "array");
  const shared = (own ? forms.cases.filter((c) => !plain(c)) : forms.cases).map(fromForms);
  const ownCases = own?.cases ?? [];
  const lists = ownCases.some(listCase) || own?.pair === false;
  // A light/dark pair: two of the slot's own values (a list kind has its list, and a kind may say a list is no form).
  // A palette step `{ step }` (the colour slot): a value form before the token form; a number is read as a step by the slot's number case.
  const stepNode = slot.steps
    ? def(
        `${P}Step`,
        () =>
          obj(
            {
              step: req(
                choice(
                  [
                    [{ type: "number" }, num(slot.steps!.number)],
                    [{ type: "string" }, str({ pattern: /^[\s\S]+$/, what: "a step label", patternMsg: () => ({ problem: "a step label is not empty", fix: 'write the label ({ step: "750a" })' }) })],
                  ],
                  { expect: "a step: a number, or a label in a string" },
                ),
              ),
            },
            { what: "a step", where: "a step (keys: step)" },
          ),
        { atomic: true },
      )
    : undefined;
  const stepCases: Case[] = stepNode ? [[{ has: ["step"], only: true }, stepNode]] : [];
  const item = def(`${P}PairItem`, () => choice([...ownCases, ...shared.filter((c) => !listCase(c)), ...stepCases], { expect: VALUE }), { atomic: true });
  const pair: Case[] = own && !lists ? [[{ type: "array" }, pairOf(item)]] : [];
  const cases: Case[] = [...ownCases, ...pair, ...shared, ...stepCases, ...(slot.structured ?? [])];
  const typeHint = own?.typeHint;
  const value = custom ? def(`${P}Value`, () => choice(cases, { expect: VALUE, typeHint }), { atomic: true }) : forms.value;
  // Each value test leads to the one value def, so the types read `Value | { …token form }`.
  const pre: Case[] = cases.map(([t]): Case => [t, value]);
  // A token's `when` holds breakpoint values (Q366, M1.T1.S6). A `when` value is a value (Q357).
  const when = tokenWhen(value, `${P}When`);
  // A token's `at` map (A0002.12, Q425): breakpoint → value, the same values `when` holds. A container query lives on a part.
  const at = def(`${P}At`, () =>
    rec(slot.reserved?.some((r) => r.root) ? atKeyOf(slot.reserved.filter((r) => r.root)) : atKey, value, { what: "an at map (breakpoint → value)", minProps: empty("an empty at map", 'write a breakpoint and its value (at: { md: 24 }), or remove it') }),
  );
  const entryKeys0 = slot.entryExtras ?? {};
  const asChild = slot.asChild ?? [];
  const entryExtras: Record<string, AnyNode | Prop> = { ...entryKeys0 };
  const extras: Record<string, AnyNode | Prop> = { ...(slot.extras ?? {}) };
  const entryKeys = Object.keys(entryKeys0).map((k) => `, ${k}`).join("") + asChild.map((k) => `, ${k}`).join("");
  const childKeys = Object.keys(slot.childExtras ?? {}).map((k) => `, ${k}`).join("");
  const childKey = tokenName([RESERVED.tokenChild, ...(slot.reserved ?? []), ...(slot.childReserved ?? [])], slot.denied);

  const childEntry: DefNode = def(`${P}ChildEntry`, () =>
    choice(
      [...pre, [{ type: "object" }, obj({ base: opt(value), modes: opt(modesOf(childEntry)), when: opt(when), at: opt(at), ...entryKeys0 }, { what: "a mode entry", where: `a mode entry (keys: base, modes, when, at${Object.keys(entryKeys0).map((k) => `, ${k}`).join("")})`, minProps: EMPTY_ENTRY, unknownMsg: (key) => ownKey(slot, [key]) })]],
      { expect: "a value or a mode entry", typeHint },
    ),
  );
  const entry: DefNode = def(`${P}Entry`, () =>
    choice(
      [
        ...pre,
        [
          { type: "object" },
          obj(
            { base: opt(value), modes: opt(modesOf(entry)), when: opt(when), at: opt(at), ...entryExtras },
            {
              rest: { key: childKey, value: childEntry, near: [...CORE, ...Object.keys(entryExtras)], nearFits: nearFitsOf(entryExtras) },
              kebabUnique: true,
              minProps: EMPTY_ENTRY,
              what: "a mode entry",
              where: `a mode entry (keys: base, modes, when, at${entryKeys}, or the token's children)`,
            },
          ),
        ],
      ],
      { expect: "a value or a mode entry", typeHint },
    ),
  );
  const child: DefNode = def(`${P}Child`, () =>
    choice(
      [
        ...pre,
        [
          { type: "object" },
          obj(
            {
              base: req(value, "a child token in token form has a base (colors.accent.hover: { base: …, modes: … })"),
              modes: opt(modesOf(childEntry)),
              when: opt(when),
              at: opt(at),
              ...META,
              ...(slot.childExtras ?? {}),
            },
            marked({ what: "a child token", where: `a child token (keys: base, modes, when, at, $description, $extensions${childKeys}; a child has no children of its own)`, unknownMsg: (key) => ownKey(slot, [key]), allUnknown: (keys, path) => fieldHint(slot, keys, path) ?? ownKey(slot, keys) ?? tooDeep(keys, path) }),
          ),
        ],
      ],
      { expect: "a value or a child token", typeHint },
    ),
  );
  // An extra that is a child token (`on`): the child form, in the token and in a mode entry (a role's dark `on`).
  for (const k of asChild) {
    extras[k] = opt(child);
    entryExtras[k] = opt(child);
  }
  // A number as the whole token, where the kind takes it only inside a token form (a palette step): the bare forms refuse
  // a number, a lone `{ step }` and a pair that holds one. A child theme takes them (the merge decides): `partial()` is the full value.
  const bareNode: AnyNode | undefined = own?.bareNumber ? { ...str({ what: own.bareNumber.what, typeHint: () => own.bareNumber!.fix }), partial: () => value } : undefined;
  const isStepTest = (t: Case[0]): boolean => "has" in t && t.has.includes("step");
  const isNumberTest = (t: Case[0]): boolean => "type" in t && t.type === "number";
  const bare: Case[] = bareNode ? [[{ type: "number" }, bareNode], ...(stepNode ? [[{ has: ["step"], only: true }, bareNode] as Case] : [])] : [];
  // The same for a pair as the whole token: [600, 300] needs a palette, so its items are colours.
  const bareItem = bareNode ? def(`${P}BarePairItem`, () => choice([...ownCases.filter(([t]) => !isNumberTest(t)), ...shared.filter((c) => !listCase(c))], { expect: VALUE }), { atomic: true }) : undefined;
  const barePair: Case[] = bareItem && !lists ? [[{ type: "array" }, ({ ...pairOf(bareItem), partial: () => pair[0]![1] } as AnyNode)]] : [];
  // What the bare token reads besides those: every colour value but a number, a step and a pair (the types say so too).
  const bareValue = bareNode ? def(`${P}BareValue`, () => choice(cases.filter(([t]) => !isNumberTest(t) && !isStepTest(t) && !listCase([t, value])), { expect: VALUE, typeHint }), { atomic: true }) : undefined;
  const preToken: Case[] = bareValue ? cases.filter(([t]) => !isNumberTest(t) && !isStepTest(t) && !("type" in t && t.type === "array")).map(([t]): Case => [t, bareValue]) : pre;
  const token: DefNode = def(`${P}Token`, () =>
    choice(
      [
        ...bare,
        ...barePair,
        ...preToken,
        [
          { type: "object" },
          obj(
            { base: opt(value), modes: opt(modesOf(entry)), when: opt(when), at: opt(at), ...META, ...extras },
            marked({
              rest: { key: childKey, value: child, near: [...CORE, ...Object.keys(extras)], nearFits: nearFitsOf(extras) },
              kebabUnique: true,
              ...(slot.seed !== undefined && { seed: slot.seed }),
              ...(slot.seedKeep !== undefined && { seedKeep: slot.seedKeep }),
              ...(slot.seedKeepWith !== undefined && { seedKeepWith: slot.seedKeepWith }),
              what: "a token",
              refine: ((first, second) => (v: Record<string, unknown>) => [...first(v), ...(second ? second(v) : [])])(
                modeFirstNeedsBase(slot, [...CORE, "at", ...Object.keys(entryKeys0)], Object.keys(extras)),
                stepNode ? stepsNeedingScale(slot.steps!, [...Object.keys(extras), ...Object.keys(slot.childExtras ?? {}), ...Object.keys(entryExtras)].filter((k) => !asChild.includes(k))) : undefined,
              ),
              minProps: empty("an empty token", 'write its value (colors.brand: "#0a5"), or remove it'),
            }),
          ),
        ],
      ],
      { expect: "a value or a token", typeHint },
    ),
  );
  const out: TokenNodes = { token, child, entry, childEntry };
  SLOTS.set(token, slot);
  bySlot.set(source, out);
  return out;
}
