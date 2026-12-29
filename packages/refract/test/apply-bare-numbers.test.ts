// M2.5.T1.S5 (step 115): a bare number after a short reads as the catalogue's `bare` flag says (px, percent, number), in a range, and a short without the flag names the token form.
import { describe, expect, it } from "vitest";
import { applyIndex, kindReads, parseApply } from "../src/core/apply";
import type { ApplyEnv } from "../src/core/apply";
import { catalogueOf } from "../src/core/index";
import { catalogueData } from "../src/core/catalogue-data";
import { CORE_STATES } from "../src/core/grammar/conditions";
import { SUBSYSTEMS } from "../src/subsystems/index";

const env: ApplyEnv = {
  catalogue: catalogueOf(SUBSYSTEMS),
  tokens: ["effects.opacity.75", "typography.fontSize.sm", "colors.brand.500"],
  breakpoints: ["sm", "md"],
  containers: {},
  modes: { theme: ["light", "dark"] },
  states: [...CORE_STATES],
  environments: ["reduced-motion", "print"],
  isKind: (kind, text) => kindReads(SUBSYSTEMS, kind, text),
};
const ix = applyIndex(env);
const one = (text: string) => {
  const r = parseApply(text, ix);
  expect(r.problems).toEqual([]);
  return r.utilities[0]!.declarations;
};
const problem = (text: string) => parseApply(text, ix).problems[0];

describe("bare numbers on scalar utilities", () => {
  it("border-2, opacity-50 and font-600 are 2px, 0.5 and 600", () => {
    expect(one("border-2")).toEqual([{ property: "borderWidth", value: "2px" }]);
    expect(one("opacity-50")).toEqual([{ property: "opacity", value: "0.5" }]);
    expect(one("opacity-7")).toEqual([{ property: "opacity", value: "0.07" }]);
    expect(one("font-600")).toEqual([{ property: "fontWeight", value: "600" }]);
    expect(one("z-10")).toEqual([{ property: "zIndex", value: "10" }]);
    expect(one("-z-10")).toEqual([{ property: "zIndex", value: "-10" }]);
  });
  it("a token of that name wins", () => {
    expect(one("opacity-75")).toEqual([{ property: "opacity", value: { ref: "effects.opacity.75" } }]);
  });
  it("a number outside the range fails naming it", () => {
    expect(problem("opacity-150")?.problem).toContain("0 to 100");
    expect(problem("opacity--5")?.problem).toContain("0 to 100");
    expect(problem("font-1001")?.problem).toContain("a whole number from 1 to 1000");
    expect(problem("font-0")?.problem).toContain("from 1 to 1000");
    expect(problem("font-600.5")?.problem).toContain("whole number");
    expect(problem("border--2")?.problem).toContain("2 is out of range".replace("2", "-2"));
    expect(problem("border--2")?.problem).toContain("0 or more");
    expect(problem("z-1.5")?.problem).toContain("a whole number");
  });
  it("a short without the flag names the token form", () => {
    const p = problem("text-2")!;
    expect(p.problem).toContain("takes no bare number");
    expect(p.fix).toContain("typography.fontSize.…");
    expect(p.fix).toContain("border, font, opacity, outline, outline-offset, z");
  });
  it("the colour rows of a shared short are not numbers: border-brand-500 is the colour", () => {
    expect(one("border-brand-500")).toEqual([{ property: "borderColor", value: { ref: "colors.brand.500" } }]);
  });
  it("the catalogue publishes the flags and ranges as data", () => {
    const p = catalogueData(SUBSYSTEMS).properties;
    expect(p["borderWidth"]).toMatchObject({ bare: "px", bareRange: { min: 0 } });
    expect(p["opacity"]).toMatchObject({ bare: "percent" });
    expect(p["fontWeight"]).toMatchObject({ bare: "number", bareRange: { min: 1, max: 1000, int: true } });
    expect(p["zIndex"]).toMatchObject({ bare: "number", bareRange: { int: true } });
    expect(p["outlineWidth"]).toMatchObject({ bare: "px" });
  });
});
