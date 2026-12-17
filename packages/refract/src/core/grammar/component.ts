// Components, parts, axes and mixins (A0004.1–A0004.3), and the content keys a part, a mixin, a pseudo block and a `when`
// entry hold (`css`, `vars`, `use`, `sets`). Built per `Source` (a declaration reads values through `valueForms(source, "css")`,
// so JSON's alias string is a reference and a TS theme gets the error naming `ref()`), memoised per source.
// Shape only: that an axis `default` is one of its `values`, an axis's `part` names a part, a `use` path exists, a `sets` mode
// exists, `[true]` stands alone, `nests` depth and cycles are M1.T2's; `states`, `at`, `container`, value-map axes, per-part
// content, `responsive` and the closed pseudo list are M1.T1.S13's (read loosely here).
import { arr, bool, choice, def, lit, num, obj, opt, rec, req, str, unknown } from "../schema/builder.js";
import type { DefNode, IssueText, Prop } from "../schema/builder.js";
import { whenList } from "./conditions.js";
import type { ConditionPlace, Props } from "./conditions.js";
import { cssDeclarations } from "./css.js";
import { META } from "./meta.js";
import { name, RESERVED } from "./names.js";
import type { ReservedRow } from "./names.js";
import { valueForms } from "./values.js";
import type { Source } from "./values.js";

const SEG = "[A-Za-z0-9][A-Za-z0-9_-]*";
const empty = (what: string, example: string) => ({ n: 1, msg: { problem: `an empty ${what}`, fix: `write ${example}, or remove it`, code: "shape.empty" as const }, inPartial: false as const });

// ---- content keys

const memo = <T>(make: (s: Source) => T): ((s: Source) => T) => {
  const m = new Map<Source, T>();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) m.set(s, (v = make(s)));
    return v;
  };
};

/** `css`: camelCase property → value; the list and function-valued properties are `css.ts`'s constants until the catalogue (M1.T3.S9). */
export const declarations = memo((s) => def("Declarations", () => cssDeclarations(s, { what: "css declarations" })));

const varKey = str({
  pattern: new RegExp(`^(?:${SEG}|components\\.mixins(?:\\.${SEG}){2,})$`),
  what: "a variable name",
  patternMsg: (v) =>
    v.startsWith("--")
      ? { problem: `${JSON.stringify(v)} is written without its dashes here`, fix: `write ${JSON.stringify(v.replace(/^-+/, ""))}; the build prints the custom property` }
      : v.includes(".")
        ? { problem: `${JSON.stringify(v)} is not a variable of this component or of a used mixin`, fix: 'a used mixin\'s variable is its full path (components.mixins.control-box.line); a local one is a plain name (gap)' }
        : { problem: `${JSON.stringify(v)} is not a variable name`, fix: "write letters, digits, - and _ (gap)" },
});
/** `vars`: a component-local variable, or a used component mixin's variable by its full path. */
const variables = memo((s) => def("Vars", () => rec(varKey, valueForms(s, "css").value, { what: "variables" })));

const usePath = str({
  pattern: new RegExp(`^${SEG}\\.mixins(?:\\.${SEG})+$`),
  tsType: "`${string}.mixins.${string}`",
  what: "a mixin path",
  patternMsg: (v) => {
    const parts = v.split(".");
    const at = parts.indexOf("mixins");
    if (new RegExp(`^${SEG}(?:\\.${SEG})*$`).test(v)) {
      if (at === 0) return { problem: `${JSON.stringify(v)} has no domain before mixins`, fix: `write the domain, or components, first (${JSON.stringify(`typography.${v}`)})` };
      if (at > 1) return { problem: `${JSON.stringify(v)} has ${at} segments before mixins; a mixin path starts with one domain or components`, fix: `write ${JSON.stringify([parts[0], ...parts.slice(at)].join("."))}` };
      if (at === parts.length - 1) return { problem: `${JSON.stringify(v)} names no mixin`, fix: `write the mixin after mixins (${JSON.stringify(`${v}.<name>`)})` };
      return parts.length >= 2
        ? { problem: `${JSON.stringify(v)} has no mixins segment`, fix: `write ${JSON.stringify([parts[0], "mixins", ...parts.slice(1)].join("."))}` }
        : { problem: `${JSON.stringify(v)} is not a mixin path`, fix: 'write the full path ("typography.mixins.control")' };
    }
    return { problem: `${JSON.stringify(v)} is not a mixin path`, fix: 'write names joined by dots ("colors.mixins.control.primary")' };
  },
});
const EMPTY_USE: IssueText = { problem: "an empty use list", fix: 'write the mixins (use: ["typography.mixins.control"]), or remove it', code: "shape.empty" };
export const useList = def("Use", () =>
  choice([[{ type: "array" }, arr(usePath, { minItems: { n: 1, msg: EMPTY_USE, inPartial: false } })]], {
    expect: "a list of mixin paths",
    typeHint: (v) => (typeof v === "string" ? `write use: [${JSON.stringify(v)}]` : "write use: [\"typography.mixins.control\"]"),
  }),
);

const setValue = choice(
  [
    [{ type: "string" }, name()],
    [
      { type: "boolean" },
      lit(true, { msg: (v) => ({ problem: `a mode set to ${String(v)} is not a value`, fix: "write a value name, or true for an on/off mode; leave the mode out to leave it unset" }) }),
    ],
  ],
  { expect: "a mode value: a name, or true" },
);
/** `sets`: modes the part fixes for its subtree (mode → value). */
const setList = def("Sets", () => rec(name(), setValue, { what: "mode → value", minProps: empty("sets", 'sets: { theme: "dark" }') }));

type Content = Record<string, Prop>;
/** A part's and a part's `when` entry's content. */
const partContent = memo((s): Content => ({ css: opt(declarations(s)), vars: opt(variables(s)), use: opt(useList), sets: opt(setList) }));
/** A component mixin's. */
const componentMixinContent = memo((s): Content => ({ css: opt(declarations(s)), vars: opt(variables(s)), use: opt(useList) }));
/** A foundation mixin's. */
const foundationMixinContent = memo((s): Content => ({ css: opt(declarations(s)), use: opt(useList) }));
/** A pseudo block's. */
const pseudoContent = memo((s): Content => ({ css: opt(declarations(s)) }));

/** The content sets by place (for `whenList` callers and tests). */
export const CONTENT = {
  part: partContent as (s: Source) => Props,
  componentMixin: componentMixinContent as (s: Source) => Props,
  foundationMixin: foundationMixinContent as (s: Source) => Props,
  pseudo: pseudoContent as (s: Source) => Props,
};

// ---- a part

const TAG = /^[a-z][A-Za-z0-9]*(?:-[a-z0-9]+)*$/;
const element = def("Element", () =>
  choice(
    [
      [{ type: "string" }, str({ pattern: TAG, what: "a tag name", patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a tag name`, fix: 'write a lower-case tag ("button", "my-element")' }) })],
      [{ type: "object" }, obj({ import: req(str()), export: req(str()), component: opt(str()) }, { what: "a library component", where: "a library component (keys: import, export, component)" })],
    ],
    { expect: 'a tag name ("button") or { import, export, component? }' },
  ),
);

/** Pseudo blocks: in a component (a part, a component mixin) their `when` takes `axis`; in a foundation mixin it doesn't (Q403). */
const pseudoOf = (place: ConditionPlace) =>
  memo((s) =>
    def(`Pseudo${place.global ? "Global" : ""}${place.component ? "" : "NoAxis"}`, () =>
      rec(
        name(),
        obj({ css: opt(declarations(s)), when: opt(whenList(place, pseudoContent(s), "Pseudo")) }, { what: "a pseudo block", where: "a pseudo block (keys: css, when)" }),
        { what: "pseudo-element → block" },
      ),
    ),
  );
const pseudo = pseudoOf({ component: true });
const pseudoNoAxis = pseudoOf({ component: false });
/** A global element's pseudo blocks: its `when` takes the element's place (with `axis` only when the element has axes), and no `within`. */
const pseudoGlobalAxes = pseudoOf({ component: true, global: true });
const pseudoGlobal = pseudoOf({ component: false, global: true });
export const globalPseudo = (s: Source, hasAxes: boolean): DefNode => (hasAxes ? pseudoGlobalAxes(s) : pseudoGlobal(s));

/** The part keys: a part's own, and the root part's in the one-part shorthand. M1.T1.S13 types `states`, `at` and `container`. */
const partKeys = (s: Source): Content => ({
  use: opt(useList),
  css: opt(declarations(s)),
  vars: opt(variables(s)),
  sets: opt(setList),
  element: opt(element),
  when: opt(whenList({ component: true }, partContent(s), "Part")),
  pseudo: opt(pseudo(s)),
  instance: opt(name()),
  states: opt(unknown()), // M1.T1.S13
  at: opt(unknown()), // M1.T1.S13
  container: opt(unknown()), // M1.T1.S13
});
const PART_KEYS = ["use", "css", "vars", "sets", "element", "when", "pseudo", "instance", "states", "at", "container"] as const;

const part = memo((s) => def("Part", () => obj({ ...partKeys(s), ...META }, { what: "a part", where: `a part (keys: ${PART_KEYS.join(", ")})` })));

// ---- axes

const valueName = choice(
  [
    [{ type: "string" }, name()],
    [{ type: "number" }, num({ int: true, min: 0 })],
    [{ type: "boolean" }, lit(true, { msg: () => ({ problem: "an on/off axis lists true, not false", fix: "write axes: { elevated: [true] }; off has no entries" }) })],
  ],
  { expect: "an axis value: a name, a whole number or true" },
);
const EMPTY_VALUES: IssueText = { problem: "an axis with no values", fix: 'write its values (["solid", "soft"], or [true] for an on/off axis)', code: "shape.empty" };
const valuesList = def("AxisValues", () => arr(valueName, { minItems: { n: 1, msg: EMPTY_VALUES } }));
const valuesOnly = def("AxisValuesList", () =>
  choice([[{ type: "array" }, valuesList]], {
    expect: "a list of values",
    typeHint: (v) => (v !== null && typeof v === "object" ? 'values is a list (values: ["solid", "soft"]); a value map is written without values' : undefined),
  }),
);
const EMPTY_PART: IssueText = { problem: "an empty part list", fix: 'write the carrier parts (part: ["header-cell", "cell"]), or remove it', code: "shape.empty" };
const axisLong = def("AxisLong", () =>
  obj(
    {
      values: req(valuesOnly),
      default: opt(valueName),
      part: opt(choice([[{ type: "string" }, name()], [{ type: "array" }, arr(name(), { minItems: { n: 1, msg: EMPTY_PART } })]], { expect: "a part name or a list of them" })),
      responsive: opt(unknown()), // M1.T1.S13
    },
    { what: "an axis", where: "an axis (keys: values, default, part, responsive)" },
  ),
);
/** A list (the shorthand), an object holding `values` (the long form), or a value map (read loosely until M1.T1.S13). */
const axis = def("Axis", () =>
  choice(
    [
      [{ type: "array" }, valuesList],
      [{ has: ["values"] }, axisLong],
      [{ type: "object" }, rec(str(), unknown(), { what: "an axis value map" })], // M1.T1.S13
    ],
    { expect: 'an axis: a list of values (["solid", "soft"]), [true], or { values, default?, part? }' },
  ),
);
const axisName = name({ reserved: [RESERVED.axis] });
export const axes = def("Axes", () => rec(axisName, axis, { what: "axes", kebabUnique: true }));

// ---- a component

const BESIDE_PARTS: IssueText = { problem: "the one-part shorthand may not also have parts", fix: "move it under parts.root, or drop parts" };
const NO_VARIANTS = {
  variants: {
    problem: "a component has no variants in 0.2: its alternatives are its axes",
    fix: 'write them under axes (axes: { kind: ["solid", "soft"] }); refract migrate rewrites 0.1\'s variants',
  },
};
const own = { axes: opt(axes), nests: opt(bool()) };

const parts = memo((s) =>
  def("Parts", () =>
    obj({ root: req(part(s), "add the root part (parts: { root: { … } })") }, { rest: { key: name(), value: part(s) }, kebabUnique: true, what: "the parts", where: "parts" }),
  ),
);
const full = memo((s) =>
  obj(
    { ...own, parts: req(parts(s)), ...META },
    { what: "a component", where: "a component (keys: axes, nests, parts)", retired: NO_VARIANTS, deny: Object.fromEntries(PART_KEYS.map((k) => [k, BESIDE_PARTS])) },
  ),
);
const shorthand = memo((s) =>
  obj(
    { ...own, ...partKeys(s), ...META },
    {
      what: "a component",
      where: `a component (keys: axes, nests, parts, ${PART_KEYS.join(", ")})`,
      retired: NO_VARIANTS,
      // `card: { root: {…}, label: {…} }`: parts written beside the root part's keys (F5).
      unknownMsg: (k, v) =>
        v !== null && typeof v === "object" && !Array.isArray(v)
          ? { problem: `${k} is not a key of a one-part component`, fix: `parts go under parts (parts: { root: {…}, ${k}: {…} })` }
          : undefined,
    },
  ),
);
/** A component: parts, or the one-part shorthand (the root part's keys beside `axes` and `nests`). */
export const component = memo((s) =>
  def("Component", () =>
    choice(
      [
        [{ has: ["parts"] }, full(s)],
        [{ else: true }, shorthand(s)],
      ],
      { expect: "a component: { axes?, nests?, parts } or the one-part shorthand" },
    ),
  ),
);

// ---- mixins

const MIXIN_KEYS = ["css", "use", "when", "vars", "pseudo", "states", "at", "$description", "$extensions"];
/** A mixin's content keys can't name a mixin or a group (F4): a group holding one would read as a mixin. */
const CONTENT_KEYS = ["css", "use", "when", "vars", "pseudo", "states", "at"];
const MIXIN_KEY_ROW: ReservedRow = {
  names: CONTENT_KEYS,
  why: "a mixin key",
  messages: Object.fromEntries(CONTENT_KEYS.map((k) => [k, { problem: `${k} is a mixin key, so it can't name a mixin or a group`, fix: "rename it" }])),
};
const EMPTY_MIXIN: IssueText = { problem: "an empty mixin or group", fix: "write the mixin (css: { … }) or its group's mixins, or remove it", code: "shape.empty" };
/** A mixin: the part shape without `sets`, `vars`, `container` and `element` (foundation), or without `sets`, `container` and `element` (component). */
const mixin = (s: Source, kind: "foundation" | "component") =>
  def(kind === "foundation" ? "FoundationMixin" : "ComponentMixin", () => {
    const content = kind === "foundation" ? foundationMixinContent(s) : componentMixinContent(s);
    const place = { component: kind === "component" };
    const keys = [...Object.keys(content), "when", "pseudo", "states", "at"];
    return obj(
      {
        ...content,
        when: opt(whenList(place, content, kind === "foundation" ? "FoundationMixin" : "ComponentMixin")),
        pseudo: opt(kind === "foundation" ? pseudoNoAxis(s) : pseudo(s)),
        states: opt(unknown()), // M1.T1.S13
        at: opt(unknown()), // M1.T1.S13
        ...META,
      },
      {
        what: "a mixin",
        where: `a ${kind} mixin (keys: ${keys.join(", ")})`,
        ...(kind === "foundation" && { deny: { vars: { problem: "a foundation mixin has no variables", fix: "put the variable on a component mixin, or write the value in css" } } }),
      },
    );
  });

const mixinBlock = (s: Source, kind: "foundation" | "component"): DefNode => {
  const m = mixin(s, kind);
  const D = kind === "foundation" ? "Foundation" : "Component";
  const group: DefNode = def(`${D}MixinGroup`, () =>
    rec(name({ reserved: [MIXIN_KEY_ROW] }), item, { what: "mixins", where: "a mixin group", minProps: { n: 1, msg: EMPTY_MIXIN, inPartial: false } }),
  );
  // A mixin holds one of its own keys; anything else is a group of mixins, to any depth.
  const item: DefNode = def(`${D}MixinOrGroup`, () =>
    choice(
      [
        [{ has: MIXIN_KEYS }, m],
        [{ else: true }, group],
      ],
      { expect: "a mixin ({ css, use, when, … }) or a group of mixins" },
    ),
  );
  return group;
};
const foundationBlock = memo((s) => mixinBlock(s, "foundation"));
const componentBlock = memo((s) => mixinBlock(s, "component"));

/** A domain's `mixins` (A0004.3): foundation mixins, in groups. */
export const foundationMixins = (s: Source): DefNode => foundationBlock(s);

/** The `components` block: `mixins` (component mixins) and the components by name. */
export const componentsBlock = memo((s) =>
  def("Components", () => obj({ mixins: opt(componentBlock(s)) }, { rest: { key: name(), value: component(s) }, kebabUnique: true, what: "the components", where: "components" })),
);
