// `check.shared-classes`: a class attribute an app writes by hand, under `strategy: "atomic"`. Run against temp projects, the class strings read from the build's own manifest.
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
async function run(dir: string, command = "check"): Promise<{ code: number; said: { file: string; line: number; level: string; problem: string; fix: string }[] }> {
  let out = "";
  const code = await main([command, "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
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
    expect(said[0]!.problem).toContain("t-card lacks t_p-md, t_text-ink");
    expect(said[0]!.fix).toContain('"t-card t_p-md t_text-ink"');
  });
  it("an old class is named; so is one that is missing beside it", async () => {
    const [m, ...rest] = await of('<div class="t-card t_p-lg t_text-ink">x</div>');
    expect(rest).toEqual([]);
    expect(m!.problem).toContain("lacks t_p-md and has t_p-lg, which the part does not");
  });
  it.each([
    ["the whole string, in any order and with classes of the app", '<div class="mine t_text-ink t-card t_p-md">'],
    ["two parts on one element", '<div class="t-card t-tag t_p-md t_flex t_text-ink">'],
    ["a part with no shared class", '<div class="t-plain">'],
    ["a value filled in at run time", '<div className={`t-card ${more}`}>'],
    ["a template's value", '<div class="t-card {{ more }}">'],
    ["words that look like a shared class, and a class in a script", '<script>const t_title = "t_title"; el.classList.contains("t-card"); el.querySelector(".t-card")</script><p class="t_title">'],
  ])("says nothing of %s", async (_, html) => {
    expect(await of(html, {}, html.includes("className") ? "src/A.tsx" : "index.html")).toEqual([]);
  });
  it("an old class is said beside a value filled in at run time; what is missing is not", async () => {
    const [m] = await of("export const A = () => <div className={`t-card t_p-lg ${more}`} />;", {}, "src/A.tsx");
    expect(m!.problem).toContain("t-card has t_p-lg");
    expect(m!.problem).not.toContain("lacks");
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
  });
});
