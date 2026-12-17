import { describe, expect, it } from "vitest";
import { checkShape, editDistance, nearest, rec, str, unknown } from "../src/core/schema/index";

describe("4. near rule (Q535, Q543)", () => {
  it("editDistance is restricted Damerau-Levenshtein", () => {
    expect(editDistance("barnd", "brand")).toBe(1);
    expect(editDistance("modse", "modes")).toBe(1);
    expect(editDistance("brnd", "brand")).toBe(1);
    expect(editDistance("pallete", "palette")).toBe(2);
    expect(editDistance("ca", "abc")).toBe(3);
  });
  it("nearest", () => {
    const keys = ["brand", "palette", "modes", "ladder"];
    expect(nearest("barnd", keys)).toBe("brand");
    expect(nearest("brnd", keys)).toBe("brand");
    expect(nearest("pallete", keys)).toBe("palette");
    expect(nearest("modse", keys)).toBe("modes");
    expect(nearest("ladr", keys)).toBe("ladder");
    expect(nearest("mode", keys)).toBe("modes");
  });
  it("nearest has boundaries: more edits than allowed gives none", () => {
    expect(nearest("modxs", ["modes"])).toBe("modes"); // one edit; a 5-character key allows only one
    expect(nearest("mxxes", ["modes"])).toBeUndefined();
    expect(nearest("mdxxes", ["modes"])).toBeUndefined();
    expect(nearest("palxxxe", ["palette"])).toBeUndefined();
    expect(nearest("palxtxe", ["palette"])).toBe("palette");
  });
  it("four-letter keys match by a swap of neighbours alone (Q546)", () => {
    const s = rec(str(), unknown(), {}, ["modes", "base", "when", "live", "unit", "step"]);
    for (const k of ["bsae", "wehn", "liev", "uint", "setp"]) expect(checkShape(s, { [k]: 1 }).map((m) => m.code)).toEqual(["shape.near-key"]);
    for (const k of ["bass", "bas", "red", "bar", "line", "wen", "BSAE2", "base"]) expect(checkShape(s, { [k]: 1 }).map((m) => m.code)).not.toContain("shape.near-key");
    expect(checkShape(s, { Bsae: 1 }).map((m) => m.code)).toEqual(["shape.near-key"]);
  });
  it("the near-key warning has only candidates of 5+ characters", () => {
    const s = rec(str(), unknown(), {}, ["modes", "ladder", "scale", "palette", "when", "base", "ref", "join"]);
    for (const k of ["mode", "modse", "ladr", "pallete"]) {
      const m = checkShape(s, { [k]: 1 });
      expect(m.map((x) => x.code)).toEqual(["shape.near-key"]);
      expect(m[0]!.path).toBe(k);
      expect(m[0]!.fix).toContain("did you mean");
    }
    for (const k of ["red", "bar", "line", "wen", "bas"]) expect(checkShape(s, { [k]: 1 })).toEqual([]);
  });
});
