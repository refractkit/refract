// 0.2.2 P1 (spec 312): messages that name the author's own mistake, and results that were silent. One test per item.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "../src/build";
import { checkConfig } from "../src/config";
import type { RefractConfig } from "../src/config";
import { main } from "../src/cli/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PKG = fileURLToPath(new URL("..", import.meta.url));
const PACKAGES = join(PKG, "..");
const NONE = { adapters: [] } as unknown as RefractConfig;
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const project = (files: Record<string, string>, links: string[] = ["css"]): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-312-"));
  made.push(dir);
  for (const [name, text] of Object.entries({ "package.json": '{"name":"app"}', ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  for (const l of links) symlinkSync(join(PACKAGES, `refract-${l}`), join(dir, "node_modules", "@refractkit", l), "dir");
  return dir;
};
const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};

describe("1. an option the named adapter does not take is that adapter's message, not another's form text", () => {
  const one = (instance: R) => checkConfig({ adapters: [instance] } as never).map((m) => [m.code, m.problem]);
  it("dtcg and css take no files: the option text only", () => {
    expect(one({ use: "dtcg", files: "x" })).toEqual([["config.adapter-option", 'dtcg takes no option "files"']]);
    expect(one({ use: "json", files: "components" })).toEqual([["config.adapter-option", 'json takes no option "files"']]);
  });
  it("the package name of a built-in is the built-in, and the fix lists the options", () => {
    const r = checkConfig({ adapters: [{ use: "@refractkit/dtcg", files: "x" }] } as never);
    expect(r.map((m) => [m.code, m.problem])).toEqual([["config.adapter-option", 'dtcg takes no option "files"']]);
    expect(r[0]!.fix).toBe("its options are name, theme, out, skip, minify, banner, for, partial, profile");
  });
  it("an option the adapter takes keeps its form message", () => {
    expect(one({ use: "css", files: "x" })).toEqual([["shape.wrong-form", 'files takes "components"']]);
  });
});

describe("2. an `if: { axis }` on a part that does not carry the axis never matches", () => {
  const theme = (parts: R, axes: R = { ellipsis: [true] }) => ({ format: 2, components: { pager: { axes, parts } } });
  const item = { css: { color: "red" }, when: [{ if: { axis: { ellipsis: true } }, css: { opacity: 0.5 } }] };
  const found = async (t: R) => (await build(t as never, NONE)).messages.filter((m) => m.code === "build.axis-not-carried");
  it("warns, naming the part, the axis, the carrier and the way out", async () => {
    const m = await found(theme({ root: { css: { display: "flex" } }, item }));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ level: "warning", path: "components.pager.parts.item.when[0].if.axis.ellipsis" });
    expect(m[0]!.problem).toContain('pager.item reads the axis "ellipsis" on itself, but "ellipsis" is carried by "root"');
    expect(m[0]!.fix).toContain('within: { part: "root", axis: { ellipsis: … } }');
    expect(m[0]!.fix).toBe('read it through within: { part: "root", axis: { ellipsis: … } }; or make item the carrier: rewrite the axis as { values: [true], part: "item" } (the attribute then moves to item in markup)');
  });
  it("says nothing on the carrier, on a part the axis names with $part, or when read through within", async () => {
    expect(await found(theme({ root: { css: { display: "flex" }, when: [{ if: { axis: { ellipsis: true } }, css: { opacity: 0.5 } }] } }))).toEqual([]);
    expect(await found(theme({ root: { css: { display: "flex" } }, item }, { ellipsis: { $part: "item", true: {} } }))).toEqual([]);
    const through = { css: { color: "red" }, when: [{ if: { within: { part: "root", axis: { ellipsis: true } } }, css: { opacity: 0.5 } }] };
    expect(await found(theme({ root: { css: { display: "flex" } }, item: through }))).toEqual([]);
  });
});

describe("3. a bare prefix that is a breakpoint and a mode value names both routes", () => {
  it("the width and the mode", async () => {
    const r = await build({ format: 2, modes: { size: ["sm", "md", "lg"] }, layout: { spacing: { md: 16 } }, components: { b: { apply: "md:p-md" } } } as never, NONE);
    const m = r.messages.find((x) => x.code === "value.unknown-utility")!;
    expect(m.problem).toBe('md:p-md: "md" is a breakpoint and a value of the mode size');
    expect(m.fix).toBe("for the width, write it in the `at` group or as `min-[768px]:`; for the mode, write \"size=md:\"");
  });
});

describe("4. check --list=seeds says the step a ladder seed lands on", () => {
  const files = { "refract.config.json": '{"adapters":[{"use":"css"}],"prefix":"st"}', "theme.json": JSON.stringify({ format: 2, colors: { brand: { ladder: "#6d28d9" } }, brands: { ocean: { colors: { brand: "#0369a1" } } } }) };
  it("text and json", async () => {
    const dir = project(files);
    const t = await run(dir, "check", "--list=seeds");
    expect(t.out).toMatch(/^ {2}colors\.brand {2}#6d28d9 {2}seed → 700$/m);
    expect(t.out).toMatch(/^ {2}colors\.brand\[brand=ocean\] {2}#0369a1 {2}seed → 700$/m);
    const j = JSON.parse((await run(dir, "check", "--list=seeds", "--json")).out).result.list.themes[0].seeds[0];
    expect(j).toMatchObject({ path: "colors.brand", value: "#6d28d9", step: 700 });
    expect(j.modes[0]).toMatchObject({ value: "#0369a1", step: 700 });
  });
});

describe("5. a package that is installed but lacks the command says so", () => {
  it("names the installed version; not installed keeps today's text", async () => {
    const withTools = await run(project({}, ["css", "tools"]), "lint");
    expect(withTools.code).toBe(2);
    expect(withTools.err).toMatch(/@refractkit\/tools \d+\.\d+\.\d+ is installed; refract lint is not in it yet \(a later release brings it\)/);
    expect(withTools.err).not.toContain("nothing to install");
    const without = await run(project({}), "lint");
    expect(without.err).toContain("there is nothing to install for it yet");
  });
});

describe("6. a message that names the config file names the one the project has", () => {
  it("prefix in a theme, with refract.config.json", async () => {
    const dir = project({ "refract.config.json": '{"adapters":[{"use":"css"}]}', "theme.json": '{"format":2,"prefix":"ds","colors":{"brand":"#3366ff"}}' });
    const r = await run(dir, "check");
    expect(r.err).toContain('move it to refract.config.json: "prefix": "ds"');
    expect(r.err).not.toContain("refract.config.ts");
  });
  it("with no config the answer is refract.config.ts", async () => {
    const r = await run(project({ "theme.json": '{"format":2,"prefix":"ds","colors":{"brand":"#3366ff"}}' }), "check");
    expect(r.err).toContain('move it to refract.config.ts: prefix: "ds"');
  });
  it("the closing line of import", async () => {
    const dir = project({ "refract.config.json": '{"adapters":[{"use":"css"}],"themes":[{"name":"x","theme":"./a.json"}]}', "a.json": '{"format":2}' }, ["css"]);
    const p = join(dir, "node_modules", "@acme", "fake");
    mkdirSync(p, { recursive: true });
    writeFileSync(join(p, "package.json"), JSON.stringify({ name: "@acme/fake", version: "1.0.0", main: "index.js", refract: { importers: [{ kind: "fake", patterns: ["*.fake"] }] } }));
    writeFileSync(join(p, "index.js"), `module.exports = { default: async () => ({ raw: { colors: { ink: "#111111" } }, messages: [] }) };`);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "app", dependencies: { "@acme/fake": "*" } }));
    writeFileSync(join(dir, "x.fake"), "");
    const r = await run(dir, "import", "x.fake", "--out", "b.json");
    expect(r.out).toContain('next: add it to refract.config.json: "themes": [{ "name": "main", "theme": "./b.json" }]');
  });
});

describe("7. the far-seed note of a brand pair names what the author wrote", () => {
  it("the brand's token and the pair, not a generated ladder or mode entry", async () => {
    const r = await build({ format: 2, colors: { brand: { base: ["#6d28d9", "#ddd6fe"], ladder: true } }, brands: { ocean: { colors: { brand: ["#0369a1", "#e0f2fe"] } } } } as never, NONE);
    const m = r.messages.find((x) => x.code === "value.far-seed" && x.path.startsWith("brands."))!;
    expect(m.path).toBe("brands.ocean.colors.brand");
    expect(m.problem).toContain("the dark side of the pair (#e0f2fe, lightness");
    expect(m.fix).not.toContain("modes.<mode>");
    expect(m.fix).toBe("fine if intended; to have the roles follow it, write brand: { base: [light, dark], ladder: { anchor: 100 } } (the anchor is the palette's, so it moves the light side too)");
    expect(m.fix!.match(/\(/g)).toHaveLength(1);
  });
});

describe("8. the messages page says what merge.hidden-base asks you to write", () => {
  it("the row names the pair, the entries and the kept literals", () => {
    const page = readFileSync(join(PKG, "..", "..", "docs", "reference", "messages.md"), "utf8");
    const row = page.split("\n").find((l) => l.includes('<a id="merge.hidden-base">'))!;
    expect(row).toContain("the pair `[light, dark]`, the entries it names");
    expect(row).not.toContain("write the pair or table again");
  });
});

describe("round 2, F1: a cell that sets its own ladder.anchor prints that anchor", () => {
  const listed = async (theme: R) => {
    const dir = project({ "refract.config.json": '{"adapters":[{"use":"css"}],"prefix":"st"}', "theme.json": JSON.stringify({ format: 2, ...theme }) });
    return { dir, text: (await run(dir, "check", "--list=seeds")).out, json: JSON.parse((await run(dir, "check", "--list=seeds", "--json")).out).result.list.themes[0].seeds[0] };
  };
  it("a brand entry with anchor 300", async () => {
    const r = await listed({ colors: { brand: { ladder: "#6d28d9" } }, brands: { ocean: { colors: { brand: { base: "#7dd3fc", ladder: { anchor: 300 } } } } } });
    expect(r.text).toMatch(/^ {2}colors\.brand {2}#6d28d9 {2}seed → 700$/m);
    expect(r.text).toMatch(/^ {2}colors\.brand\[brand=ocean\] {2}#7dd3fc {2}seed → 300$/m);
    expect(r.json.step).toBe(700);
    expect(r.json.modes[0].step).toBe(300);
  });
  it("a mode entry with anchor 950, and a cell that inherits keeps the base anchor", async () => {
    const r = await listed({ colors: { brand: { base: "#6d28d9", ladder: true, modes: { theme: { dark: { base: "#1e1b4b", ladder: { anchor: 950 } } } } } }, brands: { ocean: { colors: { brand: "#0369a1" } } } });
    expect(r.text).toMatch(/\[theme=dark,brand=default\] {2}#1e1b4b {2}seed → 950$/m);
    expect(r.text).toMatch(/\[theme=light,brand=ocean\] {2}#0369a1 {2}seed → 700$/m);
  });
});

describe("round 2, F2/F3/F8: the fix names the key of the axis's form; within and has are checked too", () => {
  const item = (cond: R) => ({ css: { color: "red" }, when: [{ if: cond, css: { opacity: 0.5 } }] });
  const found = async (axes: R, parts: R) => (await build({ format: 2, components: { pager: { axes, parts } } } as never, NONE)).messages.filter((m) => m.code === "build.axis-not-carried");
  it("value-map form says $part, long form says part", async () => {
    const m = await found({ ellipsis: { true: {} } }, { root: {}, item: item({ axis: { ellipsis: true } }) });
    expect(m[0]!.fix).toContain('add $part: "item" to the axis');
    const l = await found({ ellipsis: { values: [true], part: "root" } }, { root: {}, item: item({ axis: { ellipsis: true } }) });
    expect(l[0]!.fix).toContain('set part: "item" in the axis');
    expect(l[0]!.fix).not.toContain("$part");
  });
  it("within on a part that is not the carrier, and has", async () => {
    const w = await found({ ellipsis: [true] }, { root: {}, item: {}, label: item({ within: { part: "item", axis: { ellipsis: true } } }) });
    expect(w).toHaveLength(1);
    expect(w[0]!.path).toBe("components.pager.parts.label.when[0].if.within.axis.ellipsis");
    expect(w[0]!.problem).toContain("through within on item");
    const h = await found({ ellipsis: [true] }, { root: item({ has: { part: "item", axis: { ellipsis: true } } }), item: {} });
    expect(h).toHaveLength(1);
    expect(h[0]!.problem).toContain("through has on item");
    expect(await found({ ellipsis: [true] }, { root: {}, item: {}, label: item({ within: { part: "root", axis: { ellipsis: true } } }) })).toEqual([]);
  });
  it("an instance part reads its parent's axis from the parent's root: exempt", async () => {
    const m = await found({ ellipsis: [true] }, { root: {}, item: { instance: "pager", ...item({ axis: { ellipsis: true } }) } });
    expect(m).toEqual([]);
  });
  it("axis-value content addressed to a part is judged on that part", async () => {
    const m = await found({ size: { sm: {}, lg: { parts: { item: { when: [{ if: { axis: { ellipsis: true } }, css: { opacity: 0.5 } }] } } } }, ellipsis: [true] }, { root: {}, item: {} });
    expect(m.map((x) => x.path)).toEqual(["components.pager.axes.size.lg.parts.item.when[0].if.axis.ellipsis"]);
  });
});
