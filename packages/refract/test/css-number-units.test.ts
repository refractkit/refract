// M1.T6.S24 (step 186): a bare number in a rule's `css` takes the unit its property's kind says, once in core, so every printer sees the same text (ADR 0002 decision 13, Q560, Q629, Q630).
// The rule is React's: px unless the property is unitless (React's list, prefixed names too) or the catalogue says another unit (a time ms, a length its slot's unit); a zero length stays `0`
// (React prints 0 as 0, and the goldens print `margin: 0`; a zero time is `0ms`, a bare 0 is no time); an angle or a function-valued property takes no number (a message, not a throw).
// This file reads the model; the printed sheet and the exhaustive table are packages/refract-css/test/css-number-units.test.ts.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Every declaration of the model's rules as `property → value text`, in order (a literal is read as the printers do). */
const textOf = (e: any): string => { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (e.kind === "literal") {
    const v = e.value;
    return v.kind === "length" ? `${v.value}${v.unit}` : String(v.value ?? v.text);
  }
  return e.kind === "derive" && e.fn === "join" ? e.args.map(textOf).join("") : `<${e.kind}>`;
};
const run = async (theme: R) => {
  const r = await build({ format: 2, ...theme } as never, { adapters: [] } as never);
  const decls: [string, string][] = [];
  for (const rule of r.model?.rules ?? []) for (const d of rule.declarations) decls.push([d.property, textOf(d.value)]);
  return { r, decls, got: Object.fromEntries(decls), errors: r.messages.filter((m) => m.level === "error"), notes: r.messages.filter((m) => m.level === "note") };
};
const part = (css: R, extra: R = {}) => ({ components: { box: { css, ...extra } } });

describe("a number in css takes its property's unit", () => {
  it("React's rule: px, unitless bare, time in ms", async () => {
    const { got, errors } = await run(part({ maxWidth: 1200, outlineOffset: 2, zIndex: 3, opacity: 0.5, lineHeight: 1.4, transitionDuration: 150, padding: 12, margin: 0 }));
    expect(errors).toEqual([]);
    expect(got).toEqual({ maxWidth: "1200px", outlineOffset: "2px", zIndex: "3", opacity: "0.5", lineHeight: "1.4", transitionDuration: "150ms", padding: "12px", margin: "0" });
  });
  it("a zero length is bare, a zero time keeps its unit", async () => {
    expect((await run(part({ borderRadius: 0, transitionDelay: 0, opacity: 0 }))).got).toEqual({ borderRadius: "0", transitionDelay: "0ms", opacity: "0" });
  });
  it("a string stays text as written", async () => {
    expect((await run(part({ maxWidth: "1200", zIndex: "3" }))).got).toEqual({ maxWidth: "1200", zIndex: "3" });
  });
  it("inside a breakpoint band, a state, a global element and a mixin it prints with its unit", async () => {
    const { got, errors } = await run({
      breakpoints: { md: 768 },
      components: { box: { css: { padding: 1 }, at: { md: { css: { maxWidth: 900 } } }, states: { hover: { css: { outlineOffset: 3 } } }, use: ["components.mixins.m"] }, mixins: { m: { css: { gap: 5 } } } },
      globals: { elements: { a: { css: { borderRadius: 4 } } } },
    });
    expect(errors).toEqual([]);
    expect([got["maxWidth"], got["outlineOffset"], got["gap"], got["borderRadius"]]).toEqual(["900px", "3px", "5px", "4px"]);
  });
});

describe("the unit comes from the catalogue, not from names (review 1 and 3)", () => {
  it("a time is ms; fontSize and letterSpacing take their slot's default, rem by rootSize and em", async () => {
    expect((await run(part({ fontSize: 16, letterSpacing: 0.5, animationDuration: 300 }))).got).toEqual({ fontSize: "1rem", letterSpacing: "0.5em", animationDuration: "300ms" });
    expect((await run({ rootSize: 10, ...part({ fontSize: 15 }) })).got).toEqual({ fontSize: "1.5rem" });
  });
  it("a slot's written unit beats its default, whatever the property: fontSize px, and padding follows layout.spacing's rem", async () => {
    expect((await run({ typography: { fontSize: { unit: "px", base: 16 } }, ...part({ fontSize: 18 }) })).got).toEqual({ fontSize: "18px" });
    expect((await run({ layout: { spacing: { unit: "rem", base: 4 } }, ...part({ padding: 12, width: 8 }) })).got).toEqual({ padding: "0.75rem", width: "8px" }); // width's first domain is layout.sizes, which writes no unit
  });
  it("a property with no slot (a logical size) is px", async () => {
    expect((await run({ layout: { spacing: { unit: "rem", base: 4 } }, ...part({ blockSize: 12 }) })).got).toEqual({ blockSize: "12px" });
  });
  // A fake subsystem row of kind `time` cannot be added here: build() takes the shipped subsystem list only, so the kind-time rule is read on the shipped rows (animation's and transitions' durations above).
});

describe("a number inside a join (review 2)", () => {
  it("takes the declaration's property unit, at any depth, and a zero stays 0", async () => {
    expect((await run(part({ margin: { join: [4, " ", 8] } }))).got).toEqual({ margin: "4px 8px" });
    expect((await run(part({ margin: { join: [0, " ", { join: [8, " ", 2] }] } }))).got).toEqual({ margin: "0 8px 2px" });
    expect((await run(part({ zIndex: { join: [3] } }))).got).toEqual({ zIndex: "3" });
  });
});

describe("rounding (review 5)", () => {
  it("a converted px or ms number rounds to 4 places, as rem does", async () => {
    expect((await run(part({ width: 1 / 3, transitionDuration: 2 / 3 }))).got).toEqual({ width: "0.3333px", transitionDuration: "0.6667ms" });
  });
});

describe("vars read by a property that needs a unit (review 1)", () => {
  it("is value.unitless-var at the vars path, with the fix", async () => {
    const { errors } = await run(part({ padding: { local: "pad" } }, { vars: { pad: 12 } }));
    expect(errors.map((m) => [m.code, m.path, m.problem, m.fix])).toEqual([["value.unitless-var", "components.box.vars.pad", "the variable pad is the number 12, read by padding, which needs a unit", 'write pad: "12px"']]);
  });
  it("a var read inside a join counts, and one read only by unitless properties stays bare and silent", async () => {
    expect((await run(part({ margin: { join: [{ local: "gap" }, " 0"] } }, { vars: { gap: 4 } }))).errors.map((m) => m.code)).toEqual(["value.unitless-var"]);
    const ok = await run(part({ opacity: { local: "alpha" }, zIndex: { local: "alpha" } }, { vars: { alpha: 1 } }));
    expect(ok.errors).toEqual([]);
    expect(ok.got["--components.box.alpha"]).toBe("1");
  });
});

describe("a number on a keyword-only property (review 6)", () => {
  it("display: 7 is value.kind-mismatch naming its keywords; an unknown property keeps React's px", async () => {
    const { errors } = await run(part({ display: 7 }));
    expect(errors.map((m) => [m.code, m.path])).toEqual([["value.kind-mismatch", "components.box.css.display"]]);
    expect(errors[0]!.problem).toContain("takes a keyword");
    expect(errors[0]!.fix).toContain('"block"');
    expect((await run(part({ someFutureProperty: 5 }))).got).toEqual({ someFutureProperty: "5px" });
  });
});

describe("a small time (review 7)", () => {
  it("0.2 prints 0.2ms and adds a note value.time-small", async () => {
    const { got, notes } = await run(part({ transitionDuration: 0.2 }));
    expect(got).toEqual({ transitionDuration: "0.2ms" });
    expect(notes.filter((m) => m.code === "value.time-small").map((m) => [m.problem, m.fix])).toEqual([["0.2 is 0.2ms", 'write "0.2s" for seconds, or 200']]);
    expect((await run(part({ transitionDuration: 1 }))).notes.filter((m) => m.code === "value.time-small")).toEqual([]);
  });
});

describe("what takes no number", () => {
  it("rotate: 45 stays a build message with its fix, not a throw", async () => {
    const { errors } = await run(part({ rotate: 45 }));
    expect(errors.map((m) => [m.code, m.fix])).toEqual([["value.kind-mismatch", 'write rotate: "45deg"']]);
  });
  it("a function-valued property takes no number: a message (the grammar's shape error), not a throw", async () => {
    const { errors } = await run(part({ filter: 4 }));
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.map((m) => m.path).join(" ")).toContain("filter");
  });
});
