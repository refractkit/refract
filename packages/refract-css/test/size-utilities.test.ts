// The size report's utility rows: per instance, classes and raw bytes per family, plain and prefixed apart, and the blocks around the rules, adding up to the utility layers.
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { validateSchema as validate } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const dschema = JSON.parse(readFileSync(createRequire(`${process.cwd()}/package.json`).resolve("@refractkit/core/diagnostics.schema.json"), "utf8")) as R;
const families = {
  spacing: { include: { properties: ["padding"] }, at: ["md"] },
  colors: { include: { properties: ["backgroundColor"] }, states: ["hover"], modes: ["dark"] },
  layout: { include: { properties: ["display"] } },
};
const theme = (utilities?: R) => ({
  breakpoints: { md: 768 },
  colors: { ink: ["#0e1117", "#f3f4f6"], surface: "#ffffff" },
  layout: { spacing: { md: 16, lg: 24 } },
  ...(utilities && { utilities }),
});
const run = async (utilities?: R, adapters: R[] = [{ use: "css" }]) => {
  const r = await build(theme(utilities) as never, { prefix: "ut", adapters } as never, { adapters: { css }, gzipSize: (b: Uint8Array) => gzipSync(b, { level: 9 }).length } as never);
  expect(r.messages.filter((m: R) => m.level === "error")).toEqual([]);
  const d = JSON.parse(r.files["diagnostics.json"] as string) as R;
  return { r, d, size: d["size"].instances as R };
};
const sum = (list: R[], k: string): number => list.reduce((n, x) => n + x[k], 0);
/** The utility layers of a sheet with every leaf rule taken out, counted on their own: what `shared` must be. A rule the report did not match to a family would be in `shared` and not here. */
const wrappers = (sheet: string): number => {
  let n = 0;
  for (const open of sheet.matchAll(/@layer [\w.-]+\.utilities\s*\{/g)) {
    let depth = 1;
    let i = open.index + open[0].length;
    for (; depth > 0; i++) depth += sheet[i] === "{" ? 1 : sheet[i] === "}" ? -1 : 0;
    n += Buffer.byteLength(sheet.slice(open.index, i).replace(/[^\s{}][^{}]*\{[^{}]*\}/g, ""));
  }
  return n;
};

describe("the size report: utility classes", () => {
  it("counts classes and bytes per family, plain and prefixed apart; the rows and the shared blocks add up to the utility layers", async () => {
    const { r, d, size } = await run(families);
    const s = size["css"];
    const u = s.utilities;
    expect(Object.keys(u.families).sort()).toEqual(["colors", "layout", "spacing"]);
    const rows = Object.values(u.families) as R[];
    for (const kind of ["plain", "prefixed"]) {
      expect(u[kind].classes).toBe(sum(rows.map((f) => f[kind]), "classes"));
      expect(u[kind].raw).toBe(sum(rows.map((f) => f[kind]), "raw"));
    }
    const layers = Object.entries(s.layers as R).filter(([n]) => n.endsWith(".utilities")).map(([, m]) => m as R);
    expect(layers.length).toBeGreaterThan(1);
    expect(u.raw).toBe(sum(layers, "raw"));
    expect(u.plain.raw + u.prefixed.raw + u.shared.raw).toBe(u.raw);
    expect(u.shared.raw).toBe(wrappers((r.outputs["css"] as R)["theme.css"] as string));
    const sheet = (r.outputs["css"] as R)["theme.css"] as string;
    const names = new Set(sheet.match(/\.ut-(?:\\.|[\w-])+/g));
    expect(u.classes).toBe(names.size);
    expect(u.plain.classes + u.prefixed.classes).toBe(u.classes);
    expect(u.families.colors.prefixed.classes).toBe(2 * u.families.colors.plain.classes); // hover: and dark: of each; a mode class's two copies count once
    expect(validate(dschema, d)).toEqual([]);
    const line = r.summary!.css![0]!.utilities!;
    expect(line).toEqual({ ...u, gzip: expect.any(Number) });
  });
  it("a minified sheet adds up too", async () => {
    const { r, size } = await run(families, [{ use: "css", minify: true }]);
    const u = size["css"].utilities;
    const layers = Object.entries(size["css"].layers as R).filter(([n]) => n.endsWith(".utilities")).map(([, m]) => m as R);
    expect(u.plain.raw + u.prefixed.raw + u.shared.raw).toBe(sum(layers, "raw"));
    expect(u.shared.raw).toBe(wrappers((r.outputs["css"] as R)["theme.css"] as string));
  });
  it("a theme without utilities gets no new key", async () => {
    const { r, size } = await run();
    expect(size["css"]).not.toHaveProperty("utilities");
    expect(Object.keys(size["css"])).toEqual(["files", "layers", "components", "total", "tokens"]);
    expect(r.summary!.css![0]).not.toHaveProperty("utilities");
  });
  it("an instance that skips utilities has no row", async () => {
    const { r, size } = await run(families, [{ use: "css" }, { use: "css", name: "lean", skip: ["utilities"] }]);
    expect(size["css"]).toHaveProperty("utilities");
    expect(size["lean"]).not.toHaveProperty("utilities");
    expect(r.summary!.css!.find((c) => c.instance === "lean")).not.toHaveProperty("utilities");
  });
  it("families listed in reverse give the same report", async () => {
    const a = await run(families);
    const b = await run(Object.fromEntries(Object.entries(families).reverse()));
    expect(b.r.files["diagnostics.json"]).toBe(a.r.files["diagnostics.json"]);
  });
});
