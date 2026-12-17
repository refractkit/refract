// M1.T1.S16 (step 78b): the `utilities` block, schema only.
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { checkShape, emitJsonSchema } from "../src/core/schema/index";
import { RawTheme } from "../src/subsystems/index";
import type { RawTheme as RawThemeType, RawThemePartial } from "../src/index";

const theme = (utilities: unknown) => ({ format: 2, utilities });
const errors = (d: unknown) => checkShape(RawTheme, d).filter((m) => m.level === "error");
const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const pass = (u: unknown) => {
  expect(errors(theme(u))).toEqual([]);
  expect(validate(theme(u))).toBe(true);
};
const fail = (u: unknown) => {
  const m = errors(theme(u));
  expect(m.length).toBeGreaterThan(0);
  expect(validate(theme(u))).toBe(false);
  return m.map((x) => `${x.problem} / ${x.fix}`).join("\n");
};

describe("utilities", () => {
  it("accepts the forms", () => {
    pass(true);
    pass({ $description: "d", colors: { $description: "c", $extensions: { "com.x": 1 } } });
    pass({ spacing: true, colors: { states: ["hover", "focusVisible", "hover", "data-open", "aria-busy", "group-hover"], at: true } });
    pass({ colors: { containers: ["card/md"], modes: ["dark"], env: ["reduced-motion"] } });
    pass({ colors: { at: ["md", "lg"], containers: true } });
    pass({ typography: { include: { tokens: { fontSize: ["sm", "md"] }, properties: ["fontSize"] } } });
    pass({ colors: { include: ["colors.brand"], exclude: ["colors.brand.900"] } });
    pass({ colors: { include: { tokens: ["colors.brand"] } } });
    pass({ colors: {}, mixins: ["colors.mixins.solid", "colors.mixins.group.solid"], keep: ["p-4"] });
    pass({ radii: null });
  });
  it("accepts null on a family in a child theme", () => {
    expect(checkShape(RawTheme.partial(), { format: 2, utilities: { colors: null } }).filter((m) => m.level === "error")).toEqual([]);
  });
  it("rejects with a fix", () => {
    expect(fail({ shadow: true })).toMatch(/did you mean "shadows"\?.*families: spacing/);
    expect(fail({ colors: { states: ["focus-visible"] } })).toContain('write "focusVisible"');
    expect(fail({ colors: { states: ["aria-current"] } })).toContain('write "current"');
    expect(fail({ colors: { states: ["print"] } })).toContain("put it in env");
    expect(fail({ colors: { states: ["reduced-motion"] } })).toContain("put it in env");
    expect(fail({ colors: { containers: ["@card/md"] } })).toContain('no @ here: write "card/md"');
    expect(fail({ content: ["src/**"] })).toContain("refract.config: utilities.content");
    expect(fail({ families: {} })).toContain("0.1's families is include");
    expect(fail({ mixins: ["solid"] })).toContain("<domain>.mixins.<name>");
    expect(fail(false)).toContain("remove it, or write true");
    fail({ colors: { env: ["sepia"] } });
    fail({ colors: { at: false } });
    fail({ keep: ["a b"] });
    fail({ colors: { nope: true } });
  });
  it("review fixes (F8)", () => {
    pass({ colors: { states: ["data-open", "data-state=open", "group-hover", "group-data-state=open", "aria-busy"] } });
    pass({ colors: { include: { tokens: { colors: ["brand.900"] }, properties: ["backgroundColor"] } } });
    expect(fail({ colors: { states: ["peer-hover"] } })).toContain("peer is not carried into 0.2 (ADR 0007)");
    expect(fail({ colors: { states: ["data-[state=open]"] } })).toContain("data-<name> or data-<name>=<value>");
    expect(fail({ colors: { include: { properties: ["background-color"] } } })).toContain('write "backgroundColor"');
    expect(fail({})).toContain("write utilities: true");
    expect(errors(theme({})).map((m) => m.code)).toEqual(["shape.empty"]);
    expect(fail({ colors: { at: "md" } })).toContain('write a list: ["md"]');
    expect(fail({ colors: { states: "hover" } })).toContain('["hover"]');
    expect(fail({ keep: "p-4" })).toContain('["p-4"]');
  });
  it("a child theme: null on utilities, a family key, mixins, keep", () => {
    const ok = (d: unknown) => expect(checkShape(RawTheme.partial(), d).filter((m) => m.level === "error")).toEqual([]);
    ok({ format: 2, utilities: null });
    ok({ format: 2, utilities: { colors: { states: null, at: null, include: null }, mixins: null, keep: null } });
    ok({ format: 2, utilities: {} });
    expect(errors(theme(null)).length).toBeGreaterThan(0);
  });
  it("the types", () => {
    const ok: RawThemePartial = { format: 2, extends: "./parent.json", utilities: { spacing: true, radii: null, colors: { states: ["hover"], at: true } } };
    expect(ok).toBeDefined();
    const full: RawThemeType = { format: 2, utilities: { colors: { include: ["colors.brand"] }, mixins: ["colors.mixins.solid"] } };
    expect(full).toBeDefined();
    // @ts-expect-error utilities: false
    const bad: RawThemeType = { format: 2, utilities: false };
    expect(bad).toBeDefined();
    // @ts-expect-error not a family
    const unk: RawThemeType = { format: 2, utilities: { nope: true } };
    expect(unk).toBeDefined();
  });
});
