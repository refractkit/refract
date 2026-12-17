import { describe, expect, it } from "vitest";
import * as api from "../src/index";

describe("the main entry's runtime exports", () => {
  it("are exactly the helpers and the builders", () => {
    const expected = [
      "defineTheme", "local", "ref", "tokens",
      "add", "adjust", "alpha", "contrast", "multiply", "pow", "round", "shift",
      "and", "aria", "at", "axis", "env", "has", "mode", "state", "within",
    ];
    expect(Object.keys(api).sort()).toEqual([...expected].sort());
  });
  it("keep the helper internals private", () => {
    for (const n of ["STATE_NAMES", "KEY_ORDER", "statesMatch", "domainsAreKeys", "when", "hover", "open", "first"]) expect(n in api).toBe(false);
  });
});
