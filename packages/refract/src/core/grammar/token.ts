// The token form (A0002.5, A0003.3): a value (the shorthand for `{ base }`) or `{ base?, modes?, when?, …extras,
// …children }`; a child is a value or `{ base, modes?, when?, $description?, $extensions? }` with no children of its
// own; a mode table is mode → value → entry, and an entry is a value or `{ base?, modes?, when?, …generator keys }`,
// recursive. A group's entry may carry its children's values (mode-first, Q236); that a child named there exists
// beside the group's base, and that no value is set in both places, are the model's (M1.T2.S4).
// The discriminator: an object with a value-form key is a value; any other object is the token or entry form.
import { arr, atomic, bool, choice, def, lit, obj, oneOf, opt, rec, req, str, unknown } from "../schema/builder.js";
import type { AnyNode, Case, DefNode, IssueText, ObjNode, Prop } from "../schema/builder.js";
import { META } from "./meta.js";
import { name, tokenName } from "./names.js";
import { valueForms } from "./values.js";
import type { Source } from "./values.js";

type Props = Readonly<Record<string, AnyNode | Prop>>;

/** What a slot adds to core's token form (A0002.5: a kind's keys come from its subsystem's slice). M1.T1.S8 supplies these. */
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
}

/** A0006.5: `ladder: true` is the default ladder; `ladder: {}` is an error with `true` as its fix. Field shapes are M1.T1.S8's. */
export const LADDER = choice(
  [
    [{ type: "boolean" }, lit(true, { msg: () => ({ problem: "ladder: false is not a setting", fix: "remove ladder (a colour has no ladder until it says so)" }) })],
    [{ type: "string" }, str({ what: "a seed colour" })],
    [
      { type: "object" },
      obj(
        { curve: opt(unknown()), labels: opt(unknown()), at: opt(unknown()), anchor: opt(unknown()) },
        {
          what: "a ladder",
          where: "a ladder (keys: curve, labels, at, anchor)",
          minProps: { n: 1, msg: { problem: "an empty ladder", fix: "write ladder: true for the default ladder (50–950)", code: "shape.empty" } },
        },
      ),
    ],
  ],
  { expect: "true, a seed colour or a ladder object" },
);

/**
 * Until M1.T1.S8's slices, each domain's token form takes its kind's keys loosely, so the goldens read. S8 replaces this
 * table (kind keys are per slot: `typography.fontSize` takes `scale`, `fontFamily` doesn't). A token's `at` map is
 * M1.T1.S14's (Q551: loose until then).
 */
export const PRE_SLICE: Readonly<Record<"colors" | "default", Slot>> = {
  colors: {
    name: "Color",
    extras: { ladder: opt(LADDER), palette: opt(name()), harmony: opt(unknown()), live: opt(bool()), at: opt(unknown()) },
    childExtras: { live: opt(bool()) },
    entryExtras: { ladder: opt(LADDER) },
  },
  default: {
    name: "",
    extras: { scale: opt(unknown()), unit: opt(oneOf(["px", "rem", "em"])), live: opt(bool()), fluid: opt(unknown()), at: opt(unknown()) },
    entryExtras: { scale: opt(unknown()) },
  },
};

/**
 * Slots whose values are structured kinds or structure settings (a shadow's layers, font faces, keyframes, layout
 * structures): read loosely until their slices (M1.T1.S8, S15) and the structure settings (M1.T1.S7) land.
 */
export const PRE_SLICE_OPAQUE: Readonly<Record<string, readonly string[]>> = {
  typography: ["fontFaces"],
  effects: ["shadow", "gradient"],
  animation: ["keyframes", "animations", "transitions"],
  layout: ["columns", "stacks", "grids", "container"],
};

const CORE = ["base", "modes", "when"] as const;
const VALUE = "a value: a literal, a reference, a derivation, a join, an external or a var";

export interface TokenNodes {
  token: DefNode;
  child: DefNode;
  entry: DefNode;
  childEntry: DefNode;
}

const memo = new WeakMap<Slot, Map<string, TokenNodes>>();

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

/** The token nodes of a domain's slot for a source. Made once per (slot, reserved names, source): domains sharing a slot share its types. */
export function tokenNodes(domain: string, source: Source, slot: Slot = domain === "colors" ? PRE_SLICE.colors : PRE_SLICE.default): TokenNodes {
  // Child names follow the domain's reserved rows (A0002.4): only `colors` adds its own.
  const key = `${domain === "colors"}:${source}`;
  const bySlot = memo.get(slot) ?? new Map<string, TokenNodes>();
  memo.set(slot, bySlot);
  const hit = bySlot.get(key);
  if (hit) return hit;
  const P = slot.name;
  const forms = valueForms(source, "token");
  const cases: Case[] = [...forms.cases, ...(slot.structured ?? [])];
  const value = slot.structured ? def(`${P || "Token"}Value`, () => choice(cases, { expect: VALUE }), { atomic: true }) : forms.value;
  // Each value test leads to the one value def, so the types read `Value | { …token form }`.
  const pre: Case[] = cases.map(([t]): Case => [t, value]);
  // A token's `when` holds breakpoint values (Q366); the `if` forms are M1.T1.S6's. A `when` value is a value (Q357).
  const when = arr(atomic(obj({ if: req(unknown()), value: req(value) }, { what: "a when entry", where: "a when entry (keys: if, value)" })));
  const entryExtras = slot.entryExtras ?? {};
  const extras = slot.extras ?? {};
  const childKey = tokenName(domain);

  const childEntry: DefNode = def(`${P}ChildEntry`, () =>
    choice(
      [...pre, [{ type: "object" }, obj({ base: opt(value), modes: opt(modesOf(childEntry)), when: opt(when), ...entryExtras }, { what: "a mode entry", where: "a mode entry (keys: base, modes, when)", minProps: EMPTY_ENTRY })]],
      { expect: "a value or a mode entry" },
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
      { expect: "a value or a mode entry" },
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
            { what: "a child token", where: "a child token (keys: base, modes, when, $description, $extensions; a child has no children of its own)", allUnknown: tooDeep },
          ),
        ],
      ],
      { expect: "a value or a child token" },
    ),
  );
  const token: DefNode = def(`${P}Token`, () =>
    choice(
      [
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
      { expect: "a value or a token" },
    ),
  );
  const out: TokenNodes = { token, child, entry, childEntry };
  bySlot.set(key, out);
  return out;
}
