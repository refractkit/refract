// M1.T8.S16 (step 200, Q1106): the `floor(files)` hook of an adapter. Its results merge by maximum per browser with the feature that set each line and the union of features; a throwing or malformed floor is a warning
// (`build.floor-failed`), never an instance failure; an adapter with no hook leaves no floor.
import { describe, expect, it } from "vitest";
import { defineAdapter } from "../src/adapter";
import type { AdapterFloor } from "../src/adapter";
import { build } from "../src/build";
import { mergeFloors } from "../src/core/build/floor";

const THEME = { format: 2, colors: { ink: "#111111" } };
const adapter = (name: string, floor?: (files: Readonly<Record<string, string | Uint8Array>>) => AdapterFloor | undefined) =>
  defineAdapter({ name, capabilities: { kinds: ["color"], cascade: "tokens" }, print: () => [{ path: `${name}.txt`, contents: "x" }], ...(floor !== undefined && { floor }) });
const F = (c: number, s: number, f: number, by: [string, string, string], features: AdapterFloor["features"] = []): AdapterFloor => ({ chrome: c, safari: s, firefox: f, by: { chrome: by[0], safari: by[1], firefox: by[2] }, features });
const run = async (adapters: Record<string, ReturnType<typeof adapter>>) => build(THEME as never, { adapters: Object.keys(adapters).map((use) => ({ use })) } as never, { adapters } as never);

describe("mergeFloors", () => {
  it("takes the maximum per browser, the first instance keeps a tie, and the features are the union by name", () => {
    const a = F(111, 16.4, 113, ["base", "x", "base"], [{ name: "x", chrome: 1, safari: 16.4, firefox: 1 }]);
    const b = F(125, 16.4, 113, ["y", "z", "base"], [{ name: "z", chrome: 1, safari: 16.4, firefox: 1 }, { name: "x", chrome: 1, safari: 16.4, firefox: 1 }]);
    const m = mergeFloors([a, b])!;
    expect(m).toMatchObject({ chrome: 125, safari: 16.4, firefox: 113, by: { chrome: "y", safari: "x", firefox: "base" } });
    expect(m.features.map((f) => f.name)).toEqual(["x", "z"]);
    expect(mergeFloors([])).toBeUndefined();
  });
});

describe("the floor hook in a build", () => {
  it("is called with the instance's files, and its result is the summary's floor", async () => {
    let seen: string[] = [];
    const r = await run({ "x-alpha": adapter("x-alpha", (files) => ((seen = Object.keys(files)), F(120, 17, 121, ["f", "f", "f"]))) });
    expect(seen).toEqual(["x-alpha.txt"]);
    expect(r.summary?.floor).toMatchObject({ chrome: 120, safari: 17, firefox: 121 });
  });
  it("two instances merge by maximum", async () => {
    const r = await run({ "x-alpha": adapter("x-alpha", () => F(120, 15.4, 113, ["f", "base", "base"])), "x-beta": adapter("x-beta", () => F(111, 17, 113, ["base", "g", "base"])) });
    expect(r.summary?.floor).toMatchObject({ chrome: 120, safari: 17, by: { chrome: "f", safari: "g", firefox: "base" } });
  });
  it("an adapter with no hook leaves no floor", async () => {
    expect((await run({ "x-alpha": adapter("x-alpha") })).summary?.floor).toBeUndefined();
  });
  it("a throwing floor is a warning and the files are kept", async () => {
    const r = await run({ "x-alpha": adapter("x-alpha", () => { throw new Error("boom"); }) });
    expect(r.summary?.floor).toBeUndefined();
    expect(r.outputs["x-alpha"]).toEqual({ "x-alpha.txt": "x" });
    expect(r.messages.filter((m) => m.code === "build.floor-failed").map((m) => [m.level, m.problem])).toEqual([["warning", expect.stringContaining("boom")]]);
  });
  it("a malformed floor is a warning and the files are kept", async () => {
    const r = await run({ "x-alpha": adapter("x-alpha", () => ({ chrome: 1 }) as never) });
    expect(r.summary?.floor).toBeUndefined();
    expect(r.outputs["x-alpha"]).toEqual({ "x-alpha.txt": "x" });
    expect(r.messages.some((m) => m.code === "build.floor-failed" && m.level === "warning")).toBe(true);
  });
});
