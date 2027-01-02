// Step 307 (M1.T9.S74) items 3 and 4: `refract export dtcg` leaves what `refract build --check` compares as it was, and `refract import` reads a plain DTCG export of a theme with brands back.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const PACKAGES = join(PKG, "..");
const made: string[] = [];
const link = (dir: string, name: string, to: string): void => {
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(to, join(dir, "node_modules", "@refractkit", name), "dir");
};
const project = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-s74-"));
  made.push(dir);
  const pkg = { name: "@acme/app", dependencies: { "@refractkit/dtcg-import": "*" } };
  for (const [name, text] of Object.entries({ "package.json": JSON.stringify(pkg), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  link(dir, "core", PKG);
  link(dir, "css", join(PACKAGES, "refract-css"));
  link(dir, "dtcg", join(PACKAGES, "refract-dtcg"));
  link(dir, "dtcg-import", join(PACKAGES, "refract-dtcg-import"));
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
const THEME = { format: 2, colors: { ink: "#111111", brand: "#4c6ef5" }, layout: { spacing: { base: 4, scale: { md: 4 } } } };
const WITH_BRANDS = { ...THEME, brands: { zed: { colors: { brand: "#2b8a3e" } }, acme: { colors: { brand: "#d6336c" } } } };
const files = (theme: object, dtcg: object = {}): Record<string, string> => ({ "refract.config.json": JSON.stringify({ adapters: ["css", { use: "dtcg", ...dtcg }], themes: [{ name: "main", theme: "./base.json" }] }), "base.json": JSON.stringify(theme) });

describe("build, export dtcg, build --check (item 3)", () => {
  it("exits 0: the export changes no file the check compares", async () => {
    const dir = project(files(THEME));
    expect((await run(dir, "build")).code).toBe(0);
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const c = await run(dir, "build", "--check");
    expect(c.err + c.out).not.toContain("diagnostics.json");
    expect(c.code).toBe(0);
  });
  it("the same with a profile", async () => {
    const dir = project(files(THEME, { profile: true }));
    await run(dir, "build");
    await run(dir, "export", "dtcg");
    expect((await run(dir, "build", "--check")).code).toBe(0);
  });
});

describe("export dtcg (plain) of a theme with brands, import, build (item 4)", () => {
  it("round trips: no error, the same brand names", async () => {
    const dir = project(files(WITH_BRANDS));
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const imp = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "imported.json");
    expect(imp.err + imp.out).not.toContain("name.reserved");
    expect(imp.code).toBe(0);
    const raw = JSON.parse(readFileSync(join(dir, "imported.json"), "utf8")) as { brands?: Record<string, unknown>; modes?: Record<string, unknown> };
    expect(Object.keys(raw.brands ?? {})).toEqual(["zed", "acme"]); // the resolver's order, not sorted
    expect(raw.modes?.["brand_"]).toBeUndefined();
    expect(JSON.stringify(raw.brands)).toContain("#d6336c");
    const dir2 = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], themes: [{ name: "main", theme: "./imported.json" }] }), "imported.json": JSON.stringify(raw) });
    const b = await run(dir2, "build", "--json");
    expect(JSON.parse(b.out).messages.filter((m: { level: string }) => m.level === "error")).toEqual([]);
    expect(b.code).toBe(0);
  });
});

describe("review fixes (step 307)", () => {
  const back = async (theme: object, modes = false) => {
    const dir = project(files(theme));
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const imp = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "imported.json");
    const raw = JSON.parse(readFileSync(join(dir, "imported.json"), "utf8")) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    void modes;
    return { imp, raw, dir };
  };
  it("F1: a brand's shadow with a derived colour imports, and builds", async () => {
    const theme = { format: 2, colors: { ink: "#111111", glow: "#4c6ef5" }, effects: { shadow: { card: { offsetY: 2, blur: 4, color: { ref: "colors.ink" } } } }, brands: { acme: { colors: { glow: "#d6336c" }, effects: { shadow: { card: { offsetY: 2, blur: 4, color: { ref: "colors.glow", modifiers: [{ alpha: 0.5 }] } } } } } } };
    const { imp, raw, dir } = await back(theme);
    expect(imp.err + imp.out).not.toContain("shape.wrong-form");
    expect(imp.code).toBe(0);
    expect(Object.keys(raw.brands)).toEqual(["acme"]);
    const dir2 = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], themes: [{ name: "main", theme: "./imported.json" }] }), "imported.json": readFileSync(join(dir, "imported.json"), "utf8") });
    const b = await run(dir2, "build", "--json");
    expect(JSON.parse(b.out).messages.filter((m: { level: string }) => m.level === "error")).toEqual([]);
  });
  it("F3: the import names the brands read and the one the files give no value for (an empty brand is no brand)", async () => {
    const theme = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: "#111111", brand: { base: "#4c6ef5", modes: { theme: { dark: "#99aaff" } } } }, brands: { acme: { colors: { brand: ["#d6336c", "#ff88aa"] } }, quiet: { colors: { brand: ["#4c6ef5", "#bbccff"] } } } };
    const { imp, raw } = await back(theme);
    expect(Object.keys(raw.brands)).toEqual(["acme"]);
    expect(imp.err + imp.out).toContain("left out, no values: quiet");
    expect(imp.err + imp.out).toContain("import.brands");
    expect(imp.err + imp.out).toContain("import.brand-modes"); // acme sets a token that has a dark value the files do not give the brand
  });
});

describe("export dtcg with two CSS instances (F6)", () => {
  it("--only css2 then build --check exits 0", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css", { use: "css", name: "css2" }, "dtcg"], themes: [{ name: "main", theme: "./base.json" }] }), "base.json": JSON.stringify(THEME) });
    expect((await run(dir, "build")).code).toBe(0);
    expect((await run(dir, "build", "--only", "css2")).code).toBe(0);
    const c = await run(dir, "build", "--check");
    expect(c.err + c.out).not.toContain("diagnostics.json");
    expect(c.code).toBe(0);
  });
});
