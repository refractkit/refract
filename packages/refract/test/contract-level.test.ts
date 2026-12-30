// Step 157 (M2.1.T1.S2, part A): the contract level (`api`), unknown capabilities and members, and `peers` (docs/output-interface-0.2.md, "The freeze at M2.1").
import { describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import { build } from "../src/build";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const THEME = { format: 2, colors: { ink: "#111111" } };
const make = (name: string, extra: R = {}, capabilities: R = {}) =>
  defineAdapter({ name, capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", ...capabilities } as never, print: () => [{ path: `${name}.txt`, contents: name }], ...extra } as never);
const run = async (adapters: R[], options: R = {}): Promise<R> => (await build(THEME, { adapters } as never, options as never)) as R;
const said = (r: R): string[] => r.messages.filter((m: R) => m.code !== "config.adapter-unchecked").map((m: R) => `${m.level} ${m.code} ${m.path}: ${m.problem}; ${m.fix}`);
const peers = (r: R): R => JSON.parse(r.files["manifest.json"]).peers;

describe("the contract level", () => {
  it("level 1 is what no level is; a level above the core's fails that instance alone and names both", async () => {
    const one = await run([{ use: make("a", { api: 1 }) }, { use: make("b") }]);
    expect([said(one), Object.keys(one.outputs)]).toEqual([[], ["a", "b"]]);
    const two = await run([{ use: make("a", { api: 2 }) }, { use: make("b") }]);
    expect(Object.keys(two.outputs)).toEqual(["b"]);
    expect(said(two)).toEqual(["error adapter.failed adapters[0]: the adapter a is written for level 2 of the adapter contract, and this @refractkit/core gives level 1; update @refractkit/core"]);
  });
  it("a level that is no whole number from 1 throws in defineAdapter", () => {
    for (const api of [0, 1.5, "1", null]) expect(() => make("a", { api })).toThrow(`a's api is ${JSON.stringify(api)}; give the contract level, a whole number from 1`);
  });
  it("a capability the core does not know is a note, on a token adapter too, and the instance prints; a near miss is named", async () => {
    const r = await run([{ use: make("a", {}, { shine: true }) }, { use: make("b", {}, { conditons: ["state"] }) }, { use: make("c", {}, { cascade: "tokens", shine: true }) }]);
    expect(Object.keys(r.outputs)).toEqual(["a", "b", "c"]);
    expect(said(r)).toEqual([
      "note adapter.unknown-capability adapters[0]: the adapter a states capabilities.shine, which this @refractkit/core does not know and does not read; update @refractkit/core, or remove it from the adapter",
      'note adapter.unknown-capability adapters[1]: the adapter b states capabilities.conditons, which this @refractkit/core does not know and does not read; did you mean "conditions"?',
      "note adapter.unknown-capability adapters[2]: the adapter c states capabilities.shine, which this @refractkit/core does not know and does not read; update @refractkit/core, or remove it from the adapter",
    ]);
  });
  it("core.unknown fails the instance and names the member", async () => {
    const r = await run([{ use: make("a", { print: (_m: unknown, core: R, ctx: R) => (core.unknown({ kind: "clamp" }, ctx, "colors.ink"), []) }) }]);
    expect(said(r)).toEqual(['error adapter.unknown-member colors.ink: the adapter does not know the model member "clamp"; update the adapter, or report it to its author']);
    expect(r.outputs).toEqual({});
  });
});

describe("peers", () => {
  it("are merged over the instances, sorted, an unrun one's too; the function form gets the instance's options", async () => {
    const a = make("a", { peers: { react: "^18.0.0 || ^19.0.0", clsx: "^2.0.0" } });
    const b = make("b", { peers: (o: R) => (o["native"] === true ? { "react-native": ">=0.76" } : { react: ">=18.2.0", clsx: "^2.0.0" }) });
    const want = { clsx: "^2.0.0", react: "^18.0.0 >=18.2.0 || ^19.0.0 >=18.2.0" };
    expect(peers(await run([{ use: a }, { use: b }]))).toEqual(want);
    expect(peers(await run([{ use: a }, { use: b }], { instances: ["b"] }))).toEqual(want);
    expect(peers(await run([{ use: b, native: true }]))).toEqual({ "react-native": ">=0.76" });
    expect(peers(await run([{ use: make("c") }]))).toEqual({});
  });
  it("of two majors are an error that names both instances", async () => {
    const r = await run([{ use: make("a", { peers: { react: "^18.2.0" } }) }, { use: make("b", { peers: { react: "^19.0.0" } }) }]);
    expect(said(r)).toEqual(["error adapter.peers adapters[1]: the instance b needs react ^19.0.0 and the instance a needs ^18.2.0: no version is both; update one of the adapters, or build them for separate projects"]);
  });
  it("that are not names to ranges fail the instance", async () => {
    const r = await run([{ use: make("a", { peers: { react: 19 } }) }]);
    expect(said(r)[0]).toContain("adapter.failed adapters[0]: the instance a failed: peers is not an object of package name to semver range");
  });
});
