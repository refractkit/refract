import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonCss, golden } from "../src/index.ts";

// M1.T0.S10 (62c): the `files: "components"` split (ADR 0007 decision 1) against the single-file `css-only` build.
const read = (...p: string[]) => readFileSync(golden("expected", ...p), "utf8");
const single = read("css-only", "theme.css");
const theme = read("css-components", "theme.css");
const button = read("css-components", "components", "button.css");

const statement = (css: string) => css.slice(0, css.indexOf(";") + 1);

// a canonical line is "<@at chain> | <selectors> | <decl>"; the first at-rule of the chain is the layer
function layerOf(line: string): string {
  return /^@layer ([^ >|]+)/.exec(line)?.[1] ?? "";
}

describe("components split", () => {
  it("both files start with the layer statement of css-only/theme.css, byte-equal", () => {
    expect(statement(single).startsWith("@layer refract.tokens")).toBe(true);
    expect(statement(theme)).toBe(statement(single));
    expect(statement(button)).toBe(statement(single));
  });

  it("theme.css plus components/button.css hold the rules of css-only/theme.css, per layer in order", () => {
    const all = canonCss(single);
    const a = canonCss(theme);
    const b = canonCss(button);
    expect(a.length).toBeGreaterThan(1);
    expect(b.length).toBeGreaterThan(1);
    // the statement is the first canonical line of each file
    expect(a[0]).toBe(all[0]);
    expect(b[0]).toBe(all[0]);
    const joined = [...a.slice(1), ...b.slice(1)];
    expect([...joined].sort()).toEqual([...all.slice(1)].sort());
    // per layer, the same order as css-only
    const layers = (lines: string[]) => {
      const m = new Map<string, string[]>();
      for (const l of lines) {
        const k = layerOf(l);
        m.set(k, [...(m.get(k) ?? []), l]);
      }
      return m;
    };
    const want = layers(all.slice(1));
    const got = layers(joined);
    expect([...got.keys()].sort()).toEqual([...want.keys()].sort());
    for (const [k, lines] of want) expect(got.get(k)).toEqual(lines);
  });

  it("components/button.css holds only button part rules, theme.css none", () => {
    const sel = /\.df-button(?![\w-])|\.df-button-icon/;
    const body = canonCss(button).slice(1);
    expect(body.length).toBeGreaterThan(0);
    for (const l of body) expect(l, l).toMatch(sel);
    for (const l of canonCss(theme).slice(1)) expect(l, l).not.toMatch(/\.df-button/);
  });

  it("button.css rules sit in a parts or instances layer of a band; theme.css rules in tokens, reset or globals", () => {
    const bands = ["base", "interactive", "selected", "invalid-disabled", "env"];
    const allowed = new Set(bands.flatMap((b) => [`refract.${b}.parts`, `refract.${b}.instances`]));
    const body = canonCss(button).slice(1);
    expect(body.length).toBeGreaterThan(0);
    for (const l of body) expect(allowed.has(layerOf(l)), l).toBe(true);
    const rest = canonCss(theme).slice(1);
    expect(rest.length).toBeGreaterThan(0);
    for (const l of rest) expect(/^refract\.(tokens|reset|globals(\..+)?)$/.test(layerOf(l)), l).toBe(true);
  });

  it("theme.css has no parts, instances or utilities layer block; no scopes/ folder", () => {
    expect(theme).not.toMatch(/^@layer [\w.-]*\.(parts|instances|utilities)\s*\{/m);
    expect(button).toMatch(/^@layer refract\.base\.parts \{/m);
    expect(existsSync(golden("expected", "css-components", "scopes"))).toBe(false);
    expect(existsSync(golden("expected", "css-only", "scopes", "blue.css"))).toBe(true);
  });

  it("package.json and manifest.json differ from css-only's exactly as the record says", () => {
    const pkg = JSON.parse(read("css-only", "package.json"));
    const pkgC = JSON.parse(read("css-components", "package.json"));
    const expectedPkg = structuredClone(pkg);
    const ex: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(pkg.exports as Record<string, unknown>)) {
      if (k === "./components/*") ex["./components/*.css"] = "./components/*.css";
      ex[k] = v;
    }
    expectedPkg.exports = ex;
    expect(pkgC).toEqual(expectedPkg);
    expect(Object.keys(pkgC.exports).indexOf("./components/*.css")).toBe(Object.keys(pkgC.exports).indexOf("./components/*") - 1);

    const man = JSON.parse(read("css-only", "manifest.json"));
    const manC = JSON.parse(read("css-components", "manifest.json"));
    const expectedMan = structuredClone(man);
    expectedMan.outputs.css.options.files = "components";
    expectedMan.outputs.css.subpaths = [...man.outputs.css.subpaths, "./components/*.css"];
    expect(manC).toEqual(expectedMan);
  });
});
