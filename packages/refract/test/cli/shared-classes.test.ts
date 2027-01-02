// `check.shared-classes`: a class string an app writes by hand, under `strategy: "atomic"`. Run against temp projects, the class strings read from the build's own manifest.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const made: string[] = [];
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
const THEME = {
  format: 2,
  colors: { ink: "#111111", paper: "#ffffff" },
  layout: { spacing: { md: 8, lg: 16 } },
  components: { card: { css: { color: { ref: "colors.ink" }, padding: { ref: "layout.spacing.md" } } }, tag: { css: { display: "flex", color: { ref: "colors.ink" } } }, plain: { css: { width: 36 } } },
};
function project(files: Record<string, string>, config: Record<string, unknown> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-shared-"));
  made.push(dir);
  const all = { "package.json": '{"name":"app"}', "theme.json": JSON.stringify(THEME), "refract.config.json": JSON.stringify({ prefix: "t", strategy: "atomic", adapters: ["css"], ...config }), ...files };
  for (const [f, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  return dir;
}
async function run(dir: string, ...argv: string[]): Promise<{ code: number; said: { file: string; line: number; level: string; problem: string; fix: string }[] }> {
  let out = "";
  const code = await main([...(argv.length === 0 ? ["check"] : argv), "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
  return { code, said: JSON.parse(out).messages.filter((m: { code: string }) => m.code === "check.shared-classes") };
}
const of = async (html: string, config?: Record<string, unknown>, file = "index.html") => (await run(project({ [file]: html }, config))).said;

describe("check.shared-classes", () => {
  it("the class strings of this theme, as the manifest has them", async () => {
    const dir = project({});
    await run(dir, "build");
    const parts = JSON.parse(readFileSync(join(dir, "refract/manifest.json"), "utf8")).components;
    expect(["card", "tag", "plain"].map((c) => parts[c].parts.root.className)).toEqual(["t-card t_p-md t_text-ink", "t-tag t_flex t_text-ink", "t-plain"]);
  });
  it("a part's own class alone: names what is missing, the line and the whole string", async () => {
    const dir = project({ "index.html": '<main>\n  <div class="t-card">x</div>\n</main>' });
    const { code, said } = await run(dir);
    expect(code).toBe(0);
    expect(said.map((m) => [m.file, m.line, m.level])).toEqual([["index.html", 2, "warning"]]);
    expect(said[0]!.problem).toContain("t-card (line 2) lacks t_p-md, t_text-ink");
    expect(said[0]!.fix).toContain('"t-card t_p-md t_text-ink"');
  });
  it("an old class is named; so is one that is missing beside it", async () => {
    const [m, ...rest] = await of('<div class="t-card t_p-lg t_text-ink">x</div>');
    expect(rest).toEqual([]);
    expect(m!.problem).toContain("lacks t_p-md and has t_p-lg, not a class of the part now");
  });
  it.each([
    ["the whole string, in any order and with classes of the app", '<div class="mine t_text-ink t-card t_p-md">'],
    ["two parts on one element", '<div class="t-card t-tag t_p-md t_flex t_text-ink">'],
    ["a part with no shared class", '<div class="t-plain">'],
    ["some of the classes beside a template's value", '<div class="t-card t_p-md {{ more }}">'],
    ["some of the classes beside a tag of Twig", '<div class="t-card t_p-md {% block more %}{% endblock %}">'],
    ["some of the classes beside a value of Razor", '<div class="t-card t_p-md @Model.Css">'],
    ["the classes in the tag's other attributes", '<div class="t-card" [class.t_p-md]="on" [ngClass]="\'t_text-ink\'">'],
    ["a class in a comment", '<!-- <div class="t-card"> -->'],
    ["a selector, a question and a class that is taken away", '<script>document.querySelector(\'[class="t-card"]\'); el.querySelector(".t-card"); el.classList.contains("t-card"); el.classList.remove("t-card"); const t_title = "t_title";</script><p class="t_title">'],
    ["a class of the app's own that starts as a shared one", '<style>.t_custom { top: 0 }</style><div class="t-plain t_custom">'],
  ])("says nothing of %s", async (_, html) => {
    expect(await of(html)).toEqual([]);
  });
  it.each([
    ["some of the classes beside a value", "<div className={`t-card t_p-md ${more}`} />"],
    ["the classes in other strings of the call", '<div className={cn("t-card", "t_p-md", on && "t_text-ink")} />'],
    ["a name that runs on", "<div className={`t-card${size}`} />"],
    ["a comment", '// <div className="t-card" />'],
    ["a string that is no class", 'const id = "t-card";'],
  ])("says nothing of %s in code", async (_, code) => {
    expect(await of(`export const A = () => ${code}`, {}, "src/A.tsx")).toEqual([]);
  });
  it.each([
    ["an attribute", '<div className="t-card" />'],
    ["an attribute's expression", '<div className={"t-card"} />'],
    ["a class helper", '<div className={clsx("t-card", className)} />'],
    ["a template", "<div className={`t-card ${className}`} />"],
    ["a sum", '<div className={"t-card " + className} />'],
    ["a choice", '<div className={on ? "t-card" : "mine"} />'],
    ["a property", 'createElement("div", { className: "t-card" })'],
    ["an added class", 'el.classList.add("t-card")'],
    ["markup in a string", "root.innerHTML = '<div class=\"t-card\">'"],
  ])("the part's own class alone is said in %s", async (_, code) => {
    const said = await of(`const a = 1;\nexport const A = () => ${code}`, {}, "src/A.tsx");
    expect(said.map((m) => [m.file, m.line])).toEqual([["src/A.tsx", 2]]);
    expect(said[0]!.problem).toContain("t-card (line 2) lacks t_p-md, t_text-ink");
  });
  it.each([
    ["Vue, a string", `<template><div :class="'t-card'" /></template>`, "src/A.vue"],
    ["Vue, a list", `<template><div :class="['t-card', x]" /></template>`, "src/A.vue"],
    ["Vue, an object", `<template><div :class="{ 't-card': on }" /></template>`, "src/A.vue"],
    ["Angular", `<div [class]="'t-card'"></div>`, "src/a.component.html"],
    ["Svelte", `<div class="t-card {extra}"></div>`, "src/A.svelte"],
    ["Astro", `<div class:list={["t-card", { on }]}></div>`, "src/A.astro"],
    ["Vue, beside another binding", `<template><div class="t-card" :class="{ open }" /></template>`, "src/A.vue"],
  ])("and in %s", async (_, code, file) => {
    expect(await of(code, {}, file)).toHaveLength(1);
  });
  it.each([
    ["Vue", `<div class="t-card" :class="'t_p-md t_text-ink'" />`, "src/A.vue"],
    ["Svelte, class:name", "<div class=\"t-card\" class:t_p-md={on} class:t_text-ink={true}></div>", "src/A.svelte"],
    ["Svelte, a value", '<div class="t-card t_p-md {extra}"></div>', "src/A.svelte"],
  ])("says nothing of classes the tag has elsewhere: %s", async (_, code, file) => {
    expect(await of(code, {}, file)).toEqual([]);
  });
  it("gives the line of the class in a string over several, and the way out beside a helper", async () => {
    const [m] = await of('<p>\n<div class="\n  mine\n  t-card\n">');
    expect(m!.problem).toContain("t-card (line 4)");
    expect(m!.fix).not.toContain("drop the class");
    const [n] = await of('export const A = () => <div className={cn(card(), "t-card")} />;', {}, "src/A.tsx");
    expect(n!.fix).toContain("beside a helper's string, drop the class written by hand");
  });
  it("with no prefix: the file needs no dash, and a class of the app's own that starts with _ is left alone", async () => {
    const [m, ...rest] = await of('<div class="card">', { prefix: "" });
    expect(rest).toEqual([]);
    expect(m!.problem).toContain("card (line 1) lacks _p-md, _text-ink");
    expect(await of('<div class="card _p-md _text-ink _mine">', { prefix: "" })).toEqual([]);
    expect((await of('<div class="card _p-md _text-ink _flex">', { prefix: "" }))[0]!.problem).toContain("has _flex");
  });
  it.each(["README.md", "src/__snapshots__/a.test.tsx.snap", "data.json"])("does not read %s", async (file) => {
    expect(await of(file === "data.json" ? '{"html": "<div class=\\"t-card\\">"}' : '<div class="t-card">', {}, file)).toEqual([]);
  });
  it("one message a file; the same string in several places is said once, with its lines", async () => {
    const [m, ...rest] = await of(`${'<div class="t-card">\n'.repeat(5)}<p class="t-tag">`);
    expect(rest).toEqual([]);
    expect(m!.line).toBe(1);
    expect(m!.problem).toContain("t-card (lines 1, 2, 3 and 2 more) lacks t_p-md, t_text-ink; t-tag (line 6) lacks t_flex, t_text-ink");
    expect(m!.fix).toContain('"t-card t_p-md t_text-ink", "t-tag t_flex t_text-ink"');
  });
  it("the theme's messages turn it off or make it an error", async () => {
    const at = (level: string) => run(project({ "index.html": '<div class="t-card">' }, { messages: { "check.shared-classes": level } }));
    expect((await at("off")).said).toEqual([]);
    const { code, said } = await at("error");
    expect([code, said.map((m) => m.level)]).toEqual([1, ["error"]]);
  });
  it("says nothing under composed, with no content, and in a build", async () => {
    const html = '<div class="t-card">';
    expect(await of(html, { strategy: "composed" })).toEqual([]);
    expect(await of(html, { content: [] })).toEqual([]);
    expect((await run(project({ "index.html": html }), "build")).said).toEqual([]);
  });
  it("with two themes an attribute is right when it is right for one", async () => {
    const other = { ...THEME, components: { card: { css: { padding: { ref: "layout.spacing.lg" } } } } };
    const two = (html: string) => run(project({ "other.json": JSON.stringify(other), "index.html": html }, { themes: ["./theme.json", "./other.json"] }));
    expect((await two('<div class="t-card t_p-lg">')).said).toEqual([]);
    expect((await two('<div class="t-card t_p-sm">')).said).toHaveLength(1);
    expect((await two('<div class="t-card">')).said[0]!.fix).toContain('"t-card t_p-md t_text-ink"');
  });
  it("and is not judged when one of them is left out or does not build", async () => {
    const other = { ...THEME, components: { card: { css: { padding: { ref: "layout.spacing.lg" } } } } };
    const files = (o: unknown) => ({ "other.json": JSON.stringify(o), "index.html": '<div class="t-card t_p-lg">' });
    const themes = { themes: ["./theme.json", "./other.json"] };
    expect((await run(project(files(other), themes), "check", "--only", "theme")).said).toEqual([]);
    expect((await run(project(files({ ...other, components: { card: { css: { padding: { ref: "layout.spacing.none" } } } } }), themes))).said).toEqual([]);
  });
});
