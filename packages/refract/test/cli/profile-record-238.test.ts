// Step 238 (M2.9): `export dtcg` removes what it wrote before, an import into another folder keeps `extends` leading to a file, a mode file alone or a missing one is said as it is.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const PACKAGES = join(PKG, "..");
const made: string[] = [];
const project = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-238-"));
  made.push(dir);
  for (const [name, text] of Object.entries({ "package.json": JSON.stringify({ name: "@acme/app", dependencies: { "@refractkit/dtcg-import": "*" } }), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  for (const [name, to] of Object.entries({ core: PKG, css: join(PACKAGES, "refract-css"), dtcg: join(PACKAGES, "refract-dtcg"), "dtcg-import": join(PACKAGES, "refract-dtcg-import") }))
    symlinkSync(to, join(dir, "node_modules", "@refractkit", name), "dir");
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
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const json = (v: unknown): string => JSON.stringify(v);

const MODES = { theme: { values: ["light", "dark"] } };
const BASE = { format: 2, modes: MODES, colors: { ink: ["#111111", "#eeeeee"], brand: "#4c6ef5" } };
const config = (themes: unknown[], dtcg: object = { use: "dtcg", profile: true }): string => json({ adapters: ["css", dtcg], themes });
const island = { "refract.config.json": config([{ name: "main", theme: "./base.json" }, { name: "isl", theme: "./isl.json", route: "island" }]), "base.json": json(BASE), "isl.json": json({ format: 2, extends: "./base.json", colors: { brand: "#2b8a3e" } }) };

describe("2. export dtcg removes what it wrote before", () => {
  /** The output folder as 0.2.9 left it: the old file names, listed in the ledger. */
  const old = (dir: string): void => {
    for (const [now, then] of [["theme.resolver.json", "resolver.json"], ["base.tokens.json", "tokens.json"], ["theme.dark.tokens.json", "theme.dark.json"]] as const) {
      renameSync(join(dir, "refract/dtcg", now), join(dir, "refract/dtcg", then));
      writeFileSync(join(dir, "refract/.refract-files"), read(dir, "refract/.refract-files").replace(`dtcg/${now}`, `dtcg/${then}`));
    }
  };
  it("the old names go, and nothing of another instance's", async () => {
    const dir = project({ "refract.config.json": config([{ name: "main", theme: "./base.json" }]), "base.json": json(BASE) });
    expect((await run(dir, "build")).code).toBe(0);
    old(dir);
    // a file of the css instance that its ledger lists and this run does not write
    writeFileSync(join(dir, "refract/gone.css"), "a{}");
    writeFileSync(join(dir, "refract/.refract-files"), `${read(dir, "refract/.refract-files")}gone.css\n`);
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    for (const f of ["resolver.json", "tokens.json", "theme.dark.json"]) expect(existsSync(join(dir, "refract/dtcg", f)), f).toBe(false);
    expect(read(dir, "refract/.refract-files")).not.toContain("dtcg/resolver.json");
    expect(read(dir, "refract/.refract-files")).toContain("dtcg/theme.resolver.json");
    expect(existsSync(join(dir, "refract/gone.css"))).toBe(true);
    expect(read(dir, "refract/.refract-files")).toContain("gone.css");
    expect(existsSync(join(dir, "refract/theme.css"))).toBe(true);
  });
  it("with --check they are extra, and nothing is removed", async () => {
    const dir = project({ "refract.config.json": config([{ name: "main", theme: "./base.json" }]), "base.json": json(BASE) });
    await run(dir, "build");
    old(dir);
    const c = await run(dir, "export", "dtcg", "--check");
    expect(c.code).toBe(1);
    expect(c.err + c.out).toContain("dtcg/resolver.json is extra");
    expect(existsSync(join(dir, "refract/dtcg/resolver.json"))).toBe(true);
  });
});

describe("3. import into another folder", () => {
  it("an island extends the theme written by the same import", async () => {
    const dir = project(island);
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "out/t.json");
    expect(r.code, r.err).toBe(0);
    expect(JSON.parse(read(dir, "out/t.isl.json")).extends).toBe("./t.json");
    const beside = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "imported.json");
    expect(beside.code, beside.err).toBe(0);
    expect(JSON.parse(read(dir, "imported.isl.json")).extends).toBe("./imported.json");
  });
  const child = { "refract.config.json": config([{ name: "main", theme: "./themes/brand.json" }]), "themes/base.json": json(BASE), "themes/brand.json": json({ format: 2, extends: "./base.json", colors: { brand: "#2b8a3e" } }) };
  it("a child theme's parent path is rewritten to the output folder", async () => {
    const dir = project(child);
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "out/deep/t.json");
    expect(r.code, r.err).toBe(0);
    expect(JSON.parse(read(dir, "out/deep/t.json")).extends).toBe("../../themes/base.json");
  });
  it("a parent that is nowhere is said as the user's path", async () => {
    const dir = project(child);
    await run(dir, "export", "dtcg");
    unlinkSync(join(dir, "themes/base.json"));
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "out/t.json");
    expect(r.code).toBe(1);
    expect(r.err).toContain('the exported theme extends "./base.json"');
    expect(r.err).toContain("out/t.json");
    expect(existsSync(join(dir, "out/t.json"))).toBe(false);
  });
});

describe("4. a mode file alone, or missing", () => {
  const theme = { "refract.config.json": config([{ name: "main", theme: "./base.json" }], { use: "dtcg" }), "base.json": json(BASE) };
  it("import.resolver-beside on a mode's file says it holds only that mode's values", async () => {
    const dir = project(theme);
    await run(dir, "export", "dtcg");
    const r = await run(dir, "import", "refract/dtcg/theme.dark.tokens.json", "--out", "out/t.json", "--json");
    const m = (JSON.parse(r.out) as { messages: { code: string; problem: string }[] }).messages.find((x) => x.code === "import.resolver-beside")!;
    expect(m.problem).toContain("only the values of theme=dark");
    expect(m.problem).not.toContain("base values only");
  });
  for (const profile of [false, true])
    it(`a missing mode file is a warning and the rest imports (profile ${profile})`, async () => {
      const dir = project({ ...theme, "refract.config.json": config([{ name: "main", theme: "./base.json" }], { use: "dtcg", profile }) });
      await run(dir, "export", "dtcg");
      unlinkSync(join(dir, "refract/dtcg/theme.dark.tokens.json"));
      const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "out/t.json");
      expect(r.code, r.err).toBe(0);
      expect(r.err + r.out).toContain("theme.dark.tokens.json is missing, so the values it holds (theme=dark)");
      expect(r.err + r.out).not.toContain("import.missing-file");
      expect(r.err + r.out).not.toContain("import.deleted");
      expect(existsSync(join(dir, "out/t.json"))).toBe(true);
    });
});
