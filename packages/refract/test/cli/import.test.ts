// Step 212 (M1.T7.S6): `refract import <file>` and `refract export dtcg`. `main` runs in memory against temp projects; the DTCG importer, the dtcg adapter and the css adapter are the workspace's, linked into each project's node_modules.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, existsSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import ts from "typescript";
import { golden } from "@theme-registry/theme-fixtures";
import { build } from "../../src/build";
import { main } from "../../src/cli/index";
import { literal } from "../../src/cli/import";
import { matchesPattern } from "../../src/cli/commands";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const PACKAGES = join(PKG, "..");
const made: string[] = [];
const link = (dir: string, scope: string, name: string, to: string): void => {
  mkdirSync(join(dir, "node_modules", scope), { recursive: true });
  symlinkSync(to, join(dir, "node_modules", scope, name), "dir");
};
/** A temp project with the workspace's packages linked; `deps` are the package.json dependencies. */
const project = (files: Record<string, string>, deps: string[] = ["@refractkit/dtcg-import"]): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-import-"));
  made.push(dir);
  const pkg = { name: "@acme/app", dependencies: Object.fromEntries(deps.map((d) => [d, "*"])) };
  for (const [name, text] of Object.entries({ "package.json": JSON.stringify(pkg), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  link(dir, "@refractkit", "core", PKG);
  link(dir, "@refractkit", "css", join(PACKAGES, "refract-css"));
  link(dir, "@refractkit", "dtcg", join(PACKAGES, "refract-dtcg"));
  link(dir, "@refractkit", "dtcg-import", join(PACKAGES, "refract-dtcg-import"));
  return dir;
};
/** A stand-in importer package: declares its patterns, exports a function that returns a fixed raw theme. */
const fake = (dir: string, name: string, kind: string, patterns: string[]): void => {
  const p = join(dir, "node_modules", ...name.split("/"));
  mkdirSync(p, { recursive: true });
  writeFileSync(join(p, "package.json"), JSON.stringify({ name, version: "1.0.0", main: "index.js", refract: { importers: [{ kind, patterns }] } }));
  writeFileSync(join(p, "index.js"), `module.exports = { default: async () => ({ raw: { colors: { ink: "#111111" } }, messages: [] }) };`);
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
const exporting = { "refract.config.json": JSON.stringify({ adapters: [{ use: "dtcg", profile: true }], themes: [{ name: "main", theme: "./base.json" }] }), "base.json": JSON.stringify(THEME) };
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const modelOf = async (raw: object): Promise<unknown> => (await build(raw, { prefix: "df", adapters: [] } as never, {} as never)).model;

describe("1. refract import writes the raw theme", () => {
  it("imports the dtcg adapter's output: the written theme equals the original, and builds to its model", async () => {
    const dir = project(exporting);
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json");
    console.log(`$ refract import refract/dtcg/theme.resolver.json\nstdout:\n${r.out}stderr:\n${r.err}exit ${r.code}`);
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
    expect(r.out).toMatch(/^wrote theme\.json \(\d+ bytes\) from refract\/dtcg\/theme.resolver.json with @refractkit\/dtcg-import; the raw theme is yours from here on$/m);
    expect(r.out).toMatch(/^0 errors$/m);
    const raw = JSON.parse(read(dir, "theme.json")) as Record<string, unknown>;
    expect(raw).toEqual(THEME);
    expect(await modelOf(raw)).toEqual(await modelOf(THEME));
  });

  it("the worked example's theme round-trips through the CLI", async () => {
    const worked = pathToFileURL(golden("theme", "theme.ts")).href;
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "dtcg", profile: true }], themes: [{ name: "main", theme: "./theme.ts" }] }), "theme.ts": `export { default } from ${JSON.stringify(worked)};\n` });
    const b = await run(dir, "export", "dtcg");
    expect(b.code, b.err).toBe(0);
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "imported/theme.json");
    expect(r.code, r.err).toBe(0);
    const original = (await import(worked)).default as object;
    const raw = JSON.parse(read(dir, "imported/theme.json")) as Record<string, unknown>;
    expect(JSON.stringify(raw)).toBe(JSON.stringify(JSON.parse(JSON.stringify(original))));
    expect(await modelOf(raw)).toEqual(await modelOf(original));
  });

  it("--format ts writes the file init writes, and it typechecks; --out names the file", async () => {
    const dir = project(exporting);
    await run(dir, "export", "dtcg");
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--format", "ts");
    expect(r.code, r.err).toBe(0);
    expect(r.out).toContain("wrote theme.ts");
    const text = read(dir, "theme.ts");
    expect(text.startsWith('import type { RawThemeInput } from "@refractkit/core";\n\nexport default {\n')).toBe(true);
    expect(text.endsWith("} satisfies RawThemeInput;\n")).toBe(true);
    const program = ts.createProgram([join(dir, "theme.ts")], { noEmit: true, strict: true, skipLibCheck: true, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022, types: [] });
    expect(ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))).toEqual([]);
    const o = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "themes/mine.json");
    expect(o.code).toBe(0);
    expect(JSON.parse(read(dir, "themes/mine.json"))).toEqual(THEME);
  });

  it("an edit the raw theme cannot take is pinned: one line with its unpin, and the written theme holds the value", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "dtcg", profile: true }], themes: [{ name: "main", theme: "./base.json" }] }), "base.json": JSON.stringify({ format: 2, colors: { brand: { ladder: "#6d28d9" } } }) });
    await run(dir, "export", "dtcg");
    const file = join(dir, "refract/dtcg/base.tokens.json");
    const doc = JSON.parse(readFileSync(file, "utf8")) as { colors: { brand: Record<string, { $value: Record<string, unknown> }> } };
    const step = doc.colors.brand["600"]!;
    const was = JSON.stringify(step.$value);
    step.$value = { ...step.$value, components: [0.2, 0.2, 0.2], hex: "#333333" };
    writeFileSync(file, JSON.stringify(doc, null, 2));
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json");
    console.log(`$ refract import refract/dtcg/theme.resolver.json (colors.brand.600 edited; was ${was})\nstdout:\n${r.out}stderr:\n${r.err}exit ${r.code}`);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toMatch(/^pinned colors\.brand\.600 \(default\): #[0-9a-f]{6} -> #333333; to unpin: .+$/m);
    expect(r.err).not.toContain("import.pinned");
    expect(JSON.stringify(JSON.parse(read(dir, "theme.json")))).toContain('"at":{"600":"#333333"}');
    // raised to an error, the pin's line is printed: the run says why it stopped
    const config = JSON.parse(read(dir, "refract.config.json")) as object;
    writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ ...config, messages: { "import.pinned": "error", "import.pin-replaced": "error" } }));
    const stopped = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--force");
    expect(stopped.code).toBe(1);
    expect(stopped.err).toMatch(/error\[import\.pin(ned|-replaced)\] colors\.brand/);
  });

  it("literal writes names bare and the rest quoted", () => {
    expect(literal({ a: 1, "b-c": [true, null, "x"], d: {} })).toBe('{\n  a: 1,\n  "b-c": [\n    true,\n    null,\n    "x",\n  ],\n  d: {},\n}');
  });

  it("a file with no profile imports as tokens only (210b's foreign fixture)", async () => {
    const fixtures = join(PACKAGES, "refract-dtcg-import", "test", "fixtures");
    const dir = project({});
    const foreign = join(fixtures, "foreign");
    const names = readdirSync(foreign);
    for (const f of names) writeFileSync(join(dir, f), readFileSync(join(foreign, f)));
    const r = await run(dir, "import", "resolver.json", "--with", "dtcg");
    console.log(`$ refract import resolver.json --with dtcg (foreign fixture, tokens only)\nstdout:\n${r.out}stderr:\n${r.err}exit ${r.code}`);
    expect(r.code, r.err).toBe(0);
    // the same raw theme the importer returns when it is called with the same files
    const { fromDTCG } = (await import(pathToFileURL(join(PACKAGES, "refract-dtcg-import", "src", "index.ts")).href)) as { fromDTCG: (i: unknown) => Promise<{ raw: unknown }> };
    const direct = await fromDTCG({ files: Object.fromEntries(names.map((f) => [f, readFileSync(join(foreign, f), "utf8")])) });
    // the written file says its grammar first (the importer returned none), so `refract build` reads it as it is
    expect(JSON.parse(read(dir, "theme.json"))).toEqual({ format: 2, ...(JSON.parse(JSON.stringify(direct.raw)) as object) });
    expect(Object.keys(JSON.parse(read(dir, "theme.json")) as object)[0]).toBe("format");
    const b = await run(dir, "build");
    expect(b.out + b.err).not.toMatch(/shape\.missing-key/);
  });

  it("a format the importer wrote is kept; the TS form also starts with format: 2", async () => {
    const dir = project({}, ["@acme/fake"]);
    fake(dir, "@acme/fake", "fake", ["*.fake"]);
    writeFileSync(join(dir, "x.fake"), "");
    expect((await run(dir, "import", "x.fake", "--format", "ts")).code).toBe(0);
    expect(read(dir, "theme.ts")).toMatch(/export default \{\s*format: 2,/);
    // an importer that writes its own format: kept as written, once
    const kept = project({}, ["@acme/own"]);
    const p = join(kept, "node_modules", "@acme", "own");
    mkdirSync(p, { recursive: true });
    writeFileSync(join(p, "package.json"), JSON.stringify({ name: "@acme/own", version: "1.0.0", main: "index.js", refract: { importers: [{ kind: "own", patterns: ["*.own"] }] } }));
    writeFileSync(join(p, "index.js"), `module.exports = { default: async () => ({ raw: { colors: { ink: "#111111" }, format: 2 }, messages: [] }) };`);
    writeFileSync(join(kept, "x.own"), "");
    expect((await run(kept, "import", "x.own")).code).toBe(0);
    expect(read(kept, "theme.json")).toBe(`${JSON.stringify({ colors: { ink: "#111111" }, format: 2 }, null, 2)}\n`);
  });
});

describe("2. the importer is chosen by the file's name", () => {
  it("two importers claiming the pattern is an error naming both packages", async () => {
    const dir = project({ "a.tokens.json": "{}" }, ["@refractkit/dtcg-import", "acme-import"]);
    fake(dir, "acme-import", "acme", ["*.tokens.json"]);
    const r = await run(dir, "import", "a.tokens.json");
    console.log(`$ refract import a.tokens.json (two importers)\nstderr:\n${r.err}exit ${r.code}`);
    expect(r.code).toBe(2);
    expect(r.err).toContain("@refractkit/dtcg-import and acme-import");
    expect(r.err).toContain("--with dtcg or --with acme");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });

  it("no match is an error naming the installed importers and --with", async () => {
    const dir = project({ "design.json": "{}" });
    const r = await run(dir, "import", "design.json");
    console.log(`$ refract import design.json (no match)\nstderr:\n${r.err}exit ${r.code}`);
    expect(r.code).toBe(2);
    expect(r.err).toContain("dtcg for *.tokens.json, *.resolver.json, resolver.json, tokens.json (@refractkit/dtcg-import)");
    expect(r.err).toContain("--with <kind>");
    const none = await run(project({ "design.json": "{}" }, []), "import", "design.json");
    expect(none.err).toContain("none is installed");
  });

  it("base.tokens.json, the file the dtcg adapter writes, is read without --with (step 313)", async () => {
    const dir = project(exporting);
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const r = await run(dir, "import", "refract/dtcg/base.tokens.json", "--out", "tokens-only/theme.json");
    expect(r.err).not.toContain("no installed importer");
    expect(r.code, r.err).toBe(0);
    expect(r.out + r.err).toContain("import.resolver-beside"); // the export names base.tokens.json in its resolver
  });

  it("a token file a theme.resolver.json beside it names gets a note pointing at the resolver; the resolver itself gets none (F3)", async () => {
    const modes = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } } };
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "dtcg" }], themes: [{ name: "main", theme: "./base.json" }] }), "base.json": JSON.stringify(modes) });
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const t = await run(dir, "import", "refract/dtcg/base.tokens.json", "--out", "a/theme.json");
    expect(t.code, t.err).toBe(0);
    expect(t.out + t.err).toContain("import.resolver-beside");
    expect(t.out + t.err).toContain("refract import refract/dtcg/theme.resolver.json");
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "b/theme.json");
    expect(r.out + r.err).not.toContain("import.resolver-beside");
  });

  it("the names of 0.2.9 and before (`resolver.json`, `tokens.json`) are read too, with the same note", async () => {
    const dir = project(exporting);
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const at = join(dir, "refract", "dtcg");
    const resolver = read(at, "theme.resolver.json").replace("base.tokens.json", "tokens.json");
    writeFileSync(join(at, "resolver.json"), resolver);
    renameSync(join(at, "base.tokens.json"), join(at, "tokens.json"));
    rmSync(join(at, "theme.resolver.json"));
    const t = await run(dir, "import", "refract/dtcg/tokens.json", "--out", "a/theme.json");
    expect(t.code, t.err).toBe(0);
    expect(t.out + t.err).toContain("refract import refract/dtcg/resolver.json");
    const r = await run(dir, "import", "refract/dtcg/resolver.json", "--out", "b/theme.json");
    expect(r.code, r.err).toBe(0);
    expect(r.out + r.err).not.toContain("import.resolver-beside");
    expect(JSON.parse(read(dir, "b/theme.json"))["colors"]).toBeDefined();
  });

  it("--with overrides the pattern; an unknown kind names the installed ones", async () => {
    const dir = project({ "design.json": JSON.stringify({ color: { ink: { $type: "color", $value: "#111111" } } }) });
    const r = await run(dir, "import", "design.json", "--with", "dtcg");
    expect(r.code, r.err).toBe(0);
    const bad = await run(dir, "import", "design.json", "--with", "figma", "--force");
    console.log(`$ refract import design.json --with figma\nstderr:\n${bad.err}exit ${bad.code}`);
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("no installed importer has the kind figma: the installed ones are dtcg (@refractkit/dtcg-import)");
  });

  it("patterns are basename globs with * only", () => {
    expect(matchesPattern("*.tokens.json", "a.tokens.json")).toBe(true);
    expect(matchesPattern("*.tokens.json", "a.tokensXjson")).toBe(false);
    expect(matchesPattern("resolver.json", "resolver.json")).toBe(true);
    expect(matchesPattern("resolver.json", "my-resolver.json")).toBe(false);
  });
});

describe("3. what is not written", () => {
  it("an existing output without --force is an error; --force replaces it", async () => {
    const dir = project(exporting);
    await run(dir, "export", "dtcg");
    writeFileSync(join(dir, "theme.json"), "mine");
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json");
    console.log(`$ refract import refract/dtcg/theme.resolver.json (theme.json exists)\nstderr:\n${r.err}exit ${r.code}`);
    expect(r.code).toBe(2);
    expect(r.err).toContain("theme.json exists: it is not overwritten; write --force to replace it");
    expect(read(dir, "theme.json")).toBe("mine");
    expect((await run(dir, "import", "refract/dtcg/theme.resolver.json", "--force")).code).toBe(0);
    expect(JSON.parse(read(dir, "theme.json"))).toEqual(THEME);
  });

  it("a message with level error exits 1 and writes nothing", async () => {
    const dir = project({ "broken.tokens.json": "{ nope" });
    const r = await run(dir, "import", "broken.tokens.json");
    console.log(`$ refract import broken.tokens.json\nstderr:\n${r.err}stdout:\n${r.out}exit ${r.code}`);
    expect(r.code).toBe(1);
    expect(r.err).toContain("error[import.bad-json]");
    expect(r.out).toMatch(/^1 error$/m);
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });

  it("S55 item 8: a { value, type } file (Style Dictionary, Tokens Studio) is refused: exit 1, nothing written", async () => {
    const dir = project({ "legacy.tokens.json": JSON.stringify({ color: { red: { value: "#ff0000", type: "color" } } }) });
    const r = await run(dir, "import", "legacy.tokens.json");
    expect(r.code).toBe(1);
    expect(r.err).toContain("warning[import.legacy-format]");
    expect(r.err).toContain("error[import.no-tokens]");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });

  it("a profile version 1 file fails with import.profile-version, saying refract migrate", async () => {
    const v1 = JSON.stringify({ $extensions: { "com.theme-registry.refract.profile": { version: 1 } }, color: { ink: { $type: "color", $value: "#111111" } } });
    const dir = project({ "old.tokens.json": v1 });
    const r = await run(dir, "import", "old.tokens.json");
    console.log(`$ refract import old.tokens.json (0.1 profile)\nstderr:\n${r.err}exit ${r.code}`);
    expect(r.code).toBe(1);
    expect(r.err).toContain("error[import.profile-version]");
    expect(r.err).toContain("refract migrate");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });

  it("usage errors exit 2: no file, a file that is not there, an unknown option, a bad --format", async () => {
    const dir = project({});
    for (const argv of [["import"], ["import", "nope.tokens.json"], ["import", "a", "--wat"], ["import", "a", "--format", "yaml"], ["import", "a", "b"]]) expect((await run(dir, ...argv)).code, argv.join(" ")).toBe(2);
  });

  it("--json prints one envelope", async () => {
    const dir = project(exporting);
    await run(dir, "export", "dtcg");
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--json");
    const e = JSON.parse(r.out) as { command: string; ok: boolean; result: { written: string; kind: string } };
    expect([e.command, e.ok, e.result.written, e.result.kind]).toEqual(["import", true, "theme.json", "dtcg"]);
  });
});

describe("4. refract export dtcg", () => {
  it("writes <out>/dtcg/ like build --only dtcg", async () => {
    const a = project(exporting);
    const b = project(exporting);
    const r = await run(a, "export", "dtcg");
    console.log(`$ refract export dtcg\nstdout:\n${r.out}stderr:\n${r.err}exit ${r.code}`);
    expect(r.code, r.err).toBe(0);
    const o = await run(b, "build", "--only", "dtcg");
    expect(o.code).toBe(0);
    const untimed = (t: string): string => t.replace(/ \(\d+ ms\)/, "");
    expect(untimed(r.out)).toBe(untimed(o.out));
    expect(read(a, "refract/dtcg/theme.resolver.json")).toBe(read(b, "refract/dtcg/theme.resolver.json"));
    expect(existsSync(join(a, "refract/dtcg/base.tokens.json"))).toBe(true);
  });

  it("with no dtcg instance it is an error naming the config line; another target is a usage error", async () => {
    for (const files of [{ "theme.json": JSON.stringify(THEME) } as Record<string, string>, { ...exporting, "refract.config.json": JSON.stringify({ adapters: ["css"] }) }]) {
      const dir = project(files);
      const r = await run(dir, "export", "dtcg");
      console.log(`$ refract export dtcg (no dtcg instance)\nstderr:\n${r.err}exit ${r.code}`);
      expect(r.code).toBe(2);
      // the line names the config file the project has, in its syntax: the second project has a refract.config.json
      expect(r.err).toContain("refract.config.json" in files ? 'add "dtcg" to adapters in refract.config.json: "adapters": ["css", "dtcg"]' : 'add "dtcg" to adapters in refract.config.ts: adapters: ["css", "dtcg"]');
      expect(existsSync(join(dir, "refract"))).toBe(false);
    }
    const dir = project(exporting);
    expect((await run(dir, "export", "figma")).err).toContain("unknown export target figma");
    expect((await run(dir, "export")).code).toBe(2);
  });

  it("an instance with a name of its own, or the package name as use, is a dtcg instance too; every one is built", async () => {
    for (const adapters of [[{ use: "dtcg", name: "tokens" }], ["@refractkit/dtcg"], [{ use: "@refractkit/dtcg" }]] as unknown[][]) {
      const dir = project({ ...exporting, "refract.config.json": JSON.stringify({ adapters, themes: [{ name: "main", theme: "./base.json" }] }) });
      const r = await run(dir, "export", "dtcg");
      expect(r.code, r.err).toBe(0);
      if ((adapters[0] as { name?: string }).name !== undefined) expect(existsSync(join(dir, "refract", "tokens", "theme.resolver.json"))).toBe(true);
    }
    const two = project({ ...exporting, "refract.config.json": JSON.stringify({ adapters: ["css", "dtcg", { use: "dtcg", name: "more" }], themes: [{ name: "main", theme: "./base.json" }] }) });
    const r = await run(two, "export", "dtcg");
    expect(r.code, r.err).toBe(0);
    expect(existsSync(join(two, "refract/dtcg/theme.resolver.json")) && existsSync(join(two, "refract/more/theme.resolver.json"))).toBe(true);
    expect(existsSync(join(two, "refract/theme.css"))).toBe(false);
  });

  it("--only and --watch are refused", async () => {
    const dir = project(exporting);
    for (const flag of [["--only", "css"], ["--watch"]]) expect((await run(dir, "export", "dtcg", ...flag)).code).toBe(2);
  });

  it("refract --help lists both", async () => {
    const r = await run(project({}), "--help");
    expect(r.out).toMatch(/^ {2}import /m);
    expect(r.out).toMatch(/^ {2}export /m);
  });
});

describe("5. the loader of extends, for build and import (Q1169)", () => {
  const BASE = { format: 2, colors: { ink: "#111111", brand: { ladder: "#6d28d9" } } };
  const css = (dir: string): string => read(dir, "refract/theme.css");
  it("a child theme with extends: a relative file builds from the CLI", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], themes: [{ name: "main", theme: "./child.json" }] }), "base.json": JSON.stringify(BASE), "child.json": JSON.stringify({ format: 2, extends: "./base.json", colors: { ink: "#222222" } }) });
    const r = await run(dir, "build");
    expect(r.code, r.err).toBe(0);
    expect(css(dir)).toContain("--acme-color-ink: oklch(0.252 0");
  });

  it("extends a package by a subpath export (the import condition) builds from the CLI", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], themes: [{ name: "main", theme: "./child.json" }] }), "child.json": JSON.stringify({ format: 2, extends: "@acme/ds/raw", colors: { ink: "#222222" } }) });
    const pkg = join(dir, "node_modules", "@acme", "ds");
    mkdirSync(pkg, { recursive: true });
    writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "@acme/ds", version: "1.0.0", exports: { "./raw": { import: "./raw.json", default: "./raw.json" } } }));
    writeFileSync(join(pkg, "raw.json"), JSON.stringify(BASE));
    const r = await run(dir, "build");
    expect(r.code, r.err).toBe(0);
    expect(css(dir)).toContain("--acme-color-ink: oklch(0.252 0");
  });

  it("an edited child export imports with its pin, the parent read through the same loader", async () => {
    const parent = { format: 2, colors: { neutral: { base: "oklch(52% 0.012 280)", ladder: { at: { 50: { l: 98, c: 0.5 } } } } } };
    const child = { format: 2, extends: "./base.json", colors: { neutral: { base: "oklch(50% 0.02 250)" } } };
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "dtcg", profile: true }], themes: [{ name: "main", theme: "./child.json" }] }), "base.json": JSON.stringify(parent), "child.json": JSON.stringify(child) });
    expect((await run(dir, "export", "dtcg")).code).toBe(0);
    const file = join(dir, "refract/dtcg/base.tokens.json");
    const doc = JSON.parse(readFileSync(file, "utf8")) as { colors: { neutral: Record<string, { $value: Record<string, unknown> }> } };
    doc.colors.neutral["200"]!.$value = { ...doc.colors.neutral["200"]!.$value, components: [0.2, 0.2, 0.2], hex: "#333333" };
    writeFileSync(file, JSON.stringify(doc, null, 2));
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "imported.json");
    console.log(`$ refract import refract/dtcg/theme.resolver.json --out imported.json (child, one step edited)\nstdout:\n${r.out}stderr:\n${r.err}exit ${r.code}`);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toMatch(/^pinned colors\.neutral\.200 /m);
    expect(JSON.stringify(JSON.parse(read(dir, "imported.json")))).toContain('"200":"#333333"');
  });
});

describe("6. a third-party importer, and what its result must be", () => {
  const withImporter = (index: string, extra: Record<string, unknown> = {}): string => {
    const dir = project({ "in.acme": "{}" }, ["acme-import"]);
    const p = join(dir, "node_modules", "acme-import");
    mkdirSync(p, { recursive: true });
    writeFileSync(join(p, "package.json"), JSON.stringify({ name: "acme-import", version: "1.0.0", main: "index.js", refract: { importers: [{ kind: "acme", patterns: ["*.acme"] }] }, ...extra }));
    writeFileSync(join(p, "index.js"), index);
    return dir;
  };
  it("runs a TS-compiled CommonJS importer end to end (exports.default under __esModule), with load and file", async () => {
    const dir = withImporter(`"use strict"; Object.defineProperty(exports, "__esModule", { value: true }); exports.default = async (input, options) => ({ raw: { colors: { ink: "#111111" } }, messages: [{ code: "acme.seen", level: "note", path: "", problem: "got " + Object.keys(input.files).length + " files, load " + typeof options.load + ", file " + require("node:path").basename(options.file) }] });`);
    const r = await run(dir, "import", "in.acme");
    expect(r.code, r.err).toBe(0);
    expect(r.err).toContain("note[acme.seen] (root): got 0 files, load function, file theme.json");
    expect(JSON.parse(read(dir, "theme.json"))).toEqual({ format: 2, colors: { ink: "#111111" } });
  });

  it("a result that is not { raw: object, messages: array } is import.bad-result naming the package, exit 1, nothing written", async () => {
    for (const body of ["({ raw: undefined, messages: [] })", "({ raw: { colors: {} } })", "({ raw: [], messages: [] })", "42"]) {
      const dir = withImporter(`module.exports = { default: async () => (${body}) };`);
      const r = await run(dir, "import", "in.acme");
      expect(r.code, body).toBe(1);
      expect(r.err, body).toContain("error[import.bad-result]");
      expect(r.err).toContain("acme-import returned");
      expect(existsSync(join(dir, "theme.json"))).toBe(false);
    }
  });

  it("core's check runs on the raw theme: an error stops the write", async () => {
    const dir = withImporter(`module.exports = { default: async () => ({ raw: { colors: { ink: { nope: 1 } } }, messages: [] }) };`);
    const r = await run(dir, "import", "in.acme");
    console.log(`$ refract import in.acme (raw theme that does not check)\nstderr:\n${r.err}exit ${r.code}`);
    expect(r.code).toBe(1);
    expect(r.err).toContain("error[");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });

  it("an importer that throws is import.failed, exit 1", async () => {
    const dir = withImporter(`module.exports = { default: async () => { throw new Error("boom"); } };`);
    const r = await run(dir, "import", "in.acme");
    expect(r.code).toBe(1);
    expect(r.err).toContain("error[import.failed] (root): acme-import failed on in.acme: boom");
  });

  it("an entry that leaves the package is not run", async () => {
    const dir = withImporter(`module.exports = {};`, { main: "../../evil.js" });
    writeFileSync(join(dir, "evil.js"), `require("node:fs").writeFileSync(${JSON.stringify(join(dir, "RAN"))}, "x");`);
    const r = await run(dir, "import", "in.acme");
    expect(r.code).toBe(2);
    expect(r.err).toContain("declares an entry outside its folder");
    expect(existsSync(join(dir, "RAN"))).toBe(false);
  });
});

describe("7. the files a resolver names", () => {
  const resolver = (ref: string): string => JSON.stringify({ version: "2025.10", sets: { base: { sources: [{ $ref: ref }] } }, resolutionOrder: [{ $ref: "#/sets/base" }] });
  it("an absolute path, a URL, a path outside the project and a symlink out are refused, with no content echoed", async () => {
    const outside = mkdtempSync(join(tmpdir(), "refract-outside-"));
    made.push(outside);
    writeFileSync(join(outside, "secret.env"), "API_KEY=hunter2");
    writeFileSync(join(outside, "t.json"), "{}");
    const cases: [(dir: string) => string, RegExp][] = [
      [() => join(outside, "secret.env"), /an absolute path or a URL/],
      [() => "https://example.com/t.json", /an absolute path or a URL/],
      [(dir) => relative(join(dir, "sub/in"), join(outside, "t.json")), /outside the project folder/],
      [() => "linked.json", /outside the project folder/],
      [() => ".", /not a regular file/],
    ];
    for (const [refOf, why] of cases) {
      const dir = project({ "package.json": '{"name":"@acme/app","dependencies":{"@refractkit/dtcg-import":"*"}}' });
      const ref = refOf(dir);
      mkdirSync(join(dir, "sub/in"), { recursive: true });
      writeFileSync(join(dir, "sub/in/resolver.json"), resolver(ref));
      symlinkSync(join(outside, "t.json"), join(dir, "sub/in/linked.json"));
      const r = await run(dir, "import", "sub/in/resolver.json");
      expect(r.code, ref).toBe(1);
      expect(r.err, ref).toMatch(why);
      expect(r.err + r.out).not.toContain("hunter2");
      expect(existsSync(join(dir, "theme.json"))).toBe(false);
    }
  });

  it("a file that is not there is import.missing-file in CLI words", async () => {
    const dir = project({ "resolver.json": resolver("nope.json") });
    const r = await run(dir, "import", "resolver.json", "--with", "dtcg");
    expect(r.code).toBe(1);
    expect(r.err).toContain("error[import.missing-file]");
    expect(r.err).toContain("put the file there, or correct the $ref");
  });
});

describe("8. output, messages and ease of use", () => {
  it("the importer's messages name the user's file, not resolver.json", async () => {
    const dir = project({ "b.tokens.json": "{ nope" });
    const r = await run(dir, "import", "b.tokens.json");
    expect(r.err).toContain("b.tokens.json: error[import.bad-json] (root): b.tokens.json is not valid JSON");
    expect(r.err).toContain("fix the JSON syntax in b.tokens.json");
    expect(r.err).not.toContain("resolver.json");
  });

  it("the format follows --out's extension; a conflict, an unknown extension and the input as the output are usage errors", async () => {
    const dir = project(exporting);
    await run(dir, "export", "dtcg");
    expect((await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "y.ts")).code).toBe(0);
    expect(read(dir, "y.ts")).toContain("satisfies RawThemeInput");
    expect((await run(dir, "import", "refract/dtcg/theme.resolver.json", "--format", "ts", "--out", "x.json")).err).toContain("does not agree");
    expect((await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "x.yaml")).code).toBe(2);
    expect((await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "refract/dtcg/theme.resolver.json", "--force")).err).toContain("is the file being imported");
    expect(read(dir, "refract/dtcg/theme.resolver.json")).toContain("2025.10");
  });

  it("the input spelt in another case is the same file on a disk that ignores case, and --force does not replace it", async (ctx) => {
    const dir = project(exporting);
    await run(dir, "export", "dtcg");
    const upper = join(dir, "refract/dtcg/RESOLVER.JSON");
    if (!existsSync(upper)) return ctx.skip(); // a case-sensitive file system: RESOLVER.JSON is another path, nothing to test
    const before = read(dir, "refract/dtcg/theme.resolver.json");
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "refract/dtcg/RESOLVER.JSON", "--force");
    expect(r.code).toBe(2);
    expect(r.err).toContain("is the file being imported");
    expect(read(dir, "refract/dtcg/theme.resolver.json")).toBe(before);
  });

  it("the default output is theme.json, or theme.ts with --format ts, and it says what to do next", async () => {
    const dir = project(exporting);
    await run(dir, "export", "dtcg");
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--format", "ts");
    expect(r.out).toContain("wrote theme.ts");
    // the config names `themes`, so the build would not read theme.ts by itself: the line says to add it
    expect(r.out).toContain('next: add it to refract.config.json: "themes": [{ "name": "main", "theme": "./theme.ts" }]');
    const plain = project({});
    const raw = JSON.stringify({ colors: { $type: "color", a: { $value: { colorSpace: "srgb", components: [0.1, 0.1, 0.1] } } } });
    writeFileSync(join(plain, "in.tokens.json"), raw);
    expect((await run(plain, "import", "in.tokens.json")).out).toContain("next: refract build reads it as it is");
    const o = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "mine/t.json");
    expect(o.out).toContain('next: add it to refract.config.json: "themes": [{ "name": "main", "theme": "./mine/t.json" }]');
  });

  it("a dangling symlink at the output is an existing file; --json has input and written", async () => {
    const dir = project(exporting);
    await run(dir, "export", "dtcg");
    symlinkSync(join(dir, "nowhere.json"), join(dir, "theme.json"));
    expect((await run(dir, "import", "refract/dtcg/theme.resolver.json")).err).toContain("exists");
    expect(existsSync(join(dir, "nowhere.json"))).toBe(false);
    const j = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "o.json", "--json");
    const e = JSON.parse(j.out) as { result: { input: string; written: string } };
    expect([e.result.input, e.result.written]).toEqual(["refract/dtcg/theme.resolver.json", "o.json"]);
  });

  it("__proto__ is a computed key in the TS literal, so it stays an own property", () => {
    const text = literal(JSON.parse('{"__proto__":{"a":1},"b":2}'));
    expect(text).toContain('["__proto__"]: {');
    const o = new Function(`return ${text}`)() as Record<string, unknown>;
    expect(Object.keys(o)).toEqual(["__proto__", "b"]);
  });

  it("a pattern of many stars does not hang", () => {
    const t0 = performance.now();
    expect(matchesPattern(`${"*a".repeat(25)}*b`, "a".repeat(60))).toBe(false);
    expect(matchesPattern("*a*a*b", "xaxaxb")).toBe(true);
    expect(performance.now() - t0).toBeLessThan(200);
  });

  it("step 289: with no --out beside a theme.ts it refuses (the next build would fail config.two-files); --out elsewhere works", async () => {
    const tokens = JSON.stringify({ colors: { $type: "color", a: { $value: { colorSpace: "srgb", components: [0.1, 0.1, 0.1] } } } });
    const dir = project({ "theme.ts": "export default {};\n", "in.tokens.json": tokens });
    const r = await run(dir, "import", "in.tokens.json");
    expect(r.code).toBe(2);
    expect(r.err).toContain("theme.ts is already here");
    expect(r.err).toContain("config.two-files");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
    expect((await run(dir, "import", "in.tokens.json", "--out", "imp/theme.json")).code).toBe(0);
    expect(existsSync(join(dir, "imp", "theme.json"))).toBe(true);
  });

  it("review of step 289 (M3): an explicit --out theme.json beside theme.ts is refused too", async () => {
    const tokens = JSON.stringify({ colors: { $type: "color", a: { $value: { colorSpace: "srgb", components: [0.1, 0.1, 0.1] } } } });
    const dir = project({ "theme.ts": "export default {};\n", "in.tokens.json": tokens });
    const r = await run(dir, "import", "in.tokens.json", "--out", "theme.json");
    expect(r.code).toBe(2);
    expect(r.err).toContain("config.two-files");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });

  it("review of step 289 (M2): the config's messages levels apply to import's codes", async () => {
    const tokens = JSON.stringify({ colors: { $type: "color", a: { $value: { colorSpace: "srgb", components: [0.1, 0.1, 0.1] } } } });
    const off = project({ "refract.config.json": JSON.stringify({ messages: { "import.outside-project": "off" } }), "in.tokens.json": tokens });
    const on = project({ "in.tokens.json": tokens });
    const stamp = Date.now();
    const outside = join(tmpdir(), `refract-out-${stamp}`, "theme.json");
    const outside2 = join(tmpdir(), `refract-out-${stamp}-b`, "theme.json");
    made.push(dirname(outside), dirname(outside2));
    expect((await run(on, "import", "in.tokens.json", "--out", outside)).err).toContain("import.outside-project");
    const o = await run(off, "import", "in.tokens.json", "--out", outside2);
    expect(o.code, o.err).toBe(0);
    expect(o.err).not.toContain("import.outside-project");
  });

  it("import --help prints the verb's help; run from a subfolder it finds the project", async () => {
    const dir = project(exporting);
    await run(dir, "export", "dtcg");
    expect((await run(dir, "import", "--help")).out).toContain("usage: refract import <file>");
    expect((await run(dir, "export", "dtcg", "--help")).out).toContain("usage: refract export dtcg");
    mkdirSync(join(dir, "sub"), { recursive: true });
    const r = await run(join(dir, "sub"), "import", "../refract/dtcg/theme.resolver.json");
    expect(r.code, r.err).toBe(0);
    expect(existsSync(join(dir, "sub/theme.json"))).toBe(true);
  });

  it("a theme the file carries as a child is written beside the output, and the printed line names the file", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "dtcg", profile: true }], themes: [{ name: "main", theme: "./theme.ts" }, { name: "blue", theme: "./blue.json", route: "island" }] }), "theme.ts": `export default ${JSON.stringify(THEME)};\n`, "blue.json": JSON.stringify({ format: 2, extends: "./theme.ts", colors: { brand: "#0000ff" } }) });
    const b = await run(dir, "export", "dtcg");
    expect(b.code, b.err).toBe(0);
    // beside the parent it extends by a relative path: it builds, and the child is written next to the output
    const r = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "main.json");
    console.log(`$ refract import refract/dtcg/theme.resolver.json --out main.json (with an island)\nstdout:\n${r.out}stderr:\n${r.err}exit ${r.code}`);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toContain("wrote main.blue.json");
    // the project's config is JSON, so the line is JSON too
    expect(r.out).toContain('  { "name": "blue", "route": "island", "theme": "./main.blue.json" },');
    expect(JSON.parse(read(dir, "main.blue.json"))).toMatchObject({ extends: "./theme.ts", colors: { brand: "#0000ff" } });
    expect((await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "main.json")).code).toBe(2); // main.json exists
    // elsewhere, the child's relative extends no longer reaches its parent: core's check says so and nothing is written
    const far = await run(dir, "import", "refract/dtcg/theme.resolver.json", "--out", "imp/main.json");
    expect(far.code).toBe(1);
    expect(far.err).toContain("error[merge.extends-unresolved]");
    expect(existsSync(join(dir, "imp"))).toBe(false);
  });
});
