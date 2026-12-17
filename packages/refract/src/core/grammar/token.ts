// The token form (A0002.5, A0003.3): a value (the shorthand for `{ base }`) or `{ base?, modes?, when?, …extras,
// …children }`; a child is a value or `{ base, modes?, when?, $description?, $extensions? }` with no children of its
// own; a mode table is mode → value → entry, and an entry is a value or `{ base?, modes?, when?, …generator keys }`,
// recursive. A group's entry may carry its children's values (mode-first, Q236); that a child named there exists
// beside the group's base, and that no value is set in both places, are the model's (M1.T2.S4).
// The discriminator: an object with a value-form key is a value; any other object is the token or entry form.
import { atomic, choice, def, obj, opt, rec, req, str } from "../schema/builder.js";
import { tokenWhen } from "./conditions.js";
import type { AnyNode, Case, DefNode, IssueText, ObjNode, Path, Prop } from "../schema/builder.js";
import type { LiteralResult } from "./literals.js";
import { META } from "./meta.js";
import { name, tokenName } from "./names.js";
import type { ReservedRow } from "./names.js";
import { pairOf, valueForms } from "./values.js";
import type { Source } from "./values.js";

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
  /** The kind's name, for messages. */
  kind?: string;
  /** Set where the kind's values are not strings (a keyword, a number, a structured value): a `join` there is an error. Absent: a join is a value. */
  noJoin?: true;
  /** What a child holding only keys of the kind's own gets, instead of "one level too deep" (the kind's message for a misplaced field or offset). */
  childHint?: (keys: string[], path: Path) => IssueText | undefined;
  /** Extra reserved-name rows for the slot's token, child and entry names (the colour extras `palette`, `step`, `harmony`). */
  reserved?: readonly ReservedRow[];
  /** The message for a reserved key the slot doesn't take (`fontWeight takes no scale`), by the key and the path it was written at. */
  denied?: (v: string, path: Path) => IssueText | undefined;
  /** Extra reserved-name rows for a child's and an entry's names only (the colour extra `on`: `colors.on` stays an ordinary token). */
  childReserved?: readonly ReservedRow[];
}

const CORE = ["base", "modes", "when"] as const;
const VALUE = "a value: a literal, a reference, a derivation, a join, an external or a var";

export interface TokenNodes {
  token: DefNode;
  child: DefNode;
  entry: DefNode;
  childEntry: DefNode;
}

const memo = new WeakMap<Slot, Map<Source, TokenNodes>>();

// Q550: an empty form is an error in a theme; a child theme may write `{}` (it changes nothing).
const empty = (problem: string, fix: string) => ({ n: 1, msg: { problem, fix, code: "shape.empty" } satisfies IssueText, inPartial: false as const });
const EMPTY_ENTRY = empty("an empty mode entry", "write the value under this mode, or remove it");

/** A mode table: mode → value → entry (ADR 0003 decision 3). */
const modesOf = (entry: AnyNode): ObjNode =>
  rec(
    name(),
    rec(name(), entry, { kebabUnique: true, what: "the values of a mode (value → entry)", minProps: empty("an empty mode", 'add a value (theme: { dark: "#111" }), or remove it') }),
    { kebabUnique: true, what: "a modes table (mode → value → entry)", minProps: empty("an empty modes table", 'add mode → value → entry (modes: { theme: { dark: "#111" } }), or remove it') },
  );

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

/** `{ join }` on a kind whose values are not strings (Q565): an error with the fix. */
const joinDenied = (kind: string): IssueText => ({
  problem: `a ${kind} value is not a string, so a join does not build it`,
  fix: "write the value, or ref() a token",
  code: "shape.wrong-form",
});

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
  const custom = Boolean(own || slot.structured || slot.noJoin);
  const fromForms = (c: Case): Case => {
    const t = c[0];
    if ("has" in t && t.has.includes("join") && slot.noJoin) return [t, atomic(obj({}, { what: "a value", retired: { join: joinDenied(slot.kind ?? "this") } }))];
    // `{ literal }` goes through the slot's own string check (Q565), unless that check takes any text.
    if ("has" in t && t.has.includes("literal") && own?.text) return [t, def(`${P}Literal`, () => obj({ literal: req(own.text!) }, { what: "a literal", where: "a literal (keys: literal)" }), { atomic: true })];
    return c;
  };
  const listCase = (c: Case): boolean => "type" in c[0] && c[0].type === "array";
  const plain = (c: Case): boolean => "type" in c[0] && (c[0].type === "string" || c[0].type === "number" || c[0].type === "array");
  const shared = (own ? forms.cases.filter((c) => !plain(c)) : forms.cases).map(fromForms);
  const ownCases = own?.cases ?? [];
  const lists = ownCases.some(listCase) || own?.pair === false;
  // A light/dark pair: two of the slot's own values (a list kind has its list, and a kind may say a list is no form).
  const item = def(`${P}PairItem`, () => choice([...ownCases, ...shared.filter((c) => !listCase(c))], { expect: VALUE }), { atomic: true });
  const pair: Case[] = own && !lists ? [[{ type: "array" }, pairOf(item)]] : [];
  const cases: Case[] = [...ownCases, ...pair, ...shared, ...(slot.structured ?? [])];
  const typeHint = own?.typeHint;
  const value = custom ? def(`${P}Value`, () => choice(cases, { expect: VALUE, typeHint }), { atomic: true }) : forms.value;
  // Each value test leads to the one value def, so the types read `Value | { …token form }`.
  const pre: Case[] = cases.map(([t]): Case => [t, value]);
  // A token's `when` holds breakpoint values (Q366, M1.T1.S6). A `when` value is a value (Q357).
  const when = tokenWhen(value, `${P}When`);
  const entryExtras = slot.entryExtras ?? {};
  const extras = slot.extras ?? {};
  const childKey = tokenName([...(slot.reserved ?? []), ...(slot.childReserved ?? [])], slot.denied);

  const childEntry: DefNode = def(`${P}ChildEntry`, () =>
    choice(
      [...pre, [{ type: "object" }, obj({ base: opt(value), modes: opt(modesOf(childEntry)), when: opt(when), ...entryExtras }, { what: "a mode entry", where: "a mode entry (keys: base, modes, when)", minProps: EMPTY_ENTRY })]],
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
            { base: opt(value), modes: opt(modesOf(entry)), when: opt(when), ...entryExtras },
            {
              rest: { key: childKey, value: childEntry, near: [...CORE, ...Object.keys(entryExtras)] },
              kebabUnique: true,
              minProps: EMPTY_ENTRY,
              what: "a mode entry",
              where: "a mode entry (keys: base, modes, when, or the token's children)",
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
              ...META,
              ...(slot.childExtras ?? {}),
            },
            { what: "a child token", where: "a child token (keys: base, modes, when, $description, $extensions; a child has no children of its own)", allUnknown: (keys, path) => fieldHint(slot, keys, path) ?? tooDeep(keys, path) },
          ),
        ],
      ],
      { expect: "a value or a child token", typeHint },
    ),
  );
  // A number as the whole token, where the kind takes it only inside a token form (a palette step).
  const bare: Case[] = own?.bareNumber ? [[{ type: "number" }, str({ what: own.bareNumber.what, typeHint: () => own.bareNumber!.fix })]] : [];
  const token: DefNode = def(`${P}Token`, () =>
    choice(
      [
        ...bare,
        ...pre,
        [
          { type: "object" },
          obj(
            { base: opt(value), modes: opt(modesOf(entry)), when: opt(when), ...META, ...extras },
            {
              rest: { key: childKey, value: child, near: [...CORE, ...Object.keys(extras)] },
              kebabUnique: true,
              what: "a token",
              minProps: empty("an empty token", 'write its value (colors.brand: "#0a5"), or remove it'),
            },
          ),
        ],
      ],
      { expect: "a value or a token", typeHint },
    ),
  );
  const out: TokenNodes = { token, child, entry, childEntry };
  bySlot.set(source, out);
  return out;
}
