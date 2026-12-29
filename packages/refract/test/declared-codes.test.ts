// R50 (M2.1.T2.S1): packages declare their message codes, and the config's `messages` check reads them with core's. At the source: `checkConfig`'s two passes, `resolveConfig`'s `codes`,
// `declaredCodes`, the run-time check, and `defineAdapter`'s list of core areas kept equal to the registry's.
import { describe, expect, it } from "vitest";
import { defineAdapter } from "../src/adapter";
import { checkConfig, resolveConfig } from "../src/config";
import { AREAS, CODES } from "../src/core/messages/index";
import { checkReported, declaredCodes } from "../src/core/messages/declared";

const toy = { "toy.alias-resolved": { level: "note" as const, doc: "#toy.alias-resolved", package: "toy" }, "toy.lossy": { level: "error" as const, doc: "#toy.lossy", package: "toy" } };
const codes = (ms: { code: string }[]): string[] => ms.map((m) => m.code);

describe("the messages check in two passes", () => {
  it("before the adapters load (declared false) a code core does not own waits; core's codes are checked", () => {
    expect(checkConfig({ messages: { "toy.alias-resolved": "off", "nope.thing": "off", "css.brand-selector": "off" } }, undefined, false)).toEqual([]);
    expect(codes(checkConfig({ messages: { "shape.near-kye": "off", "ref.unknown-token": "warning" } }, undefined, false))).toEqual(["config.message-unknown", "config.message-level"]);
  });
  it("after they load a declared code is set like a core code; an undeclared one in the area gets the nearest; an unknown area is an error naming the areas", () => {
    expect(checkConfig({ messages: { "toy.alias-resolved": "off", "toy.lossy": "error" } }, undefined, toy)).toEqual([]);
    expect(checkConfig({ messages: { "toy.lossy": "note" } }, undefined, toy)).toMatchObject([{ code: "config.message-level", level: "error", path: 'messages["toy.lossy"]' }]);
    expect(checkConfig({ themes: [{ theme: "./a.ts", messages: { "toy.alias-reslved": "off" } }] }, undefined, toy)).toMatchObject([{ code: "config.message-unknown", path: 'themes[0].messages["toy.alias-reslved"]', fix: 'did you mean "toy.alias-resolved"?' }]);
    const area = checkConfig({ messages: { "tyo.alias-resolved": "off" } }, undefined, toy);
    expect(area).toMatchObject([{ code: "config.message-code", level: "error" }]);
    expect(area[0]!.fix).toContain("toy");
  });
  it("no package declaring a package area's code is config.message-package naming the package; an importer's import.* code is valid once declared", () => {
    expect(checkConfig({ messages: { "import.edited": "off" } })).toMatchObject([{ code: "config.message-package", problem: expect.stringContaining("@refractkit/dtcg-import") }]);
    const imp = { "import.edited": { level: "note" as const, doc: "#import.edited", package: "@refractkit/dtcg-import" } };
    expect(checkConfig({ messages: { "import.edited": "off", "import.failed": "error" } }, undefined, imp)).toEqual([]);
    expect(checkConfig({ messages: { "import.editd": "off" } }, undefined, imp)).toMatchObject([{ code: "config.message-unknown", fix: 'did you mean "import.edited"?' }]);
  });
  it("resolveConfig with codes: false leaves a package's code to the build's check", () => {
    expect(resolveConfig({ messages: { "toy.alias-resolved": "off" } }, { codes: false }).messages.filter((m) => m.code.startsWith("config.message-"))).toEqual([]);
    expect(codes(resolveConfig({ messages: { "toy.alias-resolved": "off" } }).messages)).toContain("config.message-code");
    expect(resolveConfig({ messages: { "toy.alias-resolved": "off" } }, { codes: toy }).messages.filter((m) => m.code.startsWith("config.message-"))).toEqual([]);
  });
});

describe("declaredCodes and the run-time check", () => {
  it("merges the adapters' codes with the package that declares each, over the importers' codes; anything without codes adds nothing", () => {
    const a = defineAdapter({ name: "toy", codes: { "toy.lossy": { level: "error", doc: "#toy.lossy" } }, capabilities: { kinds: [], cascade: "tokens" }, print: () => [] });
    expect(declaredCodes([a, { print: () => [] }, null], { "import.edited": { level: "note", doc: "#", package: "@x/import" } })).toEqual({ "import.edited": { level: "note", doc: "#", package: "@x/import" }, "toy.lossy": { level: "error", doc: "#toy.lossy", package: "toy" } });
  });
  it("an undeclared code throws under tests; core's codes, declared ones and a package that declares no codes pass", () => {
    expect(() => checkReported("toy.other", "toy", { "toy.lossy": toy["toy.lossy"] })).toThrow("toy reported the code toy.other, which it does not declare");
    expect(() => checkReported("toy.lossy", "toy", { "toy.lossy": toy["toy.lossy"] })).not.toThrow();
    expect(() => checkReported("name.clash", "toy", {})).not.toThrow();
    expect(() => checkReported("toy.other", "toy", undefined)).not.toThrow();
  });
});

describe("the registry", () => {
  it("defineAdapter refuses every core area as an adapter's code area (its list is the registry's AREAS), and accepts a package area", () => {
    for (const area of AREAS) expect(() => defineAdapter({ name: area, codes: { [`${area}.x`]: { level: "note", doc: "#" } }, capabilities: { kinds: [], cascade: "tokens" }, print: () => [] }), area).toThrow(`${area} declares ${area}.x`);
    expect(defineAdapter({ name: "css", codes: { "css.x": { level: "note", doc: "#" } }, capabilities: { kinds: [], cascade: "tokens" }, print: () => [] }).name).toBe("css");
  });
  it("import.resolver-beside, which core's CLI reports, is core's code", () => {
    expect(CODES["import.resolver-beside"]).toMatchObject({ level: "note", area: "import" });
  });
});
