// M1.T1.S13 (step 75a): the `states` and `at` groups, `container`, the closed pseudo list (A0004.2, A0004.4).
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import { checkShape, emitJsonSchema } from "../src/core/schema/index";

const theme = (o: object) => ({ format: 2, ...o });
const errors = (d: unknown, grammar = RawTheme) => checkShape(grammar, d).filter((m) => m.level === "error");
const validateTs = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const validateJson = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));

const css = { css: { color: "red" } };
const groups = {
  states: { hover: css, focusVisible: { use: ["borders.mixins.outline"] }, disabled: { ...css, states: { hover: css } } },
  at: { md: css, "@card/md": { ...css, states: { hover: css } } },
};
/** Every place a group sits: [label, builder of a theme with `extra` keys in that place, whether `vars` is allowed]. */
const PLACES: [string, (extra: object) => object, boolean][] = [
  ["a part", (x) => theme({ components: { card: { parts: { root: {}, link: x } } } }), true],
  ["the one-part shorthand", (x) => theme({ components: { card: x } }), true],
  ["a component mixin", (x) => theme({ components: { mixins: { box: x } } }), true],
  ["a foundation mixin", (x) => theme({ colors: { mixins: { control: x } } }), false],
  ["a global element", (x) => theme({ globals: { elements: { a: x } } }), false],
];

/** Both checks: TS grammar and JSON grammar agree with Ajv. */
const accepted = (d: object) => {
  expect(errors(d)).toEqual([]);
  expect(errors(d, RawThemeJson)).toEqual([]);
  expect(validateTs(d)).toBe(true);
  expect(validateJson(d)).toBe(true);
};
/** Rejected by the check and by the JSON Schema; returns the errors' `code | problem | fix`. */
const rejected = (d: object) => {
  const m = errors(d);
  expect(m.length).toBeGreaterThan(0);
  expect(errors(d, RawThemeJson).length).toBeGreaterThan(0);
  expect(validateTs(d)).toBe(false);
  expect(validateJson(d)).toBe(false);
  return m.map((x) => `${x.code} | ${x.problem} | ${x.fix}`).join("\n");
};

describe("1. accepted", () => {
  for (const [label, at, vars] of PLACES)
    it(`${label}: states and at groups`, () => {
      accepted(at(groups));
      if (vars) accepted(at({ states: { hover: { vars: { gap: "1px" } } } }));
    });
  it("a part named link beside root, with a states key link", () => {
    accepted(theme({ components: { card: { parts: { root: { states: { link: css } }, link: { states: { link: css, open: css, first: css } } } } } }));
  });
  it("a state block holds a when list and groups to any depth", () => {
    accepted(theme({ components: { card: { states: { hover: { when: [{ if: { mode: { theme: "dark" } }, css: { color: "red" } }], at: { md: { states: { focus: css } } } } } } } }));
  });
  it("container: true and a name", () => {
    accepted(theme({ components: { card: { parts: { root: { container: true }, body: { container: "card" } } } } }));
  });
  it("an at key is any name; md-lg and x-large pass the shape (the model checks they exist)", () => {
    accepted(theme({ components: { card: { at: { "x-large": css, "md-lg": css, maximum: css } } } }));
  });
  it("pseudo names from the list", () => {
    accepted(theme({ components: { card: { pseudo: { before: css, "first-line": css, "file-selector-button": css } } } }));
  });
});

describe("2. rejected", () => {
  const part = (x: object) => theme({ components: { card: x } });
  it("a kebab state key names the camelCase one", () => {
    const m = rejected(part({ states: { "focus-visible": css } }));
    expect(m).toContain('write "focusVisible"');
    expect(m).toContain("condition.one-spelling");
  });
  it("aria- and : keys get the condition messages", () => {
    expect(rejected(part({ states: { "aria-pressed": css } }))).toContain('write aria: "pressed"');
    expect(rejected(part({ states: { ":hover": css } }))).toContain('write "hover"');
  });
  it("rtl is an env, not a state", () => expect(rejected(part({ states: { rtl: css } }))).toContain('env: { dir: "rtl" }'));
  it("an empty group and an empty block are shape.empty", () => {
    expect(rejected(part({ states: {} }))).toContain("shape.empty | an empty states group");
    expect(rejected(part({ states: { hover: {} } }))).toContain("shape.empty | an empty state block");
    expect(rejected(part({ at: {} }))).toContain("shape.empty | an empty at group");
    expect(rejected(part({ at: { md: {} } }))).toContain("shape.empty | an empty breakpoint block");
  });
  it("an at key that is a range or a width names the when form", () => {
    // a maximum is a key since Q1031 ("max-md", "max-[700px]"); only-… and min-… are not
    expect(rejected(part({ at: { "only-md": css } }))).toContain('when: [{ if: { at: { only: "md" } }');
    // a literal width is a key since M1.T6.S28 (Q1016): a unitless one is the error
    expect(rejected(part({ at: { "768": css } }))).toContain('write "768px"');
    expect(rejected(part({ at: { "min-md": css } }))).toContain('write "md"');
    expect(rejected(part({ at: { "max-[768]": css } }))).toContain("max-[699px]");
    expect(rejected(part({ at: { "@card": css } }))).toContain("@<container>/<size>");
  });
  it("sets is not state content; a foundation mixin's state block takes no vars", () => {
    expect(rejected(part({ states: { hover: { sets: { theme: "dark" } } } }))).toContain("keys: css, apply, vars, use, when, states, at");
    rejected(theme({ colors: { mixins: { control: { states: { hover: { vars: { a: "1" } } } } } } }));
    rejected(theme({ globals: { elements: { a: { states: { hover: { vars: { a: "1" } } } } } } }));
  });
  it("use directly under a breakpoint is an error; under a state in it is not", () => {
    expect(rejected(part({ at: { md: { use: ["borders.mixins.outline"] } } }))).toContain("put the mixin on the part, or under a state");
    accepted(part({ at: { md: { states: { hover: { use: ["borders.mixins.outline"] } } } } }));
  });
  it("states: [...] and at: [...] write the object form; a state or breakpoint key on a part names its group", () => {
    expect(rejected(part({ states: ["hover"] }))).toContain("write states: { hover: { … } }");
    expect(rejected(part({ at: ["md"] }))).toContain("write at: { md: { … } }");
    expect(rejected(part({ hover: css }))).toContain("write states: { hover: { … } }");
    expect(rejected(part({ md: css }))).toContain("write at: { md: { … } }");
    expect(rejected(theme({ components: { card: { parts: { root: { hover: css } } } } }))).toContain("write states: { hover: { … } }");
  });
  it("at keys: the container half is guarded too; a range-named breakpoint says so", () => {
    expect(rejected(part({ at: { "@card/max-md": css } }))).toContain("a breakpoint may not be named so");
    expect(rejected(part({ at: { "@card/768": css } }))).toContain("is a width");
    expect(rejected(part({ at: { "only-md": css } }))).toContain("a breakpoint may not be named so");
  });
  it("container: false is an error that says to leave it out", () => {
    expect(rejected(part({ container: false }))).toContain("leave container out");
  });
  it("a pseudo key: colons and camelCase name the listed one, any other lists the names", () => {
    expect(rejected(part({ pseudo: { "::after": css } }))).toContain('write "after"');
    // S55 item 5: a range's thumb and track have no one standard selector, so the names are refused (they printed `::range-thumb`)
    expect(rejected(part({ pseudo: { "range-thumb": css } }))).toContain("needs one selector per browser");
    expect(rejected(part({ pseudo: { "range-track": css } }))).toContain("globals.elements");
    expect(rejected(part({ pseudo: { ":before": css } }))).toContain('write "before"');
    expect(rejected(part({ pseudo: { "::placeholder": css } }))).toContain('write "placeholder"');
    expect(rejected(part({ pseudo: { firstLine: css } }))).toContain('write "first-line"');
    const m = rejected(part({ pseudo: { foo: css } }));
    expect(m).toContain("before, after, placeholder, selection");
  });
});

describe("3. the JSON grammar and the schema agree on a nest", () => {
  it("a state under a state under an at", () => {
    accepted(theme({ components: { card: { at: { md: { states: { hover: { states: { focus: css } } } } } } } }));
    rejected(theme({ components: { card: { at: { md: { states: { hover: { states: { "focus-visible": css } } } } } } } }));
  });
});
