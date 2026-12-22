// Q1244 (step 219): a `themes[].theme` that is a package specifier resolves like an installed package (exports under import, node, default, require; else module, main), looked up from the config's folder.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { extendsParent, isPackageSpec } from "../../src/cli/project";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const THEME = { format: 2, colors: { ink: "#111111" } };
const project = (files: Record<string, string>, theme: string): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-themepkg-"));
  made.push(dir);
  const all = { "package.json": '{"name":"@acme/app"}', "refract.config.json": JSON.stringify({ themes: [theme], adapters: [{ use: "css" }] }), ...files };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@theme-registry", "refract"), "dir");
  return dir;
};
const run = async (cwd: string) => {
  let out = "";
  let err = "";
  const code = await main(["build", "--json"], { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};

describe("a themes entry that names a package", () => {
  it("reads a package whose main is a format-2 theme.json", async () => {
    const dir = project({ "node_modules/@acme/base/package.json": '{"name":"@acme/base","main":"theme.json"}', "node_modules/@acme/base/theme.json": JSON.stringify(THEME) }, "@acme/base");
    const r = await run(dir);
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "refract/theme.css"), "utf8")).toContain("--acme-color-ink");
  });

  it("reads a package whose exports names only the import condition, a module", async () => {
    const dir = project({ "node_modules/acme-theme/package.json": '{"name":"acme-theme","type":"module","exports":{".":{"import":"./theme.mjs"}}}', "node_modules/acme-theme/theme.mjs": `export default ${JSON.stringify(THEME)};\n` }, "acme-theme");
    const r = await run(dir);
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "refract/theme.css"), "utf8")).toContain("--acme-color-ink");
  });

  it("a package that is not installed is an error naming it", async () => {
    const dir = project({}, "@acme/missing");
    const r = await run(dir);
    expect(r.code).toBe(1);
    const messages = (JSON.parse(r.out) as { messages: { code: string; problem: string }[] }).messages;
    expect(messages).toContainEqual(expect.objectContaining({ code: "config.load-failed", problem: expect.stringContaining("@acme/missing") }));
  });

  it("a folder beside the config named like the package does not shadow it", async () => {
    const dir = project({ "acme-theme/readme.txt": "a folder", "node_modules/acme-theme/package.json": '{"name":"acme-theme","main":"theme.json"}', "node_modules/acme-theme/theme.json": JSON.stringify(THEME) }, "acme-theme");
    expect(isPackageSpec(dir, "acme-theme")).toBe(true);
    const r = await run(dir);
    expect(r.code, r.out + r.err).toBe(0);
  });

  it("an unscoped package with a subpath: acme-theme/theme.json", async () => {
    const dir = project({ "node_modules/acme-theme/package.json": '{"name":"acme-theme"}', "node_modules/acme-theme/theme.json": JSON.stringify(THEME) }, "acme-theme/theme.json");
    expect(isPackageSpec(dir, "acme-theme/theme.json")).toBe(true);
    const r = await run(dir);
    expect(r.code, r.out + r.err).toBe(0);
  });

  it("a file name that is not there is the missing-file message, not a package", async () => {
    const dir = project({}, "theme.json");
    const r = await run(dir);
    expect(r.code).toBe(1);
    const messages = (JSON.parse(r.out) as { messages: { code: string; problem: string }[] }).messages;
    expect(messages).toContainEqual(expect.objectContaining({ code: "config.load-failed", problem: expect.stringContaining("theme.json does not exist") }));
  });

  it("extendsParent: a package specifier matches the entry's theme; two equal relative paths from different folders do not", () => {
    const dir = project({ "node_modules/@acme/base/package.json": '{"name":"@acme/base","main":"theme.json"}', "node_modules/@acme/base/theme.json": JSON.stringify(THEME) }, "@acme/base");
    const parent = (theme: string) => ({ name: "base", theme }) as never;
    expect(extendsParent(dir, "@acme/base", undefined, parent("@acme/base"), { raw: THEME } as never)).toBe(true);
    expect(extendsParent(dir, "./theme.json", "a/child.json", parent("./theme.json"), { raw: {} } as never)).toBe(false);
  });

  it("what is a package specifier: a bare name, a scoped name; never a path, nor a file there", () => {
    const dir = project({ "theme.json": "{}" }, "./theme.json");
    expect(isPackageSpec(dir, "@acme/base")).toBe(true);
    expect(isPackageSpec(dir, "acme-theme")).toBe(true);
    expect(isPackageSpec(dir, "@acme/base/theme.json")).toBe(true);
    expect(isPackageSpec(dir, "./theme.json")).toBe(false);
    expect(isPackageSpec(dir, "../x/theme.ts")).toBe(false);
    expect(isPackageSpec(dir, "/abs/theme.json")).toBe(false);
    expect(isPackageSpec(dir, "theme.json")).toBe(false);
    expect(isPackageSpec(dir, "src/theme.ts")).toBe(false);
  });
});

describe("a brand-mode child that changes rules (Q1252)", () => {
  it("the build says its rule changes have no carrier yet, and the CSS does not hold them", async () => {
    const base = { format: 2, colors: { ink: "#111111" }, components: { button: { css: { display: "block" } } } };
    const promo = { format: 2, extends: "./base.json", colors: { ink: "#2255aa" }, components: { button: { css: { display: "inline-flex" } } } };
    const dir = mkdtempSync(join(tmpdir(), "refract-brandrules-"));
    made.push(dir);
    const files = { "package.json": '{"name":"@acme/app"}', "base.json": JSON.stringify(base), "promo.json": JSON.stringify(promo), "refract.config.json": JSON.stringify({ themes: [{ name: "base", theme: "./base.json" }, { name: "promo", theme: "./promo.json", route: "mode" }], adapters: [{ use: "css" }] }) };
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
    symlinkSync(CSS_PKG, join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
    symlinkSync(PKG, join(dir, "node_modules", "@theme-registry", "refract"), "dir");
    const r = await run(dir);
    expect(r.code, r.out + r.err).toBe(0);
    const messages = (JSON.parse(r.out) as { messages: { code: string; level: string; problem: string }[] }).messages;
    expect(messages).toContainEqual(expect.objectContaining({ code: "build.brand-rules", level: "note", problem: expect.stringContaining("brand promo changes 1 rule") }));
    const css = readFileSync(join(dir, "refract/theme.css"), "utf8");
    expect(css).toContain("display: block");
    expect(css).not.toContain("inline-flex");
  });
});
