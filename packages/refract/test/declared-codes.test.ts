// R50 (M2.1.T2.S1): packages declare their message codes, and the config's `messages` check reads them with core's. At the source: `checkConfig`'s two passes, `resolveConfig`'s `codes`,
// `declaredCodes`, the level of a reported error, and `defineAdapter`'s list of core areas kept equal to the registry's.
import { describe, expect, it } from "vitest";
import { defineAdapter } from "../src/adapter";
import { checkConfig, resolveConfig } from "../src/config";
import { AREAS, CODES } from "../src/core/messages/index";
import { CODE_KEY } from "../src/core/config/schema";
import { effectiveLevels } from "../src/core/build/levels";
import { CORE_AREAS } from "../src/core/output/adapter";
import { declaredCodes } from "../src/core/messages/declared";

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
  it("a misspelt core import.* code gets core's nearest code and is core's, with an importer installed or without one; an importer's near code stays the importer's", () => {
    const imp = { "import.x-guessed": { level: "note" as const, package: "@acme/import-x" } };
    for (const declared of [{}, imp]) expect(checkConfig({ messages: { "import.faild": "off" } }, undefined, declared)).toMatchObject([{ code: "config.message-unknown", problem: "import.faild is not a message code of this version", fix: 'did you mean "import.failed"?' }]);
    expect(checkConfig({ messages: { "import.x-guesed": "off" } }, undefined, imp)).toMatchObject([{ code: "config.message-unknown", problem: "import.x-guesed is not a message code of @acme/import-x", fix: 'did you mean "import.x-guessed"?' }]);
  });
  it("an area may hold digits and hyphens: styled-components.x and css2.x are declared and set", () => {
    const codesOf = (name: string) => defineAdapter({ name, codes: { [`${name}.lossy-x`]: { level: "note" } }, capabilities: { kinds: [], cascade: "tokens" }, print: () => [] });
    const both = declaredCodes([codesOf("styled-components"), codesOf("css2")]);
    expect(checkConfig({ messages: { "styled-components.lossy-x": "off", "css2.lossy-x": "warning" } }, undefined, both)).toEqual([]);
    expect(checkConfig({ messages: { "styled-components.lossy-y": "off" } }, undefined, both)).toMatchObject([{ code: "config.message-unknown", fix: 'did you mean "styled-components.lossy-x"?' }]);
    // defineAdapter's own copy of the form takes and refuses what the config's does
    for (const code of ["a.b", "a-b.c-d", "a2.b3", "2a.b", "-a.b", "A.b", "a.B", "a.2b", "a_b.c", "a.b.c", "a."]) {
      const name = code.split(".")[0]!;
      const define = () => defineAdapter({ name, codes: { [code]: { level: "note" } }, capabilities: { kinds: [], cascade: "tokens" }, print: () => [] });
      if (CODE_KEY.test(code)) expect(define, code).not.toThrow();
      else expect(define, code).toThrow(`declares ${code}`);
    }
  });
  it("resolveConfig with codes: false leaves a package's code to the build's check", () => {
    expect(resolveConfig({ messages: { "toy.alias-resolved": "off" } }, { codes: false }).messages.filter((m) => m.code.startsWith("config.message-"))).toEqual([]);
    expect(codes(resolveConfig({ messages: { "toy.alias-resolved": "off" } }).messages)).toContain("config.message-code");
    expect(resolveConfig({ messages: { "toy.alias-resolved": "off" } }, { codes: toy }).messages.filter((m) => m.code.startsWith("config.message-"))).toEqual([]);
  });
});

describe("declaredCodes and a reported error", () => {
  it("merges the adapters' codes with the package that declares each, over the importers' codes; anything without codes adds nothing", () => {
    const a = defineAdapter({ name: "toy", codes: { "toy.lossy": { level: "error", doc: "#toy.lossy" } }, capabilities: { kinds: [], cascade: "tokens" }, print: () => [] });
    expect(declaredCodes([a, { print: () => [] }, null], { "import.edited": { level: "note", doc: "#", package: "@x/import" } })).toEqual({ "import.edited": { level: "note", doc: "#", package: "@x/import" }, "toy.lossy": { level: "error", doc: "#toy.lossy", package: "toy" } });
  });
  it("a message reported as an error is never lowered or switched off, whatever its code is registered or declared as", () => {
    const m = { code: "toy.alias-resolved", level: "error" as const, path: "", problem: "p", fix: "f" };
    for (const to of ["off", "note", "warning"] as const) {
      expect(effectiveLevels([m], { "toy.alias-resolved": to })).toEqual([m]);
      expect(effectiveLevels([{ ...m, code: "shape.near-key" }], { "shape.near-key": to })).toHaveLength(1);
    }
    expect(effectiveLevels([{ ...m, level: "note" }], { "toy.alias-resolved": "off" })).toEqual([]);
  });
});

describe("the registry", () => {
  it("defineAdapter's list of core areas is the registry's AREAS, no word more or less; it refuses each as an adapter's code area, and accepts a package area", () => {
    expect(CORE_AREAS.trim().split(" ").sort()).toEqual([...AREAS].sort());
    for (const area of AREAS) expect(() => defineAdapter({ name: area, codes: { [`${area}.x`]: { level: "note", doc: "#" } }, capabilities: { kinds: [], cascade: "tokens" }, print: () => [] }), area).toThrow(`${area} declares ${area}.x`);
    expect(defineAdapter({ name: "css", codes: { "css.x": { level: "note", doc: "#" } }, capabilities: { kinds: [], cascade: "tokens" }, print: () => [] }).name).toBe("css");
  });
  it("import.resolver-beside, which core's CLI reports, is core's code", () => {
    expect(CODES["import.resolver-beside"]).toMatchObject({ level: "note", area: "import" });
  });
});
