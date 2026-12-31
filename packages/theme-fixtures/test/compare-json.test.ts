import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertJsonEqual, compareJson, golden } from "../src/index.ts";

const read = (...p: string[]): Record<string, unknown> => JSON.parse(readFileSync(golden(...p), "utf8"));

describe("compareJson on the goldens", () => {
  it("full vs css-only manifest.json: four missing at peers.react, peers.styled-components (css-only prints peers: {}, Q542), outputs.scss, outputs.styled", () => {
    const r = compareJson(read("expected", "full", "manifest.json"), read("expected", "css-only", "manifest.json"));
    expect(r.diffs.every((d) => d.kind === "missing")).toBe(true);
    expect(r.diffs.map((d) => d.path).sort()).toEqual(["outputs.scss", "outputs.styled", "peers.react", 'peers["styled-components"]']);
  });

  it("full vs css-only package.json: eight missing exports", () => {
    const r = compareJson(read("expected", "full", "package.json"), read("expected", "css-only", "package.json"));
    expect(r.diffs.every((d) => d.kind === "missing")).toBe(true);
    expect(r.diffs.map((d) => d.path).sort()).toEqual(
      [
        'exports["./scss/api"]',
        'exports["./scss/components/*"]',
        'exports["./scss/layers"]',
        'exports["./scss/scopes/*"]',
        'exports["./scss/theme"]',
        'exports["./styled"]',
        'exports["./styled/*"]',
        'exports["./styled/scopes/*"]',
      ].sort(),
    );
  });

  it("a deep copy with keys reordered is equal", () => {
    const m = read("expected", "full", "manifest.json");
    const reorder = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reorder)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reorder(x)]))
          : v;
    expect(compareJson(m, reorder(m)).equal).toBe(true);
  });

  it("two array items swapped gives changed at both indices", () => {
    const m = read("expected", "full", "manifest.json");
    const c = structuredClone(m) as { modes: { theme: { values: string[] } } };
    c.modes.theme.values.reverse();
    const r = compareJson(m, c);
    expect(r.diffs).toEqual([
      { path: "modes.theme.values[0]", kind: "changed", expected: "light", actual: "dark" },
      { path: "modes.theme.values[1]", kind: "changed", expected: "dark", actual: "light" },
    ]);
  });

  it("a nested scalar changed gives one changed with both values", () => {
    const m = read("expected", "full", "manifest.json");
    const c = structuredClone(m) as { theme: { prefix: string } };
    c.theme.prefix = "xx";
    expect(compareJson(m, c).diffs).toEqual([{ path: "theme.prefix", kind: "changed", expected: "df", actual: "xx" }]);
  });
});

describe("compareJson rules", () => {
  it("uses a bracketed key for non-identifier names", () => {
    const r = compareJson({ a: { "b.c": 1 } }, { a: {} });
    expect(r.diffs).toEqual([{ path: 'a["b.c"]', kind: "missing", expected: 1 }]);
  });
  it("a type change is changed at that path; extra is actual-only", () => {
    expect(compareJson({ a: [] }, { a: {}, b: 1 }).diffs).toEqual([
      { path: "a", kind: "changed", expected: [], actual: {} },
      { path: "b", kind: "extra", actual: 1 },
    ]);
  });
  it("assertJsonEqual throws listing every diff", () => {
    assertJsonEqual({ a: 1 }, { a: 1 });
    expect(() => assertJsonEqual({ a: 1, b: 2 }, { a: 3 })).toThrow(/changed a[\s\S]*missing b/);
  });
});

describe("compareJson key order and own keys", () => {
  it("keyOrder: a swapped types/default is one changed diff with both key lists", () => {
    const pkg = read("expected", "css-only", "package.json");
    const c = structuredClone(pkg) as { exports: Record<string, Record<string, string>> };
    const { types, default: def } = c.exports["."];
    c.exports["."] = { default: def, types };
    expect(compareJson(pkg, c).equal).toBe(true);
    const r = compareJson(pkg, c, { keyOrder: (p) => p.startsWith("exports") });
    expect(r.diffs).toEqual([{ path: 'exports["."]', kind: "changed", expected: ["types", "default"], actual: ["default", "types"] }]);
  });
  it("a key named constructor present on one side is missing/extra, not changed", () => {
    expect(compareJson({ constructor: 1 }, {}).diffs).toEqual([{ path: "constructor", kind: "missing", expected: 1 }]);
    expect(compareJson({}, { constructor: 1 }).diffs).toEqual([{ path: "constructor", kind: "extra", actual: 1 }]);
    expect(compareJson({ a: 1 }, { a: 1 }, { keyOrder: () => true }).equal).toBe(true);
  });
});
