// A bare number after a short reads as the catalogue's `bare` flag says (px, percent, number), in a range; a bare 0 is a zero length; a short without the flag lists its tokens.
import { describe, expect, it } from "vitest";
import { applyIndex, kindReads, parseApply } from "../src/core/apply";
import type { ApplyEnv } from "../src/core/apply";
import { catalogueOf } from "../src/core/index";
import { catalogueData } from "../src/core/catalogue-data";
import { CORE_STATES } from "../src/core/grammar/conditions";
import { SUBSYSTEMS } from "../src/subsystems/index";

const env: ApplyEnv = {
  catalogue: catalogueOf(SUBSYSTEMS),
  tokens: ["effects.opacity.75", "typography.fontSize.sm", "colors.brand.500", "layout.spacing.sm", "layout.spacing.md", "layout.spacing.lg"],
  breakpoints: ["sm", "md"],
  containers: {},
  modes: { theme: ["light", "dark"] },
  states: [...CORE_STATES],
  environments: ["reduced-motion", "print"],
  isKind: (kind, text) => kindReads(SUBSYSTEMS, kind, text),
};
const ix = applyIndex(env);
const withTokens = (...tokens: string[]) => applyIndex({ ...env, tokens });
const one = (text: string, at = ix) => {
  const r = parseApply(text, at);
  expect(r.problems).toEqual([]);
  return r.utilities[0]!.declarations;
};
const problem = (text: string, at = ix) => {
  const p = parseApply(text, at).problems[0]!;
  return [p.problem, p.fix];
};

describe("bare numbers on scalar utilities", () => {
  it("border-2, opacity-50 and font-600 are 2px, 0.5 and 600", () => {
    expect(one("border-2")).toEqual([{ property: "borderWidth", value: "2px" }]);
    expect(one("opacity-50")).toEqual([{ property: "opacity", value: "0.5" }]);
    expect(one("opacity-7")).toEqual([{ property: "opacity", value: "0.07" }]);
    expect(one("font-600")).toEqual([{ property: "fontWeight", value: "600" }]);
    expect(one("z-10")).toEqual([{ property: "zIndex", value: "10" }]);
    expect(one("-z-10")).toEqual([{ property: "zIndex", value: "-10" }]);
  });
  it("the border sides take a number as border does", () => {
    const sides = { t: "borderTopWidth", r: "borderRightWidth", b: "borderBottomWidth", l: "borderLeftWidth", x: "borderInlineWidth", y: "borderBlockWidth" };
    for (const [side, property] of Object.entries(sides)) {
      expect(one(`border-${side}-2`)).toEqual([{ property, value: "2px" }]);
      expect(problem(`border-${side}--2`)[0]).toBe(`"border-${side}--2": -2 is out of range, border-${side} takes a number, 0 or more`);
    }
  });
  it("a bare 0 is a zero length after every length short", () => {
    for (const [name, property] of [["p-0", "padding"], ["m-0", "margin"], ["inset-0", "inset"], ["gap-0", "gap"], ["top-0", "top"], ["w-0", "width"], ["rounded-0", "borderRadius"], ["tracking-0", "letterSpacing"], ["text-0", "fontSize"]])
      expect(one(name!)).toEqual([{ property, value: "0" }]);
    expect(one("border-0")).toEqual([{ property: "borderWidth", value: "0px" }]);
    expect(one("-m-0")).toEqual([{ property: "margin", value: "0" }]);
    expect(one("rounded-t-0").map((d) => d.value)).toEqual(["0", "0"]);
    expect(problem("duration-0")[0]).toBe('"duration-0" is not a utility of this theme: duration takes no bare number');
    expect(problem("leading-0")[0]).toContain("takes no bare number");
  });
  it("prefixes, decimals and leading zeros", () => {
    const r = parseApply("hover:border-2 md:opacity-50", ix);
    expect(r.utilities.map((u) => [u.declarations[0]!.value, u.condition])).toEqual([["2px", { state: ["hover"] }], ["0.5", { at: { min: "md" } }]]);
    expect(one("border-1.5")).toEqual([{ property: "borderWidth", value: "1.5px" }]);
    expect(one("opacity-33.333")).toEqual([{ property: "opacity", value: "0.33333" }]);
    expect(one("border-02")).toEqual([{ property: "borderWidth", value: "2px" }]);
    expect(one("font-0600")).toEqual([{ property: "fontWeight", value: "600" }]);
  });
  it("a token of the number's own property wins", () => {
    expect(one("opacity-75")).toEqual([{ property: "opacity", value: { ref: "effects.opacity.75" } }]);
    expect(one("border-2", withTokens("borders.width.2"))).toEqual([{ property: "borderWidth", value: { ref: "borders.width.2" } }]);
    expect(one("p-0", withTokens("layout.spacing.0"))).toEqual([{ property: "padding", value: { ref: "layout.spacing.0" } }]);
  });
  it("a number and a token of another property is an error naming both, and both ways of writing work", () => {
    const at = withTokens("colors.2", "colors.0", "typography.fontFamily.600");
    const cases = [
      ["border-2", "borderWidth", "2px", "colors.2", "borderColor", "border-[2px]", "border-colors-2"],
      ["outline-2", "outlineWidth", "2px", "colors.2", "outlineColor", "outline-[2px]", "outline-colors-2"],
      ["border-0", "borderWidth", "0px", "colors.0", "borderColor", "border-[0px]", "border-colors-0"],
      ["text-0", "fontSize", "0", "colors.0", "color", "text-[0]", "text-colors-0"],
      ["font-600", "fontWeight", "600", "typography.fontFamily.600", "fontFamily", "font-[600]", "font-typography-font-family-600"],
    ] as const;
    for (const [name, property, value, path, other, num, token] of cases) {
      expect(problem(name, at)).toEqual([`"${name}" is both a number (${property}: ${value}) and the token ${path} (${other})`, `for the number write ${num}, for the token ${token}`]);
      expect(one(num, at)).toEqual([{ property, value }]);
      expect(one(token, at)).toEqual([{ property: other, value: { ref: path } }]);
    }
    expect(problem("hover:border-2", at)[0]).toContain("is both a number");
  });
  it("a number outside the range fails naming it", () => {
    expect(problem("opacity-150")).toEqual(['"opacity-150": 150 is out of range, opacity takes a number from 0 to 100', "after opacity- write a number from 0 to 100; or a token of effects.opacity, or an arbitrary value (opacity-[…])"]);
    expect(problem("opacity--5")[0]).toBe('"opacity--5": -5 is out of range, opacity takes a number from 0 to 100');
    expect(problem("font-1001")[0]).toBe('"font-1001": 1001 is out of range, font takes a whole number from 1 to 1000');
    expect(problem("font-600.5")[0]).toBe('"font-600.5": 600.5 is out of range, font takes a whole number from 1 to 1000');
    expect(problem("border--2")).toEqual(['"border--2": -2 is out of range, border takes a number, 0 or more', "after border- write a number, 0 or more; or a token of borders.width, or an arbitrary value (border-[…])"]);
    expect(problem("outline--2")[0]).toBe('"outline--2": -2 is out of range, outline takes a number, 0 or more');
    expect(problem("z-1.5")).toEqual(['"z-1.5": 1.5 is out of range, z takes a whole number', "after z- write a whole number; or a token of effects.zIndex, or an arbitrary value (z-[…])"]);
  });
  it("a negative has one spelling: the minus before the utility", () => {
    expect(problem("z--10")).toEqual(['"z--10": the minus goes before the utility', "write -z-10"]);
    expect(problem("-z--10")).toEqual(['"-z--10": the minus goes before the utility', "write -z-10"]);
    expect(problem("outline-offset--2")[1]).toBe("write -outline-offset-2");
    expect(problem("m--0")[1]).toBe("write -m-0");
    expect(one("-outline-offset-2")).toEqual([{ property: "outlineOffset", value: "-2px" }]);
  });
  it("a short without the flag says it takes no bare number and lists its tokens", () => {
    expect(problem("p-4")).toEqual(['"p-4" is not a utility of this theme: p takes no bare number', "p reads layout.spacing: sm, md, lg"]);
    expect(problem("m--4")[0]).toContain("m takes no bare number");
  });
  it("the colour rows of a shared short are not numbers: border-brand-500 is the colour", () => {
    expect(one("border-brand-500")).toEqual([{ property: "borderColor", value: { ref: "colors.brand.500" } }]);
  });
  it("the catalogue publishes the flags and ranges as data", () => {
    const p = catalogueData(SUBSYSTEMS).properties;
    for (const name of ["borderWidth", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderInlineWidth", "borderBlockWidth", "outlineWidth"]) expect(p[name]).toMatchObject({ bare: "px", bareRange: { min: 0 } });
    expect(p["opacity"]).toMatchObject({ bare: "percent" });
    expect(p["fontWeight"]).toMatchObject({ bare: "number", bareRange: { min: 1, max: 1000, int: true } });
    expect(p["zIndex"]).toMatchObject({ bare: "number", bareRange: { int: true } });
    expect(p["padding"]!.bare).toBeUndefined();
  });
});
