// M1.T6.S14 (step 174): the package writer through the CLI (ADR 0006 decision 3). Temp projects under the OS temp dir, run in memory with `main`. The corpus's build-config examples 06 (several unscoped
// themes) and 11 (link and package) are built and written; the tree is read back from the disk.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const made: string[] = [];
const project = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-pkg-"));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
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
/** The files under a folder, as paths relative to it (the folder is `dir` joined with `parts`). */
const tree = (dir: string, ...parts: string[]): string[] => {
  const walk = (base: string): string[] =>
    readdirSync(join(dir, ...parts, base)).flatMap((n) => {
      const rel = base === "" ? n : `${base}/${n}`;
      return statSync(join(dir, ...parts, rel)).isDirectory() ? walk(rel) : [rel];
    });
  return walk("");
};
const read = (dir: string, ...p: string[]): string => readFileSync(join(dir, ...p), "utf8");
const pkgOf = (dir: string, ...p: string[]): Record<string, any> => JSON.parse(read(dir, ...p, "package.json")); // eslint-disable-line @typescript-eslint/no-explicit-any
const THEME = { format: 2, colors: { ink: "#111111" }, layout: { spacing: { base: 4, scale: { md: 4 } } } };
const asTs = (t: unknown): string => `export default ${JSON.stringify(t)};\n`;
const MODULES = ["_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "manifest.json", "diagnostics.json", "raw.js", "raw.d.ts"];

describe("the folder and the package", () => {
  it("the default folder: a package.json that says type module, no raw.js; the modules and the manifest at the root; the css files beside them", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css"] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    const r = await run(dir, "build");
    expect(r.code).toBe(0);
    const files = tree(dir, "refract");
    expect(files).toContain("package.json");
    expect(JSON.parse(readFileSync(join(dir, "refract", "package.json"), "utf8"))).toEqual({ type: "module", sideEffects: ["**/*.css", "**/*.scss"] });
    expect(files).not.toContain("raw.js");
    expect(files).not.toContain("raw.d.ts");
    for (const f of ["theme.css", "derivations.js", ...MODULES.filter((m) => !m.startsWith("raw."))]) expect(files, f).toContain(f);
  });
  it("R15: the .js files an app build and a package build write import nothing from @refractkit/* at run time", async () => {
    const files = (dir: string, ...at: string[]): string[] => tree(dir, ...at).filter((f) => f.endsWith(".js"));
    const imports = (text: string): string[] => [...text.matchAll(/(?:from\s*|import\s*\(?\s*|require\s*\(\s*|import\s+)["'](@refractkit\/[^"']*)["']/g)].map((m) => m[1]!);
    expect(imports('import { a } from "@refractkit/core";\nawait import("@refractkit/css");\nrequire("@refractkit/x")')).toEqual(["@refractkit/core", "@refractkit/css", "@refractkit/x"]);
    const app = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], raw: true }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    const pkg = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], package: "@acme/kit" }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    for (const [dir, at] of [[app, ["refract"]], [pkg, ["theme", "out", "manifest"]]] as const) {
      expect((await run(dir, "build")).code).toBe(0);
      const js = files(dir, ...at);
      expect(js.length, at.join("/")).toBeGreaterThan(3);
      for (const f of js) expect(imports(readFileSync(join(dir, ...at, f), "utf8")), `${at.join("/")}/${f}`).toEqual([]);
    }
  });
  it("M5: extends <package>/raw on an installed package built without raw.js says it has no raw theme", async () => {
    const dir = project({ "package.json": '{"name":"@acme/app"}' });
    mkdirSync(join(dir, "node_modules", "@acme", "kit"), { recursive: true });
    writeFileSync(join(dir, "node_modules", "@acme", "kit", "package.json"), JSON.stringify({ name: "@acme/kit", exports: { ".": "./index.js" } }));
    const { makeLoad } = await import("../../src/cli/extends-loader");
    await expect(makeLoad(dir)({ kind: "package", name: "@acme/kit/raw" })).rejects.toThrow(/@acme\/kit has no raw theme.*raw: true/);
    await expect(makeLoad(dir)({ kind: "package", name: "@acme/nothere/raw" })).rejects.toThrow(/is not installed/);
  });
  it("raw: true writes raw.js in an app build; raw: false leaves it out of a package; a child theme extending ./theme.ts is unaffected", async () => {
    const app = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], raw: true }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    expect((await run(app, "build")).code).toBe(0);
    expect(tree(app, "refract")).toEqual(expect.arrayContaining(["raw.js", "raw.d.ts", "package.json"]));
    const pkg = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], package: "@acme/kit", raw: false }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    expect((await run(pkg, "build")).code).toBe(0);
    const files = tree(pkg, "theme", "out", "manifest");
    expect(files).not.toContain("raw.js");
    expect(files).toContain("package.json");
    const child = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], themes: ["./theme.json", "./child.json"] }), "theme.json": JSON.stringify(THEME), "child.json": JSON.stringify({ format: 2, extends: "./theme.json", colors: { ink: "#222222" } }), "package.json": '{"name":"@acme/app"}' });
    const c = await run(child, "build", "--json");
    expect(JSON.parse(c.out).messages.filter((x: { level: string }) => x.level === "error"), c.out).toEqual([]);
    expect(tree(child, "refract")).not.toContain("raw.js");
  });

  it("link: true writes the package at theme/out/manifest, named @refractkit/manifest, type module, no dependencies, exports only what was written", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ link: true, adapters: ["css"] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    const r = await run(dir, "build");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/to \.\/theme\/out\/manifest/);
    const pkg = pkgOf(dir, "theme", "out", "manifest");
    expect(pkg).toEqual({
      name: "@refractkit/manifest",
      type: "module",
      sideEffects: ["**/*.css", "**/*.scss"],
      exports: {
        ".": { types: "./index.d.ts", default: "./index.js" },
        "./theme.css": "./theme.css",
        "./derivations": "./derivations.js",
        "./raw": { types: "./raw.d.ts", default: "./raw.js" },
        "./manifest.json": "./manifest.json",
      },
    });
    for (const f of MODULES) expect(existsSync(join(dir, "theme", "out", "manifest", f)), f).toBe(true);
    expect(existsSync(join(dir, "refract"))).toBe(false);
  });

  it("an instance with out: web keeps its own files in web/; the modules stay at the package root", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ link: "@acme/theme", adapters: [{ use: "css", out: "web" }] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build")).code).toBe(0);
    const root = join(dir, "theme", "out", "manifest");
    const files = tree(root);
    expect(files).toEqual(expect.arrayContaining(["web/theme.css", "derivations.js", "derivations.d.ts", ...MODULES, "package.json"]));
    expect(files).not.toContain("web/derivations.js"); // the derivations module is core's, at the root, like index.js (ADR 0006 d3's tree)
    expect(files.filter((f) => f.startsWith("web/") && /_runtime|index\./.test(f))).toEqual([]);
    const pkg = pkgOf(root);
    expect(pkg.name).toBe("@acme/theme");
    expect(pkg.exports["./web/theme.css"]).toBe("./web/theme.css");
    expect(pkg.exports["./derivations"]).toBe("./derivations.js");
    expect(JSON.parse(read(root, "manifest.json")).outputs.css.subpaths).toEqual(["./web/theme.css"]);
  });

  it("package: a version (kept across builds: the build never bumps it), files, no private, no dependencies", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ package: "@acme/kit", adapters: ["css"] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build")).code).toBe(0);
    const root = join(dir, "theme", "out", "manifest");
    const first = pkgOf(root);
    expect(first).toMatchObject({ name: "@acme/kit", version: "0.0.0", type: "module" });
    expect(first.private).toBeUndefined();
    expect(first.dependencies).toBeUndefined();
    expect(first.files).toEqual(expect.arrayContaining(["theme.css", "index.js", "manifest.json", "raw.js"]));
    expect(first.files).not.toContain("package.json");
    writeFileSync(join(root, "package.json"), JSON.stringify({ ...first, version: "2.1.0" }));
    expect((await run(dir, "build")).code).toBe(0);
    expect(pkgOf(root).version).toBe("2.1.0");
  });

  it("link with package is an error naming both (exit 1), and nothing is written", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ link: true, package: "@acme/kit", adapters: ["css"] }), "theme.json": JSON.stringify(THEME) });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).messages.map((m: { code: string }) => m.code)).toContain("config.link-package");
    expect(existsSync(join(dir, "theme"))).toBe(false);
  });
});

const WITH_BUTTON = { ...THEME, components: { button: { css: { color: { ref: "colors.ink" } } } } };
const snapshot = (dir: string): Record<string, string> => Object.fromEntries(tree(dir).map((f) => [f, read(dir, f)]));

describe("fix round: a stopped build, --only, ledger, metadata", () => {
  it("H1: a good build, then a broken theme: the package is untouched, exit 1, nothing written", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ link: true, adapters: ["css"] }), "theme.json": JSON.stringify(WITH_BUTTON), "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build")).code).toBe(0);
    const root = join(dir, "theme", "out", "manifest");
    const good = snapshot(root);
    writeFileSync(join(dir, "theme.json"), JSON.stringify({ format: 2, colors: 5 }));
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).result.files).toEqual([]);
    expect(snapshot(root)).toEqual(good);
  });

  it("N2: the stub fonts.css a project import keeps is in the package's exports, and an import of another package's fonts.css keeps nothing", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ link: true, adapters: ["css"] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}', "src/app.ts": 'import "@refractkit/manifest/fonts.css";\nimport "other-lib/fonts.css";\n', "src/other.ts": 'import "other-lib/fonts.css";\n' });
    const r = await run(dir, "build");
    expect(r.code, r.out + r.err).toBe(0);
    expect(tree(dir, "theme", "out", "manifest")).toContain("fonts.css");
    expect(pkgOf(dir, "theme", "out", "manifest").exports["./fonts.css"]).toBe("./fonts.css");
    expect(r.out + r.err).toContain("src/app.ts still imports fonts.css");
    expect(r.out + r.err).not.toContain("src/other.ts");
    const none = project({ "refract.config.json": JSON.stringify({ link: true, adapters: ["css"] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}', "src/other.ts": 'import "other-lib/fonts.css";\n' });
    expect((await run(none, "build")).code).toBe(0);
    expect(tree(none, "theme", "out", "manifest")).not.toContain("fonts.css");
  });
  it("M1: --only an instance leaves the package.json exports as a full build has them", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ link: true, adapters: ["css", { use: "css", name: "alt" }] }), "theme.json": JSON.stringify(WITH_BUTTON), "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build")).code).toBe(0);
    const root = join(dir, "theme", "out", "manifest");
    const full = pkgOf(root);
    expect(Object.keys(full.exports)).toEqual(expect.arrayContaining([".", "./theme.css", "./alt/theme.css", "./components/*", "./derivations"]));
    const files = tree(root);
    expect((await run(dir, "build", "--only", "alt")).code).toBe(0);
    expect(pkgOf(root)).toEqual(full);
    expect(tree(root)).toEqual(files); // nothing of the instance left out was removed
  });

  it("M2: an instance that builds a theme with no folder is a build.not-yet warning; an uninstalled adapter on it is adapter.not-installed", async () => {
    const themes = [{ name: "main", theme: "./theme.json" }, { name: "native", theme: "./native.json" }];
    const files = { "theme.json": JSON.stringify(THEME), "native.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' };
    const dir = project({ ...files, "refract.config.json": JSON.stringify({ themes, adapters: ["css", { use: "css", name: "css-native", theme: "native" }] }) });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    const w = JSON.parse(r.out).messages.find((m: { code: string }) => m.code === "build.not-yet");
    expect(w).toMatchObject({ level: "warning", problem: "the instance css-native builds the theme native, which has no folder: not built yet" });
    const dir2 = project({ ...files, "refract.config.json": JSON.stringify({ themes, adapters: ["css", { use: "json", name: "json-native", theme: "native" }] }) });
    const r2 = await run(dir2, "build", "--json");
    expect(r2.code).toBe(1);
    expect(JSON.parse(r2.out).messages.map((m: { code: string }) => m.code)).toContain("adapter.not-installed");
  });

  it("Q990: a removed component and its emptied folder go; a file the build did not write stays", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css"] }), "theme.json": JSON.stringify(WITH_BUTTON), "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build")).code).toBe(0);
    const root = join(dir, "refract");
    expect(tree(root)).toContain("components/button.js");
    expect(read(root, ".refract-files")).toContain("components/button.js");
    writeFileSync(join(root, "mine.txt"), "mine");
    writeFileSync(join(dir, "theme.json"), JSON.stringify(THEME));
    expect((await run(dir, "build")).code).toBe(0);
    const after = tree(root);
    expect(after).not.toContain("components/button.js");
    expect(existsSync(join(root, "components"))).toBe(false);
    expect(after).toContain("mine.txt");
    expect(after).toContain("theme.css");
  });

  it("Q990: an instance moved to out: web leaves no stale file at the root", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css"] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build")).code).toBe(0);
    const root = join(dir, "refract");
    expect(tree(root)).toContain("theme.css");
    writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ adapters: [{ use: "css", out: "web" }] }));
    expect((await run(dir, "build")).code).toBe(0);
    const after = tree(root);
    expect(after).toContain("web/theme.css");
    expect(after).not.toContain("theme.css");
  });

  it("Q990: a ledger line that leaves the folder removes nothing", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css"] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build")).code).toBe(0);
    writeFileSync(join(dir, "outside.txt"), "x");
    writeFileSync(join(dir, "refract", ".refract-files"), "../outside.txt\n");
    expect((await run(dir, "build")).code).toBe(0);
    expect(existsSync(join(dir, "outside.txt"))).toBe(true);
  });

  it("Q991: under package the build owns name, type, sideEffects, exports and files and keeps the other keys; 0.0.0 warns", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ package: "@acme/kit", adapters: ["css"] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    const root = join(dir, "theme", "out", "manifest");
    const first = await run(dir, "build", "--json");
    expect(first.code).toBe(0);
    const warn = JSON.parse(first.out).messages.find((m: { code: string }) => m.code === "cli.package-version");
    expect(warn).toMatchObject({ level: "warning", fix: "set version in theme/out/manifest/package.json before publishing" });
    const mine = { ...pkgOf(root), name: "wrong", version: "3.0.1", license: "MIT", repository: "acme/kit", publishConfig: { access: "public" }, exports: {}, files: ["x"] };
    writeFileSync(join(root, "package.json"), JSON.stringify(mine));
    const again = await run(dir, "build", "--json");
    expect(JSON.parse(again.out).messages.map((m: { code: string }) => m.code)).not.toContain("cli.package-version");
    const pkg = pkgOf(root);
    expect(pkg).toMatchObject({ name: "@acme/kit", version: "3.0.1", license: "MIT", repository: "acme/kit", publishConfig: { access: "public" }, type: "module" });
    expect(Object.keys(pkg.exports)).toContain("./theme.css");
    expect(pkg.files).toContain("theme.css");
    expect(pkg.files).not.toContain("x");
    expect(pkg.files).not.toContain("diagnostics.json");
    expect(pkg.files).not.toContain(".refract-files");
  });

  it("an instance out inside core's components/ folder is a config.shared-output error", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "css", out: "components/css" }] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).messages.map((m: { code: string }) => m.code)).toContain("config.shared-output");
  });

  it("the summary names the derivations module at the root and only the folders written", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "css", out: "web" }] }), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"@acme/app"}' });
    const r = await run(dir, "build");
    expect(r.out).toMatch(/derivations: derivations\.js, /);
    expect(r.out).toMatch(/to \.\/refract \(/);
  });
});

// ---- the corpus (read-only, in the notes repo): build-config 06 and 11
const candidates = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../../notes/scratch/subsystem-examples", import.meta.url)), fileURLToPath(new URL("../../../../../scratch/subsystem-examples", import.meta.url))];
const corpus = candidates.find((c) => c !== undefined && existsSync(join(c, "build-config")));
const suite = corpus ? describe : describe.skip;
const load = async (rel: string): Promise<Record<string, any>> => (await import(/* @vite-ignore */ pathToFileURL(join(corpus!, rel)).href)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

suite("the build-config examples", () => {
  it("06 several unscoped themes: main in ./refract, admin in ./refract-admin, kit a package, docs in ./site-theme", async () => {
    const m = await load("build-config/06-several-unscoped-themes.ts");
    const dir = project({
      "refract.config.json": JSON.stringify({ ...m["config"], adapters: ["css"], raw: true }),
      "theme.ts": asTs(m["default"]),
      "admin.ts": asTs(m["admin"]),
      "kit.ts": asTs(m["kit"]),
      "docs.ts": asTs(m["docs"]),
      "package.json": JSON.stringify(m["packageJson"]),
    });
    const r = await run(dir, "build", "--json");
    const e = JSON.parse(r.out);
    expect(e.messages.filter((x: { level: string }) => x.level === "error")).toEqual([]);
    expect(r.code).toBe(0);
    // each theme its own folder, siblings, each with the modules and its own css
    for (const f of ["refract", "refract-admin", "site-theme", "refract-kit/manifest"]) {
      const files = tree(dir, ...f.split("/"));
      for (const x of ["theme.css", ...MODULES]) expect(files, `${f}/${x}`).toContain(x);
    }
    // only the kit is a package; the others are folders whose package.json says only type module
    for (const f of ["refract", "refract-admin", "site-theme"]) expect(pkgOf(dir, f), f).toEqual({ type: "module", sideEffects: ["**/*.css", "**/*.scss"] });
    expect(pkgOf(dir, "refract-kit", "manifest")).toMatchObject({ name: "@acme/kit", version: "0.0.0", type: "module" });
    // each theme's own values: its raw theme and its sheet (colours are printed as computed values, so the sheets are compared, not searched for the hex)
    for (const [f, hex] of [["refract", "#6d28d9"], ["refract-admin", "#1d4ed8"], ["site-theme", "#166534"]] as const) expect(read(dir, f, "raw.js")).toContain(hex);
    expect(read(dir, "refract-admin", "theme.css")).not.toBe(read(dir, "refract", "theme.css"));
    expect(read(dir, "site-theme", "theme.css")).not.toBe(read(dir, "refract-admin", "theme.css"));
    expect(e.result.files.length).toBeGreaterThan(40);
  });

  it("11 link and package: link: true, a named link, and a package each write their package.json", async () => {
    const m = await load("build-config/11-a-published-system.ts");
    for (const [key, name] of [["config", "@refractkit/manifest"], ["named", "@acme/theme"], ["published", "@acme/theme"]] as const) {
      const dir = project({ "refract.config.json": JSON.stringify({ ...m[key], adapters: ["css"] }), "theme.ts": asTs(m["default"]), "package.json": JSON.stringify(m["packageJson"]) });
      const r = await run(dir, "build", "--json");
      expect(JSON.parse(r.out).messages.filter((x: { level: string }) => x.level === "error"), key).toEqual([]);
      const pkg = pkgOf(dir, "theme", "out", "manifest");
      expect(pkg.name, key).toBe(name);
      expect(Object.keys(pkg.exports), key).toEqual([".", "./theme.css", "./raw", "./manifest.json"]); // the theme has no derivations module, so none is exported
      expect(pkg.version !== undefined, key).toBe(key === "published");
    }
  });
});
