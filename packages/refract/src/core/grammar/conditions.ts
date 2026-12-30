// Conditions and the registries they read (A0004.4, A0004.5, A0002.10, A0003.1–A0003.3): the `if` object with its
// closed key set and per-key forms, `when` lists (a token's: breakpoints only; a part's, a mixin's, a pseudo block's and
// a global element's: nested, to any depth), `{ if, remove: true }` in a child theme, the `modes` registry (short and
// long forms; an override only, modes are implied by use) and the `states` registry (aliases and extended core states).
// Shape only: that a condition names a declared mode, value, breakpoint, container, state or axis is M1.T2.S5's; the
// implied registry is M1.T2.S10's; flattening nested `when` (a repeated or contradicting key) and `within.depth` outside a
// `nests: true` component (Q553) are M1.T5.S1's.
import { arr, atomic, bool, choice, def, lit, nil, num, obj, oneOf, opt, reads, rec, req, str } from "../schema/builder.js";
import type { AnyNode, ArrNode, Case, DefNode, IssueText, ObjNode, Prop, RefineIssue, RefineRule } from "../schema/builder.js";
import { kebab } from "../names/index.js";
import { name } from "./names.js";
import { isWidth, WIDTH_SOURCE } from "./width.js";

/** The core states by state band, each band in its position order (conventions section 3). camelCase. One source: `CORE_STATES` and the model's bands come from it. */
export const CORE_BANDS = {
  base: ["first", "last", "only", "odd", "even", "empty", "link", "visited", "target", "placeholderShown", "required", "optional", "autofill"],
  interactive: ["hover", "focus", "focusVisible", "focusWithin", "active"],
  selected: ["current", "checked", "indeterminate", "selected", "expanded", "open", "pressed"],
  "invalid-disabled": ["invalid", "userInvalid", "readOnly", "disabled"],
} as const;
export const CORE_STATES = [...CORE_BANDS.base, ...CORE_BANDS.interactive, ...CORE_BANDS.selected, ...CORE_BANDS["invalid-disabled"]] as const;
export type CoreState = (typeof CORE_STATES)[number];

/**
 * The aria forms a core state holds (conventions C21): `<attribute>=<value>` → the state. An `aria`
 * condition or member whose printed selector equals one is the one-spelling error naming the state. A form that is not
 * a member stays an `aria` condition: `aria: "current"` and `aria: "invalid"` (= `"true"`, narrower than the members,
 * which match any value but `"false"`), `{ current: "page" }`, `{ expanded: "false" }`.
 */
export const STATE_ARIA: Readonly<Record<string, CoreState>> = {
  "checked=true": "checked",
  "checked=mixed": "indeterminate",
  "selected=true": "selected",
  "expanded=true": "expanded",
  "pressed=true": "pressed",
  "readonly=true": "readOnly",
  "disabled=true": "disabled",
  "required=true": "required",
};

const ONE = "condition.one-spelling" as const;
const PLACE = "condition.place" as const;

// ---- names inside conditions

const CAMEL = /^[a-z][A-Za-z0-9]*$/;
const camel = (v: string): string => v.replace(/-+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());

/** A state name in a condition: a core state or an alias (which ones exist is the config's). camelCase. */
const STATE_TS = `${CORE_STATES.map((x) => JSON.stringify(x)).join(" | ")} | (string & {})`;
const stateName = reads("state", str({
  what: "a state name",
  tsType: STATE_TS,
  pattern: CAMEL,
  notIn: ["rtl", "ltr"],
  notInMsg: (v) => ({
    problem: `${v} is a direction, not a state`,
    fix: `write env: { dir: "${v}" }`,
    code: ONE,
  }),
  patternMsg(v): IssueText {
    if (/^aria-/i.test(v))
      return {
        problem: `${JSON.stringify(v)} is an aria attribute, not a state`,
        fix: `write aria: "${v.slice(5)}" (or the core state that holds it)`,
        code: ONE,
      };
    if (/^data-/i.test(v))
      return {
        problem: `${JSON.stringify(v)} is a data attribute, not a state`,
        fix: `write data: "${v.slice(5)}"`,
        code: ONE,
      };
    if (/^:/.test(v))
      return {
        problem: `${JSON.stringify(v)} is a selector; a state is a name`,
        fix: `write ${JSON.stringify(camel(v.replace(/^:+/, "")))}`,
        code: ONE,
      };
    if (/^[A-Za-z][A-Za-z0-9-]*$/.test(v))
      return {
        problem: `state names are camelCase: ${JSON.stringify(v)}`,
        fix: `write ${JSON.stringify(camel(v.charAt(0).toLowerCase() + v.slice(1)))}`,
        code: ONE,
      };
    return {
      problem: `${JSON.stringify(v)} is not a state name`,
      fix: "write a core state or a declared alias (hover, focusVisible, busy)",
    };
  },
}));
const NO_NOT_OR: IssueText = {
  problem: "a condition has no NOT or OR",
  fix: 'for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }])',
  code: ONE,
};
const emptyList = (what: string, fix: string) => ({
  n: 1,
  msg: { problem: `an empty ${what}`, fix, code: "shape.empty" as const },
});

/** `state`: a name, a list (all of them), or `{ any: [...] }` (any of them). */
const STATE: AnyNode = def("StateCondition", () =>
  choice(
    [
      [{ type: "string" }, stateName],
      [
        { type: "array" },
        arr(stateName, {
          minItems: emptyList("state list", "name a state, or remove the key"),
        }),
      ],
      [
        { type: "object" },
        obj(
          {
            any: req(
              arr(stateName, {
                minItems: emptyList("any list", "name the states any of which holds"),
              }),
              'write { any: ["hover", "focusWithin"] }',
            ),
          },
          {
            what: "{ any: [...] }",
            where: "a state's any form (key: any)",
            deny: { not: NO_NOT_OR, all: { problem: "a plain list already means all of them", fix: 'write state: ["checked", "disabled"]' } },
          },
        ),
      ],
    ],
    { expect: "a state name, a list of states or { any: [...] }" },
  ),
);

/** An aria attribute name without its prefix, lowercase (`haspopup`). */
const ariaAttr = (o: { states: boolean }) =>
  str({
    what: "an aria attribute name",
    pattern: /^[a-z]+$/,
    patternMsg: (v) =>
      /^aria-/i.test(v)
        ? {
            problem: `${JSON.stringify(v)} has the aria- prefix`,
            fix: `write ${JSON.stringify(v.slice(5).toLowerCase())}`,
            code: ONE,
          }
        : {
            problem: `${JSON.stringify(v)} is not an aria attribute name`,
            fix: /^[a-zA-Z]+$/.test(v) ? `write ${JSON.stringify(v.toLowerCase())}` : 'write the attribute without its prefix ("haspopup")',
          },
    // A bare name means "true": the ones a core state holds are its spelling (Q233).
    ...(o.states && {
      notIn: Object.keys(STATE_ARIA)
        .filter((k) => k.endsWith("=true"))
        .map((k) => k.slice(0, -5)),
      notInMsg: (v: string) => ({
        problem: `aria-${v}="true" is the core state ${STATE_ARIA[`${v}=true`]!}`,
        fix: `write state: "${STATE_ARIA[`${v}=true`]!}"`,
        code: ONE,
      }),
    }),
  });
/** An aria value; under a named attribute, the values a core state holds name the state. */
const ariaValue = (attr?: string) => {
  const held = attr
    ? Object.keys(STATE_ARIA)
        .filter((k) => k.startsWith(`${attr}=`))
        .map((k) => k.slice(attr.length + 1))
    : [];
  return str({
    what: "an aria value",
    pattern: /^[\s\S]+$/,
    patternMsg: () => ({ problem: "an empty aria value", fix: 'write the value ("page"), or the name alone for "true"', code: "shape.empty" }),
    typeHint: valueHint("aria"),
    notIn: [...new Set(["true", ...held])],
    notInMsg: (v) => {
      const s = attr && STATE_ARIA[`${attr}=${v}`];
      if (s)
        return {
          problem: `aria-${attr}="${v}" is the core state ${s}`,
          fix: `write state: "${s}"`,
          code: ONE,
        };
      return {
        problem: 'an aria attribute meaning "true" is written by name',
        fix: 'write the name alone (aria: "haspopup")',
        code: ONE,
      };
    },
  });
};
/** A number or boolean where an attribute value is a string (a generator's first output). */
function valueHint(kind: "aria" | "data") {
  return (v: unknown): string | undefined => {
    if (typeof v === "number") return `quote it: "${v}"`;
    if (v === true) return kind === "aria" ? 'an attribute meaning "true" is written by name (aria: "haspopup")' : 'an attribute that is only present is written by name (data: "open")';
    if (v === false) return kind === "aria" ? 'quote it: "false"' : "leave the condition out (an absent attribute is the part's own declaration)";
    return undefined;
  };
}
const ARIA_HELD = [...new Set(Object.keys(STATE_ARIA).map((k) => k.split("=")[0]!))];
/** `aria`: attribute names (meaning `"true"`), or attribute → value. */
const ARIA: AnyNode = def("AriaCondition", () =>
  choice(
    [
      [{ type: "string" }, ariaAttr({ states: true })],
      [
        { type: "array" },
        arr(ariaAttr({ states: true }), {
          minItems: emptyList("aria list", "name an attribute, or remove the key"),
        }),
      ],
      [
        { type: "object" },
        obj(Object.fromEntries(ARIA_HELD.map((a) => [a, opt(ariaValue(a))])), {
          rest: { key: ariaAttr({ states: false }), value: ariaValue() },
          what: "aria attribute → value",
          minProps: {
            n: 1,
            msg: {
              problem: "an empty aria condition",
              fix: 'write aria: "haspopup" or aria: { current: "page" }',
              code: "shape.empty",
            },
          },
        }),
      ],
    ],
    {
      expect: 'an aria attribute name, a list of them, or attribute → value ({ current: "page" })',
    },
  ),
);

/** A data attribute name without its prefix: lowercase, digits and `-` (`state`, `highlighted`). */
const dataAttr = str({
  what: "a data attribute name",
  pattern: /^(?!data-)[a-z][a-z0-9-]*$/,
  patternMsg: (v) =>
    /^data-/i.test(v)
      ? {
          problem: `${JSON.stringify(v)} has the data- prefix`,
          fix: `write ${JSON.stringify(v.slice(5).toLowerCase())}`,
          code: ONE,
        }
      : {
          problem: `${JSON.stringify(v)} is not a data attribute name`,
          fix: `write it lowercase with dashes (${JSON.stringify(kebab(v))})`,
        },
});
/** `data`: script-set attributes by name, or name → value. */
const DATA: AnyNode = def("DataCondition", () =>
  choice(
    [
      [{ type: "string" }, dataAttr],
      [
        { type: "array" },
        arr(dataAttr, {
          minItems: emptyList("data list", "name an attribute, or remove the key"),
        }),
      ],
      [
        { type: "object" },
        rec(
          dataAttr,
          str({
            what: "an attribute value",
            pattern: /^[\s\S]+$/,
            patternMsg: () => ({ problem: "an empty data value", fix: 'write the value ("open"), or the name alone for a present attribute', code: "shape.empty" }),
            typeHint: valueHint("data"),
          }),
          {
            what: "data attribute → value",
            minProps: {
              n: 1,
              msg: {
                problem: "an empty data condition",
                fix: 'write data: "loading" or data: { state: "open" }',
                code: "shape.empty",
              },
            },
          },
        ),
      ],
    ],
    {
      expect: 'a data attribute name, a list of them, or name → value ({ state: "open" })',
    },
  ),
);

const listHint = (v: unknown): string | undefined => (Array.isArray(v) ? "one value per condition: write one entry per value (or a state's { any } for states)" : undefined);
/** A mode name in a condition: `"position.first"` is `{ position: "first" }` (one spelling). */
const modeKey = (() => {
  const n = name();
  return str({
    ...n.opts,
    patternMsg: (v: string) =>
      /^[^.]+\.[^.]+$/.test(v)
        ? { problem: `${JSON.stringify(v)} is a mode and a value in one string`, fix: `write { ${v.split(".")[0]!}: "${v.split(".")[1]!}" }`, code: ONE }
        : n.opts.patternMsg!(v),
  });
})();
const onOnly = (what: string) =>
  lit(true, {
    msg: (v) => ({
      problem: `${what} ${String(v)} is not a condition`,
      fix: v === false ? "the off state is the part's own declaration: write it without the condition" : "write true, or a value name",
    }),
  });

/** `axis`: the component's own axis → value (a name, an integer-like value, or `true` for an on/off axis). */
const AXIS = def("AxisCondition", () =>
  rec(
    name(),
    choice(
      [
        [{ type: "string" }, name()],
        [{ type: "number" }, num({ int: true, min: 0 })],
        [{ type: "boolean" }, onOnly("an on/off axis")],
      ],
      { expect: "an axis value", typeHint: listHint },
    ),
    {
      what: "axis → value",
      typeHint: () => 'write axis: { kind: "solid" }',
      minProps: {
        n: 1,
        msg: {
          problem: "an empty axis condition",
          fix: 'write axis: { kind: "solid" }',
          code: "shape.empty",
        },
      },
    },
  ),
);
/** `mode`: mode → value, `true` for an on/off mode. */
const MODE = def("ModeCondition", () =>
  reads("mode", rec(
    modeKey,
    choice(
      [
        [{ type: "string" }, name()],
        [{ type: "boolean" }, onOnly("an on/off mode")],
      ],
      { expect: "a mode value", typeHint: listHint },
    ),
    {
      what: "mode → value",
      typeHint: (v) =>
        typeof v === "string" && /^[^.]+\.[^.]+$/.test(v)
          ? `write mode: { ${v.split(".")[0]!}: "${v.split(".")[1]!}" }`
          : typeof v === "string"
            ? `write mode: { <mode>: "${v}" } (mode: { theme: "dark" })`
            : 'write mode: { theme: "dark" }',
      minProps: {
        n: 1,
        msg: {
          problem: "an empty mode condition",
          fix: 'write mode: { theme: "dark" }',
          code: "shape.empty",
        },
      },
    },
  )),
);

/** A range over named widths: a name (= min), `{ max }`, `{ only }`, `{ min, max }`; `{ min }` alone is the name. */
const range = (what: string, example: string, literals = true) => {
  // a breakpoint bound may be a literal width (Q1016); `only` is a name, a literal has no next breakpoint
  const plain = name();
  const tokenWidth = (v: string): IssueText => ({ problem: `${JSON.stringify(v)} is a width, and a token's at holds breakpoint names`, fix: "declare it: breakpoints: { tablet: 700 }, then at: { tablet: … }", code: "name.invalid" });
  const nm = () =>
    what !== "breakpoint"
      ? name()
      : literals
        ? reads("breakpoint", str({ ...plain.opts, pattern: new RegExp(`^(?:${WIDTH_SOURCE}|[A-Za-z0-9][A-Za-z0-9_-]*)$`) }))
        : reads("breakpoint", str({ ...plain.opts, pattern: new RegExp(`^(?!${WIDTH_SOURCE}$)[A-Za-z0-9][A-Za-z0-9_-]*$`), patternMsg: (v): IssueText => (isWidth(v) ? tokenWidth(v) : plain.opts.patternMsg!(v)) }));
  const only = () =>
    what === "breakpoint"
      ? reads("breakpoint", str({
          ...plain.opts,
          pattern: new RegExp(`^(?!${WIDTH_SOURCE}$)[A-Za-z0-9][A-Za-z0-9_-]*$`),
          patternMsg: (v): IssueText => (isWidth(v)
            ? !literals ? tokenWidth(v) : { problem: `only takes a breakpoint name: ${JSON.stringify(v)} is a width, and a width has no next breakpoint`, fix: `write a name ({ only: "md" }), or a range of widths ({ min: ${JSON.stringify(v)}, max: "900px" })`, code: "name.invalid" }
            : plain.opts.patternMsg!(v)),
        }))
      : name();
  return choice(
    [
      [{ type: "string" }, nm()],
      [{ has: ["only"] }, obj({ only: req(only()) }, { what: `{ only: <${what}> }`, where: "{ only } (no other key)" })],
      [
        { has: ["min"] },
        obj(
          { min: req(nm()), max: req(nm()) },
          {
            what: `a ${what} range`,
            where: `a ${what} range (keys: min, max)`,
            missingAt: {
              problem: "{ min } alone is the name itself (a name is a min)",
              fix: `write ${example}`,
              code: ONE,
            },
          },
        ),
      ],
      [
        { type: "object" },
        obj(
          {
            max: req(nm(), `write { max: ${example} }, { only: ${example} } or { min, max }`),
          },
          {
            what: `a ${what} range`,
            where: `a ${what} range (keys: max, only, min)`,
            missingAt: { problem: "a range with no bound", fix: `write ${example}, { max: ${example} }, { only: ${example} } or { min, max }`, code: "shape.empty" },
          },
        ),
      ],
    ],
    {
      expect: `a ${what} name, { max }, { only } or { min, max }`,
      typeHint: (v) => (typeof v === "number" ? `write a ${what} name (${example}): widths are set where the names are declared` : undefined),
    },
  );
};
const AT = range("breakpoint", '"md"');
/** A token's and a structure's `at`: names only; a width is declared as a breakpoint. */
const TOKEN_AT = range("breakpoint", '"md"', false);
const CONTAINER = reads("container", rec(name(), range("container size", '"md"'), {
  what: "container → size",
  typeHint: (v) => (typeof v === "string" ? `name the container: container: { card: "${v}" }` : undefined),
  minProps: {
    n: 1,
    msg: {
      problem: "an empty container condition",
      fix: 'write container: { card: "md" }',
      code: "shape.empty",
    },
  },
}));

/** `env`: the closed list, or `{ dir }` (`:dir()`). */
export const ENV = ["reduced-motion", "motion-safe", "forced-colors", "more-contrast", "print"] as const;
const ENV_SPELLED: Readonly<Record<string, string>> = {
  "motion-reduce": '"reduced-motion"',
  "prefers-reduced-motion": '"reduced-motion"',
  "reduce-motion": '"reduced-motion"',
  "contrast-more": '"more-contrast"',
  "high-contrast": '"more-contrast" (or "forced-colors")',
  rtl: '{ dir: "rtl" }',
  ltr: '{ dir: "ltr" }',
};
const envName = oneOf(ENV, {
  msg: (v) => {
    if (typeof v === "string" && ENV_SPELLED[v])
      return {
        problem: `env ${JSON.stringify(v)} is spelled differently`,
        fix: `write ${ENV_SPELLED[v]}`,
        code: ONE,
      };
    if (v === "dark" || v === "light")
      return {
        problem: `${JSON.stringify(v)} is a mode value`,
        fix: `write mode: { theme: "${v}" }`,
        code: ONE,
      };
    return {
      problem: `env ${typeof v === "string" ? JSON.stringify(v) : "value"} is not an environment condition`,
      fix: `write one of ${ENV.map((e) => JSON.stringify(e)).join(", ")}, or { dir: "rtl" }`,
    };
  },
});
const envItem: Case[] = [
  [{ type: "string" }, envName],
  [{ type: "object" }, obj({ dir: req(oneOf(["rtl", "ltr"])) }, { what: "{ dir }", where: "a direction (key: dir)" })],
];
const ENV_NODE: AnyNode = def("EnvCondition", () =>
  choice(
    [
      ...envItem,
      [
        { type: "array" },
        arr(choice(envItem, { expect: "an environment condition" }), {
          minItems: emptyList("env list", "name a condition, or remove the key"),
        }),
      ],
    ],
    {
      expect: 'an environment condition ("reduced-motion", { dir: "rtl" }) or a list of them',
    },
  ),
);

/** A part read in `has` / `within`: this component's part, or another's with one separator (`card.root`). */
const partRef = str({
  what: "a part",
  pattern: /^[A-Za-z0-9][A-Za-z0-9_-]*(\.[A-Za-z0-9][A-Za-z0-9_-]*)?$/,
  patternMsg: (v) => ({
    problem: `${JSON.stringify(v)} is not a part`,
    fix: 'write a part of this component ("root") or of another, with one dot ("card.root")',
  }),
});

const NO_DATA_READ: IssueText = {
  problem: "has and within read state, aria and axis",
  fix: 'declare an alias for the data attribute in states (open: [{ data: { state: "open" } }]) and read it with state',
  code: PLACE,
};
const HAS = obj(
  { part: opt(partRef), state: opt(STATE), aria: opt(ARIA), axis: opt(AXIS) },
  {
    what: "a has condition",
    typeHint: (v) => (typeof v === "string" ? `has is always an object: write has: { state: "${v}" }` : undefined),
    deny: { data: NO_DATA_READ },
    where: "has (keys: part, state, aria, axis)",
    minProps: {
      n: 1,
      msg: {
        problem: "an empty has",
        fix: 'write what the descendant holds (has: { state: "checked" })',
        code: "shape.empty",
      },
    },
  },
);

/** `within`; `depth` (an integer ≥ 1) is a print setting, checked against the component's `nests` by the build. */
const WITHIN = def("WithinCondition", () =>
  obj(
    {
      part: req(partRef, 'name the part the read is about (within: { part: "root", state: "hover" })'),
      state: opt(STATE),
      aria: opt(ARIA),
      has: opt(HAS),
      axis: opt(AXIS),
      depth: opt(
        num({
          int: true,
          min: 1,
          rangeMsg: (v) => ({
            problem: `depth ${v} is not a whole number of 1 or more`,
            fix: "write 1 or more (the default is 2)",
          }),
        }),
      ),
      disabled: opt(
        lit(true, {
          msg: () => ({
            problem: "disabled: false is the default",
            fix: "remove it (disabled: true keeps the read on a disabled subject)",
          }),
        }),
      ),
    },
    {
      what: "a within condition",
      where: "within (keys: part, state, aria, has, axis, depth, disabled)",
      typeHint: (v) => (typeof v === "string" ? `write within: { part: "${v}", … }` : undefined),
      deny: { data: NO_DATA_READ },
    },
  ),
);

/** The closed key set. */
export const CONDITION_KEYS = ["state", "aria", "axis", "mode", "at", "container", "data", "env", "has", "within"] as const;

/** Where a `when` list sits, which decides the condition keys it takes. */
export interface ConditionPlace {
  /** A component's part, pseudo block or one-part shorthand (`axis` allowed); false: a foundation mixin or a global element (no component). */
  component: boolean;
  /** A global element: it has no part, so `within` is an error. */
  global?: boolean;
}

const NO_WITHIN: IssueText = {
  problem: "within reads a part of a component; a global element has no part",
  fix: "condition on the element itself (state, aria, mode, …), read a descendant with has: { part: … }, or style a component's part",
  code: PLACE,
};

const NO_AXIS: IssueText = {
  problem: "axis is a component's own attribute; this entry has no component",
  fix: "condition on a mode (mode: { … }), or write the axis entry in the component's part",
  code: PLACE,
};
const NO_AXIS_ELEMENT: IssueText = {
  problem: "an element's axis needs its name and axes",
  fix: 'add name and axes (name: "link", axes: { kind: ["default", "subtle"] })',
  code: PLACE,
};
const condMemo = new Map<string, DefNode>();
/** The `if` object for a place: every key present must hold (AND). Atomic: it is the entry's identity. */
export function condition(place: ConditionPlace): DefNode {
  const k = `${place.component}:${place.global === true}`;
  const hit = condMemo.get(k);
  if (hit) return hit;
  const n = def(
    `Condition${place.global ? "Global" : ""}${place.component ? "" : "NoAxis"}`,
    () =>
      obj(
        {
          state: opt(STATE),
          aria: opt(ARIA),
          ...(place.component && { axis: opt(AXIS) }),
          mode: opt(MODE),
          at: opt(AT),
          container: opt(CONTAINER),
          data: opt(DATA),
          env: opt(ENV_NODE),
          has: opt(HAS),
          ...(!place.global && { within: opt(WITHIN) }),
        },
        {
          what: "a condition",
          where: `a condition (keys: ${CONDITION_KEYS.filter((c) => (place.component || c !== "axis") && (!place.global || c !== "within")).join(", ")})`,
          minProps: {
            n: 1,
            msg: {
              problem: "an empty condition",
              fix: 'write what must hold (if: { state: "hover" }); content with no condition belongs on the part itself',
              code: "shape.empty",
            },
          },
          typeHint: (v) => (typeof v === "string" ? `a condition is an object: write if: { state: "${v}" } (or the key it belongs to)` : undefined),
          deny: { not: NO_NOT_OR, or: NO_NOT_OR, any: NO_NOT_OR, ...(!place.component && { axis: place.global ? NO_AXIS_ELEMENT : NO_AXIS }), ...(place.global && { within: NO_WITHIN }) },
        },
      ),
    { atomic: true },
  );
  condMemo.set(k, n);
  return n;
}

const TOKEN_ONLY_AT = (key: string, fix: string): IssueText => ({
  problem: `a token's when holds breakpoints only (at); ${key} is not one`,
  fix,
  code: PLACE,
});
/** A token's `if`: `at` only. Modes go in the `modes` table; a container query lives on a part. */
export const TOKEN_CONDITION = def(
  "TokenCondition",
  () =>
    obj(
      { at: opt(TOKEN_AT) },
      {
        what: "a token condition",
        where: "a token's condition (key: at)",
        minProps: {
          n: 1,
          msg: {
            problem: "an empty condition",
            fix: 'write the breakpoint (if: { at: "md" })',
            code: "shape.empty",
          },
        },
        deny: {
          mode: TOKEN_ONLY_AT("mode", "write the value in the token's modes table (modes: { theme: { dark: … } }); a breakpoint under a mode is a when inside that mode's entry"),
          container: TOKEN_ONLY_AT("container", "a root variable can't change inside @container: write the container value on the part that reads the token"),
          ...Object.fromEntries(["state", "aria", "axis", "data", "env", "has", "within"].map((c) => [c, TOKEN_ONLY_AT(c, "condition the part that reads the token, or give it another token")])),
        },
      },
    ),
  { atomic: true },
);

const STRUCTURE_ONLY_AT = (key: string, fix: string): IssueText => ({
  problem: `a structure's when holds breakpoints only (at); ${key} is not one`,
  fix,
  code: PLACE,
});
/** A structure's `if`: `at` only, as a token's, with texts about a structure. */
export const STRUCTURE_CONDITION = def(
  "StructureCondition",
  () =>
    obj(
      { at: opt(TOKEN_AT) },
      {
        what: "a structure condition",
        where: "a structure's condition (key: at)",
        minProps: { n: 1, msg: { problem: "an empty condition", fix: 'write the breakpoint (if: { at: "md" })', code: "shape.empty" } },
        deny: Object.fromEntries(
          ["mode", "container", "state", "aria", "axis", "data", "env", "has", "within"].map((c) => [
            c,
            STRUCTURE_ONLY_AT(c, c === "mode" ? "set the structure per mode in a part's css, or use a breakpoint" : 'write at (if: { at: "md" })'),
          ]),
        ),
      },
    ),
  { atomic: true },
);

// ---- when lists

const REMOVE_IN_THEME: IssueText = {
  problem: "remove: true drops a parent's entry: it is written in a child theme",
  fix: "remove the entry instead",
  code: PLACE,
};
const removeTrue = lit(true, {
  msg: () => ({
    problem: "remove takes true",
    fix: "write remove: true, or leave the key out",
  }),
});

/**
 * A `when` entry that a child theme may drop with `{ if, remove: true }`: the entry's own node; its
 * partial is the removal form or the entry's partial, picked by the `remove` key.
 */
function removable(entry: DefNode, cond: AnyNode, defName: string): DefNode {
  const removal = obj(
    { if: req(cond), remove: req(removeTrue) },
    {
      what: "an entry that removes",
      where: "an entry that removes (keys: if, remove: true)",
    },
  );
  let part: DefNode | undefined;
  const d: DefNode = {
    ...entry,
    partial: () =>
      (part ??= def(`${defName}InChild`, () =>
        choice(
          [
            [{ has: ["remove"] }, removal],
            [{ else: true }, entry.partial()],
          ],
          { expect: "a when entry" },
        ),
      )),
  };
  return d;
}

/** A `when` is a list: a lone object is the common slip (F7). */
const listOnly = (list: ArrNode): AnyNode =>
  choice([[{ type: "array" }, list]], {
    expect: "a when list",
    typeHint: (v) => (v !== null && typeof v === "object" ? "write when: [{ if, … }] (a list of entries)" : undefined),
  });

/** A when list: keyed by each entry's condition; a child theme changes one entry, so its items are partial. */
const whenListOf = (item: AnyNode): ArrNode => arr(item, { partialItems: true });

/** A token's `when`: `[{ if: { at }, value }]`, the value a value of the token's slot. */
export function tokenWhen(value: AnyNode, defName: string): ArrNode {
  const entry = def(defName, () =>
    atomic(
      obj(
        { if: req(TOKEN_CONDITION), value: req(value) },
        {
          what: "a when entry",
          where: "a when entry (keys: if, value)",
          deny: { remove: REMOVE_IN_THEME },
        },
      ),
    ),
  );
  return whenListOf(removable(entry, TOKEN_CONDITION, defName));
}

const ONLY_IF = {
  n: 2,
  msg: { problem: "an entry with a condition and nothing under it", fix: "write what applies (css: { … }), or remove it", code: "shape.empty" } satisfies IssueText,
  inPartial: false as const,
  onlyWith: "if",
};

/** A structure's `when`: `[{ if: { at }, …the structure's settings }]`, flat; `at` only, as a token's (the same `TOKEN_CONDITION`). */
export function structureWhen(settings: Readonly<Record<string, AnyNode | Prop>>, defName: string): AnyNode {
  const keys = ["if", ...Object.keys(settings)].join(", ");
  const entry = def(defName, () =>
    atomic(obj({ if: req(STRUCTURE_CONDITION), ...settings }, { what: "a when entry", where: `a when entry (keys: ${keys})`, keep: ["if"], deny: { remove: REMOVE_IN_THEME }, minProps: ONLY_IF })),
  );
  return listOnly(whenListOf(removable(entry, STRUCTURE_CONDITION, defName)));
}

export type Props = Readonly<Record<string, AnyNode | Prop>>;

// ---- `use` and `sets` under a condition (A0004.3 Q375 Q587b; ADR 0003 d6 Q441 Q587a)

/** What the `when` entries and the state and breakpoint blocks above a node hold: the condition keys, and how a state is read. */
interface Held {
  keys: ReadonlySet<string>;
  /** The spellings that read a state: `state`, `within`, `has`, or the enclosing state block. */
  states: ReadonlySet<string>;
}
const NONE: Held = { keys: new Set(), states: new Set() };
const plainObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
/** The condition keys an `if` adds; `state`, `within: { state }` and `has: { state }` hold a state (Q587b). */
const holdIf = (h: Held, c: unknown): Held => {
  if (!plainObj(c)) return h;
  const keys = new Set(h.keys);
  const states = new Set(h.states);
  for (const k of Object.keys(c)) {
    if (c[k] === undefined) continue;
    keys.add(k);
    if (k === "state") states.add("state");
    else if ((k === "within" || k === "has") && plainObj(c[k]) && (c[k] as Record<string, unknown>)["state"] !== undefined) states.add(k);
    // a state in a `has` inside `within` reaches it too (step 147 review)
    else if (k === "within" && plainObj(c[k]) && plainObj((c[k] as Record<string, unknown>)["has"]) && ((c[k] as Record<string, unknown>)["has"] as Record<string, unknown>)["state"] !== undefined) states.add(k);
  }
  return { keys, states };
};
const holdBlock = (h: Held, key: "state" | "at"): Held => ({ keys: new Set(h.keys).add(key), states: key === "state" ? new Set(h.states).add("state") : h.states });
const list = (xs: Iterable<string>): string => [...xs].map((x) => JSON.stringify(x)).join(", ");

export type WhenOwner = "part" | "element" | "mixin";
const useFix = (owner: WhenOwner): string =>
  `${owner === "part" ? "put the mixin on the part, or " : owner === "element" ? "put the mixin on the element, or " : "put the mixin in the mixin's own use list, or "}write the state form: when: [{ if: { state: "hover" }, use: ["borders.mixins.outline"] }] (or an axis form: if: { axis: { type: "nav" } })`;
/** `use` is legal under a state, or under condition keys that are all `axis`. */
const useIssue = (h: Held, owner: WhenOwner): IssueText | undefined => {
  if (h.states.size > 0) return undefined;
  const keys = [...h.keys];
  if (keys.length > 0 && keys.every((k) => k === "axis")) return undefined;
  const bad = keys.filter((k) => k !== "axis");
  return { problem: `use sits under a state or under axis values only, not under ${list(bad)} (the condition, with the entries and blocks around it, holds ${list(keys)})`, fix: useFix(owner) };
};
/** `sets` is legal under axis values and `within` reads, and never under a state, direct or in `within` or `has`. */
const setsIssue = (h: Held): IssueText | undefined => {
  const bad = [...h.keys].filter((k) => k !== "axis" && k !== "within");
  if (h.states.size === 0 && bad.length === 0) return undefined;
  const offenders = [...new Set([...bad, ...(h.states.size > 0 ? ["state"] : [])])];
  return {
    problem: `sets reads axis values and within, never a state or another condition: not under ${list(offenders)}${h.states.has("has") || h.states.has("within") ? " (a state inside within or has counts)" : ""}`,
    fix: SETS_PLACES,
  };
};

/**
 * The rule across an owner's `when` entries and its state and breakpoint blocks: each entry's `use` and `sets` are judged by
 * the condition accumulated from the entries and blocks around it, so nesting order does not change legality.
 */
function whenIssues(node: Record<string, unknown>, held: Held, path: (string | number)[], owner: WhenOwner, out: RefineIssue[]): void {
  const when = node["when"];
  if (Array.isArray(when))
    when.forEach((e, i) => {
      if (!plainObj(e)) return;
      const h = holdIf(held, e["if"]);
      const at = [...path, "when", i];
      if (e["use"] !== undefined) {
        const t = useIssue(h, owner);
        if (t) out.push({ path: [...at, "use"], text: t });
      }
      if (e["sets"] !== undefined) {
        const t = setsIssue(h);
        if (t) out.push({ path: [...at, "sets"], text: t });
      }
      whenIssues(e, h, at, owner, out);
    });
  for (const g of ["states", "at"] as const) {
    const blocks = node[g];
    if (plainObj(blocks)) for (const [k, b] of Object.entries(blocks)) if (plainObj(b)) whenIssues(b, holdBlock(held, g === "states" ? "state" : "at"), [...path, g, k], owner, out);
  }
}
/** The refine (and child-form refine) of a place that holds `when` lists: a part, a mixin, a global element, an axis value or its part block. */
export const whenRules = (owner: WhenOwner): RefineRule => ({
  reads: ["when", "states", "at"],
  rule: (v) => {
    const out: RefineIssue[] = [];
    whenIssues(v, NONE, [], owner, out);
    return out;
  },
});
/** The schema's share: an entry's own condition, which no entry or block around it can undo (state, `at`, `mode`… stay in the accumulated one). */
const SETS_JSON_RULE = {
  if: { type: "object", required: ["sets"], properties: { sets: true } },
  then: {
    properties: {
      if: {
        type: "object",
        propertyNames: { enum: ["axis", "within"] },
        properties: { within: { not: { type: "object", required: ["state"], properties: { state: true } } } },
      },
    },
  },
};

const whenMemo = new WeakMap<Props, Map<string, AnyNode>>();
/**
 * A `when` list on a part, a mixin, a pseudo block or a global element: `[{ if, …content, when? }]`, nested
 * to any depth. `content` is the place's content keys (component.ts builds them per place and source); `suffix`
 * names the entry's def apart from other places' (`WhenEntryPart`), so a content set is one named type in the `.d.ts`.
 */
export function whenList(place: ConditionPlace, content: Props, suffix: string): AnyNode {
  const k = `${place.component}:${place.global === true}:${suffix}`;
  const byContent = whenMemo.get(content) ?? new Map<string, ArrNode>();
  whenMemo.set(content, byContent);
  const hit = byContent.get(k);
  if (hit) return hit;
  const cond = condition(place);
  const keys = ["if", ...Object.keys(content), "when"].join(", ");
  const nameOf = `WhenEntry${place.global ? "Global" : ""}${place.component ? "" : "NoAxis"}${suffix}`;
  // The entry reads its own list lazily (a def's body is made on first use), so nesting recurses to any depth.
  const entry: DefNode = def(nameOf, () =>
    obj(
      {
        if: req(cond, 'write the condition (if: { state: "hover" })'),
        ...content,
        when: opt(wrapped),
      },
      {
        what: "a when entry",
        where: `a when entry (keys: ${keys})`,
        keep: ["if"],
        deny: { remove: REMOVE_IN_THEME },
        minProps: ONLY_IF,
        ...("sets" in content && { jsonRules: [SETS_JSON_RULE], partialJsonRules: [SETS_JSON_RULE] }),
      },
    ),
  );
  const list: ArrNode = whenListOf(removable(entry, cond, nameOf));
  const wrapped = listOnly(list);
  byContent.set(k, wrapped);
  return wrapped;
}

// ---- the modes registry (ADR 0003 decision 1)

/** `bind` features, a closed list, with the values each takes. */
export const BIND_FEATURES: Readonly<Record<string, readonly string[]>> = {
  "prefers-color-scheme": ["light", "dark"],
  "prefers-contrast": ["more", "less"],
  "prefers-reduced-motion": ["reduce"],
  "prefers-reduced-transparency": ["reduce"],
  "forced-colors": ["active"],
};
const BIND_RE = new RegExp(
  `^\\(\\s*(?:${Object.entries(BIND_FEATURES)
    .map(([f, vs]) => `${f}\\s*:\\s*(?:${vs.join("|")})`)
    .join("|")})\\s*\\)$`,
);
/** A `bind` query → its neutral descriptor (`{ feature: "prefers-color-scheme", value: "dark" }`), or undefined. */
export function parseBind(q: string): { feature: string; value: string } | undefined {
  if (!BIND_RE.test(q)) return undefined;
  const [feature, value] = q.replace(/[()\s]/g, "").split(":") as [string, string];
  return { feature, value };
}
/** The supported bind queries as text, for the messages that list them. */
export const BIND_FEATURE_TEXT = Object.entries(BIND_FEATURES).map(([f, vs]) => `(${f}: ${vs.join(" | ")})`).join(", ");
const bindQuery = str({
  what: "a media query",
  pattern: BIND_RE,
  patternMsg: (v) => ({
    problem: `${JSON.stringify(v)} is not a supported bind query`,
    fix: `write one feature in parentheses: ${BIND_FEATURE_TEXT}`,
  }),
});

/** A mode named `group`: its attribute would be the mark of a utility's `group-` prefix. The text the build gives for one a table implies, too. */
export const GROUP_MODE = { problem: '"group" is reserved: data-<prefix>-group marks an element for the group- utility prefixes (group-hover:)', fix: "name the mode for what it is (cluster, team)" };
const modeName = name({
  reserved: [
    {
      names: ["brand"],
      why: "the generated brand mode",
      messages: {
        brand: {
          problem: '"brand" is the generated brand mode',
          fix: "declare brands under brands; name this mode for what it is",
        },
      },
    },
    { names: ["group"], why: "the mark of a group", messages: { group: GROUP_MODE } },
  ],
});
const valueName = name({
  reserved: [
    {
      names: ["default"],
      why: "the base values' name (index 0)",
      messages: {
        default: {
          problem: '"default" names the base values (index 0)',
          fix: "name the value for what it is; default: picks the one in force at the root",
        },
      },
    },
  ],
});
const MODE_VALUES = arr(
  choice(
    [
      [{ type: "string" }, valueName],
      [
        { type: "boolean" },
        lit(true, {
          msg: () => ({
            problem: "values: [false] is not a mode",
            fix: "write values: [true] for an on/off mode",
          }),
        }),
      ],
    ],
    { expect: "a value name, or true for an on/off mode" },
  ),
  {
    minItems: {
      n: 1,
      msg: {
        problem: "a mode with no values",
        fix: 'list its values (["light", "dark"]), or [true] for an on/off mode',
        code: "shape.empty",
      },
    },
  },
);
const emptyMap = (what: string, example: string) => ({ n: 1, msg: { problem: `an empty ${what}`, fix: `write ${example}, or remove it`, code: "shape.empty" as const }, inPartial: false as const });
/** A mode's default: one of its values. An on/off mode is off by default and can't default to on. */
const defaultName = (() => {
  const n = valueName;
  return str({
    ...n.opts,
    notIn: [...(n.opts.notIn ?? []), "true"],
    notInMsg: (v: string, path) => (v === "true" ? { problem: "an on/off mode is off by default", fix: "remove default (set the attribute where it is on)" } : n.opts.notInMsg!(v, path)),
    typeHint: (v) => (typeof v === "boolean" ? "an on/off mode is off by default: remove default" : undefined),
  });
})();
/**
 * A registry entry: the short form (a values list) or the long form. An override of the implied entry; a
 * long form without `values` adjusts the implied mode's values (checks a mode no table implies has them).
 */
const MODE_ENTRY = def("ModeEntry", () =>
  choice(
    [
      [{ type: "array" }, MODE_VALUES],
      [
        { type: "object" },
        obj(
          {
            values: opt(MODE_VALUES),
            default: opt(defaultName),
            bind: opt(
              choice(
                [
                  [{ type: "object" }, rec(valueName, bindQuery, { what: "value → media query", minProps: emptyMap("bind", 'bind: { dark: "(prefers-color-scheme: dark)" }, or bind: false') })],
                  [
                    { type: "boolean" },
                    lit(false, {
                      msg: () => ({
                        problem: "bind: true is not a setting",
                        fix: 'write value → query (bind: { dark: "(prefers-color-scheme: dark)" }), or bind: false to drop the kept binding',
                      }),
                    }),
                  ],
                ],
                { expect: "value → media query, or false" },
              ),
            ),
            scheme: opt(
              rec(valueName, oneOf(["light", "dark"]), {
                what: "value → light or dark",
                minProps: emptyMap("scheme", 'scheme: { day: "light", night: "dark" }'),
              }),
            ),
            pad: opt(bool()),
            flip: opt(
              lit(false, {
                msg: () => ({
                  problem: "flip: true is the default",
                  fix: "remove flip, or write flip: false for a mode only the build or a component sets",
                }),
              }),
            ),
          },
          {
            what: "a mode entry",
            where: "a mode entry (keys: values, default, bind, scheme, pad, flip)",
            minProps: emptyMap("mode entry", 'values: ["light", "dark"], or the setting to change (default: "dark")'),
          },
        ),
      ],
    ],
    {
      expect: 'a values list (["light", "dark"]) or { values, default?, bind?, scheme?, pad?, flip? }',
    },
  ),
);
/** The top-level `modes` registry. */
export const MODES: ObjNode = rec(modeName, MODE_ENTRY, {
  kebabUnique: true,
  absenceMeans: true,
  what: "the modes registry (mode → values or entry)",
  minProps: emptyMap("modes registry", 'tone: ["neutral", "danger"] (modes a token\'s table uses are implied)'),
  retired: { nesting: { problem: "0.1's nesting is gone: modes nest in any order and depth", fix: "remove nesting (refract migrate removes it)" } },
});

// ---- the states registry (ADR 0004 decision 5, ADR 0012 decision 1)

const className = str({
  what: "a class name",
  pattern: /^-?[_a-zA-Z][_a-zA-Z0-9-]*$/,
  patternMsg: (v) => ({
    problem: `${JSON.stringify(v)} is not one class name`,
    fix: v.startsWith(".") ? `write ${JSON.stringify(v.slice(1))}` : "write one class name, no selector",
  }),
});
const MEMBER_KEYS = { state: stateName, aria: ARIA, data: DATA, class: className } as const;
const ONE_KEY: IssueText = {
  problem: "a member holds one key: state, aria, data or class",
  fix: 'write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } })',
  code: ONE,
};
const memberEmpty = { n: 1, msg: { problem: "an empty member", fix: 'write what holds ({ data: "loading" })', code: "shape.empty" as const } };
const STRING_MEMBER = (v: unknown) => (typeof v === "string" ? 'members are structured, never selector strings: write { data: "hovered" }, { aria: "busy" } or { class: "…" }' : undefined);
/**
 * A member: one structured condition, never a selector string (one key; any member holds). `withRemove`: in a
 * child theme a member takes `remove: true`; a guard does not.
 */
const memberOf = (defName: string, withRemove: boolean) =>
  def(defName, () =>
    choice(
      [
        ...(Object.keys(MEMBER_KEYS) as (keyof typeof MEMBER_KEYS)[]).map((k): Case => [
          { has: [k] },
          obj(
            { [k]: req(MEMBER_KEYS[k]) },
            {
              what: "a member",
              where: "a member (one key: state, aria, data or class)",
              deny: {
                ...Object.fromEntries(
                  Object.keys(MEMBER_KEYS)
                    .filter((x) => x !== k)
                    .map((x) => [x, ONE_KEY]),
                ),
                ...(withRemove ? { remove: REMOVE_IN_THEME } : {}),
              },
              ...(withRemove && { partialProps: { remove: opt(removeTrue) } }),
            },
          ),
        ]),
        [{ type: "object" }, obj({}, { what: "a member", where: "a member (one key: state, aria, data or class)", minProps: memberEmpty })],
      ],
      { expect: 'a member ({ data: "loading" })', typeHint: STRING_MEMBER },
    ),
  );
const MEMBER = memberOf("StateMember", true);
const GUARD = memberOf("StateGuard", false);
const MEMBERS = arr(MEMBER, {
  partialItems: true,
  minItems: {
    n: 1,
    msg: {
      problem: "a state with no members",
      fix: 'list its members ([{ aria: "busy" }, { data: "loading" }])',
      code: "shape.empty",
    },
  },
});

const AS_ON_CORE: IssueText = {
  problem: "a core state keeps its own band and position: as places an alias",
  fix: "remove as, or declare an alias under another name with as",
  code: PLACE,
};
const NATIVE_ON_ALIAS: IssueText = {
  problem: "native limits a core state's own selector: an alias has none",
  fix: 'write native on the core state you extend (hover: { guard, native: "outside", members })',
  code: PLACE,
};
const guardFix = 'native: "outside" needs guard: the member marking the library\'s own elements (guard: { data: "rac" })';
const NATIVE = lit("outside", {
  msg: (v) =>
    v === "keep"
      ? { problem: 'native: "keep" is the default', fix: "remove native" }
      : { problem: `native ${typeof v === "string" ? JSON.stringify(v) : "value"} is not a setting`, fix: 'write native: "outside", or leave it out (keep the core selector)' },
});

/** A key naming a core state extends it: its members join the state's own selector. */
const EXTEND = def("StateExtension", () =>
  choice(
    [
      [{ type: "array" }, MEMBERS],
      [
        { has: ["native"] },
        obj(
          {
            guard: req(GUARD, guardFix),
            native: req(NATIVE),
            members: req(MEMBERS),
          },
          {
            what: "a core state's extension",
            where: "a core state's extension (keys: guard, native, members)",
            deny: { as: AS_ON_CORE },
          },
        ),
      ],
      [
        { type: "object" },
        obj(
          { guard: opt(GUARD), members: req(MEMBERS) },
          {
            what: "a core state's extension",
            where: "a core state's extension (keys: guard, native, members)",
            deny: { as: AS_ON_CORE },
          },
        ),
      ],
    ],
    { expect: "a member list or { guard?, native?, members }" },
  ),
);
/** Any other key is an alias: directly after what `as` names (a core state or an alias), else at its latest member. */
const ALIAS = def("StateAlias", () =>
  choice(
    [
      [{ type: "array" }, MEMBERS],
      [
        { type: "object" },
        obj(
          {
            // a core state or another alias: the alias sorts directly after it (Q1258, Q1261); the build checks the name
            as: opt(stateName),
            guard: opt(GUARD),
            members: req(MEMBERS),
          },
          {
            what: "an alias",
            where: "an alias (keys: as, guard, members)",
            deny: { native: NATIVE_ON_ALIAS },
          },
        ),
      ],
    ],
    { expect: "a member list or { as?, guard?, members }" },
  ),
);
const ALIAS_PREFIX = /^(group|max|only|data|aria|not)[A-Z0-9]/;
/** A printed name that reads as a condition prefix: `max-md`, `only-md`, `group-hover`, `data-open`, `aria-busy`, `sm-to-md` (a breakpoint, container size or mode name or value may not be one). */
export const PREFIX_WORD = /^(max|only|group|data|aria)-|-to-/;
/** An alias name: camelCase, not a utility prefix's kebab form. */
const flat = (v: string): string => v.toLowerCase().replace(/[-_]/g, "");
const CORE_BY_FLAT = new Map<string, string>(CORE_STATES.map((c) => [flat(c), c]));
const aliasName = str({
  what: "a state name",
  pattern: /^(?!(?:group|max|only|data|aria|not)[A-Z0-9])[a-z][A-Za-z0-9]*$/,
  // Q552: a key equal to a core state but for case or dashes is that state misspelt, not a new alias.
  notIn: ["rtl", "ltr", ...CORE_STATES],
  notInBy: flat,
  notInMsg: (v) => {
    const core = CORE_BY_FLAT.get(flat(v));
    if (core) return { problem: `${JSON.stringify(v)} is the core state ${core}`, fix: `write ${core} (a key naming a core state extends it)`, code: ONE };
    return { problem: `${v} is a direction, not a state`, fix: `condition on env: { dir: "${v}" }`, code: ONE };
  },
  patternMsg(v): IssueText {
    if (ALIAS_PREFIX.test(v))
      return {
        problem: `${JSON.stringify(v)} prints as ${JSON.stringify(kebab(v))}, which reads as a utility prefix (${v.match(ALIAS_PREFIX)![1]!}-)`,
        fix: "rename the alias",
        code: "name.reserved",
      };
    if (/^[A-Za-z][A-Za-z0-9-]*$/.test(v))
      return {
        problem: `state names are camelCase: ${JSON.stringify(v)}`,
        fix: `write ${JSON.stringify(camel(v.charAt(0).toLowerCase() + v.slice(1)))}`,
        code: ONE,
      };
    return {
      problem: `${JSON.stringify(v)} is not a state name`,
      fix: "name the alias in camelCase (busy, delayedOpen)",
      code: "name.invalid",
    };
  },
});
/** In a child theme a core state's `null` drops the members a theme added (never the state); an alias's `null` removes it. */
const orNullPartial = (n: AnyNode): Prop =>
  opt(
    choice([
      [{ type: "null" }, nil()],
      [{ else: true }, n.partial?.() ?? n],
    ]),
  );
/** The top-level `states` registry: core states extended, aliases declared. Preset keys (`guard`, `native`) are data here; presets build in M3.1. */
export const STATES: ObjNode = obj(Object.fromEntries(CORE_STATES.map((s) => [s, opt(EXTEND)])), {
  rest: {
    key: aliasName,
    value: ALIAS,
    near: CORE_STATES,
    nearMsg: { problem: "an alias named like a core state", fix: 'did you mean "<near>"? A key naming a core state extends it; any other key declares an alias' },
  },
  kebabUnique: true,
  what: "the states registry (state → members)",
  where: "states",
  minProps: { n: 1, msg: { problem: "an empty states registry", fix: 'declare an alias (busy: [{ aria: "busy" }]) or extend a core state, or remove states', code: "shape.empty" }, inPartial: false },
  partialProps: Object.fromEntries(CORE_STATES.map((s) => [s, orNullPartial(EXTEND)])),
});

// ---- the `states` and `at` groups (A0004.4, M1.T1.S13)

/** Where a conditioned `sets` is written. */
export const SETS_PLACES = 'a conditioned sets goes in a component\'s axis value (axes: { look: { urgent: { sets: { tone: "danger" } } } }) or in a when entry whose condition is a within read';
const SHAPE_EMPTY = (what: string, fix: string): { n: 1; msg: IssueText; inPartial: false } => ({ n: 1, msg: { problem: `an empty ${what}`, fix, code: "shape.empty" }, inPartial: false });
const NAME_RE = "[A-Za-z0-9][A-Za-z0-9_-]*";

const RANGE_GUARD = "(?!(?:max|min|only)-|\\d+(?:px|rem|em)?$)";
const LITERAL_KEY = `${WIDTH_SOURCE}|max-\\[${WIDTH_SOURCE}\\]|max-${NAME_RE}`;
const atName = name();
/** A key of an `at` group: a minimum (a breakpoint name, the `name()` rule, or a width), a maximum (`max-md`, `max-[700px]`) or `@<container>/<size>`. Other ranges are `when` entries. */
const atKey = reads("at-key", str({
  ...atName.opts,
  what: "a breakpoint name or @<container>/<size>",
  pattern: new RegExp(`^(?:${LITERAL_KEY}|${RANGE_GUARD}${NAME_RE}|@${NAME_RE}/${RANGE_GUARD}${NAME_RE})$`),
  patternMsg(v): IssueText {
    const w = JSON.stringify(v);
    const size = v.startsWith("@") ? (v.split("/")[1] ?? "") : v;
    const entry = (cond: string) => `write a when entry: when: [{ if: { ${v.startsWith("@") ? `container: { ${v.slice(1).split("/")[0]}: ` : "at: "}${cond}${v.startsWith("@") ? " }" : ""} }, css: { … } }]`;
    if (!v.startsWith("@")) {
      if (/^\d*\.?\d+$/.test(v)) return { problem: `${w} is a width with no unit`, fix: `write ${JSON.stringify(`${v}px`)} (px, rem or em)` };
      if (/^max-\[.*\]$/.test(v)) return { problem: `${w} is not a width`, fix: 'write max-[699px] (a number and px, rem or em)' };
      const min = /^min-\[(.*)\]$/.exec(v);
      if (min) return { problem: `${w} is a range; a width in an at group is already a min`, fix: `write ${JSON.stringify(min[1])}` };
    }
    const range = /^(max|min|only)-(.+)$/.exec(size);
    if (range) {
      if (range[1] === "min") return { problem: `${w} is a range; a name in an at group is already a min (a breakpoint may not be named so)`, fix: `write ${JSON.stringify(v.startsWith("@") ? `${v.split("/")[0]}/${range[2]}` : range[2])}` };
      return { problem: v.startsWith("@") ? `${w} is a range; an at group holds minimums only (a breakpoint may not be named so)` : `${w} is a range; an at group holds a minimum ("md", "700px") or a maximum ("max-md", "max-[700px]"), not ${range[1]} (a breakpoint may not be named so)`, fix: entry(`{ ${range[1]}: ${JSON.stringify(range[2])} }`) };
    }
    if (/^\d+(?:px|rem|em)?$/.test(size)) return { problem: `${w} is a width; a container's at key is a size name`, fix: "declare the width as a size in the container's sizes (containers: { card: { sizes: { wide: 700 } } }) and write @card/wide" };
    if (v.startsWith("@")) return { problem: `${w} is not a container breakpoint`, fix: 'write @<container>/<size> ("@card/md")' };
    return atName.opts.patternMsg!(v);
  },
}));

export type GroupKind = "Part" | "ComponentMixin" | "FoundationMixin" | "Element" | "ElementAxes";
export interface Groups {
  states: DefNode;
  at: DefNode;
  /** The entry of both groups, and its keys (the place's content, `when`, `states`, `at`): an axis value holds them too. */
  entry: DefNode;
  entryProps: Record<string, Prop>;
}
const groupMemo = new WeakMap<Props, Map<string, Groups>>();
/**
 * The `states` and `at` groups of a place. A group's entry holds the place's content (`content`: no `sets`), its `when`
 * list (`when`: the place's own, or one built for this content) and both groups again, to any depth. Named per `kind`.
 */
export function groups(kind: GroupKind, content: Props, when: AnyNode): Groups {
  const byKind = groupMemo.get(content) ?? new Map<string, Groups>();
  groupMemo.set(content, byKind);
  const hit = byKind.get(kind);
  if (hit) return hit;
  const keys = [...Object.keys(content), "when", "states", "at"].join(", ");
  const entryProps: Record<string, Prop> = {
    ...Object.fromEntries(Object.entries(content).map(([k, v]) => [k, "node" in v ? v : opt(v)])),
    when: opt(when),
    get states() { return opt(g.states); },
    get at() { return opt(g.at); },
  };
  const entry = def(`GroupEntry${kind}`, () =>
    obj(
      entryProps,
      { what: "a state's block", where: `a state's block (keys: ${keys})`, deny: { sets: { problem: `sets is not a key of a state's block (keys: ${keys}): a mode change on hover would re-style the subtree on every pointer move`, fix: SETS_PLACES } }, tsDeny: [], minProps: SHAPE_EMPTY("state block", "write what applies (css: { … }), or remove it") },
    ),
  );
  // `use` sits under a state or an axis-only condition, not directly under a breakpoint (A0004.3); a state inside the block may hold it.
  const atEntry = def(`AtEntry${kind}`, () =>
    obj(
      Object.fromEntries(Object.entries(entryProps).filter(([k]) => k !== "use")),
      {
        what: "a breakpoint's block",
        where: `a breakpoint's block (keys: ${keys.replace("use, ", "")})`,
        minProps: SHAPE_EMPTY("breakpoint block", "write what applies (css: { … }), or remove it"),
        tsDeny: ["use"],
        deny: { sets: { problem: `sets is not a key of a breakpoint's block (keys: ${keys.replace("use, ", "")}): a breakpoint is not a condition a mode can follow`, fix: SETS_PLACES }, use: { problem: "use sits under a state, not directly under a breakpoint", fix: "put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } })" } },
      },
    ),
  );
  const listHint = (group: string) => (v: unknown) => (Array.isArray(v) ? `write ${group}: { ${typeof v[0] === "string" ? v[0] : "<name>"}: { … } }` : undefined);
  const g: Groups = {
    entry,
    entryProps,
    // The core states are named keys (they complete in an editor); an alias is any other camelCase name.
    states: def(`States${kind}`, () =>
      obj(Object.fromEntries(CORE_STATES.map((st) => [st, opt(entry)])), {
        rest: { key: stateName, value: entry },
        what: "state → content",
        where: "a states group",
        typeHint: listHint("states"),
        minProps: SHAPE_EMPTY("states group", "write the states (states: { hover: { css: { … } } }), or remove it"),
      }),
    ),
    at: def(`At${kind}`, () =>
      rec(atKey, atEntry, { what: "breakpoint → content", where: "an at group", typeHint: listHint("at"), minProps: SHAPE_EMPTY("at group", "write the breakpoints (at: { md: { css: { … } } }), or remove it") }),
    ),
  };
  byKind.set(kind, g);
  return g;
}
