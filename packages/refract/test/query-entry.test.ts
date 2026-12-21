// Step 152 (Q902): the `./query` entry over a build() result, through the built dist (ESM and CJS), equal to the adapter's core.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import { resolve as coreResolve } from "../src/core/query/resolve";

vi.mock("@refractkit/core", async () => await import("../src/index"));

const theme = { format: 2, colors: { ink: "#000000", paper: "#ffffff" }, components: { card: { parts: { root: { css: { background: { ref: "colors.paper" }, color: { ref: "colors.ink" } }, states: { hover: { css: { color: { ref: "colors.paper" } } } } } } } } };

const built = existsSync(join(__dirname, "../dist/query.esm.js"));
describe.skipIf(!built)("./query (dist)", () => {
  it("ESM: resolve, checks, parts over a build() result made by the dist build", async () => {
    const dist = join(__dirname, "../dist");
    const { build: distBuild } = (await import(pathToFileURL(join(dist, "build.esm.js")).href)) as typeof import("../src/build");
    const query = (await import(pathToFileURL(join(dist, "query.esm.js")).href)) as typeof import("../src/query");
    const r = await distBuild(structuredClone(theme) as never, { adapters: [] } as never);
    expect(query.parts(r.model!)).toEqual(["card.root"]);
    expect(query.resolve(r.model!, "card.root", { states: ["hover"] }).find((x) => x.property === "color")?.source).toContain("hover");
    expect(query.checks(r.model!)[0]).toMatchObject({ part: "card.root", wcag2: 21 });
  });
  it("CJS: the same through require", async () => {
    const req = createRequire(__filename);
    const dist = join(__dirname, "../dist");
    const { build: distBuild } = req(join(dist, "build.cjs.js"));
    const query = req(join(dist, "query.cjs.js"));
    const r = await distBuild(structuredClone(theme), { adapters: [] });
    expect(query.parts(r.model)).toEqual(["card.root"]);
    expect(query.checks(r.model)[0].wcag2).toBe(21);
    expect(() => query.parts(structuredClone(r.model))).toThrow(/this copy of @theme-registry\/refract/);
  });
  it("mixed formats are refused with the message that says so (Q907)", async () => {
    const req = createRequire(__filename);
    const dist = join(__dirname, "../dist");
    const { build: esmBuild } = (await import(pathToFileURL(join(dist, "build.esm.js")).href)) as typeof import("../src/build");
    const cjsQuery = req(join(dist, "query.cjs.js"));
    const r = await esmBuild(structuredClone(theme) as never, { adapters: [] } as never);
    expect(() => cjsQuery.parts(r.model)).toThrow(/same module format/);
  });
  it("equals the adapter's core on the source build; a model the build did not make throws", async () => {
    const query = await import("../src/query");
    const r = await build(structuredClone(theme) as never, { adapters: [] } as never);
    // `./query` adds the winner's token (Q1095); the adapter's core does not
    const own = query.resolve(r.model!, "card.root");
    expect(own.map(({ token: _t, ...rest }) => rest)).toEqual(coreResolve(r.model!, "card.root"));
    expect(own.find((x) => x.property === "color")?.token).toEqual({ path: "colors.ink", when: {} });
    expect(() => query.resolve(structuredClone(r.model!), "card.root")).toThrow(/not a clone/);
    expect(() => query.parts(undefined as never)).toThrow(/no model: the build failed/);
    expect(() => query.parts(r as never)).toThrow(/not the build result itself/);
    expect(query.valueAt(r.model!, "colors.ink")).toEqual(r.model!.tokens.find((t) => t.path === "colors.ink")!.computed);
    expect(query.tokenPaths(r.model!)).toEqual(["colors.ink", "colors.paper"]);
  });
});
