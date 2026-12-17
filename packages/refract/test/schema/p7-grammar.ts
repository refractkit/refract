// A small test grammar shaped like the P7 S2 probe's slice, built with core's schema builder. Texts are the probe's.
import { arr, atomic, choice, def, kind, lit, num, obj, opt, rec, req, str, unknown } from "../../src/core/schema/index";
import type { Case, IssueText, SchemaNode, Test } from "../../src/core/schema/index";

export const NAME = /^[A-Za-z0-9_-]+$/;
const nameMsg = (v: string): IssueText =>
  v.includes(".") ? { problem: `${JSON.stringify(v)} has a dot`, fix: `names have no dots; write "${v.replace(/\./g, "-")}"` } : { problem: `${JSON.stringify(v)} is not a name`, fix: `a name is letters, digits, "-" and "_"` };
export const name = () => str({ pattern: NAME, patternMsg: nameMsg });
const tokenName = str({
  pattern: NAME,
  patternMsg: nameMsg,
  notIn: ["base", "default", "mixins", "ratio", "px"],
  notInMsg: (v) => ({
    problem: `"${v}" is reserved inside a domain (${v === "base" || v === "default" ? "a grammar key" : v === "mixins" ? "the mixins key" : "a generated child token"})`,
    fix: "rename the token",
  }),
});
const variantName = str({ pattern: NAME, patternMsg: nameMsg, notIn: ["base"], notInMsg: () => ({ problem: `"base" is a grammar key, not a variant name`, fix: "rename the variant" }) });
const meta = { $description: opt(str()), $extensions: opt(rec(str(), unknown(), { mapNull: false })) };
const T = (type: "string" | "number" | "object" | "array"): Test => ({ type });
const HAS = (...keys: string[]): Test => ({ has: keys });

const Modifier: SchemaNode = atomic(
  def("Modifier", () =>
    choice(
      [
        [HAS("alpha"), obj({ alpha: num({ min: 0, max: 1, rangeMsg: (v) => ({ problem: "alpha is 0–1", ...(v > 1 && v <= 100 && { fix: `for ${v} %, write ${v / 100}` }) }) }) })],
        [HAS("shift"), obj({ shift: num() })],
      ],
      { expect: "one function: alpha, shift" },
    ),
  ),
);
const Ref = atomic(def("Ref", () => obj({ ref: str(), modifiers: opt(arr(Modifier)) }, { what: "a reference" })));
const External = atomic(def("External", () => obj({ external: str() })));
const SHARED: Case[] = [[HAS("ref"), Ref], [HAS("external"), External]];

const tupleHint = (v: unknown) => (Array.isArray(v) && v.length >= 3 && v.every((x) => typeof x === "number") ? `colours are strings; write "rgb(${v.join(" ")})"` : undefined);
export const Colour = kind("Colour", [[T("string"), str()], ...SHARED], {
  expect: "a colour string, { ref } or { external }",
  typeHint: tupleHint,
});

const Pin = atomic(def("LadderPin", () => choice([[T("object"), obj({ l: num({ min: 0, max: 100 }), c: opt(num()), h: opt(num()) })], [T("string"), str()]], { expect: "{ l, c?, h? } or a colour string" })));
const Ladder = def("Ladder", () => obj({ labels: opt(arr(choice([[T("string"), str()], [T("number"), num()]], { expect: "a label" }))), at: opt(rec(name(), Pin)) }, { where: "a ladder" }));
const When = arr(unknown());

/** The token grammar over a value kind. */
export function tokens(k: ReturnType<typeof kind>) {
  const V = k.node;
  const oneOf = (node: SchemaNode, what: string) => choice([...k.cases, [T("object"), node]], { expect: `${k.expect}, or ${what}`, typeHint: k.typeHint });
  const Entry: SchemaNode = def(`Entry${k.name}`, () => oneOf(obj({ base: opt(V), modes: opt(Modes), when: opt(When), ladder: opt(Ladder) }, { where: "a mode entry" }), "a mode entry"));
  const Modes: SchemaNode = def(`Modes${k.name}`, () => rec(name(), rec(name(), Entry)));
  const Form = def(`TokenForm${k.name}`, () => oneOf(obj({ base: V, modes: opt(Modes), ...meta }, { where: "a variant" }), "a variant in token form"));
  const Token = def(`Token${k.name}`, () =>
    oneOf(obj({ base: opt(V), variants: opt(rec(variantName, Form)), modes: opt(Modes), when: opt(When), ladder: opt(Ladder), ...meta }, { where: "a token" }), "a token object"),
  );
  return def(`Domain${k.name}`, () => rec(tokenName, Token));
}

export const Colors = tokens(Colour);

const CAMEL = /^[a-zA-Z][a-zA-Z0-9]*$/;
const camel = (k: string) => k.replace(/^-/, "").replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const Value = def("Value", () => choice([[T("string"), str()], [T("number"), num()], ...SHARED], { expect: "text, a number, { ref } or { external }" }));
const Css = def("Css", () => rec(str({ pattern: CAMEL, patternMsg: (k) => ({ problem: `CSS properties are camelCase`, fix: `write "${camel(k)}"` }) }), Value));
const Part = def("Part", () => obj({ css: opt(Css), vars: opt(rec(str(), Value)), ...meta }, { where: "a part" }));
const Component = def("Component", () => obj({ parts: rec(name(), Part), ...meta }, { where: "a component" }));

export const RawTheme = def("RawTheme", () =>
  obj(
    {
      $schema: opt(str()),
      format: req(lit(2), "add format: 2 (refract check --fix); a 0.1 theme: refract migrate", { tsOptional: true }),
      colors: opt(Colors),
      components: opt(rec(name(), Component)),
    },
    { where: "the top level", keep: ["format"] },
  ),
);
export const RawThemePartial = RawTheme.partial();

export const validTheme = () => ({
  format: 2 as const,
  colors: {
    neutral: {
      base: "oklch(51% 0.010 295)",
      ladder: { labels: [50, 100], at: { 50: { l: 96.5, c: 0.9, h: 0 } } },
      variants: {
        "ink-6": { ref: "colors.neutral.900", modifiers: [{ alpha: 0.06 }] },
        "ink-10": { ref: "colors.neutral.900", modifiers: [{ alpha: 0.1 }] },
      },
    },
    red: { base: "#f00", modes: { theme: { dark: { base: "#a00" } } } },
  },
  components: { icon: { parts: { slot: { css: { minHeight: 0, color: { ref: "colors.red" } } } } } },
});
