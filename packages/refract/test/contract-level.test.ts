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
  it("an island that does not grow is the same model in its theme and in its own print", async () => {
    const met: R[] = [];
    const spy = defineAdapter({ name: "spy", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "tokens" }, print: (model: R, _c: R, ctx: R) => { met.push({ brand: ctx["brand"], model }); return []; } } as never);
    const r = await build({ format: 2, breakpoints: { sm: 400, xl: 1200 }, typography: { fontSize: { base: 16, scale: { lg: 2 }, fluid: { base: 20 } } }, brands: { isle: { route: "island", typography: { fontSize: { fluid: null } } } } } as never, { adapters: [{ use: spy }] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const own = met.find((m) => m["brand"] === "isle")!["model"];
    expect((met.find((m) => m["brand"] === undefined)!["model"] as R)["scopes"][0].model === own).toBe(true);
  });
  it("level 1 is what no level is; a level above the core's fails that instance alone and names both", async () => {
    const one = await run([{ use: make("a", { api: 1 }) }, { use: make("b") }]);
    expect([said(one), Object.keys(one.outputs)]).toEqual([[], ["a", "b"]]);
    const two = await run([{ use: make("a", { api: 3 }) }, { use: make("b") }]);
    expect(Object.keys(two.outputs)).toEqual(["b"]);
    expect(said(two)).toEqual(["error adapter.failed adapters[0]: the adapter a is written for level 3 of the adapter contract, and this @refractkit/core gives level 2; update @refractkit/core"]);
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
    const r = await run([{ use: make("a", { api: 3, peers: { react: "^19.0.0" } }) }, { use: make("b") }], { instances: ["b"] });
    expect(said(r)).toEqual(["error adapter.failed adapters[0]: the adapter a is written for level 3 of the adapter contract, and this @refractkit/core gives level 2; update @refractkit/core"]);
    expect(peers(r)).toEqual({});
  });
  it("below level 2 a size that grows with the window is its small end for a tokens or resolve adapter, with a note, and refused for a layers one; the values core gives say the same", async () => {
    const theme = {
      format: 2,
      modes: { fluid: ["fluid", "fixed"] },
      breakpoints: { sm: 320, xl: 1120 },
      typography: { fontSize: { base: 16, scale: { lg: 2 }, fluid: { base: 20 } } },
      layout: { spacing: { base: 4, live: true, scale: { sm: 2 }, fluid: { base: 6 } }, sizes: { base: 1, gap: { ref: "typography.fontSize.lg", fluid: { value: { ref: "typography.fontSize" } } } } },
      brands: { isle: { route: "island", typography: { fontSize: { base: 18 } } }, sun: { typography: { fontSize: { base: 17 } } } },
    };
    const seen: Record<string, R> = {};
    const reader = (name: string, extra: R, capabilities: R = {}): R => ({
      use: make(name, { ...extra, print: (model: R, core: R, ctx: R) => {
        const of = (m: R): R => ({ text: JSON.stringify([m["tokens"], m["derivations"], core["values"](m)]), lg: core["valueAt"](m, "typography.fontSize.lg", {}), sun: m["scope"] === undefined ? core["valueAt"](m, "typography.fontSize.lg", { brand: "sun" }) : undefined });
        seen[`${name}${ctx["brand"] === undefined ? "" : ` ${ctx["brand"]}`}`] = { ...of(model), isle: of(model["scopes"]?.[0].model ?? model), modes: Object.keys(model["context"].modes), wide: core["valueAt"](model, "typography.fontSize.lg", {}, { width: 1400 }), entry: core["entryAt"]?.(model, "typography.fontSize.lg", {}), own: model, inside: model["scopes"]?.[0].model };
        return [{ path: `${name}-${ctx["brand"] ?? "theme"}.txt`, contents: name }];
      } }, capabilities),
    });
    const r = (await build(theme as never, { adapters: [reader("old", {}, { cascade: "tokens" }), reader("page", {}), reader("native", { api: 1 }, { cascade: "resolve" }), reader("new", { api: 2 })] } as never)) as R;
    expect(said(r).filter((m) => / adapter\./.test(m))).toEqual([
      "note adapter.level adapters[0]: typography.fontSize.lg, layout.spacing.sm, layout.sizes.gap grow with the window or a container, and the instance old prints their small ends: the adapter old is written for level 1 of the adapter contract, and the large ends need level 2; update the adapter (its author states api: 2 once it prints both ends)",
      "error adapter.capability adapters[1]: typography.fontSize.lg, layout.spacing.sm, layout.sizes.gap grow with the window or a container, and the adapter page is written for level 1 of the adapter contract: printing them needs level 2 (the instance page); update the adapter (its author states api: 2 once it prints both ends), or list length in the instance's skip to leave every length token out",
      "note adapter.level adapters[2]: typography.fontSize.lg, layout.spacing.sm, layout.sizes.gap grow with the window or a container, and the instance native prints their small ends: the adapter native is written for level 1 of the adapter contract, and the large ends need level 2; update the adapter (its author states api: 2 once it prints both ends)",
    ]);
    expect(Object.keys(r.outputs)).toEqual(["old", "native", "new"]);
    const growth = /"kind":"fluid"|"fluid":(null|\{"(max|base|from))/;
    for (const n of ["old", "native"]) for (const k of [n, `${n} isle`]) {
      expect([seen[k]!["text"], seen[k]!["isle"].text].map((t) => growth.test(t)), k).toEqual([false, false]);
      expect(seen[k]!["modes"], k).toContain("fluid");
    }
    // one model per island, wherever the adapter meets it; a width and an entry say the small end too
    for (const n of ["old", "native", "new"]) expect(seen[n]!["inside"] === seen[`${n} isle`]!["own"], n).toBe(true);
    expect(seen["old"]!["wide"].value).toBe(2);
    expect([seen["old"]!["wide"], seen["old"]!["entry"]].map((v) => growth.test(JSON.stringify(v ?? null)))).toEqual([false, false]);
    expect([seen["old"]!["lg"], seen["old"]!["isle"].lg, seen["old"]!["sun"]].map((v: R) => [v["value"], "fluid" in v])).toEqual([[2, false], [2.25, false], [2.125, false]]);
    expect([growth.test(seen["new"]!["text"]), seen["new"]!["lg"].fluid.max]).toEqual([true, 2.5]);
    // the skip that takes every length leaves nothing to refuse
    const skipped = (await build(theme as never, { adapters: [{ ...reader("page", {}), skip: ["length"] }] } as never)) as R;
    expect(skipped.messages.filter((m: R) => m.code === "adapter.capability")).toEqual([]);
  });
  it("core.unknown stops the instance and names the member; the others print", async () => {
    for (const [member, what] of [[{ kind: "clamp" }, '"clamp"'], [{ a: 1, b: 2 }, "with the keys a, b"], [undefined, "undefined"]] as const) {
      const r = await run([{ use: make("a", { print: (_m: unknown, core: R) => core.unknown(member) }) }, { use: make("b") }]);
      expect(said(r)[0]).toContain(`adapter.failed adapters[0]: the instance a failed: the adapter does not know the model member ${what}; update the adapter`);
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
    expect(peers(await run([{ use: b, native: true }]))).toEqual({ "react-native": ">=0.76.0" });
    expect(peers(await run([{ use: make("c") }]))).toEqual({});
    // a package only the theme names, for an unrun instance too; `peers` wins over it
    const d = make("d", { peers: { react: "^18.0.0 || ^19.0.0" }, themePeers: (raw: R) => (raw.colors.ink === "#111111" ? { clsx: "*", react: "^17.0.0" } : {}) });
    expect(peers(await run([{ use: d }, { use: a }], { instances: ["a"] }))).toEqual({ clsx: "^2.0.0", react: "^18.0.0 || ^19.0.0" });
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

describe("the fixes of the freeze review", () => {
  it("core.unknown caught by the adapter still fails the instance; the member is quoted and capped", async () => {
    const swallow = (member: unknown): R => ({ use: make("a", { print: (_m: unknown, core: R) => { try { core.unknown(member); } catch { /* swallowed */ } return [{ path: "half.txt", contents: "half" }]; } }) });
    const r = await run([swallow("x".repeat(500)), { use: make("b") }]);
    expect(said(r)).toEqual([`error adapter.failed adapters[0]: the instance a failed: the adapter does not know the model member "${"x".repeat(80)}"; update the adapter`]);
    expect(Object.keys(r.outputs)).toEqual(["b"]);
    // an instance left out of the run calls its exports hook, so the same holds there
    const hidden = make("c", { exports: (_m: unknown, core: R) => { try { core.unknown("z"); } catch { /* swallowed */ } return {}; } });
    expect(said(await run([{ use: hidden }, { use: make("b") }], { instances: ["b"] }))).toEqual(['error adapter.failed adapters[0]: the instance c failed: the adapter does not know the model member "z"; update the adapter']);
  });
  it("a peer's name is checked, a lone range is written normalised, and the fix names the adapter's author", async () => {
    for (const name of ["", "Not A Package", "@scope", "../x"]) {
      const r = await run([{ use: make("a", { peers: { [name]: "^1.0.0" } }) }]);
      expect(said(r)).toEqual([`error adapter.failed adapters[0]: the instance a failed: peers names ${JSON.stringify(name)}, which is not an npm package name; this is a mistake in the adapter, not in your config: its author fixes its peers`]);
    }
    expect(peers(await run([{ use: make("a", { peers: { react: ">=  18   <20", "@types/react": "18.x", constructor: "*" } }) }]))).toEqual({ "@types/react": "^18.0.0", constructor: "*", react: ">=18.0.0 <20.0.0" });
  });
  it("a known capability with a wrong value fails the instance and names the key", async () => {
    const wrong: [string, unknown, string][] = [["utilities", "yes", "true or false"], ["rules", 1, "true or false"], ["pseudoElements", null, "true or false"], ["strategies", "atomic", "a list of names"], ["conditions", [1], "a list of names"]];
    for (const [key, value, want] of wrong) {
      const r = await run([{ use: make("a", {}, { [key]: value }) }]);
      expect(said(r)).toEqual([`error adapter.failed adapters[0]: a's capability ${key} is not ${want}; update the adapter`]);
    }
  });
  it("contract gets the print context, as exports and markup do", async () => {
    const r = await run([{ use: make("a", { contract: (_m: unknown, _c: unknown, ctx: R) => ({ name: ctx.name }) }) }]);
    expect(JSON.parse(r.files["manifest.json"]).outputs.a.contract).toEqual({ name: "a" });
  });
});
