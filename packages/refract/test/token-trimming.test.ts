// Step 184a (M1.T6.S29): token trimming by default in an app build (ADR 0007 decision 8, Q1008, Q1017). The resolve defaults, the read set on a small theme, and the CLI's scan.
// What the CSS adapter does with `Context.tokens` is 184b's (packages/refract-css/test/token-trimming.test.ts).
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "../src/build";
import { defineAdapter } from "../src/adapter";
import type { RefractConfig } from "../src/config";
import { resolveConfig } from "../src/config";
import { alpha, ref } from "../src/index";
import { main } from "../src/cli/index";
import { scanContent } from "../src/cli/scan";
import { namespaceTable } from "../src/core/subsystem";
import { variableName } from "../src/core/names/index";
import { SUBSYSTEMS } from "../src/subsystems/index";

const acme = { packageJson: { name: "x-web" } };
const instance = (c: RefractConfig, name = "css") => resolveConfig(c, acme).config!.adapters.find((a) => a.name === name)!;

describe("1. resolve: the default of `tokens` per instance", () => {
  it("no package or link, a content scan: used", () => {
    expect(instance({ content: ["./src/**/*.tsx"] }).tokens).toBe("used");
  });
  it("package: all; link: all", () => {
    expect(instance({ content: ["./src/**/*"], package: "@acme/theme" }).tokens).toBe("all");
    expect(instance({ content: ["./src/**/*"], link: true }).tokens).toBe("all");
  });
  it("an entry's own package makes the instances that build it all", () => {
    const c = resolveConfig({ content: ["./a"], themes: [{ theme: "./a.ts" }, { name: "b", theme: "./b.ts", package: "@acme/b" }], adapters: [{ use: "css", name: "css", theme: "b" }, { use: "css", name: "app", theme: "a" }] }, acme).config!;
    expect(c.adapters.map((a) => [a.name, a.tokens])).toEqual([["css", "all"], ["app", "used"]]);
  });
  it("no content written: the whole project is scanned, so used (build is told noScan when the CLI read no file, Q1083); content: [] is no scan: all", () => {
    expect(instance({}).tokens).toBe("used");
    expect(instance({ content: [] }).tokens).toBe("all");
    const noScan = resolveConfig({}, { ...acme, noScan: true }).config!;
    expect(noScan.adapters[0]!.tokens).toBe("all");
    expect(instance({ package: "@acme/t" }).tokens).toBe("all");
  });
  it("an explicit value wins; a written used is a note when there is no scan (content: [], or none read), not otherwise", () => {
    expect(instance({ content: ["./a"], adapters: [{ use: "css", tokens: "all" }] }).tokens).toBe("all");
    expect(instance({ content: ["./a"], package: "@acme/t", adapters: [{ use: "css", tokens: "used" }] }).tokens).toBe("used");
    const r = resolveConfig({ adapters: [{ use: "css", tokens: "used" }] }, acme);
    expect(r.messages).toEqual([]);
    expect(r.config!.adapters[0]!.tokens).toBe("used");
    for (const w of [{ content: [] }, {}]) {
      const n = resolveConfig({ ...w, adapters: [{ use: "css", tokens: "used" }] }, { ...acme, ...("content" in w ? {} : { noScan: true }) });
      expect(n.messages).toMatchObject([{ code: "config.tokens-used-without-scan", level: "note", path: "adapters[0].tokens" }]);
      expect(n.config!.adapters[0]!.tokens).toBe("all");
    }
  });
  it("tokens is not an adapter option: the instance's options do not hold it", () => {
    expect(instance({ content: ["./a"], adapters: [{ use: "css", tokens: "used" }] }).options).not.toHaveProperty("tokens");
  });
  it("tokens: some is an error", () => {
    const r = resolveConfig({ adapters: [{ use: "css", tokens: "some" as "used" }] }, acme);
    expect(r.config).toBeUndefined();
    expect(r.messages.filter((m) => m.level === "error")).toMatchObject([{ path: "adapters[0].tokens" }]);
  });
});

/** A "css" adapter that keeps the token set it is handed, per call. */
const spy = () => {
  const seen: (ReadonlySet<string> | undefined)[] = [];
  const adapter = defineAdapter({
    name: "css",
    capabilities: { kinds: ["color", "length", "number", "string", "shadow", "transition", "gradient", "animation", "strokeStyle", "ratio", "fontFamily", "duration", "easing", "cubicBezier", "time", "angle", "keyframes", "css"] as never, cascade: "layers" },
    print: (model) => {
      seen.push(model.context.tokens);
      return [{ path: "theme.css", contents: "/* */" }];
    },
  });
  return { adapter, seen };
};
const THEME = {
  colors: { ink: "#111111", accent: "#ff0000", link: ref("colors.accent"), spare: "#00aa00", seed: "#336699", tint: alpha(ref("colors.seed"), 0.5), shown: ref("colors.tint"), unused: "#999999", scanned: "#aaaaaa" },
  layout: { spacing: { base: 4, scale: { md: 4 } } },
  components: { box: { css: { color: ref("colors.ink"), background: ref("colors.link"), borderColor: ref("colors.shown") } } },
};
const CONFIG = { content: ["./src/**/*"], adapters: [{ use: "css" }] } as unknown as RefractConfig;
const names = namespaceTable(SUBSYSTEMS);
const varOf = (path: string): string => variableName(path, { prefix: "x", namespaces: names });
const run = async (scan: { files: number; vars: string[] } | undefined, config: RefractConfig = CONFIG) => {
  const { adapter, seen } = spy();
  const r = await build(THEME, config, { adapters: { css: adapter }, packageJson: { name: "x-web" }, ...(scan !== undefined && { scan }) });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { r, seen };
};

describe("2. the read set, on a small theme", () => {
  it("keeps what a rule reads and what that reads; leaves the rest out; summary.trimmed lists them", async () => {
    const { r, seen } = await run({ files: 1, vars: [] });
    const set = seen[seen.length - 1]!;
    expect(set).toBeDefined();
    // a part rule reads colors.ink; the alias link prints var() of accent, so it is kept; shown reads tint (printed resolved), and a resolved value keeps no source: seed is left out with the seeds nothing reads (Q1034)
    for (const p of ["colors.ink", "colors.link", "colors.accent", "colors.shown", "colors.tint"]) expect(set.has(p), p).toBe(true);
    for (const p of ["colors.spare", "colors.unused", "colors.scanned", "colors.seed"]) expect(set.has(p), p).toBe(false);
    const all = r.model!.tokens.map((t) => t.path);
    const left = all.filter((p) => !set.has(p));
    expect(left).toEqual(expect.arrayContaining(["colors.spare", "colors.unused", "colors.scanned", "colors.seed"]));
    expect(r.summary!.trimmed).toEqual([{ instance: "css", kept: all.length - left.length, total: all.length, tokens: left }]);
    // the model the build returns never holds the set
    expect(r.model!.context.tokens).toBeUndefined();
  });
  it("the manifest follows the trim: a token left out says trimmed (its variable is not in the sheet) (S55 item 6)", async () => {
    const { r } = await run({ files: 1, vars: [] });
    const t = JSON.parse(r.files["manifest.json"] as string).tokens as Record<string, { variable: string | null; trimmed?: true }>;
    expect(t["colors.ink"]).toEqual({ variable: varOf("colors.ink"), kind: "color" });
    expect(t["colors.unused"]).toEqual({ variable: varOf("colors.unused"), kind: "color", trimmed: true });
    // a build that trims nothing marks nothing
    const all = await run(undefined);
    expect(Object.values(JSON.parse(all.r.files["manifest.json"] as string).tokens as Record<string, object>).some((x) => "trimmed" in x)).toBe(false);
  });
  it("a scanned name keeps its token", async () => {
    const { r, seen } = await run({ files: 1, vars: [varOf("colors.scanned")] });
    expect(seen[seen.length - 1]!.has("colors.scanned")).toBe(true);
    expect(r.summary!.trimmed![0]!.tokens).not.toContain("colors.scanned");
    expect(r.summary!.trimmed![0]!.tokens).toContain("colors.unused");
  });
  it("a build with no scan, or a scan that read no file, prints every token: no set, no summary", async () => {
    for (const scan of [undefined, { files: 0, vars: [] }]) {
      const { r, seen } = await run(scan);
      expect(seen[seen.length - 1]).toBeUndefined();
      expect(r.summary!.trimmed).toBeUndefined();
    }
  });
  it("tokens: all, or a package, prints every token", async () => {
    for (const c of [{ ...CONFIG, adapters: [{ use: "css", tokens: "all" }] }, { ...CONFIG, package: "@acme/theme" }] as unknown as RefractConfig[]) {
      const { r, seen } = await run({ files: 1, vars: [] }, c);
      expect(seen[seen.length - 1]).toBeUndefined();
      expect(r.summary!.trimmed).toBeUndefined();
    }
  });
});

describe("2b. keep, and the build with no scan (step 184c)", () => {
  it("tokens: { keep } resolves like used, with the written content or the default", () => {
    const c = instance({ content: ["./a"], adapters: [{ use: "css", tokens: { keep: ["colors.**"] } }] });
    expect(c).toMatchObject({ tokens: "used", keep: ["colors.**"] });
    const r = resolveConfig({ adapters: [{ use: "css", tokens: { keep: ["colors.**"] } }] }, acme);
    expect(r.messages).toEqual([]);
    expect(r.config!.adapters[0]!.tokens).toBe("used");
    const none = resolveConfig({ content: [], adapters: [{ use: "css", tokens: { keep: ["colors.**"] } }] }, acme);
    expect(none.messages).toMatchObject([{ code: "config.tokens-used-without-scan", level: "note" }]);
    expect(none.config!.adapters[0]!.tokens).toBe("all");
    expect(resolveConfig({ adapters: [{ use: "css", tokens: { keep: "x" as never } }] }, acme).config).toBeUndefined();
  });
  it("a keep path or glob keeps its tokens and what they read; * is one segment, ** any depth; an entry matching nothing is a warning", async () => {
    const config = { content: ["./src/**/*"], adapters: [{ use: "css", tokens: { keep: ["colors.unused", "layout.**", "nothing.*"] } }] } as unknown as RefractConfig;
    const { r, seen } = await run({ files: 1, vars: [] }, config);
    const set = seen[seen.length - 1]!;
    expect(set.has("colors.unused")).toBe(true);
    expect(set.has("colors.spare")).toBe(false);
    expect(r.messages.filter((m) => m.code === "config.tokens-keep-unmatched")).toMatchObject([{ level: "warning", problem: expect.stringContaining('"nothing.*"') }]);
    const star = await run({ files: 1, vars: [] }, { content: ["./x"], adapters: [{ use: "css", tokens: { keep: ["colors.*"] } }] } as unknown as RefractConfig);
    expect(star.seen[star.seen.length - 1]!.has("colors.spare")).toBe(true);
    const one = await run({ files: 1, vars: [] }, { content: ["./x"], adapters: [{ use: "css", tokens: { keep: ["colors.s*"] } }] } as unknown as RefractConfig);
    expect(one.seen[one.seen.length - 1]!.has("colors.spare")).toBe(true);
    expect(one.seen[one.seen.length - 1]!.has("colors.unused")).toBe(false);
  });
  it("a written used with no scan given to build(): a note that every token prints; the default (not written) says nothing", async () => {
    const { r, seen } = await run(undefined, { content: ["./src/**/*"], adapters: [{ use: "css", tokens: "used" }] } as unknown as RefractConfig);
    expect(seen[seen.length - 1]).toBeUndefined();
    expect(r.messages.filter((m) => m.code === "config.tokens-used-without-scan")).toMatchObject([{ level: "note", path: "adapters[0].tokens" }]);
    const quiet = await run(undefined);
    expect(quiet.seen[quiet.seen.length - 1]).toBeUndefined();
    expect(quiet.r.messages.filter((m) => m.code === "config.tokens-used-without-scan")).toEqual([]);
  });
  it("only an adapter named css is reported as trimmed", async () => {
    const adapter = defineAdapter({ name: "other", capabilities: { kinds: ["color"] as never, cascade: "layers" }, print: () => [{ path: "a.txt", contents: "" }] });
    const r = await build(THEME, CONFIG, { adapters: { css: adapter }, packageJson: { name: "x-web" }, scan: { files: 1, vars: [] } });
    expect(r.summary!.trimmed).toBeUndefined();
  });
});

describe("3. the scan, over a temp folder", () => {
  const made: string[] = [];
  const folder = (files: Record<string, string>): string => {
    const dir = mkdtempSync(join(tmpdir(), "refract-scan-"));
    made.push(dir);
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  };
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });

  it("two files, one with var(--x-space-md) and one with none: files 2, the name found", () => {
    const dir = folder({ "src/a.css": "a { padding: var(--x-space-md, 1px); color: var(--other-ink); margin: var(--x-space-md) }", "src/b.tsx": "export const b = 1;" });
    const s = scanContent(dir, ["./src/**/*.{css,tsx}"], "x");
    expect(s).toMatchObject({ files: 2, vars: ["--x-space-md"], unmatched: [], partial: [] });
    expect(s.where["--x-space-md"]).toBe("src/a.css");
  });
  it("a fallback var is found too; a name outside the prefix is not; a negated glob leaves a file out", () => {
    const dir = folder({ "src/a.css": "a { color: var(--y-a, var(--x-b)) }", "src/skip.css": "a { color: var(--x-c) }" });
    expect(scanContent(dir, ["src/**/*.css", "!src/skip.css"], "x")).toMatchObject({ files: 1, vars: ["--x-b"], unmatched: [] });
  });
  it("a glob that matches no file is named", () => {
    const dir = folder({ "src/a.css": "a { color: var(--x-a) }" });
    expect(scanContent(dir, ["src/**/*.css", "app/**/*.vue"], "x")).toMatchObject({ files: 1, vars: ["--x-a"], unmatched: ["app/**/*.vue"] });
  });
});


describe("3b. the scan, review fixes (step 184c)", () => {
  const made: string[] = [];
  const folder = (files: Record<string, string | Buffer>): string => {
    const dir = mkdtempSync(join(tmpdir(), "refract-scan-"));
    made.push(dir);
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  };
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });
  it("a name is found wherever it is written: getPropertyValue, setProperty, bg-(--x-a), a non-ASCII name", () => {
    const dir = folder({
      "src/a.ts": 'el.style.getPropertyValue("--x-one"); el.style.setProperty(\'--x-two\', 1); const c = "bg-(--x-three) bg-[--x-four]"; VAR(--x-five); x = "var(--x-цвят)";',
    });
    expect(scanContent(dir, ["src"], "x").vars).toEqual(["--x-four", "--x-one", "--x-three", "--x-two", "--x-five", "--x-цвят"].sort());
  });
  it("a name built at run time ends in - and is dropped, with its file; --ax- is not --x-", () => {
    const dir = folder({ "src/a.ts": "const n = `var(--x-size-${n}) --ax-nope --x-ok`;" });
    const s = scanContent(dir, ["src"], "x");
    expect(s.vars).toEqual(["--x-ok"]);
    expect(s.partial).toEqual([{ file: "src/a.ts", text: "--x-size-" }]);
  });
  it("a folder in content is its files; a name with no token is for the CLI to say", () => {
    const dir = folder({ "src/deep/a.css": "a { color: var(--x-a) }" });
    expect(scanContent(dir, ["src"], "x")).toMatchObject({ files: 1, vars: ["--x-a"], unmatched: [] });
  });
  it("node_modules, the out folder and a binary file are not read", () => {
    const dir = folder({
      "node_modules/p/a.css": "a { color: var(--x-nm) }",
      "refract/theme.css": ":root { --x-old: 1; } a { color: var(--x-old) }",
      "src/a.css": "a { color: var(--x-a) }",
      "src/img.bin": Buffer.concat([Buffer.from("--x-bin"), Buffer.from([0, 1, 2])]),
    });
    const s = scanContent(dir, ["./**/*"], "x", ["./refract"]);
    expect(s.vars).toEqual(["--x-a"]);
  });
});

describe("4. the CLI: scan, warning, summary line", () => {
  const PKG = fileURLToPath(new URL("..", import.meta.url));
  const made: string[] = [];
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });
  const project = (files: Record<string, string>): string => {
    const dir = mkdtempSync(join(tmpdir(), "refract-trim-"));
    made.push(dir);
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
    symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
    symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
    return dir;
  };
  const run = async (cwd: string, ...argv: string[]) => {
    let out = "";
    let err = "";
    const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
    return { code, out, err };
  };
  const theme = JSON.stringify({ format: 2, colors: { ink: "#111111", unused: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } }, components: { box: { css: { color: { ref: "colors.ink" } } } } });

  it("with a content scan the summary line names what was left out; the JSON summary lists the paths", async () => {
    const dir = project({ "theme.json": theme, "refract.config.json": JSON.stringify({ prefix: "x", content: ["src/**/*.css", "nothing/**/*.vue"] }), "src/a.css": "a { color: var(--x-nope) }" });
    const r = await run(dir, "build", "--json");
    const env = JSON.parse(r.out) as { messages: { code: string; problem: string }[]; result: { summary: { themes: { trimmed?: { instance: string; tokens: string[] }[] }[] } } };
    expect(env.messages.filter((m) => m.code === "cli.content-no-match").map((m) => m.problem)).toEqual(['the content glob "nothing/**/*.vue" matches no file']);
    expect(env.result.summary.themes[0]!.trimmed).toMatchObject([{ instance: "css", tokens: ["colors.unused"] }]);
    const text = await run(dir, "build");
    expect(text.out).toMatch(/^tokens: 1 of 2 printed \(1 unread; content scan: (?:git|walk), \d+ files; tokens: "all" keeps them, tokens: \{ keep \} keeps some; refract check --list=trimmed names them\)$/m);
    const listed = await run(dir, "check", "--list=trimmed");
    expect(listed.out).toMatch(/^trimmed\n {2}colors\.unused {2}css$/m);
    expect((await run(dir, "check", "--list")).out).not.toMatch(/^trimmed$/m);
    expect(JSON.parse((await run(dir, "check", "--list=trimmed", "--json")).out).result.list.themes[0].trimmed).toEqual([{ instance: "css", path: "colors.unused" }]);
  });
  it("with no content nothing is scanned, left out or reported", async () => {
    const dir = project({ "theme.json": theme, "refract.config.json": JSON.stringify({ prefix: "x" }) });
    const r = await run(dir, "build", "--json");
    const env = JSON.parse(r.out) as { result: { summary: { themes: { trimmed?: unknown }[] } } };
    expect(env.result.summary.themes[0]!.trimmed).toBeUndefined();
  });

  it("content: a folder, a template-built name, an unknown name and an old theme.css in out", async () => {
    const dir = project({
      "theme.json": theme,
      "refract.config.json": JSON.stringify({ prefix: "x", content: ["."] }),
      "src/a.ts": "const n = `var(--x-size-${n})`; const b = 'var(--x-nope)';",
      "refract/old.css": ":root { --x-colors-unused: 1 }",
    });
    const env = JSON.parse((await run(dir, "build", "--json")).out) as { messages: { code: string; problem: string; file?: string }[]; result: { summary: { themes: { trimmed?: { tokens: string[] }[] }[] } } };
    const by = (c: string) => env.messages.filter((m) => m.code === c);
    expect(by("cli.content-partial-name")).toMatchObject([{ file: "src/a.ts", problem: expect.stringContaining("--x-size-") }]);
    expect(by("cli.content-unknown-var")).toMatchObject([{ file: "src/a.ts", problem: expect.stringContaining("--x-nope") }]);
    expect(env.result.summary.themes[0]!.trimmed![0]!.tokens).toContain("colors.unused");
  });
  it("content that reads no file warns", async () => {
    const dir = project({ "theme.json": theme, "refract.config.json": JSON.stringify({ prefix: "x", content: ["src"] }) });
    const env = JSON.parse((await run(dir, "build", "--json")).out) as { messages: { code: string }[] };
    expect(env.messages.map((m) => m.code)).toEqual(expect.arrayContaining(["cli.content-no-match", "cli.content-no-files"]));
  });
});
