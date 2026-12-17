// M1.T1.S13 (step 75b): value-map axes, per-part content, responsive axes, components without root (A0004.1, Q450).
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import { checkShape, emitJsonSchema } from "../src/core/schema/index";

const theme = (o: object) => ({ format: 2, ...o });
const errors = (d: unknown, grammar = RawTheme) => checkShape(grammar, d).filter((m) => m.level === "error");
const validateTs = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const validateJson = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
const css = { css: { color: "red" } };
const ax = (axes: object, extra: object = {}) => theme({ components: { card: { axes, ...extra } } });

const accepted = (d: object) => {
  expect(errors(d)).toEqual([]);
  expect(errors(d, RawThemeJson)).toEqual([]);
  expect(validateTs(d)).toBe(true);
  expect(validateJson(d)).toBe(true);
};
/**
 * Rejected by the TS grammar and by the JSON grammar, with the same messages; returns `code | path | problem | fix` lines.
 * `schema`: whether the JSON Schema rejects it too (false: a refine rule the schema cannot carry).
 */
const rejected = (d: object, schema = true) => {
  const m = errors(d);
  const j = errors(d, RawThemeJson);
  expect(m.length).toBeGreaterThan(0);
  expect(j.length).toBeGreaterThan(0);
  expect(validateTs(d)).toBe(!schema);
  expect(validateJson(d)).toBe(!schema);
  return m.map((x) => `${x.code} | ${x.path} | ${x.problem} | ${x.fix}`).join("\n");
};

describe("1. accepted", () => {
  it("a value map with groups, per-part content, $default", () => {
    accepted(ax({ kind: { solid: {}, soft: { ...css, states: { hover: css } } } }));
    accepted(ax({ size: { $default: "md", sm: { parts: { root: css, label: css } }, md: {} } }, { parts: { root: {}, label: {} } }));
    accepted(ax({ size: { $default: "md", sm: { ...css, parts: { label: css } }, md: {} } }, { parts: { root: {}, label: {} } }));
  });
  it("whole-number values with $default, as a string or a number", () => {
    accepted(ax({ cols: { $default: "1", 1: {}, 2: css } }));
    accepted(ax({ cols: { $default: 1, 1: {}, 2: css } }));
  });
  it("on/off, carriers, responsive, the long form, values named default and part", () => {
    accepted(ax({ elevated: { true: css } }));
    accepted(ax({ wide: { $part: ["header-cell", "cell"], yes: { parts: { "header-cell": css, cell: css } } } }, { parts: { "header-cell": {}, cell: {} } }));
    accepted(ax({ size: { $responsive: ["md", "lg"], sm: {}, md: {} } }));
    accepted(ax({ size: { $responsive: true, sm: {}, md: {} } }));
    accepted(ax({ s: { values: ["a", "b"], responsive: true }, t: { values: ["a"], responsive: ["md"] } }));
    accepted(ax({ kind: { default: css, part: css, responsive: css } }));
  });
  it("a component with no root: carriers by $part, and with no axes", () => {
    accepted(theme({ components: { menu: { parts: { trigger: {}, content: {} }, axes: { size: { $part: "content", sm: css } } } } }));
    accepted(theme({ components: { menu: { parts: { trigger: {}, content: {} }, axes: { size: { values: ["sm"], part: "content" } } } } }));
    accepted(theme({ components: { menu: { parts: { trigger: {}, content: {} } } } }));
  });
  it("a global element's axes take a value map", () => {
    accepted(theme({ globals: { elements: { a: { name: "link", axes: { kind: { subtle: css, plain: {} } } } } } }));
  });
});

describe("2. rejected", () => {
  it("whole-number values with no $default name $default", () => expect(rejected(ax({ cols: { 1: {}, 2: {} } }), false)).toContain("write $default"));
  it("on/off: true beside another value, a false key, $default beside true", () => {
    expect(rejected(ax({ elevated: { true: {}, soft: {} } }), false)).toContain("true alone");
    expect(rejected(ax({ elevated: { false: {} } }))).toContain("no false key");
    expect(rejected(ax({ elevated: { $default: true, true: {} } }), false)).toContain("no $default");
  });
  it("$default that is no value, an unknown $ key", () => {
    expect(rejected(ax({ size: { $default: "xl", sm: {} } }), false)).toContain("write one of: sm");
    expect(rejected(ax({ size: { $foo: 1, sm: {} } }))).toContain("$default, $part, $responsive");
  });
  it("a $part list holds only parts, keyed by the carriers", () => {
    const parts = { parts: { cell: {} } };
    expect(rejected(ax({ wide: { $part: ["cell"], yes: css } }, parts), false)).toContain("write parts: { cell: { … } }");
    const m = rejected(ax({ wide: { $part: ["cell"], yes: { parts: { other: css } } } }, parts), false);
    expect(m).toContain("write one of: cell");
    accepted(ax({ wide: { $part: "cell", yes: { ...css, parts: { other: css } } } }, { parts: { cell: {}, other: {} } }));
  });
  it("$responsive and responsive forms", () => {
    expect(rejected(ax({ size: { $responsive: [], sm: {} } }))).toContain("shape.empty");
    rejected(ax({ size: { values: ["a"], responsive: "md" } }));
    rejected(ax({ size: { $responsive: false, sm: {} } }));
  });
  it("a component with no root: one error per axis, naming the parts and the form", () => {
    const parts = { trigger: {}, content: {} };
    const rootless = (axes: object) => theme({ components: { menu: { parts, axes } } });
    const list = rejected(rootless({ size: ["sm"] }), false).split("\n");
    expect(list).toHaveLength(1);
    expect(list[0]).toContain("has no carrier (parts: trigger, content)");
    expect(list[0]).toContain('{ values: [...], part: "trigger" }');
    const root = rejected(rootless({ size: { sm: css } }), false).split("\n");
    expect(root).toHaveLength(1);
    expect(root[0]).toContain("root-form content");
    expect(root[0]).toContain('size: { $part: "trigger", … }');
    expect(rejected(theme({ components: { menu: { parts: {} } } }))).toContain("shape.empty");
  });
  it("a value with root-form content and parts.root: write one", () => {
    expect(rejected(ax({ size: { sm: { ...css, parts: { root: css } } } }), false)).toContain("write one");
  });
  it("a key outside a value's content: a state, a breakpoint, a declaration, a part", () => {
    expect(rejected(ax({ size: { sm: { hover: css } } }))).toContain("write states: { hover: { … } }");
    expect(rejected(ax({ size: { sm: { md: css } } }))).toContain("write at: { md: { … } }");
    expect(rejected(ax({ size: { sm: { color: "red" } } }))).toContain("declarations go under css: { color: … }");
    expect(rejected(ax({ size: { sm: { label: css } } }, { parts: { root: {}, label: {} } }))).toContain("per-part content goes under parts: { label: { … } }");
    rejected(ax({ size: { sm: { pseudo: { before: css } } } }));
  });
  it("a setting written without its $ points to it", () => {
    expect(rejected(ax({ size: { default: "sm", sm: {} } }))).toContain("write $default");
    expect(rejected(ax({ size: { part: "x", sm: {} } }))).toContain("write $part");
    expect(rejected(ax({ size: { responsive: true, sm: {} } }))).toContain("write $responsive");
  });
  it("a value map with no values, $default with none, duplicates", () => {
    expect(rejected(ax({ size: {} }), false)).toContain("shape.empty");
    expect(rejected(ax({ size: { $part: "x" } }, { parts: { x: {} } }), false)).toContain("shape.empty");
    expect(rejected(ax({ size: { $default: "sm" } }), false)).not.toContain("one of:");
    expect(rejected(ax({ size: { $responsive: ["md", "md"], sm: {} } }))).toContain("listed twice");
    expect(rejected(ax({ size: { extraLarge: {}, "extra-large": {} } }), false)).toContain("print the same name");
  });
  it("a global element's axes take no $part, no part and no parts", () => {
    const el = (axes: object) => theme({ globals: { elements: { a: { name: "link", axes } } } });
    expect(rejected(el({ kind: { $part: "x", subtle: css } }))).toContain("no parts");
    expect(rejected(el({ kind: { values: ["a"], part: "x" } }))).toContain("no parts");
    expect(rejected(el({ kind: { subtle: { parts: { x: css } } } }))).toContain("an element has no parts");
  });
  it("$responsive is not a value name", () => {
    rejected(ax({ size: { values: ["$responsive"] } }));
    expect(rejected(ax({ size: { $responsive: css, sm: {} } }))).toContain("shape.no-branch");
    // as a value key it is the setting, so a value named so is written in the long form's list: also an error
    rejected(ax({ size: { values: ["$default"] } }));
  });
});
