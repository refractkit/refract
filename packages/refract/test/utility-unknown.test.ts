// A name in the app's files that starts as a utility class does and is none, and `check --list=utilities` (ADR 0007 decision 8), on files on disk.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "../src/node";

const PKG = fileURLToPath(new URL("..", import.meta.url));
const THEME = {
  format: 2,
  breakpoints: { md: 768 },
  colors: { ink: "#0e1117", brand: "#6d28d9", rare: "#ff0000" },
  layout: { spacing: { sm: 8, md: 16, lg: 24 } },
  components: { button: { element: "button", css: { color: { ref: "colors.ink" } } }, textField: { css: { color: { ref: "colors.ink" } } } },
  utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"], exclude: ["rare"] } },
};
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
function project(files: Record<string, string>, o: { theme?: object; prefix?: string; themes?: string[] } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-unknown-"));
  dirs.push(dir);
  const put = (f: string, text: string): void => (mkdirSync(dirname(join(dir, f)), { recursive: true }), writeFileSync(join(dir, f), text));
  put("package.json", JSON.stringify({ name: "app", private: true, type: "module" }));
  put("theme.json", JSON.stringify(o.theme ?? THEME));
  put("refract.config.json", JSON.stringify({ themes: o.themes ?? ["./theme.json"], adapters: ["css"], prefix: o.prefix ?? "x" }));
  for (const [f, text] of Object.entries(files)) put(f, text);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(join(PKG), join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  return dir;
}
const reported = async (files: Record<string, string>, o: Parameters<typeof project>[1] = {}) => (await build({ cwd: project(files, o) })).messages.filter((m) => m.code === "value.utility-class-unknown");
/** Each name reported with its fix. */
const fixes = async (text: string, o: Parameters<typeof project>[1] = {}, file = "src/A.tsx") => {
  const got = await reported({ [file]: text }, o);
  return got.flatMap((m) => {
    const names = [...m.problem.matchAll(/"([^"]+)" \(line \d+\)/g)].map((x) => x[1]!);
    return names.length === 1 ? [`${names[0]} = ${m.fix}`] : m.fix!.split("; ").map((f) => f.replace(": ", " = "));
  });
};

describe("a name that is no utility class", () => {
  it("a typo, prefixes in another order, a prefix or a value the family leaves out, a name built from parts", async () => {
    expect(await fixes(`<p className="x-p-smm" />`)).toEqual([`x-p-smm = write "x-p-sm"`]);
    expect(await fixes(`const a = "x-bg-bran";`)).toEqual([`x-bg-bran = write "x-bg-brand"`]);
    expect(await fixes(`<p className="x-hover:p-lg" />`)).toEqual([`x-hover:p-lg = add "hover" to utilities.spacing.states`]);
    expect(await fixes(`const a = "x-md:bg-ink";`)).toEqual([`x-md:bg-ink = add "md" to utilities.colors.at`]);
    expect(await fixes(`const a = "x-hovr:bg-ink";`)).toEqual([`x-hovr:bg-ink = write "x-hover:bg-ink"`]);
    expect(await fixes(`<p class="x-bg-rare">`, {}, "index.html")).toEqual([`x-bg-rare = list "colors.rare" in utilities.colors: its include or exclude leaves it out`]);
    expect((await fixes(`<p class="x-p-huge">`, {}, "index.html"))[0]).toMatch(/^x-p-huge = no token or keyword has that name/);
    for (const text of ['const c = "x-p-" + size;', "const c = `x-p-${size}`;"]) expect((await fixes(text))[0], text).toMatch(/^x-p- = a name built from parts/);
    expect(await fixes(`const c = "x-p-" + size;`, { theme: { ...THEME, utilities: { ...THEME.utilities, keep: ["p-lg"] } } })).toEqual([]);
    const both = { ...THEME, utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"], at: ["md"] } } };
    expect(await fixes(`@apply x-hover:md:bg-ink;`, { theme: both }, "src/a.css")).toEqual([`x-hover:md:bg-ink = write "x-md:hover:bg-ink"`]);
  });
  it("what is not clearly meant as a utility is left alone", async () => {
    const quiet = [
      `<p className="x-p-sm x-md:p-lg x-hover:text-brand x-button x-text-field x-text-field-label x-text-field__x x-panel x-page x-flexx" />`,
      `<p id="x-p-smm" data-testid="x-p-huge" aria-labelledby="x-text-title" key={\`x-p-\${i}\`} />; import x from "x-text-editor"; document.getElementById("x-p-" + n)`,
      `// x-p-smm\n/* x-bg-bran */\nconst a = "--x-p-smm var(--x-p-smm) @acme/x-p-smm x_p-md";`,
      `const queue = "x-text-job"; const s = "x-p-sm:hover";`,
      `<p>Write x-p-smm here</p>`,
      `<p className="x-p-own" />; const css = \`.x-p-own { margin: 0 }\``,
    ];
    for (const text of quiet) expect(await fixes(text), text).toEqual([]);
    expect(await reported({ "README.md": "`x-p-smm`", "data.json": `{ "class": "x-p-smm" }`, "src/a.css": `.x-p-mine { } /* x-p-smm */`, "src/A.tsx": `"x-p-mine"` })).toEqual([]);
    expect(await reported({ "src/A.tsx": `<p className="x-p-smm" />` }, { theme: { ...THEME, utilities: undefined } })).toEqual([]);
    // a name of another theme of the project is no mistake of this one
    expect(await reported({ "other.json": JSON.stringify(THEME), "src/A.tsx": `<p className="x-p-smm" />` }, { themes: ["./theme.json", "./other.json"] })).toEqual([]);
  });
  it("one warning a file, with the first line, ten names and the count of the rest", async () => {
    const names = Array.from({ length: 12 }, (_, i) => `x-p-no${i}`);
    const got = await reported({ "src/A.tsx": `\n<p className="${names.join(" ")}" />\n<p className="x-p-no0" />`, "src/B.tsx": `\n\n<p className="x-p-smm" />` });
    expect(got.map((m) => [m.file, m.line, m.level])).toEqual([["src/A.tsx", 2, "warning"], ["src/B.tsx", 3, "warning"]]);
    expect(got[0]!.problem).toContain(`"x-p-no9" (line 2) and 2 more`);
    expect(got[0]!.problem).not.toContain("x-p-no10");
    expect(got[1]!.fix).toBe(`write "x-p-sm"`);
  });
  it("with no prefix only a typo in a class position, and only when the files use the theme", async () => {
    const o = { prefix: "" };
    expect(await fixes(`<p className="p-sm p-smm" />`, o)).toEqual([`p-smm = write "p-sm"`]);
    expect(await fixes(`<p className="p-sm p-4 p-huge p-xl text-xl bg-red-500 hover:p-md md:mt-2" />; const a = "p-smm";`, o)).toEqual([]);
    expect(await fixes(`<p className="p-smm" />`, o)).toEqual([]);
  });
  it("check --list=utilities: by family, with counts, bytes and what is used", () => {
    const dir = project({ "src/A.tsx": `<p className="x-p-sm" />` });
    const run = (...args: string[]): string => execFileSync("node", [join(PKG, "dist", "cli", "bin.cjs"), "check", ...args], { cwd: dir, encoding: "utf8" });
    spawnSync("node", [join(PKG, "dist", "cli", "bin.cjs"), "build"], { cwd: dir });
    const text = run("--list=utilities");
    expect(text).toMatch(/\n {2}spacing {2}\d+ classes, 1 used, \d+\.\d kB printed\n/);
    expect(text).toContain("\n    x-p-sm  used\n");
    expect(text).toContain("\n    x-p-md\n");
    const list = (JSON.parse(run("--list=utilities", "--json")) as { result: { list: { themes: { utilities: { family: string; used: number; bytes: number; classes: { name: string; used: boolean }[] }[] }[] } } }).result.list.themes[0]!.utilities;
    expect(list.map((f) => [f.family, f.used])).toEqual([["spacing", 1], ["colors", 0]]);
    expect(list[0]!.bytes).toBeGreaterThan(0);
    expect(list[0]!.classes.filter((c) => c.used)).toEqual([{ name: "x-p-sm", used: true }]);
  });
});
