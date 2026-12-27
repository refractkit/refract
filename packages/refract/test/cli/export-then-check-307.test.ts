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
const WITH_BRANDS = { ...THEME, brands: { acme: { colors: { brand: "#d6336c" } }, zed: { colors: { brand: "#2b8a3e" } } } };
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
    const imp = await run(dir, "import", "refract/dtcg/resolver.json", "--out", "imported.json");
    expect(imp.err + imp.out).not.toContain("name.reserved");
    expect(imp.code).toBe(0);
    const raw = JSON.parse(readFileSync(join(dir, "imported.json"), "utf8")) as { brands?: Record<string, unknown>; modes?: Record<string, unknown> };
    expect(Object.keys(raw.brands ?? {}).sort()).toEqual(["acme", "zed"]);
    expect(raw.modes?.["brand_"]).toBeUndefined();
    expect(JSON.stringify(raw.brands)).toContain("#d6336c");
    const dir2 = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], themes: [{ name: "main", theme: "./imported.json" }] }), "imported.json": JSON.stringify(raw) });
    const b = await run(dir2, "build", "--json");
    expect(JSON.parse(b.out).messages.filter((m: { level: string }) => m.level === "error")).toEqual([]);
    expect(b.code).toBe(0);
  });
});
