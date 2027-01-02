// Step 120 (M1.T4.S12): the minimal core bin. `main` is run in memory against temp projects under the OS temp dir; one test runs the built bin as a real process.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { syncBuiltinESMExports } from "node:module";
import zlib, { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, expect, it, vi } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const made: string[] = [];
const project = (files: Record<string, string>, opts: { css?: boolean } = { css: true }): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-cli-"));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  if (opts.css !== false) {
    mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
    symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
    symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  }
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
const codes = (out: string): string[] => envelope(out).messages.map((m: { code: string }) => m.code);
const THEME = JSON.stringify({ format: 2, colors: { ink: "#111111" }, layout: { spacing: { base: 4, scale: { md: 4 } } } });
const CONFIG = JSON.stringify({ adapters: [{ use: "css" }] });
const envelope = (out: string): Record<string, any> => JSON.parse(out); // eslint-disable-line @typescript-eslint/no-explicit-any

describe("1. refract build", () => {
  it("one more line when the sheet has utility classes: count, raw and gzip bytes, the largest family", async () => {
    const theme = JSON.stringify({ format: 2, colors: { ink: "#336699" }, layout: { spacing: { md: 8 } }, utilities: { spacing: true, colors: true } });
    const r = await run(project({ "refract.config.json": CONFIG, "theme.json": theme, "package.json": '{"name":"@acme/app"}' }), "build");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^css utilities: \d+ classes, \d+\.\d kB, \d+\.\d kB gzip, largest family (colors|spacing) \(\d+\.\d kB, \d+ of \d+ classes prefixed\)$/m);
  });
  it("writes refract/theme.css with the colour and the spacing variables; exit 0; timed", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": '{"name":"@acme/app"}' });
    const t0 = performance.now();
    const r = await run(dir, "build");
    const ms = Math.round(performance.now() - t0);
    console.log(`refract build (in memory, temp project): ${ms} ms`);
    expect(r.err).toBe("");
    expect(r.out).toMatch(/^css: \d+\.\d kB, \d+\.\d kB gzip, \d+ rules?$/m); // one plain line per CSS instance, beside derivations:
    expect(r.code).toBe(0);
    const css = readFileSync(join(dir, "refract", "theme.css"), "utf8");
    expect(css).toContain("--acme-color-ink");
    expect(css).toMatch(/--acme-[a-z-]*spacing/);
    expect(r.out).toMatch(/wrote 11 files to \.\/refract/); // theme.css, css-data.json, derivations.js and its types, _runtime.js and its types, index.js and its types, manifest.json, diagnostics.json, package.json (type: module; raw.js only with package or link)
  });

  it("with no config file and a theme.json the defaults build it", async () => {
    const dir = project({ "theme.json": THEME });
    const r = await run(dir, "build");
    expect(r.code).toBe(0);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
  });

  it("the config's out is the folder", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ out: "./gen", adapters: ["css"] }), "theme.json": THEME });
    expect((await run(dir, "build")).code).toBe(0);
    expect(existsSync(join(dir, "gen", "theme.css"))).toBe(true);
  });

  it("a theme.ts is read by Node's type stripping", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": `export default ${THEME};\n`, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build");
    expect(r.code).toBe(0);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
  });

});

describe("2. --json, exit codes", () => {
  it("one envelope on stdout; ok agrees with the exit code; result is { files, out }", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build", "--json");
    const e = envelope(r.out);
    expect(r.out.trim().split("\n")).toHaveLength(1);
    expect(r.code).toBe(0);
    expect(e).toMatchObject({ command: "build", ok: true, counts: { error: 0 }, findings: [], result: { out: "./refract" } });
    expect(typeof e["refract"]).toBe("string");
    expect(e["result"].files).toEqual([{ path: "refract/theme.css", bytes: expect.any(Number) }, { path: "refract/css-data.json", bytes: expect.any(Number) }, { path: "refract/derivations.js", bytes: expect.any(Number) }, { path: "refract/derivations.d.ts", bytes: expect.any(Number) }, { path: "refract/_runtime.js", bytes: expect.any(Number) }, { path: "refract/_runtime.d.ts", bytes: expect.any(Number) }, { path: "refract/index.js", bytes: expect.any(Number) }, { path: "refract/index.d.ts", bytes: expect.any(Number) }, { path: "refract/manifest.json", bytes: expect.any(Number) }, { path: "refract/diagnostics.json", bytes: expect.any(Number) }, { path: "refract/package.json", bytes: expect.any(Number) }]);
  });

  it("a theme error is exit 1 with the message in `messages`, and ok is false", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": JSON.stringify({ format: 2, colors: { ink: 12 } }), "package.json": '{"name":"app"}' });
    const r = await run(dir, "build", "--json");
    const e = envelope(r.out);
    expect(r.code).toBe(1);
    expect(e["ok"]).toBe(false);
    expect(e["counts"].error).toBeGreaterThan(0);
    expect(e["messages"].some((m: { level: string; path: string }) => m.level === "error" && m.path.startsWith("colors.ink"))).toBe(true);
    expect(existsSync(join(dir, "refract"))).toBe(false);
  });

  it("the text form prints a line per message, then the counts line", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": JSON.stringify({ format: 2, colors: { ink: 12 } }), "package.json": '{"name":"app"}' });
    const r = await run(dir, "build");
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/^theme\.json:\d+:\d+: error\[/m);
    expect(r.out).toMatch(/^\d+ errors?/m);
    expect(r.out).not.toContain("error[");
    expect(r.out).not.toContain("wrote 0 files");
  });

  it("no config and no theme: exit 2 cli.usage", async () => {
    const dir = project({});
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(2);
    const e = envelope(r.out);
    expect(e["ok"]).toBe(false);
    expect(codes(r.out)).toContain("cli.usage");
    expect("result" in e).toBe(false);
  });

  it("a config that does not load: exit 2", async () => {
    const dir = project({ "refract.config.json": "{ nope", "theme.json": THEME });
    expect((await run(dir, "build")).code).toBe(2);
  });

  it("an unknown flag: exit 2, in both forms", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": THEME });
    const a = await run(dir, "build", "--nope");
    expect(a.code).toBe(2);
    expect(a.err).toContain("cli.usage");
    const b = await run(dir, "build", "--json", "--nope");
    expect(b.code).toBe(2);
    expect(codes(b.out)).toEqual(["cli.usage"]);
    const c = await run(dir, "--nope");
    expect(c.code).toBe(2);
    expect(c.err).toContain("cli.usage");
  });

  it("init runs since step 194b (it answered cli.not-yet before): in a project that already has a config and a theme it keeps both, and --dry-run writes nothing", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": '{"name":"app"}' });
    const r = await run(dir, "init", "--dry-run");
    expect(r.code).toBe(0);
    expect(r.out).toContain("keep      theme.json");
    const j = envelope((await run(dir, "init", "--dry-run", "--json")).out);
    expect(j).toMatchObject({ ok: true, result: { dryRun: true } });
    expect(existsSync(join(dir, "refract"))).toBe(false);
  });
});

describe("3. discovery", () => {
  const fake = (name: string, commands: string[], extra: Record<string, unknown> = {}) => ({
    [`node_modules/${name}/package.json`]: JSON.stringify({ name, version: "1.0.0", refract: { commands, bin: "./bin.js" }, ...extra }),
    [`node_modules/${name}/bin.js`]: "console.log(JSON.stringify(process.argv.slice(2)));process.exitCode=Number(process.env.FAKE_EXIT||0);\n",
  });
  const deps = (...names: string[]) => JSON.stringify({ name: "app", devDependencies: Object.fromEntries(names.map((n) => [n, "1.0.0"])) });

  it("a package that declares a command is run with the remaining argv", async () => {
    const dir = project({ "package.json": deps("refract-hello"), ...fake("refract-hello", ["hello"]) }, { css: false });
    const r = await run(dir, "hello", "a", "b");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toEqual(["hello", "a", "b"]); // the command is the first argument (Q768)
  });

  it("the package's own bin.refract works the same, and its exit code is ours", async () => {
    const files = {
      "package.json": deps("refract-bye"),
      "node_modules/refract-bye/package.json": JSON.stringify({ name: "refract-bye", refract: { commands: ["bye"] }, bin: { refract: "./cli.js" } }),
      "node_modules/refract-bye/cli.js": "process.exit(7)\n",
    };
    const dir = project(files, { css: false });
    expect((await run(dir, "bye")).code).toBe(7);
  });

  it("an unknown command exits 2 and names no package; a command a package runs names that package; one no 0.2.0 package runs is a cli.usage that names the later release (exit 2, no install line)", async () => {
    const dir = project({ "package.json": deps() }, { css: false });
    const a = await run(dir, "nope");
    expect(a.code).toBe(2);
    expect(a.err).toContain("unknown command nope");
    expect(a.err).not.toContain("npm install");
    const b = await run(dir, "audit");
    expect(b.code).toBe(2);
    expect(b.err).toContain("@refractkit/tools");
    for (const c of ["names", "add", "requires", "lint", "diff", "skills"]) {
      const n = await run(dir, c, "--json");
      expect(n.code).toBe(2);
      const m = envelope(n.out).messages[0];
      expect(m.code).toBe("cli.usage");
      expect(m.problem).toContain(`refract ${c} is not in ${JSON.parse(readFileSync(join(PKG, "../refract/package.json"), "utf8")).version}: it arrives in a later release of @refractkit/`);
      expect(n.err + n.out).not.toContain("npm install");
    }
  });

  it("a command two packages claim is a usage error naming both", async () => {
    const dir = project({ "package.json": deps("refract-a", "refract-b"), ...fake("refract-a", ["same"]), ...fake("refract-b", ["same"]) }, { css: false });
    const r = await run(dir, "same", "--json");
    expect(r.code).toBe(2);
    const m = envelope(r.out).messages[0];
    expect(m.code).toBe("cli.usage");
    expect(m.problem).toContain("refract-a");
    expect(m.problem).toContain("refract-b");
  });

  it("only direct dependencies count", async () => {
    const dir = project({ "package.json": deps(), ...fake("refract-hello", ["hello"]) }, { css: false });
    expect((await run(dir, "hello")).code).toBe(2);
  });
});

describe("4. an adapter instance that fails fails alone", () => {
  it("step 289: an unscoped package name that is not installed is named as written, never as an invented @refractkit/ name", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }, { use: "acme-nothere" }] }), "theme.json": THEME, "package.json": '{"name":"app"}' });
    const e = envelope((await run(dir, "build", "--json")).out);
    const m = e["messages"].find((x: { code: string }) => x.code === "adapter.not-installed");
    expect(m.problem).toContain("(the package is acme-nothere, looked for in ");
    expect(`${m.problem} ${m.fix}`).not.toContain("@refractkit/acme-nothere");
  });

  it("a missing adapter: exit 1, adapter.not-installed, and the css instance's file is written", async () => {
    const config = JSON.stringify({ adapters: [{ use: "css" }, { use: "@acme/not-installed-adapter" }] });
    const dir = project({ "refract.config.json": config, "theme.json": THEME, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build", "--json");
    const e = envelope(r.out);
    expect(r.code).toBe(1);
    expect(e["ok"]).toBe(false);
    expect(e["messages"].some((m: { code: string }) => m.code === "adapter.not-installed")).toBe(true);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    expect(e["result"].files.map((f: { path: string }) => f.path)).toEqual(["refract/theme.css", "refract/css-data.json", "refract/derivations.js", "refract/derivations.d.ts", "refract/_runtime.js", "refract/_runtime.d.ts", "refract/index.js", "refract/index.d.ts", "refract/manifest.json", "refract/diagnostics.json", "refract/package.json"]);
  });

  it("step 239: an adapter in a parent folder's node_modules is found as Node finds it, with no workspace there", async () => {
    const parent = project({});
    mkdirSync(join(parent, "app"));
    writeFileSync(join(parent, "app", "package.json"), '{"name":"app"}');
    writeFileSync(join(parent, "app", "refract.config.json"), CONFIG);
    writeFileSync(join(parent, "app", "theme.json"), THEME);
    const r = await run(join(parent, "app"), "build", "--json");
    expect(envelope(r.out)["messages"].filter((m: { level: string }) => m.level === "error")).toEqual([]);
    expect(r.code).toBe(0);
    expect(existsSync(join(parent, "app", "refract", "theme.css"))).toBe(true);
  });

  it("step 239: adapter.not-installed names every node_modules folder looked in, up to the root", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css", "acme-nothere"] }), "theme.json": THEME, "package.json": '{"name":"app"}' });
    const m = envelope((await run(dir, "build", "--json")).out)["messages"].find((x: { code: string }) => x.code === "adapter.not-installed");
    const folders = [join(dir, "node_modules"), join(dirname(dir), "node_modules")];
    expect(m.problem).toContain(`(the package is acme-nothere, looked for in ${folders.join(", ")}, `);
    expect(m.problem).toContain(`${join("/", "node_modules")})`);
  });

  it("a second instance of one adapter prints under its name", async () => {
    const config = JSON.stringify({ adapters: [{ use: "css" }, { use: "css", name: "dark" }] });
    const dir = project({ "refract.config.json": config, "theme.json": THEME, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build");
    expect(r.code).toBe(0);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    expect(existsSync(join(dir, "refract", "dark", "theme.css"))).toBe(true);
  });
});

describe("step 160: --only reads the whole instance list; a write that fails is one instance's message", () => {
  const AD = (name: string, body: string) => `import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";\nexport default defineAdapter({ name: ${JSON.stringify(name)}, capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (m, c, ctx) => { ${body} } });\n`;
  it("H2: --only dark keeps dark a later instance (its subfolder, ctx.first false); --only dark with ./b.js sees their clash", async () => {
    const config = JSON.stringify({ adapters: [{ use: "css" }, { use: "css", name: "dark" }] });
    const dir = project({ "refract.config.json": config, "theme.json": THEME, "package.json": '{"name":"app"}' });
    expect((await run(dir, "build", "--only", "dark")).code).toBe(0);
    expect(existsSync(join(dir, "refract", "dark", "theme.css"))).toBe(true);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(false);
    const b = project({
      "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }, { use: "css", name: "dark" }, { use: "./b.mjs" }] }),
      "b.mjs": AD("b", 'return [{ path: "dark/theme.css", contents: "b" }];'),
      "theme.json": THEME,
      "package.json": '{"name":"app","type":"module"}',
    });
    const r = await run(b, "build", "--only", "dark", "--only", "b.mjs", "--json");
    expect(r.code).toBe(1);
    const m = envelope(r.out).messages.find((x: { code: string }) => x.code === "config.shared-output");
    expect([m.path, m.problem]).toEqual(["adapters[2]", "the instance b.mjs and the instance dark both write dark/theme.css"]);
    expect(m.fix).toBe("set out on one of them, or change the adapter's file names");
    expect(existsSync(join(b, "refract", "dark", "theme.css"))).toBe(true);
  });
  it("M1: a file under another instance's file is a message, the other instance is still written, exit 1", async () => {
    const dir = project({
      "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }, { use: "./b.mjs" }] }),
      "b.mjs": AD("b", 'return [{ path: "theme.css/x", contents: "b" }];'),
      "theme.json": THEME,
      "package.json": '{"name":"app","type":"module"}',
    });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    expect(envelope(r.out).messages.find((x: { code: string }) => x.code === "config.shared-output").path).toBe("adapters[1]");
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toContain("--");
  });
});

describe("6. review fixes (Q768-Q773)", () => {
  const fake = (name: string, bin: string, body: string, declared = ["hello"]) => ({
    [`node_modules/${name}/package.json`]: JSON.stringify({ name, version: "1.0.0", refract: { commands: declared, bin } }),
    ...(body === "" ? {} : { [`node_modules/${name}/${bin.replace(/^\.\//, "")}`]: body }),
  });
  const deps = (...names: string[]) => JSON.stringify({ name: "app", devDependencies: Object.fromEntries(names.map((n) => [n, "1.0.0"])) });

  it("Q769: a config that loads and fails its shape check is exit 1; one that can't be read is exit 2", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ bogus: 1 }), "theme.json": THEME });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    expect(codes(r.out).some((c) => c.startsWith("shape.") || c.startsWith("config."))).toBe(true);
    expect((await run(project({ "refract.config.json": "{ nope", "theme.json": THEME }), "build", "--json")).code).toBe(2);
  });

  it("Q769: a theme file the config names that is missing is exit 1", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ themes: ["./nope.json"] }) });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    expect(codes(r.out)).toContain("config.load-failed");
  });

  it("Q770: theme.ts and theme.json together are an error naming both; theme.js is found; none is cli.usage", async () => {
    const both = await run(project({ "theme.json": THEME, "theme.ts": "export default {}" }), "build");
    expect(both.code).toBe(2);
    expect(both.err).toContain("theme.ts and theme.json");
    const js = project({ "theme.js": `export default ${THEME};\n`, "package.json": '{"name":"app","type":"module"}' });
    expect((await run(js, "build")).code).toBe(0);
    const none = await run(project({ "package.json": "{}" }), "build");
    expect(none.code).toBe(2);
    expect(none.err).toContain("no theme found");
  });

  it("Q771: an adapter that throws while loading is one adapter.failed (not also not-installed), the others are written; a path adapter loads", async () => {
    const boom = "throw new Error('boom at load');\n";
    const config = JSON.stringify({ adapters: [{ use: "css" }, { use: "./boom.mjs", name: "boom" }] });
    const dir = project({ "refract.config.json": config, "theme.json": THEME, "boom.mjs": boom, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    const c = codes(r.out);
    expect(c.filter((x) => x === "adapter.failed")).toHaveLength(1);
    expect(c).not.toContain("adapter.not-installed");
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
  });

  it("S55 item 9: a package with the wrong export name, and a path that is no file, say what is wrong (not \"not installed\")", async () => {
    const config = JSON.stringify({ adapters: [{ use: "css" }, { use: "acme-plain" }, { use: "./adapters/nope.ts", name: "nope" }] });
    const dir = project({
      "refract.config.json": config,
      "theme.json": THEME,
      "package.json": '{"name":"app","devDependencies":{"acme-plain":"1.0.0"}}',
      "node_modules/acme-plain/package.json": '{"name":"acme-plain","version":"1.0.0","main":"index.js"}',
      "node_modules/acme-plain/index.js": "exports.plain = 1;\n",
    });
    const r = await run(dir, "build", "--json");
    const ms = envelope(r.out).messages as { code: string; problem: string }[];
    expect(ms.map((m) => m.code)).not.toContain("adapter.not-installed");
    expect(ms.find((m) => m.problem.includes('"acme-plain" loaded'))!.problem).toContain('"acme-plain" or "acmePlain"');
    expect(ms.find((m) => m.code === "adapter.failed" && m.problem.includes("adapters/nope.ts"))!.problem).toContain("does not exist");
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
  });

  it("F11: an adapter whose print throws fails alone with adapter.failed; the other instance is written", async () => {
    const adapter = `import { defineAdapter } from "@refractkit/core/adapter";\nexport default defineAdapter({ name: "thrower", capabilities: { kinds: ["color", "length", "number", "string"], cascade: "layers" }, print() { throw new Error("print failed"); } });\n`;
    const config = JSON.stringify({ adapters: [{ use: "css" }, { use: "./thrower.mjs", name: "thrower" }] });
    const dir = project({ "refract.config.json": config, "theme.json": THEME, "thrower.mjs": adapter, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    expect(codes(r.out)).toContain("adapter.failed");
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
  });

  it("Q772: bare refract, --help and build --help print help with exit 0; the no-config note is in --json only; the missing-adapter fix names an installable package and no init", async () => {
    const dir = project({ "theme.json": THEME });
    for (const argv of [[], ["--help"], ["build", "--help"], ["init", "--help"]]) {
      const r = await run(dir, ...argv);
      expect(r.code, argv.join(" ")).toBe(0);
      expect(r.out).toContain("usage: refract");
    }
    const text = await run(dir, "build");
    expect(text.err).not.toContain("config.no-config");
    expect(codes((await run(dir, "build", "--json")).out)).toContain("config.no-config");
    const missing = project({ "refract.config.json": JSON.stringify({ adapters: ["css", "@acme/not-installed-adapter"] }), "theme.json": THEME, "package.json": '{"name":"app"}' });
    const j = envelope((await run(missing, "build", "--json")).out);
    const m = j["messages"].find((x: { code: string }) => x.code === "adapter.not-installed");
    expect(m.fix).toContain("npm install -D @acme/not-installed-adapter");
    expect(m.fix).not.toContain("init");
    expect(m.file).toBeUndefined();
  });

  it("step 289: each command prints its own help, not the general one", async () => {
    const dir = project({ "theme.json": THEME });
    for (const [cmd, flag] of [["build", "--soft"], ["check", "--fix"], ["dev", "--only"], ["init", "--adapter"]] as const) {
      const r = await run(dir, cmd, "--help");
      expect(r.code, cmd).toBe(0);
      expect(r.out, cmd).toContain(`usage: refract ${cmd}`);
      expect(r.out, cmd).toContain(flag);
      expect(r.out, cmd).not.toContain("commands:");
    }
  });

  it("review of step 289: `refract help <command>` prints that command's help", async () => {
    const dir = project({ "theme.json": THEME });
    expect((await run(dir, "help", "build")).out).toContain("usage: refract build");
    expect((await run(dir, "help", "init")).out).toContain("usage: refract init");
  });

  it("H1: a package.json the build did not write is left alone, with a note when it lacks type module; out: . is refused", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], out: "gen" }), "theme.json": THEME, "package.json": '{"name":"app"}', "gen/package.json": '{"name":"mine","main":"x.js"}' });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, "gen", "package.json"), "utf8"))).toEqual({ name: "mine", main: "x.js" });
    expect(envelope(r.out)["messages"].some((m: { code: string; fix: string }) => m.code === "build.package-json-kept" && m.fix.includes('"type": "module"'))).toBe(true);
    expect(envelope(r.out)["messages"].some((m: { code: string; fix: string }) => m.code === "build.package-json-kept" && m.fix.includes('"sideEffects": ["**/*.css", "**/*.scss"]'))).toBe(true);
    // the build's own package.json is rewritten without a note, and one that already says type module needs none
    const own = project({ "refract.config.json": JSON.stringify({ adapters: ["css"] }), "theme.json": THEME, "package.json": '{"name":"app"}' });
    expect((await run(own, "build")).code).toBe(0);
    expect(JSON.parse(readFileSync(join(own, "refract", "package.json"), "utf8"))).toEqual({ type: "module", sideEffects: ["**/*.css", "**/*.scss"] });
    const second = envelope((await run(own, "build", "--json")).out);
    expect(second["messages"].some((m: { code: string }) => m.code === "build.package-json-kept")).toBe(false);
    const root = project({ "refract.config.json": JSON.stringify({ adapters: ["css"], out: "." }), "theme.json": THEME, "package.json": '{"name":"app","dependencies":{"a":"1"}}' });
    const x = await run(root, "build", "--json");
    expect(x.code).toBeGreaterThan(0);
    expect(envelope(x.out)["messages"].some((m: { code: string }) => m.code === "config.out-project-root")).toBe(true);
    expect(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).dependencies).toEqual({ a: "1" });
  });

  it("Q772: the summary names every theme's folder", async () => {
    const config = JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: ["css"] });
    const dir = project({ "refract.config.json": config, "a.json": THEME, "b.json": THEME, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/wrote 22 files to \.\/refract, \.\/refract-b/);
    expect(existsSync(join(dir, "refract-b", "theme.css"))).toBe(true);
  });

  const SIZED = JSON.stringify({ format: 2, modes: { size: ["md", "sm"] }, layout: { spacing: { base: 4, modes: { size: { sm: 2 } } } } });
  it("Brotli is counted only when asked for: no build, check or JSON pays for it, and --brotli gives the quality 11 figure", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": '{"name":"app"}' });
    const count = vi.spyOn(zlib, "brotliCompressSync");
    syncBuiltinESMExports();
    try {
      for (const args of [["build"], ["build", "--json"], ["build", "--check"], ["check"]]) expect((await run(dir, ...args)).out, args.join(" ")).not.toMatch(/brotli/i);
      expect(count).not.toHaveBeenCalled();
      const css = readFileSync(join(dir, "refract", "theme.css"));
      const size = zlib.brotliCompressSync(css, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
      count.mockClear();
      expect((await run(dir, "build", "--brotli")).out).toMatch(/^css: \d+\.\d kB, \d+\.\d kB gzip, \d+\.\d kB brotli, \d+ rules?$/m);
      expect(count).toHaveBeenCalledTimes(1);
      expect(envelope((await run(dir, "build", "--brotli", "--json")).out).result.summary.themes[0].css[0].brotli).toBe(size);
      expect((await run(dir, "check", "--brotli")).out).toMatch(/kB brotli/);
      expect(readFileSync(join(dir, "refract", "theme.css"))).toEqual(css);
    } finally {
      count.mockRestore();
      syncBuiltinESMExports();
    }
    for (const args of [["build", "--brotli", "--watch"], ["dev", "--brotli", "--", "true"]]) {
      const r = await run(dir, ...args);
      expect([r.code, r.err], args.join(" ")).toEqual([2, expect.stringContaining("it would slow every rebuild")]);
    }
    expect((await run(dir, "export", "dtcg", "--brotli")).err).toContain("export takes no --brotli");
  });
  it("Q791: the --json result.summary is always { themes: [{ theme, modes, live, brands, scopes }] }: one theme, two themes, --only", async () => {
    const one = project({ "refract.config.json": CONFIG, "theme.json": SIZED, "package.json": '{"name":"app"}' });
    const r1 = envelope((await run(one, "build", "--json")).out).result.summary;
    expect(r1).toEqual({ themes: [{ theme: expect.any(String), modes: { size: { padded: true, why: "non-colour", nonColourTokens: ["layout.spacing"], padLines: 1 } }, live: [], brands: [], scopes: [], css: [{ instance: "css", rules: expect.any(Number), raw: expect.any(Number), gzip: expect.any(Number) }], floor: { chrome: 111, safari: 15.4, firefox: 113, by: { chrome: "base", safari: "base", firefox: "base" }, features: [] }, derivations: { file: expect.stringMatching(/derivations\.js$/), raw: expect.any(Number), gzip: expect.any(Number) } }] });
    const config = JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: ["css"] });
    const two = project({ "refract.config.json": config, "a.json": SIZED, "b.json": THEME, "package.json": '{"name":"app"}' });
    const r2 = envelope((await run(two, "build", "--json")).out).result.summary;
    expect(r2.themes.map((x: { theme: string }) => x.theme)).toEqual(["a", "b"]);
    expect(r2.themes[0].modes.size.padded).toBe(true);
    expect(r2.themes[1].modes).toEqual({});
    const only = envelope((await run(two, "build", "--only", "b", "--json")).out).result.summary;
    expect(only.themes.map((x: { theme: string }) => x.theme)).toEqual(["b"]);
    const bad = project({ "refract.config.json": CONFIG, "theme.json": JSON.stringify({ format: 2, colors: { ink: 12 } }), "package.json": '{"name":"app"}' });
    expect(envelope((await run(bad, "build", "--json")).out).result?.summary ?? { themes: [] }).toEqual({ themes: [] });
  });
  it("M1.T4.S6: result.summary.themes[].live lists a theme's live trees beside modes", async () => {
    const live = JSON.stringify({ format: 2, colors: { brand: { base: "#0a5", live: true }, soft: { ref: "colors.brand", modifiers: [{ alpha: 0.5 }] } } });
    const dir = project({ "refract.config.json": CONFIG, "theme.json": live, "package.json": '{"name":"app"}' });
    expect(envelope((await run(dir, "build", "--json")).out).result.summary.themes[0].live).toEqual([{ seed: "colors.brand", tokens: 2 }]);
  });
  it("M1.T4.S7: result.summary.themes[].brands lists each brand-mode brand's changed tokens, and the text form says it once with the rebuild note", async () => {
    const brands = JSON.stringify({ format: 2, colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, other: "#222222" }, brands: { sun: { colors: { ink: "#ffaa00" } }, sea: { colors: { other: "#0044aa" } } } });
    const dir = project({ "refract.config.json": CONFIG, "theme.json": brands, "package.json": '{"name":"app"}' });
    const theme = envelope((await run(dir, "build", "--json")).out).result.summary.themes[0];
    expect(theme.brands).toEqual([{ name: "sun", route: "mode", tokens: ["colors.ink", "colors.soft"] }, { name: "sea", route: "mode", tokens: ["colors.other"] }]);
    expect(theme.brandRebuildsMain).toBe(true);
    expect(theme.brandNote).toBeUndefined();
    const text = (await run(dir, "build")).out;
    expect(text).toContain("brand sun: changes 2 tokens");
    expect(text.split("rebuilds the main sheet").length - 1).toBe(1);
  });
  it("Q800: the text form prints one live line when live trees exist, naming each seed and its size, and none otherwise", async () => {
    const theme = JSON.stringify({ format: 2, colors: { brand: { base: "#0a5", live: true }, soft: { ref: "colors.brand", modifiers: [{ alpha: 0.5 }] }, one: { base: "#a50", live: true } } });
    const out = (await run(project({ "refract.config.json": CONFIG, "theme.json": theme, "package.json": '{"name":"app"}' }), "build")).out;
    expect(out).toContain("live: colors.brand (2 tokens), colors.one (1 token): printed over the seed's variable, re-resolved by the browser");
    expect(out.indexOf("live: ")).toBeLessThan(out.indexOf("wrote 11 files"));
    expect((await run(project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": '{"name":"app"}' }), "build")).out).not.toContain("live:");
  });
  it("Q820: the text form and the summary name the derivations module with its raw and gzip bytes, and none when no module is printed", async () => {
    const theme = JSON.stringify({ format: 2, colors: { ink: "#336699", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } });
    const r = await run(project({ "refract.config.json": CONFIG, "theme.json": theme, "package.json": '{"name":"app"}' }), "build");
    expect(r.out).toMatch(/derivations: [^\n]*derivations\.js, \d+ bytes \(\d+ gzip\)/);
    expect((await run(project({ "refract.config.json": CONFIG, "theme.json": JSON.stringify({ format: 2, colors: { ink: "#336699" } }), "package.json": '{"name":"app"}' }), "build")).out).not.toContain("derivations:");
  });
  it("Q823: the --json summary and the text form carry the size build() measured: the written file's raw bytes and gzip -9", async () => {
    const theme = JSON.stringify({ format: 2, colors: { ink: "#336699", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } });
    const dir = project({ "refract.config.json": CONFIG, "theme.json": theme, "package.json": '{"name":"app"}' });
    const d = envelope((await run(dir, "build", "--json")).out).result.summary.themes[0].derivations;
    const text = readFileSync(join(dir, "refract", "derivations.js"));
    expect(d).toEqual({ file: expect.stringMatching(/derivations\.js$/), raw: text.length, gzip: gzipSync(text, { level: 9 }).length });
    expect((await run(dir, "build")).out).toContain(`derivations: derivations.js, ${d.raw} bytes (${d.gzip} gzip)`);
    // build() given the same gzip -9 the CLI passes gives the same summary: the CLI adds nothing of its own (and without gzipSize there would be no gzip, so the test above fails if the CLI stops passing it)
    const { build } = (await import(pathToFileURL(join(PKG, "dist", "build.esm.js")).href)) as typeof import("../../src/build");
    const { css } = (await import(pathToFileURL(join(CSS_PKG, "dist", "index.esm.js")).href)) as { css: unknown };
    const direct = await build(JSON.parse(theme), { prefix: "app", adapters: ["css"] } as never, { gzipSize: (b: Uint8Array) => gzipSync(b, { level: 9 }).length, adapters: { css } } as never);
    expect({ raw: direct.summary!.derivations!.raw, gzip: direct.summary!.derivations!.gzip }).toEqual({ raw: d.raw, gzip: d.gzip });
  });
  it("Q793: the text form prints one line per padded mode before the wrote line, and none when nothing is padded", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": SIZED, "package.json": '{"name":"app"}' });
    const out = (await run(dir, "build")).out;
    expect(out).toContain("size: padded (non-colour tokens: layout.spacing) \u2014 speeds up WebKit mode flips");
    expect(out.indexOf("size: padded")).toBeLessThan(out.indexOf("wrote 11 files"));
    const plain = project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": '{"name":"app"}' });
    expect((await run(plain, "build")).out).not.toContain("padded");
  });

  it("Q773: the text of a message is core's formatMessage (public from the build entry)", async () => {
    const entry = await import("../../src/build");
    const dir = project({ "refract.config.json": CONFIG, "theme.json": JSON.stringify({ format: 2, colors: { ink: 12 } }), "package.json": '{"name":"app"}' });
    const j = envelope((await run(dir, "build", "--json")).out);
    const text = (await run(dir, "build")).err;
    for (const m of j["messages"]) expect(text).toContain(entry.formatMessage(m));
  });

  it("F2: --only filters the instances built and written", async () => {
    const config = JSON.stringify({ adapters: [{ use: "css" }, { use: "css", name: "dark" }] });
    const dir = project({ "refract.config.json": config, "theme.json": THEME, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build", "--only", "dark", "--json");
    expect(r.code).toBe(0);
    expect(envelope(r.out).result.files.map((f: { path: string }) => f.path)).toEqual(["refract/dark/theme.css", "refract/dark/css-data.json", "refract/_runtime.js", "refract/_runtime.d.ts", "refract/index.js", "refract/index.d.ts", "refract/manifest.json", "refract/diagnostics.json", "refract/package.json"]); // core's modules sit at the folder root (step 174); dark is a later instance of css whatever --only says: no derivations module (ctx.first is false)
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(false);
    const bad = await run(dir, "build", "--only", "nope", "--json");
    expect(bad.code).toBe(1);
    expect(codes(bad.out)).toContain("config.unknown-only");
  });

  it("F4: two themes with the same fault give two errors, not one", async () => {
    const config = JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: ["css"] });
    const bad = JSON.stringify({ format: 2, colors: { ink: 12 } });
    const dir = project({ "refract.config.json": config, "a.json": bad, "b.json": bad, "package.json": '{"name":"app"}' });
    const r = await run(dir, "build", "--json");
    const errors = envelope(r.out).messages.filter((m: { level: string; path: string }) => m.level === "error" && m.path.startsWith("colors.ink"));
    expect(errors.map((m: { file: string }) => m.file).sort()).toEqual(["a.json", "b.json"]);
  });

  it("F9: a declared bin that does not exist, or that leaves its package, is cli.usage naming the package", async () => {
    const dir = project({ "package.json": deps("refract-gone", "refract-out"), ...fake("refract-gone", "./nope.js", "", ["gone"]), ...fake("refract-out", "../../evil.js", "", ["evil"]) }, { css: false });
    const a = await run(dir, "gone", "--json");
    expect(a.code).toBe(2);
    expect(envelope(a.out).messages[0]).toMatchObject({ code: "cli.usage" });
    expect(envelope(a.out).messages[0].problem).toContain("refract-gone");
    expect(envelope(a.out).messages[0].problem).toContain("nope.js");
    const b = await run(dir, "evil", "--json");
    expect(b.code).toBe(2);
    expect(envelope(b.out).messages[0].problem).toContain("refract-out");
  });

  it("Q768: a package claiming a core command gets a warning, and is not dispatched to", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": deps("refract-core-claim"), ...fake("refract-core-claim", "./b.js", "console.log('x')", ["build"]) });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    const w = envelope(r.out).messages.find((m: { code: string }) => m.code === "cli.usage");
    expect(w).toMatchObject({ level: "warning" });
    expect(w.problem).toContain("refract-core-claim");
  });

  it("F13: the lookup stops at the project folder, or at its workspace root", async () => {
    const outer = project({ "node_modules/refract-hello/package.json": JSON.stringify({ name: "refract-hello", refract: { commands: ["hello"], bin: "./bin.js" } }), "node_modules/refract-hello/bin.js": "console.log('hi')\n", "app/package.json": deps("refract-hello") }, { css: false });
    expect((await run(join(outer, "app"), "hello")).code).toBe(2);
    writeFileSync(join(outer, "pnpm-workspace.yaml"), "packages:\n  - app\n");
    const r = await run(join(outer, "app"), "hello");
    expect(r.code).toBe(0);
    expect(r.out).toContain("hi");
  });

  it("F11: a dispatched command with inherit: true exits with the child's code", async () => {
    const dir = project({ "package.json": deps("refract-bye"), ...fake("refract-bye", "./cli.js", "process.exit(7)\n", ["bye"]) }, { css: false });
    const code = await main(["bye"], { cwd: dir, stdout: { write: () => undefined }, stderr: { write: () => undefined }, inherit: true });
    expect(code).toBe(7);
  });
});

describe("5. the built bin (a real node process)", () => {
  const bin = join(PKG, "dist", "cli", "bin.cjs");
  /** The test needs a fresh build: it fails, never skips, when dist is missing or older than src/cli (run `pnpm -r build` first). */
  const newest = (d: string): number => Math.max(...readdirSync(d).map((f) => statSync(join(d, f)).mtimeMs));
  it("dist/cli/bin.cjs exists and is newer than src/cli", () => {
    expect(existsSync(bin), "run pnpm -r build first").toBe(true);
    expect(statSync(bin).mtimeMs, "dist/cli/bin.cjs is older than src/cli: rebuild").toBeGreaterThanOrEqual(newest(join(PKG, "src", "cli")));
  });

  it("builds a theme.ts and a refract.config.ts (each importing a .ts file) in a \"type\": \"commonjs\" package, what npm 11's npm init -y writes, and in a typeless one, with no warning", () => {
    for (const pkg of ['{"name":"app","type":"commonjs"}', '{"name":"app"}']) {
      const dir = project({ "refract.config.ts": `import { css } from "./adapters.ts";\nexport default { adapters: [{ use: css }] };\n`, "adapters.ts": 'export const css: string = "css";\n', "brand.ts": 'export const ink: string = "#111111";\n', "theme.ts": `import { ink } from "./brand.ts";\nconst t = ${THEME};\nt.colors.ink = ink;\nexport default t;\n`, "package.json": pkg });
      const r = spawnSync(process.execPath, [bin, "build", "--json"], { cwd: dir, encoding: "utf8" });
      expect(r.stderr, pkg).toBe("");
      expect(r.status, r.stdout).toBe(0);
      expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    }
  });

  it("builds a theme.ts written with type syntax (Node's type stripping), exit codes, --version", () => {
    const theme = `import type { Record as R } from "no-such-module";\nconst t = ${THEME} satisfies Record<string, unknown>;\nexport default t as Record<string, unknown>;\n`;
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": theme, "package.json": '{"name":"app","type":"module"}' });
    const ok = spawnSync(process.execPath, [bin, "build", "--json"], { cwd: dir, encoding: "utf8" });
    expect(ok.stderr).toBe("");
    expect(ok.status).toBe(0);
    expect(envelope(ok.stdout).ok).toBe(true);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    expect(readFileSync(bin, "utf8").startsWith("#!/usr/bin/env node\n")).toBe(true);
    const nope = spawnSync(process.execPath, [bin, "nope", "--json"], { cwd: dir, encoding: "utf8" });
    expect(nope.status).toBe(2);
    expect(spawnSync(process.execPath, [bin, "--version"], { encoding: "utf8" }).stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("F5: SIGTERM to the bin reaches a running child command, and the bin exits with the child's code", async () => {
    // the handler goes in before `ready` is printed: the test sends SIGTERM the moment it reads `ready`, and a child that printed first can still be without its
    // handler (the signal then kills it with its own default, 143, which is not a bin that failed to forward)
    const fakeBin = "process.on('SIGTERM',()=>process.exit(5));setTimeout(()=>process.exit(9),15000);console.log('ready');\n";
    const dir = project({
      "package.json": JSON.stringify({ name: "app", devDependencies: { "refract-wait": "1.0.0" } }),
      "node_modules/refract-wait/package.json": JSON.stringify({ name: "refract-wait", refract: { commands: ["wait"], bin: "./bin.js" } }),
      "node_modules/refract-wait/bin.js": fakeBin,
    }, { css: false });
    const p = spawn(process.execPath, [bin, "wait"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    try {
      await new Promise<void>((ok, fail) => {
        p.stdout.on("data", (d: Buffer) => d.toString().includes("ready") && ok());
        p.on("error", fail);
        p.on("close", () => fail(new Error("the bin ended before the child was ready")));
      });
      const closed = new Promise<number | null>((done) => p.on("close", (c) => done(c)));
      p.kill("SIGTERM");
      expect(await closed).toBe(5);
    } finally {
      p.kill("SIGKILL");
    }
  });
});

  describe("M1.T4.S8: islands and mode-route entries through the CLI (step 128c)", () => {
    const mod = (o: unknown, head = ""): string => `${head}export default ${JSON.stringify(o)};\n`;
    const MAIN = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, other: "#223344", alias: { ref: "colors.ink" } } };
    const B = { format: 2, extends: "MAIN", colors: { ink: { base: "#aa0000", modes: { theme: { dark: "#ff9999" } } } } };
    const C = { format: 2, extends: "BREF", colors: { other: "#334455" } };
    // the children extend the parent as an imported object, as the golden's brand-blue.ts does
    const swap = (o: object, ref: string): string => JSON.stringify(o).replace(/"extends":"[A-Z]+"/, `"extends":__REF__`).replace("__REF__", ref);
    const files = (config: object, extra: Record<string, string> = {}) => ({
      "refract.config.json": JSON.stringify(config),
      "main.mjs": mod(MAIN),
      "b.mjs": `import main from "./main.mjs";\nexport default ${swap(B, "main")};\n`,
      "c.mjs": `import b from "./b.mjs";\nexport default ${swap(C, "b")};\n`,
      "package.json": '{"name":"app"}',
      ...extra,
    });
    const islands = { adapters: ["css"], themes: [{ name: "main", theme: "./main.mjs" }, { name: "b", theme: "./b.mjs", route: "island" }, { name: "c", theme: "./c.mjs", route: "island" }] };

    it("writes an island's file beside theme.css, every statement grown to the deepest depth, and reports the deepest depth", async () => {
      const dir = project(files(islands));
      const r = await run(dir, "build");
      expect(r.out).toContain("islands: deepest depth 2; a deeper island changes every file's layer statement"); // one line per build (Q812)
      expect(r.err).not.toContain("scope-depth");
      expect(r.err).not.toMatch(/error|warning\[/);
      expect(r.code).toBe(0);
      const statement = (f: string): string => { const t = readFileSync(join(dir, "refract", f), "utf8"); return t.slice(0, t.indexOf(";")); };
      for (const f of ["theme.css", "scopes/b.css", "scopes/c.css"]) expect(statement(f), f).toContain("refract.scopes.d2");
      expect(readFileSync(join(dir, "refract", "scopes", "c.css"), "utf8")).toContain("@layer refract.scopes.d2 {");
      expect(r.out).toMatch(/island b: depth 1/);
      expect(r.out).toMatch(/island c: depth 2/);
      const j = envelope((await run(dir, "build", "--json")).out);
      expect(j.result.summary.themes[0].scopes.map((x: { name: string; depth: number }) => [x.name, x.depth])).toEqual([["b", 1], ["c", 2]]);
      expect(j.messages.filter((m: { code: string }) => m.code === "build.scope-depth")).toEqual([]);
    });

    it("Q457 (Q809): an island beside brand-mode brands re-declares what the brand changes; the summary keeps `resets` as data, the text has no line about the scope element", async () => {
      const withBrand = { ...MAIN, brands: { sun: { colors: { ink: "#ffaa00" } } } };
      const dir = project(files(islands, { "main.mjs": mod(withBrand) }));
      const j = envelope((await run(dir, "build", "--json")).out);
      expect(j.result.summary.themes[0].scopes[0]).toMatchObject({ name: "b", resets: { mode: "brand", value: "default" } });
      const r = await run(dir, "build");
      expect(r.out).toMatch(/island b: depth 1, re-declares \d+ tokens?$/m);
      expect(r.out).not.toContain("scope element");
      expect(readFileSync(join(dir, "refract", "scopes", "b.css"), "utf8")).toContain("--app-color-alias:");
    });

    it("a themes entry with route: mode becomes a value of the brand mode, with its selector printed beside the attribute block", async () => {
      const config = { adapters: ["css"], themes: [{ name: "main", theme: "./main.mjs" }, { name: "acme", theme: "./b.mjs", route: "mode", selector: ".acme" }] };
      const dir = project(files(config));
      const r = await run(dir, "build");
      expect(r.err).not.toMatch(/error|build\.not-yet/);
      expect(r.err).toContain("note[css.brand-selector] brands.acme.selector");
      expect(r.code).toBe(0);
      const css = readFileSync(join(dir, "refract", "theme.css"), "utf8");
      expect(css).toContain('[data-app-brand="acme"]');
      expect(css).toMatch(/\.acme \{/);
      expect(existsSync(join(dir, "refract", "scopes"))).toBe(false);
    });

    it("a bad selector on a route: mode entry is config.selector at themes[i].selector; an island entry takes none", async () => {
      const bad = project(files({ adapters: ["css"], themes: [{ name: "main", theme: "./main.mjs" }, { name: "acme", theme: "./b.mjs", route: "mode", selector: "html.acme" }] }));
      const m = envelope((await run(bad, "build", "--json")).out).messages.filter((x: { code: string }) => x.code === "config.selector");
      expect(m.map((x: { path: string }) => x.path)).toEqual(["themes[1].selector"]);
      const isle = project(files({ adapters: ["css"], themes: [{ name: "main", theme: "./main.mjs" }, { name: "b", theme: "./b.mjs", route: "island", selector: ".b" }] }));
      expect(codes((await run(isle, "build", "--json")).out)).toContain("config.selector");
    });
  });

describe("step 168 (Q961): manifest.json is always written, `--only` included", () => {
  const TWO = JSON.stringify({ adapters: [{ use: "css" }, { use: "css", name: "min", minify: true }] });
  const manifest = (dir: string): Record<string, any> => JSON.parse(readFileSync(join(dir, "refract", "manifest.json"), "utf8")); // eslint-disable-line @typescript-eslint/no-explicit-any
  it("--only min on a fresh project writes the full manifest: the instance left out is listed from core's reading, with no contract", async () => {
    const dir = project({ "refract.config.json": TWO, "theme.json": THEME, "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build", "--only", "min")).code).toBe(0);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(false); // the instance left out printed nothing
    const m = manifest(dir);
    expect(Object.keys(m["outputs"])).toEqual(["css", "min"]);
    expect(m["outputs"]["css"]).toEqual({ adapter: "css", subpath: "./theme.css", subpaths: ["./theme.css"], options: { files: "single", values: "live", forcedColors: false } });
    expect(m["outputs"]["min"]).toEqual({ adapter: "css", subpath: "./min/theme.css", subpaths: ["./min/theme.css"], options: { files: "single", values: "live", forcedColors: false, minify: true } });
    expect(Object.keys(m["tokens"])).toContain("colors.ink");
  });
  it("a token added, then --only min: the manifest has the new token", async () => {
    const dir = project({ "refract.config.json": TWO, "theme.json": THEME, "package.json": '{"name":"@acme/app"}' });
    expect((await run(dir, "build")).code).toBe(0);
    expect(Object.keys(manifest(dir)["tokens"])).not.toContain("colors.paper");
    writeFileSync(join(dir, "theme.json"), JSON.stringify({ format: 2, colors: { ink: "#111111", paper: "#fafafa" }, layout: { spacing: { base: 4, scale: { md: 4 } } } }));
    expect((await run(dir, "build", "--only", "min")).code).toBe(0);
    expect(manifest(dir)["tokens"]["colors.paper"]).toEqual({ variable: "--acme-color-paper", kind: "color" });
  });
  it("a manifest that cannot be written is cli.write-failed at manifest.json", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": '{"name":"@acme/app"}' });
    mkdirSync(join(dir, "refract", "manifest.json"), { recursive: true });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(1);
    expect(envelope(r.out).messages.find((m: { code: string }) => m.code === "cli.write-failed")).toMatchObject({ path: "manifest.json" });
  });
});

describe("--soft (step 197, Q1098)", () => {
  it("a folder with only package.json: exit 0, the missing theme is a warning", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' });
    const r = await run(dir, "build", "--soft");
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.err).toMatch(/warning/);
    expect(r.err).not.toMatch(/error/);
    expect(existsSync(join(dir, "refract"))).toBe(false);
    const j = await run(dir, "build", "--soft", "--json");
    expect(JSON.parse(j.out)).toMatchObject({ ok: true, counts: { error: 0 } });
  });
  it("a theme error: exit 0, nothing written, the error printed as a warning", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "theme.json": JSON.stringify({ format: 2, components: { x: { element: "div", css: { color: { ref: "colors.nothing" } } } } }) });
    const strict = await run(dir, "build");
    expect(strict.code).toBe(1);
    const r = await run(dir, "build", "--soft");
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.err).toMatch(/warning/);
    expect(r.err).toContain("colors.nothing");
    expect(r.err).not.toMatch(/error\b.*colors/);
    expect(existsSync(join(dir, "refract"))).toBe(false);
  });
  it("a good theme builds as usual; --soft with --watch, --check, or on check/dev is a usage error", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "theme.json": THEME });
    expect((await run(dir, "build", "--soft")).code).toBe(0);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    for (const argv of [["build", "--soft", "--watch"], ["build", "--soft", "--check"], ["check", "--soft"], ["dev", "--soft", "--", "node"]]) expect((await run(dir, ...argv)).code, argv.join(" ")).toBe(2);
  });
  // M1.T8.S16 (step 200): the build summary's floor (ADR 0010 decision 1, Q1010)
  it("S16: --json carries floor, the text summary prints the one line, a JSON-only build has neither", async () => {
    const ranged = JSON.stringify({ format: 2, breakpoints: { md: 768 }, colors: { ink: "#111111" }, components: { box: { css: { color: "red" }, at: { md: { css: { color: "blue" } } } } } });
    const dir = project({ "refract.config.json": CONFIG, "theme.json": ranged, "package.json": '{"name":"app"}' });
    expect(envelope((await run(dir, "build", "--json")).out).result.summary.themes[0].floor).toEqual({ chrome: 111, safari: 16.4, firefox: 113, by: { chrome: "base", safari: "range media", firefox: "base" }, features: [{ name: "range media", chrome: 104, safari: 16.4, firefox: 63 }] });
    expect((await run(dir, "build")).out).toMatch(/^floor \(Refract's output\): Chrome 111, Safari 16\.4 \(range media\), Firefox 113$/m);
    const base = project({ "refract.config.json": CONFIG, "theme.json": THEME, "package.json": '{"name":"app"}' });
    expect((await run(base, "build")).out).toMatch(/^floor \(Refract's output\): Chrome 111, Safari 15\.4, Firefox 113$/m);
    const json = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "json" }] }), "theme.json": ranged, "package.json": '{"name":"app"}' });
    const only = await run(json, "build", "--json");
    expect(envelope(only.out).result.summary.themes[0]).not.toHaveProperty("floor");
    expect((await run(json, "build")).out).not.toContain("floor");
  });
});
