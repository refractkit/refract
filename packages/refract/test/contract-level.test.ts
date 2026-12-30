// Step 157 (M2.1.T1.S2, part A): the contract level (`api`), unknown capabilities and members, and `peers` (docs/output-interface-0.2.md, "The freeze at M2.1").
import { describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import { build } from "../src/build";
import { overlap } from "../src/core/build/peer-ranges";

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
  it("a level this core does not know is said of an instance that is not run, too", async () => {
    const r = await run([{ use: make("a", { api: 2, peers: { react: "^19.0.0" } }) }, { use: make("b") }], { instances: ["b"] });
    expect(said(r)).toEqual(["error adapter.failed adapters[0]: the adapter a is written for level 2 of the adapter contract, and this @refractkit/core gives level 1; update @refractkit/core"]);
    expect(peers(r)).toEqual({});
  });
  it("core.unknown stops the instance and names the member; the others print", async () => {
    for (const [member, what] of [[{ kind: "clamp" }, '"clamp"'], [{ a: 1, b: 2 }, "with the keys a, b"], [undefined, "undefined"]] as const) {
      const r = await run([{ use: make("a", { print: (_m: unknown, core: R) => core.unknown(member) }) }, { use: make("b") }]);
      expect(said(r)[0]).toContain(`adapter.failed adapters[0]: the instance a failed: the adapter does not know the model member ${what}: update the adapter`);
      expect(Object.keys(r.outputs)).toEqual(["b"]);
    }
  });
});

describe("the overlap of version ranges", () => {
  it("is written in the shortest form, whatever the order", () => {
    for (const [a, b, want] of [
      ["^18.0.0", "^18.2.0", "^18.2.0"],
      ["^18.0.0 || ^19.0.0", ">=18.2.0", "^18.2.0 || ^19.0.0"],
      ["^18.0.0 || ^19.0.0", "^18.0.0||^19.0.0", "^18.0.0 || ^19.0.0"],
      [">=18 <20", "18.x", "^18.0.0"],
      ["~1.4.2", "^1.4.0", "~1.4.2"],
      ["*", ">= 2", ">=2.0.0"],
      ["*", "x", "*"],
      ["1.2.3", "^1.0.0", "1.2.3"],
      [">=1.2.0", "<1.5", ">=1.2.0 <1.5.0"],
      ["<=1.2", "*", "<1.3.0"],
      ["^18.0.0", "^19.0.0", undefined],
      ["^0.76.0", "^0.77.0", undefined],
      [">=18 <19", ">=19", undefined],
      ["^0.0.3", "^0.0.4", undefined],
    ] as const) {
      expect(overlap(a, b), `${a} and ${b}`).toBe(want);
      expect(overlap(b, a), `${b} and ${a}`).toBe(want);
    }
  });
});

describe("peers", () => {
  it("are merged over the instances, sorted, an unrun one's too; the function form gets the instance's options", async () => {
    const a = make("a", { peers: { react: "^18.0.0 || ^19.0.0", clsx: "^2.0.0" } });
    const b = make("b", { peers: (o: R) => (o["native"] === true ? { "react-native": ">=0.76" } : { react: ">=18.2.0", clsx: "^2.0.0" }) });
    const want = { clsx: "^2.0.0", react: "^18.2.0 || ^19.0.0" };
    expect(peers(await run([{ use: a }, { use: b }]))).toEqual(want);
    expect(peers(await run([{ use: a }, { use: b }], { instances: ["b"] }))).toEqual(want);
    expect(peers(await run([{ use: b, native: true }]))).toEqual({ "react-native": ">=0.76" });
    expect(peers(await run([{ use: make("c") }]))).toEqual({});
  });
  it("that leave no version fail the later instance alone, in any order of three", async () => {
    const of = (name: string, react: string): R => ({ use: make(name, { peers: { react } }) });
    const r = await run([of("a", "^18.0.0"), of("b", ">=18"), of("c", "^19.0.0")]);
    expect(said(r)).toEqual(["error adapter.peer-clash adapters[2]: the instance c needs react ^19.0.0, and no version of it is also in ^18.0.0, which a and b need; update one of the adapters, or build them in separate projects"]);
    expect(r.messages.find((m: R) => m.code === "adapter.peer-clash").sources).toEqual([{ path: "adapters[0]" }, { path: "adapters[1]" }]);
    expect([Object.keys(r.outputs), peers(r)]).toEqual([["a", "b"], { react: "^18.0.0" }]);
    const s = await run([of("c", "^19.0.0"), of("b", ">=18"), of("a", "^18.0.0")]);
    expect([Object.keys(s.outputs), peers(s)]).toEqual([["c", "b"], { react: "^19.0.0" }]);
  });
  it("that are not names to ranges this reads fail the instance and say the package and the value", async () => {
    for (const range of [19, " ", "", "workspace:^", "latest", "18.0.0 - 18.9.9", "^19.0.0-rc.1", ">=2 <1"]) {
      const r = await run([{ use: make("a", { peers: { react: range } }) }]);
      expect(said(r)[0], String(range)).toContain(`adapter.failed adapters[0]: the instance a failed: peers gives react the range ${JSON.stringify(range)}: write one as ^18.2.0`);
    }
    expect(said(await run([{ use: make("a", { peers: async () => ({}) }) }]))[0]).toContain("peers is not an object of package name to version range");
  });
});
