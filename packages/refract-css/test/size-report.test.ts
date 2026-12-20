// M1.T6.S15 (step 175): the size report (`diagnostics.json` `size`, the `build.size` note), the tokens layer's blocks and alternatives, `budget.css` and goal 6's exceptions (ADR 0007 decision 9, ADR 0003 decisions 4 and 7).
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden, validateSchema as validate } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const dschema = JSON.parse(readFileSync(createRequire(`${process.cwd()}/package.json`).resolve("@theme-registry/refract/diagnostics.schema.json"), "utf8")) as R;
const counters = { gzipSize: (b: Uint8Array) => gzipSync(b, { level: 9 }).length, brotliSize: (b: Uint8Array) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length };
const run = async (adapters: R[], config: R = {}, options: R = {}) => {
  const theme = await load("theme", "theme.ts");
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters, ...config } as never, { adapters: { css }, theme: "diffract", ...options } as never);
  const d = r.files["diagnostics.json"] === undefined ? {} : (JSON.parse(r.files["diagnostics.json"] as string) as R);
  return { r, size: d["size"] as R, d };
};

describe("the size report", () => {
  it("holds rules and raw bytes only (deterministic), per file and per layer; the layer rows and the statement add up to the files; validates against the schema", async () => {
    const { r, size, d } = await run([{ use: "css" }], {}, counters);
    const s = size["instances"]["css"];
    expect(Object.keys(s.files).sort()).toEqual(["scopes/blue.css", "theme.css"]);
    expect(s.files["theme.css"].rules).toBeGreaterThan(10);
    expect(s.files["theme.css"].raw).toBe(Buffer.byteLength((r.outputs["css"] as R)["theme.css"]));
    for (const m of [...Object.values(s.files), ...Object.values(s.layers), s.total] as R[]) expect(Object.keys(m).sort()).toEqual(["raw", "rules"]);
    expect(Object.keys(s.layers)).toEqual(expect.arrayContaining(["refract.tokens", "refract.reset", "(statement)"]));
    expect(s.layers["(statement)"].raw).toBeGreaterThan(0);
    expect(Object.values(s.layers).reduce((n: number, m) => n + (m as R)["raw"], 0)).toBe(Object.values(s.files).reduce((n: number, m) => n + (m as R)["raw"], 0));
    expect(s.total).toEqual(s.files["theme.css"]); // the budget counts theme.css and the component files, not an island's
    expect(s.components).toEqual({});
    expect(JSON.stringify(d)).not.toMatch(/gzip|brotli/);
    expect(validate(dschema, d)).toEqual([]);
  });
  it("the compressed sizes are in the summary only, and absent without their counters; diagnostics.json is the same with or without them", async () => {
    const a = await run([{ use: "css" }]);
    const b = await run([{ use: "css" }], {}, counters);
    expect(a.r.summary!.css).toEqual([{ instance: "css", rules: expect.any(Number), raw: expect.any(Number) }]);
    expect(b.r.summary!.css![0]!.gzip).toBe(counters.gzipSize(Buffer.from((b.r.outputs["css"] as R)["theme.css"])));
    expect(b.r.summary!.css![0]!.brotli).toBe(counters.brotliSize(Buffer.from((b.r.outputs["css"] as R)["theme.css"])));
    expect(a.r.files["diagnostics.json"]).toBe(b.r.files["diagnostics.json"]);
    expect(b.r.messages.some((m: R) => m.code === "build.size")).toBe(false);
  });
  it("goal 6's facts are data in the report", async () => {
    const { size } = await run([{ use: "css" }]);
    expect(size["goal6"]["deepestDepth"]).toEqual({ depth: expect.any(Number), islands: ["blue"] });
  });
  it("a file per component: each component's rules and bytes; the total is theme.css plus every component file", async () => {
    const { size } = await run([{ use: "css", files: "components" }]);
    const s = size["instances"]["css"];
    const names = Object.keys(s.components);
    expect(names.length).toBeGreaterThan(0);
    expect(Object.keys(s.files)).toEqual(expect.arrayContaining(["theme.css", ...names.map((n) => `components/${n}.css`)]));
    expect(s.total.raw).toBe(s.files["theme.css"].raw + names.reduce((n, c) => n + s.components[c].raw, 0));
  });
  it("the tokens layer: declarations per block (root, each mode value, each island) and the alternatives per declaration", async () => {
    const { r, size } = await run([{ use: "css" }]);
    const blocks = size["instances"]["css"].tokens as R[];
    const root = blocks.find((b) => b["file"] === "theme.css" && b["selector"].startsWith(":root"))!;
    const text = (r.outputs["css"] as R)["theme.css"] as string;
    const rootBlock = text.slice(text.indexOf(":root {"), text.indexOf("\n  }", text.indexOf(":root {")));
    expect(root["declarations"]).toBe((rootBlock.match(/^ {4}\S+:/gm) ?? []).length);
    expect(blocks.some((b) => b["file"] === "scopes/blue.css")).toBe(true);
    expect(blocks.length).toBeGreaterThan(1);
    expect(size["alternatives"]).toEqual({ limit: 64, count: expect.any(Number), max: expect.any(Number), tokens: expect.any(Array) });
    for (const t of size["alternatives"].tokens) expect(t.alternatives).toBeGreaterThan(1);
  });
});

describe("budget.css", () => {
  it("warns over the budget with the overshoot in bytes, the ranking and the fix of what dominates; silent under it", async () => {
    const { r, size } = await run([{ use: "css" }], { budget: { css: "1kB" } });
    const w = r.messages.filter((m: R) => m.code === "build.budget");
    expect(w).toHaveLength(1);
    expect(w[0].level).toBe("warning");
    const total = size["instances"]["css"].total.raw as number;
    expect(w[0].problem).toContain(`css prints ${total.toLocaleString("en-US")} B of CSS in theme.css and the component files, ${(total - 1000).toLocaleString("en-US")} B over 1kB; the costliest are layer `);
    expect(w[0].problem + w[0].fix).not.toMatch(/ADR/);
    expect(w[0].fix).toMatch(/dominate/);
    const big = await run([{ use: "css" }], { budget: { css: "900kB" } });
    expect(big.r.messages.some((m: R) => m.code === "build.budget")).toBe(false);
  });
  it("ranks theme.css's layers and the component files together; strict is an error with the whole ranking", async () => {
    const { r } = await run([{ use: "css", files: "components" }], { budget: { css: "1kB", strict: true } });
    const w = r.messages.filter((m: R) => m.code === "build.budget");
    expect(w).toHaveLength(1);
    expect(w[0].level).toBe("error");
    expect(w[0].problem).toMatch(/component \w+ \(/);
    expect(w[0].problem).toMatch(/layer refract\.tokens \(/);
    const soft = (await run([{ use: "css", files: "components" }], { budget: { css: "1kB" } })).r.messages.find((m: R) => m.code === "build.budget");
    expect(w[0].problem.length).toBeGreaterThan(soft!.problem.length); // the warning names the top 3, the error all
  });
  it("with no CSS instance it warns once that there is nothing to measure", async () => {
    const none = await build((await load("theme", "theme.ts")) as never, { prefix: "df", adapters: [{ use: "json" }], budget: { css: "1kB" } } as never, { adapters: {} } as never);
    expect(none.messages.filter((m: R) => m.code === "build.budget").map((m: R) => m.problem)).toEqual([expect.stringContaining("no CSS output to measure")]);
  });
});

describe("R-BAR-2 early read (CSS, step 175)", () => {
  // There is no 0.1 output of the same themes in the repo; 0.1 snapshots of other fixtures exist (legacy/integration-tests-0.1/.../*.snap). The T9.S13 gate ports a snapshotted 0.1 fixture to 0.2, or uses `migrate` when it lands. Until then these are 0.2's figures alone; set REFRACT_BAR2_OUT to a file path to write them.
  it("the worked example and the extras golden, minified: raw, gzip and brotli of the main sheet", async () => {
    const sum = (r: R): R => r["summary"]["css"][0] as R;
    const worked = sum((await run([{ use: "css", minify: true }], {}, counters)).r);
    const theme = await load("extras", "theme", "extras.ts");
    const e = await build(theme as never, { prefix: "ex", themes: [{ name: "extras", theme }], adapters: [{ use: "css", minify: true }] } as never, { adapters: { css }, theme: "extras", ...counters } as never);
    const extras = sum(e);
    const pretty = sum((await run([{ use: "css" }], {}, counters)).r);
    for (const m of [worked, extras]) expect(m["gzip"]).toBeLessThan(m["raw"]);
    expect(worked["raw"]).toBeLessThan(pretty["raw"]);
    if (process.env["REFRACT_BAR2_OUT"] !== undefined) writeFileSync(process.env["REFRACT_BAR2_OUT"], JSON.stringify({ worked, workedPretty: pretty, extras }, null, 2));
  });
});
