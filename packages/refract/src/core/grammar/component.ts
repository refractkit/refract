// Components, parts, axes and mixins (A0004.1–A0004.3), and the content keys a part, a mixin, a pseudo block and a `when`
// entry hold (`css`, `vars`, `use`, `sets`). Built per `Source` (a declaration reads values through `valueForms(source, "css")`,
// so JSON's alias string is a reference and a TS theme gets the error naming `ref()`), memoised per source.
// Shape only: that an axis `default` is one of its `values`, an axis's `part` names a part, a `use` path exists, a `sets` mode
// exists, `[true]` stands alone, `nests` depth and cycles are M1.T2's; `states`, `at`, `container`, value-map axes, per-part
// content and `responsive` are step 75b's (read loosely here); the `states` and `at` groups, `container` and the closed pseudo list are checked.
import { kebab } from "../names/index.js";
import { arr, bool, choice, clashText, def, lit, nearest, num, obj, opt, reads, rec, req, str } from "../schema/builder.js";
import type { DefNode, IssueText, Prop, RefineIssue } from "../schema/builder.js";
import { CORE_STATES, groups, SETS_PLACES, whenList, whenRules } from "./conditions.js";
import type { ConditionPlace, Groups, Props } from "./conditions.js";
import { cssDeclarations } from "./css.js";
import { marked } from "./marks.js";
import { META } from "./meta.js";
import { name, RESERVED } from "./names.js";
import type { ReservedRow } from "./names.js";
import { valueForms } from "./values.js";
import type { Source } from "./values.js";

const SEG = "[A-Za-z0-9][A-Za-z0-9_-]*";
const empty = (what: string, example: string) => ({ n: 1, msg: { problem: `an empty ${what}`, fix: `write ${example}, or remove it`, code: "shape.empty" as const }, inPartial: false as const });

// ---- content keys

/** Memoised per key and suffix; `extra` is part of the identity, so two callers with different extras for one suffix are a programming error, found here. */
const memoBy = <K extends object, T, X = undefined>(make: (k: K, sfx: string, extra: X) => T): ((k: K, sfx: string, extra?: X) => T) => {
  const m = new WeakMap<K, Map<string, { v: T; extra: X | undefined }>>();
  return (k, sfx, extra) => {
    const by = m.get(k) ?? new Map<string, { v: T; extra: X | undefined }>();
    m.set(k, by);
    const hit = by.get(sfx);
    if (hit) {
      if (hit.extra !== extra) throw new Error(`memoBy: "${sfx}" was made with another extra`);
      return hit.v;
    }
    const v = make(k, sfx, extra as X);
    by.set(sfx, { v, extra });
    return v;
  };
};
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

const varKey = reads("var-def", str({
  pattern: new RegExp(`^(?:${SEG}|components\\.mixins(?:\\.${SEG}){2,})$`),
  what: "a variable name",
  patternMsg: (v) =>
    v.startsWith("--")
      ? { problem: `${JSON.stringify(v)} is written without its dashes here`, fix: `write ${JSON.stringify(v.replace(/^-+/, ""))}; the build prints the custom property` }
      : v.includes(".")
        ? { problem: `${JSON.stringify(v)} is not a variable of this component or of a used mixin`, fix: 'a used mixin\'s variable is its full path (components.mixins.control-box.line); a local one is a plain name (gap)' }
        : { problem: `${JSON.stringify(v)} is not a variable name`, fix: "write letters, digits, - and _ (gap)" },
}));
/** `vars`: a component-local variable, or a used component mixin's variable by its full path. */
const variables = memo((s) => def("Vars", () => rec(varKey, valueForms(s, "css").value, { what: "variables", kebabUnique: true })));

const usePath = reads("mixin", str({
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
}));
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
const setList = def("Sets", () => reads("mode", rec(name(), setValue, { what: "mode → value", minProps: empty("sets", 'sets: { theme: "dark" }') })));

type Content = Record<string, Prop>;
/** A part's and a part's `when` entry's content. */
/** `apply` (ADR 0004 decision 2, Q1014): utility names, space-separated, read against the catalogue after the tokens are known (`core/apply.ts`). */
export const applyList = str({ what: "utility names", pattern: /\S/, patternMsg: () => ({ problem: "an empty apply", fix: 'write utility names ("px-md hover:bg-brand-700"), or remove it' }) });
const partContent = memo((s): Content => ({ css: opt(declarations(s)), apply: opt(applyList), vars: opt(variables(s)), use: opt(useList), sets: opt(setList) }));
/** A component mixin's. */
const componentMixinContent = memo((s): Content => ({ css: opt(declarations(s)), apply: opt(applyList), vars: opt(variables(s)), use: opt(useList) }));
/** A foundation mixin's. */
const foundationMixinContent = memo((s): Content => ({ css: opt(declarations(s)), apply: opt(applyList), use: opt(useList) }));
/** What a state or breakpoint block of a part holds: a part's content without `sets` (A0004.4). */
const partGroupContent = memo((s): Content => ({ css: opt(declarations(s)), apply: opt(applyList), vars: opt(variables(s)), use: opt(useList) }));
/** A pseudo block's. */
const pseudoContent = memo((s): Content => ({ css: opt(declarations(s)), apply: opt(applyList) }));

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

/** The pseudo-elements a `pseudo` block may name (Q400): a closed list. A range's thumb and track are not: each browser names them differently (`::-webkit-slider-thumb`, `::-moz-range-thumb`), so one rule cannot hold both; write them as `globals.elements` keys. */
export const PSEUDOS = ["before", "after", "placeholder", "selection", "marker", "backdrop", "file-selector-button", "first-line", "first-letter"] as const;
const pseudoKey = str({
  what: "a pseudo-element name",
  pattern: new RegExp(`^(?:${PSEUDOS.join("|")})$`),
  patternMsg(v): IssueText {
    const w = JSON.stringify(v);
    const bare = v.replace(/^:+/, "");
    const hit = (PSEUDOS as readonly string[]).find((x) => x === bare || x === kebab(bare));
    if (hit && v !== hit) {
      if (v !== bare) return { problem: `${w} is a selector; a pseudo block is named without colons`, fix: `write ${JSON.stringify(hit)}` };
      return { problem: `pseudo names are written as the CSS prints them: ${w}`, fix: `write ${JSON.stringify(hit)}` };
    }
    if (/^range-(thumb|track)$/.test(bare)) return { problem: `${w} needs one selector per browser, which cannot share a rule`, fix: "use globals.elements keys: ::-webkit-slider-thumb and ::-moz-range-thumb (the track has a pair too)" };
    return { problem: `${w} is not a pseudo-element Refract styles`, fix: `write one of ${PSEUDOS.join(", ")}` };
  },
});

/** Pseudo blocks: in a component (a part, a component mixin) their `when` takes `axis`; in a foundation mixin it doesn't (Q403). The names are keys (they complete); any other key gets the near-miss text. */
const pseudoOf = (place: ConditionPlace) =>
  memo((s) =>
    def(`Pseudo${place.global ? "Global" : ""}${place.component ? "" : "NoAxis"}`, () => {
      const block = def(`PseudoBlock${place.global ? "Global" : ""}${place.component ? "" : "NoAxis"}`, () =>
        obj({ css: opt(declarations(s)), apply: opt(applyList), when: opt(whenList(place, pseudoContent(s), "Pseudo")) }, { what: "a pseudo block", where: "a pseudo block (keys: css, when)" }),
      );
      return obj(Object.fromEntries(PSEUDOS.map((n) => [n, opt(block)])), {
        what: "pseudo-element → block",
        where: "a pseudo group",
        unknownMsg: (k) => pseudoKey.opts.patternMsg!(k),
      });
    }),
  );
const pseudo = pseudoOf({ component: true });
const pseudoNoAxis = pseudoOf({ component: false });
/** A global element's pseudo blocks: its `when` takes the element's place (with `axis` only when the element has axes), and no `within`. */
const pseudoGlobalAxes = pseudoOf({ component: true, global: true });
const pseudoGlobal = pseudoOf({ component: false, global: true });
export const globalPseudo = (s: Source, hasAxes: boolean): DefNode => (hasAxes ? pseudoGlobalAxes(s) : pseudoGlobal(s));

const container = def("PartContainer", () =>
  choice(
    [
      [{ type: "string" }, reads("container-size", name())],
      [{ type: "boolean" }, lit(true, { msg: (v) => ({ problem: `container: ${String(v)} is not a form`, fix: "write true, a container name from the top-level containers, or leave container out" }) })],
    ],
    { expect: "a container name, or true" },
  ),
);

const partGroups = memo((s) => groups("Part", partGroupContent(s), whenList({ component: true }, partGroupContent(s), "PartState")));

/** The part keys: a part's own, and the root part's in the one-part shorthand. */
const partKeys = (s: Source): Content => ({
  use: opt(useList),
  css: opt(declarations(s)),
  apply: opt(applyList),
  vars: opt(variables(s)),
  sets: opt(setList),
  element: opt(element),
  when: opt(whenList({ component: true }, partContent(s), "Part")),
  pseudo: opt(pseudo(s)),
  instance: opt(name()),
  states: opt(partGroups(s).states),
  at: opt(partGroups(s).at),
  container: opt(container),
});
const PART_KEYS = ["use", "css", "apply", "vars", "sets", "element", "when", "pseudo", "instance", "states", "at", "container"] as const;

/** A key on a part that is a state or a breakpoint is a slip for the group (A0004.4): the text names the group. */
const groupSlip = (k: string): IssueText | undefined =>
  (CORE_STATES as readonly string[]).includes(k)
    ? { problem: `${k} is a state, and states sit in a states group`, fix: `write states: { ${k}: { … } }` }
    : BREAKPOINT_LOOK.test(k)
      ? { problem: `${k} looks like a breakpoint, and breakpoints sit in an at group`, fix: `write at: { ${k}: { … } }` }
      : undefined;
const BREAKPOINT_LOOK = /^(?:xs|sm|md|lg|xl|[2-9]xl)$/;
const part = memo((s) => def("Part", () => obj({ ...partKeys(s), ...META }, marked({ what: "a part", where: `a part (keys: ${PART_KEYS.join(", ")})`, unknownMsg: (k) => groupSlip(k), refine: whenRules("part"), partialRefine: whenRules("part") }, "part"))));

// ---- axes

const valueName = choice(
  [
    [{ type: "string" }, name({ reserved: [RESERVED.axisValueKey] })],
    [{ type: "number" }, num({ int: true, min: 0 })],
    [{ type: "boolean" }, lit(true, { msg: () => ({ problem: "an on/off axis lists true, not false", fix: "write axes: { elevated: [true] }; off has no entries" }) })],
  ],
  { expect: "an axis value: a name, a whole number or true" },
);
const EMPTY_VALUES: IssueText = { problem: "an axis with no values", fix: 'write its values (["solid", "soft"], or [true] for an on/off axis)', code: "shape.empty" };
const axisKey = (x: unknown): string => (typeof x === "string" ? kebab(x) : String(x));
const valuesList = def("AxisValues", () =>
  arr(valueName, { minItems: { n: 1, msg: EMPTY_VALUES }, uniqueBy: axisKey, unique: (v, _i, _first, earlier) => clashText(String(v), String(earlier), axisKey(v)) }),
);
const valuesOnly = def("AxisValuesList", () =>
  choice([[{ type: "array" }, valuesList]], {
    expect: "a list of values",
    typeHint: (v) => (v !== null && typeof v === "object" ? 'values is a list (values: ["solid", "soft"]); a value map is written without values' : undefined),
  }),
);
const SETTINGS = ["$default", "$part", "$responsive"];
const responsive = def("AxisResponsive", () =>
  choice(
    [
      [{ type: "boolean" }, reads("every-breakpoint", lit(true, { msg: (v) => ({ problem: `responsive: ${String(v)} is not a form`, fix: "write true (every breakpoint), a list of breakpoint names, or leave it out" }) }))],
      [{ type: "array" }, arr(reads("breakpoint", name()), { unique: (v) => ({ problem: `${JSON.stringify(v)} is listed twice`, fix: "list each breakpoint once" }), minItems: { n: 1, msg: { problem: "an empty breakpoint list", fix: 'write the breakpoints (["md", "lg"]), true for all, or leave it out', code: "shape.empty" }, inPartial: false } })],
    ],
    { expect: 'true or a list of breakpoint names (["md", "lg"])', typeHint: (v) => (typeof v === "string" ? `write a list: ["${v}"]` : undefined) },
  ),
);
const EMPTY_PART_LIST: IssueText = { problem: "an empty part list", fix: 'write the carrier parts (["header-cell", "cell"]), or remove it', code: "shape.empty" };
const carrier = def("AxisCarrier", () =>
  choice([[{ type: "string" }, name()], [{ type: "array" }, arr(name(), { minItems: { n: 1, msg: EMPTY_PART_LIST, inPartial: false } })]], { expect: "a part name or a list of them" }),
);
const defaultValue = def("AxisDefault", () => valueName);
const INT = /^(0|[1-9][0-9]*)$/;
/** A value key of a value map: a name; a `$` key is one of the three settings. */
const valueKey = (() => {
  const n = name({ reserved: [RESERVED.axisValueKey] });
  return str({
    ...n.opts,
    patternMsg: (v: string) =>
      v === "$new" || v === "$replace" ? { problem: `${v} is not an axis setting`, fix: "markers go on a token, a token child, a component, a part, a mixin or an axis value" } : v.startsWith("$") ? { problem: `${JSON.stringify(v)} is not an axis setting`, fix: `the settings are ${SETTINGS.join(", ")}; a value is a name` } : n.opts.patternMsg!(v),
  });
})();

/** What a key outside an axis value's content is a slip for (Q571): a state, a breakpoint, a declaration, or a part. */
const valueSlip = (k: string, v: unknown, element: boolean): IssueText => {
  const problem = `${JSON.stringify(k)} is not a key of an axis value`;
  if (k === "parts" && element) return { problem: "an element has no parts, so its axis values have no per-part content", fix: "write the content directly (css: { … }, states: { … })" };
  const slip = groupSlip(k);
  if (slip) return slip;
  if (k === "sets") return { problem: "a global element's axis value has no sets: an element has no subtree of parts to fix a mode for", fix: SETS_PLACES };
  if (v !== null && typeof v === "object" && !Array.isArray(v) && !element) return { problem, fix: `per-part content goes under parts: { ${k}: { … } }` };
  return { problem, fix: `declarations go under css: { ${k}: … }` };
};
/** A marker on an axis value's part block: it goes on the value. */
const MARK_ON_VALUE: Record<string, IssueText> = Object.fromEntries(["$new", "$replace"].map((k) => [k, { problem: `${k} goes on the axis value, not on its part block`, fix: `write ${k}: true beside the value's parts, in the value itself` }]));
const SETTING_OF: Readonly<Record<string, string>> = { default: "$default", part: "$part", responsive: "$responsive" };
const NO_FALSE: IssueText = { problem: "an on/off axis has no false key: off is the default", fix: "write { true: { … } } alone; the off look is the part's own declaration" };
const NO_ELEMENT_PART: IssueText = { problem: "a global element has no parts, so its axis has no carrier", fix: "remove it; the axis is carried by the element itself" };

/** What a component's axis value holds beside its group content (Q441): `sets`, and a `when` whose entries may hold it. */
type ValueExtra = { sets: Prop; when: Prop };
const axisNodes = memoBy((g: Groups, sfx: string, extra: ValueExtra | undefined) => {
  const element = sfx === "Element";
  const entryProps: Record<string, Prop> = { ...g.entryProps, ...extra };
  const roots = Object.keys(entryProps).filter((k) => ROOT_FORM.includes(k));
  /** A part's block under `parts`: the place's group content. */
  const partBlock = def(`AxisPartBlock${sfx}`, () =>
    obj(entryProps, { what: "a part's block", where: `a part's block (keys: ${Object.keys(entryProps).join(", ")})`, refine: whenRules("part"), partialRefine: whenRules("part"), deny: MARK_ON_VALUE, tsDeny: [], minProps: { n: 1, msg: { problem: "an empty part block", fix: "write what applies (css: { … }), or remove it", code: "shape.empty" }, inPartial: false } }),
  );
  const partsMap = def(`AxisParts${sfx}`, () => rec(name(), partBlock, { kebabUnique: true, what: "part → content", where: "parts of an axis value" }));
  /** One value's content (Q571): the place's group content, and `parts` holding per-part content. */
  const value = def(`AxisValue${sfx}`, () =>
    obj(
      { ...entryProps, ...(!element && { parts: opt(partsMap) }) },
      marked({
        what: "an axis value",
        where: `an axis value (keys: ${[...Object.keys(entryProps), ...(element ? [] : ["parts"])].join(", ")})`,
        unknownMsg: (k, v) => valueSlip(k, v, element),
        refine: [
          {
            reads: [...Object.keys(entryProps), ...(element ? [] : ["parts"])],
            rule: (v) => {
              const body = v["parts"] as Record<string, unknown> | undefined;
              return body && "root" in body && roots.some((k) => v[k] !== undefined)
                ? [{ path: ["parts", "root"], text: { problem: "this value has root-form content and a parts.root block", fix: "write one: the content directly, or under parts.root" } }]
                : [];
            },
          },
          whenRules(element ? "element" : "part"),
        ],
        partialRefine: whenRules(element ? "element" : "part"),
      }, "axis value", true),
    ),
  );
  /** A value-map entry: content, an empty value, or a setting written without its `$`. */
  const mapValue = def(`AxisMapValue${sfx}`, () =>
    choice([[{ type: "object" }, value]], {
      expect: "an axis value's content",
      typeHint: (_v, path) => {
        const key = String(path[path.length - 1]);
        return SETTING_OF[key] ? `write ${SETTING_OF[key]} (a setting starts with $; a value named ${key} holds content)` : "write the value's content ({ css: { … } }), or {} for a value with no entries";
      },
    }),
  );
  const long = def(`AxisLong${sfx}`, () =>
    obj(
      { values: req(valuesOnly), default: opt(valueName), ...(!element && { part: opt(carrier) }), responsive: opt(responsive) },
      { what: "an axis", where: `an axis (keys: values, default, ${element ? "" : "part, "}responsive)`, ...(element && { deny: { part: NO_ELEMENT_PART } }) },
    ),
  );
  const map = def(`AxisValueMap${sfx}`, () =>
    obj(
      { $default: opt(defaultValue), ...(!element && { $part: opt(carrier) }), $responsive: opt(responsive) },
      {
        // The TS type keeps an index signature that is a union of the values and the settings: TypeScript cannot give named keys and an index signature different value types.
        rest: { key: valueKey, value: mapValue },
        kebabUnique: true,
        what: "an axis value map",
        where: `an axis value map (settings: $default, ${element ? "" : "$part, "}$responsive; every other key is a value)`,
        // A `false` key is denied in the shape (the JSON Schema carries it); `true` beside other values or `$default` is a refine rule.
        deny: { false: NO_FALSE, ...(element && { $part: NO_ELEMENT_PART }) },
        refine: valueMapRules,
      },
    ),
  );
  const axis = def(`Axis${sfx}`, () =>
    choice(
      [
        [{ type: "array" }, valuesList],
        [{ has: ["values"] }, long],
        [{ type: "object" }, map],
      ],
      { expect: 'an axis: a list of values (["solid", "soft"]), [true], { values, default?, part?, responsive? } or a value map' },
    ),
  );
  return def(`Axes${sfx}`, () => rec(axisName, axis, { what: "axes", kebabUnique: true }));
});
const axisName = name({ reserved: [RESERVED.axis] });
const ROOT_FORM = ["css", "vars", "use", "when", "states", "at", "sets"];

const keyList = (v: Record<string, unknown>) => Object.keys(v).filter((k) => !SETTINGS.includes(k));
/** The rules across a value map's keys (A0004.1); runtime-only, the JSON Schema is looser. */
function valueMapRules(v: Record<string, unknown>): readonly RefineIssue[] {
  const out: RefineIssue[] = [];
  const keys = keyList(v);
  const def_ = v["$default"];
  const hasDefault = def_ !== undefined;
  const first = keys.find((k) => INT.test(k));
  if (keys.length === 0) out.push({ text: EMPTY_VALUES_MAP });
  if (keys.includes("true")) {
    if (keys.length > 1)
      out.push({ path: ["true"], text: { problem: "true is the on/off axis's one key; it can't stand beside other values", fix: "write true alone (elevated: { true: { … } }), or name every value" } });
    if (hasDefault) out.push({ path: ["$default"], text: { problem: "an on/off axis has no $default: off is the default", fix: "remove $default" } });
  } else if (first !== undefined && !hasDefault)
    out.push({ text: { problem: `an axis with whole-number values (${first}) has no $default`, fix: `write $default: ${JSON.stringify(first)}` } });
  if (hasDefault && keys.length > 0 && !keys.includes(String(def_))) out.push({ path: ["$default"], text: { problem: `$default ${JSON.stringify(def_)} is not one of the values`, fix: `write one of: ${keys.join(", ")}` } });
  const part = v["$part"];
  if (Array.isArray(part)) {
    // With a list, a value's content is keyed by the carriers: only `parts`, and only carrier names.
    const carriers = part as string[];
    const why = (what: string) => ({ problem: `${what}; with a $part list a value holds only parts, keyed by the carrier parts`, fix: `write parts: { ${carriers.map((c) => `${c}: { … }`).join(", ")} }` });
    for (const k of keys) {
      const c = v[k];
      if (c === null || typeof c !== "object") continue;
      const cc = c as Record<string, unknown>;
      for (const ck of Object.keys(cc)) if (ck !== "parts" && ck !== "$new" && ck !== "$replace") out.push({ path: [k, ck], text: why(`${JSON.stringify(ck)} is not under parts`) });
      const body = cc["parts"];
      if (body !== null && typeof body === "object")
        for (const pk of Object.keys(body)) if (!carriers.includes(pk)) out.push({ path: [k, "parts", pk], text: { problem: `${JSON.stringify(pk)} is not a carrier of this axis`, fix: `write one of: ${carriers.join(", ")}` } });
    }
  }
  return out;
}
const EMPTY_VALUES_MAP: IssueText = { problem: "an axis with no values", fix: 'write its values (size: { sm: {}, md: {} }), or a list (["sm", "md"])', code: "shape.empty" };

/** A component's axes: a value's content is a part's, `sets` included (Q441). */
export const axes = memo((s) => axisNodes(partGroups(s), "", { sets: opt(setList), when: opt(whenList({ component: true }, partContent(s), "Part")) }));
/** A global element's axes: a value's content is an element's. */
export const elementAxes = (g: Groups): DefNode => axisNodes(g, "Element");

// ---- a component

const BESIDE_PARTS: IssueText = { problem: "the one-part shorthand may not also have parts", fix: "move it under parts.root, or drop parts" };
const NO_VARIANTS = {
  variants: {
    problem: "a component has no variants in 0.2: its alternatives are its axes",
    fix: 'write them under axes (axes: { kind: ["solid", "soft"] }); refract migrate rewrites 0.1\'s variants',
  },
};
const own = (s: Source) => ({ axes: opt(axes(s)), nests: opt(bool()) });

const parts = memo((s) =>
  def("Parts", () =>
    rec(name(), part(s), { kebabUnique: true, what: "the parts", where: "parts", minProps: { n: 1, msg: { problem: "a component with no parts", fix: "write the parts (parts: { root: { … } }), or write the one-part shorthand", code: "shape.empty" }, inPartial: false } }),
  ),
);
/** A component with no `root` part: each axis names its carrier (Q450); one error per axis, naming the parts and showing the form. */
function carrierRules(v: Record<string, unknown>): readonly RefineIssue[] {
  const parts = v["parts"] as Record<string, unknown> | undefined;
  const axs = v["axes"] as Record<string, unknown> | undefined;
  if (!parts || !axs || "root" in parts) return [];
  const names = Object.keys(parts);
  const first = names[0]!;
  const out: RefineIssue[] = [];
  for (const [k, a] of Object.entries(axs)) {
    const isList = Array.isArray(a);
    const o = a !== null && typeof a === "object" && !isList ? (a as Record<string, unknown>) : undefined;
    const long = o !== undefined && "values" in o;
    const carried = o !== undefined && (long ? o["part"] !== undefined : o["$part"] !== undefined);
    if (carried) continue;
    const rootForm = o && !long && Object.entries(o).some(([vk, c]) => !SETTINGS.includes(vk) && c !== null && typeof c === "object" && Object.keys(c).some((ck) => ROOT_FORM.includes(ck)));
    const form = long || isList ? `{ values: [...], part: ${JSON.stringify(first)} }` : `${k}: { $part: ${JSON.stringify(first)}, … }`;
    out.push({
      path: ["axes", k],
      text: {
        problem: rootForm
          ? `this component has no root part, so the root-form content of axis ${k} (css, states, …) has no part to apply to (parts: ${names.join(", ")})`
          : `this component has no root part, so the axis ${k} has no carrier (parts: ${names.join(", ")})`,
        fix: `name the carrier: ${form}; or add a root part`,
      },
    });
  }
  return out;
}
const full = memo((s) =>
  obj(
    { ...own(s), parts: req(parts(s)), ...META },
    marked({ what: "a component", where: "a component (keys: axes, nests, parts)", retired: NO_VARIANTS, deny: Object.fromEntries(PART_KEYS.map((k) => [k, BESIDE_PARTS])), refine: { reads: ["axes", "parts"], rule: carrierRules } }, "component"),
  ),
);
const shorthand = memo((s) =>
  obj(
    { ...own(s), ...partKeys(s), ...META },
    marked({
      what: "a component",
      where: `a component (keys: axes, nests, parts, ${PART_KEYS.join(", ")})`,
      retired: NO_VARIANTS,
      refine: whenRules("part"),
      partialRefine: whenRules("part"),
      // `card: { root: {…}, label: {…} }`: parts written beside the root part's keys (F5).
      unknownMsg: (k, v) =>
        groupSlip(k) ??
        (v !== null && typeof v === "object" && !Array.isArray(v)
          ? { problem: `${k} is not a key of a one-part component`, fix: `parts go under parts (parts: { root: {…}, ${k}: {…} })` }
          : undefined),
    }, "component"),
  ),
);
/** A component: parts, or the one-part shorthand (the root part's keys beside `axes` and `nests`). */
export const component = memo((s) =>
  reads("scope", def("Component", () =>
    choice(
      [
        [{ has: ["parts"] }, full(s)],
        [{ else: true }, shorthand(s)],
      ],
      { expect: "a component: { axes?, nests?, parts } or the one-part shorthand" },
    ),
  )),
);

// ---- mixins

const MIXIN_KEYS = ["css", "apply", "use", "when", "vars", "pseudo", "states", "at", "$description", "$extensions"];
/** A mixin's content keys can't name a mixin or a group (F4): a group holding one would read as a mixin. */
const CONTENT_KEYS = ["css", "apply", "use", "when", "vars", "pseudo", "states", "at"];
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
    const when = whenList(place, content, kind === "foundation" ? "FoundationMixin" : "ComponentMixin");
    const g = groups(kind === "foundation" ? "FoundationMixin" : "ComponentMixin", content, when);
    const keys = [...Object.keys(content), "when", "pseudo", "states", "at"];
    return obj(
      {
        ...content,
        when: opt(when),
        pseudo: opt(kind === "foundation" ? pseudoNoAxis(s) : pseudo(s)),
        states: opt(g.states),
        at: opt(g.at),
        ...META,
      },
      marked({
        what: "a mixin",
        where: `a ${kind} mixin (keys: ${keys.join(", ")})`,
        // `heading: { $description: "…", h1: {…} }`: the note makes the group read as a mixin, and its children are then unknown keys; the text names the group
        unknownMsg: (k, v, path, parent) => {
          if (v === null || typeof v !== "object" || Array.isArray(v) || nearest(k, MIXIN_KEYS) !== undefined) return undefined; // a typo of a mixin key keeps the near-key hint
          const at = path.join(".");
          const noted = "$description" in parent;
          return {
            problem: `${at} has ${noted ? "a note ($description)" : "settings keys"}, so it is a mixin, and ${k} is not a key of a mixin`,
            fix: noted ? `a note goes on a mixin that has settings, not on a group of mixins: remove the note from ${at}, or move ${k} into a group with no settings keys` : `${at} has settings keys, so it is a mixin: move ${k} out, or remove the settings from the group`,
          };
        },
        refine: whenRules("mixin"),
        partialRefine: whenRules("mixin"),
        ...(kind === "foundation" && { deny: { vars: { problem: "a foundation mixin has no variables", fix: "put the variable on a component mixin, or write the value in css" } } }),
      }, "mixin"),
    );
  });

const mixinBlock = (s: Source, kind: "foundation" | "component"): DefNode => {
  const m = kind === "component" ? reads("scope", mixin(s, kind)) : mixin(s, kind);
  const D = kind === "foundation" ? "Foundation" : "Component";
  const group: DefNode = def(`${D}MixinGroup`, () =>
    rec(name({ reserved: [MIXIN_KEY_ROW] }), item, { what: "mixins", where: "a mixin group", kebabUnique: true, minProps: { n: 1, msg: EMPTY_MIXIN, inPartial: false } }),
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

/**
 * The `components` block: `mixins` (component mixins) and the components by name. Q572: the generated type reads a component
 * entry as `Component | ComponentMixinGroup` (a mixin may sit beside the components), so an editor inside a one-part component's
 * `states`, `at` or `pseudo` also offers the mixin keys. Accepted: the editor limit stays; the runtime check is exact.
 */
export const componentsBlock = memo((s) =>
  def("Components", () => obj({ mixins: opt(componentBlock(s)) }, { rest: { key: name(), value: component(s) }, tsRestNever: true, kebabUnique: true, what: "the components", where: "components" })),
);
