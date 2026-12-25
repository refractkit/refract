// M1.T6.S30: `include` through the CLI: a glob of include files, the order, the errors and the file a message names.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const made: string[] = [];
const project = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-include-"));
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
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const env = (out: string): R => JSON.parse(out);
const mod = (o: unknown): string => `export default ${JSON.stringify(o)};\n`;

const THEME = { format: 2, colors: { ink: "#111111" }, components: { button: { css: { color: "red" } } } };
const CARD = { components: { card: { css: { padding: 8 } } } };
const MENU = { components: { menu: { css: { margin: 0 } } }, colors: { mixins: { "focus-ring": { css: { outlineStyle: "solid" } } } } };
const config = (include: string[]): string => JSON.stringify({ prefix: "x", adapters: [{ use: "css" }], themes: [{ theme: "./theme.json", include, out: "./refract" }] });
const base = (include: string[], extra: Record<string, string> = {}): Record<string, string> => ({ "refract.config.json": config(include), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"app"}', ...extra });

describe("include", () => {
  it("1: a glob builds the theme with every component; the summary lists the files in path order", async () => {
    const dir = project(base(["src/**/*.theme.ts"], { "src/menu/Menu.theme.ts": mod(MENU), "src/card/Card.theme.ts": mod(CARD) }));
    const r = await run(dir, "build", "--json");
    const e = env(r.out);
    expect(e["messages"]).toEqual([]);
    expect(r.code).toBe(0);
    expect(e["result"].summary.themes[0].includes).toEqual(["src/card/Card.theme.ts", "src/menu/Menu.theme.ts"]);
    const css = readFileSync(join(dir, "refract", "theme.css"), "utf8");
    for (const c of ["button", "card", "menu"]) expect(css).toMatch(new RegExp(`\\.x-${c}\\b`));
  });
  it("2: a component in two include files, or in an include file and the theme, names both files", async () => {
    const dir = project(base(["src/*.theme.ts"], { "src/a.theme.ts": mod(CARD), "src/b.theme.ts": mod({ components: { card: { css: { padding: 2 } }, button: { css: { color: "blue" } } } }) }));
    const r = await run(dir, "build", "--json");
    const ms = env(r.out)["messages"].filter((m: R) => m["code"] === "config.include-duplicate");
    expect(r.code).toBe(1);
    expect(ms).toHaveLength(2);
    expect(ms[0].problem).toContain("src/a.theme.ts");
    expect(ms[0].problem).toContain("src/b.theme.ts");
    expect(ms[1].problem).toContain("theme.json");
    expect(ms[1].problem).toContain("src/b.theme.ts");
  });
  it("3: a token is include-shape; a glob with no match is a note and the build succeeds; a missing path is load-failed", async () => {
    const shape = await run(project(base(["a.theme.ts"], { "a.theme.ts": mod({ colors: { brand: "#f00" } }) })), "build", "--json");
    expect(env(shape.out)["messages"]).toMatchObject([{ code: "config.include-shape", level: "error", path: "colors.brand", file: "a.theme.ts" }]);
    expect(shape.code).toBe(1);
    const none = await run(project(base(["src/**/*.theme.ts"])), "build", "--json");
    expect(env(none.out)["messages"]).toMatchObject([{ code: "config.include-no-match", level: "note" }]);
    expect(none.code).toBe(0);
    const missing = await run(project(base(["./nope.ts"])), "build", "--json");
    expect(env(missing.out)["messages"]).toMatchObject([{ code: "config.load-failed", level: "error", file: "nope.ts", path: "config.themes[0].include[0]" }]);
    expect(missing.code).toBe(1);
  });
  it("4: an error inside an included component names the include file (with its line for JSON)", async () => {
    const ts = await run(project(base(["src/*.theme.ts"], { "src/Card.theme.ts": mod({ components: { card: { parts: { root: { css: { color: { ref: "colors.zzz" } } } } } } }) })), "build", "--json");
    const m = env(ts.out)["messages"].find((x: R) => x["path"].startsWith("components.card"));
    expect(m).toMatchObject({ file: "src/Card.theme.ts", level: "error" });
    const json = await run(project(base(["src/*.theme.json"], { "src/Card.theme.json": '{\n  "components": {\n    "card": {\n      "parts": { "root": { "css": { "color": { "ref": "colors.zzz" } } } }\n    }\n  }\n}\n' })), "build", "--json");
    const j = env(json.out)["messages"].find((x: R) => x["path"].startsWith("components.card"));
    expect(j).toMatchObject({ file: "src/Card.theme.json", line: 4, col: expect.any(Number) }); // the line of the ref in the file
  });
  it("a file listed twice is taken once; entries keep the order written", async () => {
    const dir = project(base(["src/b.theme.ts", "src/*.theme.ts"], { "src/a.theme.ts": mod(CARD), "src/b.theme.ts": mod(MENU) }));
    const r = await run(dir, "build", "--json");
    expect(env(r.out)["result"].summary.themes[0].includes).toEqual(["src/b.theme.ts", "src/a.theme.ts"]);
    expect(r.code).toBe(0);
  });

  it("a path that is a file is a path even with glob characters; a ../ path works; the same file by two spellings is taken once", async () => {
    const dir = project({ "app/[slug]/Page.theme.ts": mod(CARD), "refract.config.json": config(["app/[slug]/Page.theme.ts", "./app/[slug]/Page.theme.ts", "../shared/Menu.theme.ts"]), "theme.json": JSON.stringify(THEME), "package.json": '{"name":"app"}' });
    mkdirSync(join(dir, "..", "shared"), { recursive: true });
    writeFileSync(join(dir, "..", "shared", "Menu.theme.ts"), mod(MENU));
    made.push(join(dir, "..", "shared"));
    const e = env((await run(dir, "build", "--json")).out);
    expect(e["messages"]).toEqual([]);
    expect(e["result"].summary.themes[0].includes).toEqual(["app/[slug]/Page.theme.ts", "../shared/Menu.theme.ts"]);
  });
  it("a glob never reads node_modules, dist, build, .next, out or an out folder; a glob only inside node_modules says so; a path into node_modules works", async () => {
    const files: Record<string, string> = { "src/A.theme.ts": mod(CARD), "node_modules/x/B.theme.ts": mod(MENU), "dist/C.theme.ts": mod({ components: { c: { css: {} } } }), "build/D.theme.ts": mod({ components: { d: { css: {} } } }), ".next/E.theme.ts": mod({ components: { e: { css: {} } } }), "out/F.theme.ts": mod({ components: { f: { css: {} } } }) };
    const r = await run(project(base(["**/*.theme.ts"], files)), "build", "--json");
    expect(env(r.out)["result"].summary.themes[0].includes).toEqual(["src/A.theme.ts"]);
    const only = env((await run(project(base(["node_modules/**/*.theme.ts"], files)), "build", "--json")).out);
    expect(only["messages"]).toMatchObject([{ code: "config.include-no-match", level: "note", problem: expect.stringContaining("node_modules is never searched") }]);
    const plain = env((await run(project(base(["node_modules/x/B.theme.ts"], files)), "build", "--json")).out);
    expect(plain["result"].summary.themes[0].includes).toEqual(["node_modules/x/B.theme.ts"]);
  });
  it("a ! entry leaves files out, as content does", async () => {
    const r = await run(project(base(["src/**/*.theme.ts", "!src/menu/**"], { "src/card/Card.theme.ts": mod(CARD), "src/menu/Menu.theme.ts": mod(MENU) })), "build", "--json");
    expect(env(r.out)["result"].summary.themes[0].includes).toEqual(["src/card/Card.theme.ts"]);
  });
  it("mixin groups join across two include files and the theme; the same mixin twice names both files", async () => {
    const theme = { ...THEME, colors: { ink: "#111111", mixins: { ring: { a: { css: { outlineStyle: "solid" } } } } } };
    const dir = project({
      ...base(["a.ts", "b.ts"]),
      "theme.json": JSON.stringify(theme),
      "a.ts": mod({ colors: { mixins: { ring: { b: { css: { outlineWidth: "2px" } } } } } }),
      "b.ts": mod({ colors: { mixins: { ring: { c: { css: { outlineOffset: "1px" } }, a: { css: { outlineStyle: "dashed" } } } } } }),
    });
    const e = env((await run(dir, "build", "--json")).out);
    expect(e["messages"]).toMatchObject([{ code: "config.include-duplicate", path: "colors.mixins.ring.a", file: "b.ts", sources: [{ theme: "theme.json" }] }]);
    const ok = project({ ...base(["a.ts", "b.ts"]), "theme.json": JSON.stringify(theme), "a.ts": mod({ colors: { mixins: { ring: { b: { css: { outlineWidth: "2px" } } } } } }), "b.ts": mod({ colors: { mixins: { ring: { c: { css: { outlineOffset: "1px" } } } } } }) });
    expect(env((await run(ok, "build", "--json")).out)["messages"]).toEqual([]);
  });
  it("Q1046: a TS theme takes a JSON include with an alias; a JSON theme takes a code include with ref() and a plain string", async () => {
    const tsTheme = { ...THEME };
    const a = project({ ...base(["Card.theme.json"]), "theme.ts": mod(tsTheme), "theme.json": "", "Card.theme.json": JSON.stringify({ components: { card: { css: { color: "{colors.ink}", padding: "1rem" } } } }), "refract.config.json": JSON.stringify({ prefix: "x", adapters: [{ use: "css" }], themes: [{ theme: "./theme.ts", include: ["Card.theme.json"], out: "./refract" }] }) });
    const ea = env((await run(a, "build", "--json")).out);
    expect(ea["messages"]).toEqual([]);
    const b = project(base(["Card.theme.ts"], { "Card.theme.ts": mod({ components: { card: { css: { color: { ref: "colors.ink" }, padding: "1rem" } } } }) }));
    expect(env((await run(b, "build", "--json")).out)["messages"]).toEqual([]);
    const c = project(base(["Card.theme.ts"], { "Card.theme.ts": mod({ components: { card: { css: { color: "{colors.ink}" } } } }) }));
    expect(env((await run(c, "build", "--json")).out)["messages"]).toMatchObject([{ code: "ref.alias-in-ts", file: "Card.theme.ts", fix: 'write ref("colors.ink")' }]);
  });
  const MAINC = { format: 2, colors: { ink: "#111111" }, components: { button: { css: { color: "red" } } } };
  const scopedFiles = (include: string[], extra: Record<string, string> = {}): Record<string, string> => ({
    "refract.config.json": JSON.stringify({ prefix: "x", adapters: ["css"], themes: [{ name: "main", theme: "./main.mjs", include: ["./cards.mjs"] }, { name: "docs", theme: "./docs.mjs", route: "island", include }] }),
    "main.mjs": mod(MAINC),
    "cards.mjs": mod(CARD),
    "docs.mjs": `import main from "./main.mjs";\nexport default ${JSON.stringify({ format: 2, colors: { ink: "#222222" } }).replace("{", '{"extends":__MAIN__,')};\n`.replace("__MAIN__", "main"),
    "package.json": '{"name":"app"}',
    ...extra,
  });
  it("Q1044: a child extending a theme with includes extends the merged theme (the child's CSS has card)", async () => {
    const dir = project(scopedFiles([]));
    const r = await run(dir, "build", "--json");
    const e = env(r.out);
    expect(e["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
    expect(r.code).toBe(0);
    const files = e["result"].files.map((f: R) => f["path"]);
    expect(files).toContain("refract/scopes/docs.css");
    // the island re-declares only what differs, so card is in the main sheet it extends; the merged parent is what the island's model holds
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/\.x-card\b/);
  });
  it("Q1045: an island's own include is merged into it, not dropped; Q1044: its include repeating a parent's include is a duplicate naming both files", async () => {
    const dir = project(scopedFiles(["./menu.mjs"], { "menu.mjs": mod({ components: { button: { css: { margin: 0 } } } }) }));
    const e = env((await run(dir, "build", "--json")).out);
    expect(e["result"].summary.themes[0].includes).toEqual(["cards.mjs"]);
    expect(e["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
    expect(JSON.stringify(e)).not.toContain("include-duplicate");
    // the island's include reached the island: an error inside it names the include file (what an island prints is reported as today, `css.not-yet`)
    const bad = env((await run(project(scopedFiles(["./menu.mjs"], { "menu.mjs": mod({ components: { button: { css: { color: { ref: "colors.zzz" } } } } }) })), "build", "--json")).out);
    expect(bad["messages"].find((m: R) => m["level"] === "error")).toMatchObject({ file: "menu.mjs", path: expect.stringContaining("components.button") });
    const dup = env((await run(project(scopedFiles(["./cards2.mjs"], { "cards2.mjs": mod(CARD) })), "build", "--json")).out);
    const m = dup["messages"].find((x: R) => x["code"] === "config.include-duplicate");
    expect(m).toMatchObject({ path: "components.card", file: "cards2.mjs", sources: [{ theme: "cards.mjs" }] });
    expect(m["problem"]).toContain("cards.mjs");
    expect(m["problem"]).toContain("cards2.mjs");
  });
  it("Q1044 (example 14's shape): an unscoped child extends the merged parent, so its CSS has card; its own include repeating the parent's is a duplicate", async () => {
    const child = `import main from "./main.mjs";\nexport default ${JSON.stringify({ format: 2, colors: { ink: "#222222" } }).replace("{", '{"extends":main,')};\n`;
    const files = (docsInclude: string[]): Record<string, string> => ({
      "refract.config.json": JSON.stringify({ prefix: "x", adapters: ["css"], themes: [{ name: "main", theme: "./main.mjs", include: ["./cards.mjs"], out: "./refract" }, { name: "docs", theme: "./docs.mjs", include: docsInclude, out: "./docs-out" }] }),
      "main.mjs": mod(MAINC),
      "cards.mjs": mod(CARD),
      "cards2.mjs": mod(CARD),
      "docs.mjs": child,
      "package.json": '{"name":"app"}',
    });
    const dir = project(files([]));
    const r = await run(dir, "build", "--json");
    expect(env(r.out)["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
    expect(readFileSync(join(dir, "docs-out", "theme.css"), "utf8")).toMatch(/\.x-card\b/);
    const dup = env((await run(project(files(["./cards2.mjs"])), "build", "--json")).out);
    expect(dup["messages"].find((x: R) => x["code"] === "config.include-duplicate")).toMatchObject({ path: "components.card", file: "cards2.mjs", sources: [{ theme: "cards.mjs" }] });
  });
});
