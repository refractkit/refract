import { describe, expect, it } from "vitest";
import * as api from "../src/index";

describe("the main entry's runtime exports", () => {
  it("are exactly the helpers and the builders", () => {
    const expected = [
      "local", "ref", "tokens",
      "add", "adjust", "alpha", "contrast", "multiply", "pow", "round", "shift",
      "and", "aria", "at", "axis", "env", "has", "mode", "state", "within",
    ];
    expect(Object.keys(api).sort()).toEqual([...expected].sort());
  });
  it("keep the helper internals private", () => {
    for (const n of ["STATE_NAMES", "KEY_ORDER", "statesMatch", "domainsAreKeys", "when", "hover", "open", "first"]) expect(n in api).toBe(false);
  });
});

describe("the ./config entry's runtime exports", () => {
  it("are the check, the grammar, the defaults, the resolver, the 0.1 options and the not-yet table and the selector grammar (`refract migrate` reads them)", async () => {
    const config = await import("../src/config");
    expect(Object.keys(config).sort()).toEqual(["CONFIG_DEFAULTS", "LEGACY_OPTIONS", "NOT_YET_ADAPTERS", "NOT_YET_BAKED", "RefractConfigSchema", "SELECTOR", "checkConfig", "legacyMessage", "legacyOption", "noConfigNote", "resolveConfig", "whenOf"].sort());
  });
  it("are not in the main entry", () => {
    for (const n of ["checkConfig", "noConfig", "CONFIG_DEFAULTS"]) expect(n in api).toBe(false);
  });
});

describe("the ./build entry's runtime exports", () => {
  it("are `build`, `formatMessage` (the CLI's text form of a message, C1) the JSON reader that feeds its `positions` (`parseJson`; M1.T2.S9) the package writer (`packageFiles`, M1.T6.S14), the token types' text and file name (`tokenTypes`, `tokenTypesName`, M1.T6.S23) and the include merge (`mergeIncludes`, M1.T6.S30), the state grammar's tables (`CORE_BANDS`, `STATE_ARIA`, `ARIA_ATTRIBUTE_STATE`, step 220a), and `build` is not in the main entry (a theme file does not carry the compiler)", async () => {
    const entry = await import("../src/build");
    expect(Object.keys(entry).sort()).toEqual(["ARIA_ATTRIBUTE_STATE", "CORE_BANDS", "STATE_ARIA", "build", "formatMessage", "mergeIncludes", "packageFiles", "parseJson", "tokenTypes", "tokenTypesName"]);
    expect("build" in api).toBe(false);
  });
});

describe("the ./query entry's readers of a finished model for `check --list` (step 193c, Q1079)", () => {
  it("export mappedTokens, colourHex and tokenCells; ./build does not", async () => {
    const query = await import("../src/query");
    for (const n of ["mappedTokens", "colourHex", "tokenCells"]) expect(typeof (query as Record<string, unknown>)[n]).toBe("function");
    const build = await import("../src/build");
    for (const n of ["mappedTokens", "colourHex", "tokenCells"]) expect(n in build).toBe(false);
  });
});

describe("the ./node entry's runtime exports (step 195, Q1090)", () => {
  it("is `loadProject`, `resolvePackage` and the programmatic `build` / `watch` (the bundler plugins' API); no other entry has `loadProject` or `watch`", async () => {
    const node = await import("../src/node");
    expect(Object.keys(node).sort()).toEqual(["build", "loadProject", "resolvePackage", "watch"]);
    for (const n of ["loadProject", "watch"]) {
      expect(n in api).toBe(false);
      expect(n in (await import("../src/build"))).toBe(false);
      expect(n in (await import("../src/query"))).toBe(false);
    }
  });
});
