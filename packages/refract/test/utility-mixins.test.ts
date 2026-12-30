// `utilities.mixins` (ADR 0007 decision 4, ADR 0004 decision 3): a listed mixin is one class: its name, its rules and their order, the errors, what an app build prints, the counts, the list and the names a file writes.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import type { Rule, ThemeModel } from "../src/adapter";
import { build } from "../src/build";
import type { ScanText } from "../src/build";
import { textOf } from "../src/cli/scan";
import { ref } from "../src/index";
import { build as buildFiles } from "../src/node";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PKG = fileURLToPath(new URL("..", import.meta.url));
const { css } = (await import(pathToFileURL(join(PKG, "..", "refract-css", "dist", "index.esm.js")).href)) as { css: unknown };
const NONE = { adapters: [] as never[], prefix: "x" } as never;
const red = { css: { color: "red" } };
const control = { css: { color: ref("colors.ink"), background: ref("colors.ink") }, states: { hover: { css: { color: ref("colors.brand") } } } };
const THEME: R = {
  format: 2,
  breakpoints: { md: 768 },
  modes: { theme: ["light", "dark"] },
  colors: { ink: "#0e1117", brand: "#6d28d9", mixins: { control, tone: { calm: { css: { color: "blue" } }, loud: red } } },
  typography: { mixins: { text: { label: { css: { fontWeight: 600 } }, title: { css: { fontWeight: 700 } } } } },
  layout: { spacing: { sm: 8, md: 16 } },
  components: { mixins: { "control-box": { vars: { line: "2px" }, css: { borderWidth: { local: "line" } } } }, button: { element: "button", css: { color: ref("colors.ink") } } },
};
const themed = (mixins: string[], more: R = {}, families: R = {}): R => ({ ...THEME, ...more, utilities: { ...families, mixins } });
const rulesOf = (m: ThemeModel | undefined): Rule[] => (m?.rules ?? []).filter((r) => r.owner.path === "utilities.mixins");
const names = (m: ThemeModel | undefined): string[] => [...new Set(rulesOf(m).map((r) => r.owner.name!))];
const run = async (theme: R, config = NONE) => {
  const r = await build(structuredClone(theme) as never, config);
  return { r, said: r.messages.filter((m) => m.level !== "note").map((m) => [m.code, m.path]), rules: rulesOf(r.model) };
};
/** A theme with these colour mixins, the first one listed. */
const one = (mixins: R, more: R = {}): R => themed([`colors.mixins.${Object.keys(mixins)[0]!}`], { ...more, colors: { ...THEME["colors"], mixins } });

describe("the classes", () => {
  it("named by the path without mixins, a foundation's and a component's; every rule carries the class", async () => {
    const { said, r, rules } = await run(themed(["components.mixins.control-box", "typography.mixins.text.label", "colors.mixins.control"]));
    expect(said).toEqual([]);
    expect(names(r.model)).toEqual(["x-colors-control", "x-typography-text-label", "x-components-control-box"]);
    expect(rules.slice(0, 2).map((x) => [x.owner, x.band])).toEqual([
      [{ kind: "utility", path: "utilities.mixins", name: "x-colors-control", selector: ".x-colors-control" }, "base"],
      [{ kind: "utility", path: "utilities.mixins", name: "x-typography-text-label", selector: ".x-typography-text-label" }, "base"],
    ]);
    expect(rules.map((x) => x.order)).toEqual(rules.map((_, i) => i));
    expect(rules.find((x) => x.owner.name === "x-components-control-box")!.declarations.map((d) => d.property).sort()).toEqual(["--components.mixins.control-box.line", "borderWidth"]);
  });
  it("a group is every mixin below it, a mixin listed twice is one class; `tone` does not take `tones`", async () => {
    const { said, r, rules } = await run(themed(["colors.mixins.tone", "colors.mixins.tone.loud", "colors.mixins.tone"], { colors: { ...THEME["colors"], mixins: { ...THEME["colors"].mixins, tones: red } } }));
    expect(said).toEqual([]);
    expect(names(r.model)).toEqual(["x-colors-tone-calm", "x-colors-tone-loud"]);
    expect(rules).toHaveLength(2);
  });
  it("with no theme prefix, and from a parent theme", async () => {
    expect(names((await build(themed(["colors.mixins.control"]) as never, { adapters: [], prefix: "" } as never)).model)).toEqual(["colors-control"]);
    const child = await run({ format: 2, extends: themed(["colors.mixins.control"]), colors: { mixins: { own: red } }, utilities: { mixins: ["colors.mixins.own"] } });
    expect(child.said).toEqual([]);
    expect(names(child.r.model)).toContain("x-colors-own");
  });
  it("a path that names nothing is an error with the nearest name", async () => {
    const { r } = await run(themed(["colors.mixins.contrl"]));
    expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path, m.fix])).toEqual([["ref.unknown-mixin", "utilities.mixins[0]", 'did you mean "colors.mixins.control"?']]);
  });
});

describe("the order", () => {
  it("before the property classes of a layer, in the theme's order whatever the list's; a class's rules stay together", async () => {
    const mixins = ["colors.mixins.tone.loud", "colors.mixins.tone.calm", "colors.mixins.control"];
    const { r, said } = await run(themed(mixins, {}, { colors: { states: ["hover"] }, spacing: { at: ["md"] } }));
    expect(said).toEqual([]);
    const all = r.model!.rules.filter((x) => x.owner.kind === "utility");
    expect(all.map((x) => x.order)).toEqual(all.map((_, i) => i));
    for (const band of ["base", "interactive"]) {
      const own = all.filter((x) => x.band === band);
      const last = own.map((x) => x.owner.path === "utilities.mixins").lastIndexOf(true);
      expect(own.slice(0, last + 1).every((x) => x.owner.path === "utilities.mixins")).toBe(true);
      expect(own.length).toBeGreaterThan(last + 1);
    }
    expect(names(r.model)).toEqual(["x-colors-control", "x-colors-tone-calm", "x-colors-tone-loud"]);
    // each rule its own tier
    const tiers = rulesOf(r.model).map((x) => x.tier);
    expect(new Set(tiers).size).toBe(tiers.length);
  });
  it("a visitor's setting comes after every band", async () => {
    const { rules } = await run(one({ calm: { css: { color: "red" }, states: { disabled: { css: { color: "gray" } } }, when: [{ if: { env: ["reduced-motion"] }, css: { transition: "none" } }] } }));
    expect(rules.map((x) => [x.band, Object.keys(x.condition)])).toEqual([["base", []], ["invalid-disabled", ["state"]], ["base", ["env"]]]);
  });
});

describe("what a mixin may hold", () => {
  const moded = { css: { color: "red" }, when: [{ if: { mode: { theme: "dark" } }, css: { color: "blue" } }] };
  it("a mode condition is a rule of the class, with no warning; a part that uses the mixin still has its own", async () => {
    const alone = await run(one({ moded }));
    expect(alone.said).toEqual([]);
    expect(alone.rules.map((x) => x.condition)).toEqual([{}, { mode: { theme: "dark" } }]);
    const parts = { components: { b: { use: ["colors.mixins.moded"] } } };
    expect((await run(one({ moded }, parts))).said).toEqual([["build.not-yet", "colors.mixins.moded.when[0]"]]);
    // through another mixin
    expect((await run(one({ outer: { use: ["colors.mixins.moded"] }, moded }))).said).toEqual([]);
  });
  it("a token with a value per mode is read as in a part", async () => {
    const { said, rules } = await run(themed(["colors.mixins.surface"], { colors: { ...THEME["colors"], surface: ["#ffffff", "#000000"], mixins: { surface: { css: { background: ref("colors.surface") } } } } }));
    expect(said).toEqual([]);
    expect(rules.map((x) => x.declarations[0]!.value)).toEqual([{ kind: "ref", path: "colors.surface" }]);
  });
  it("an axis, or a part by its short name, is an error at the list: a class belongs to no component", async () => {
    const { r } = await run(themed(["components.mixins.soft"], { components: { mixins: { soft: { css: { color: "red" }, when: [{ if: { axis: { kind: "soft" } }, css: { color: "blue" } }, { if: { within: { part: "icon", state: "hover" } }, css: { color: "blue" } }] } } } }));
    expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path])).toEqual([["build.axis-unknown", "utilities.mixins[0]"], ["build.part-unknown", "utilities.mixins[0]"]]);
    for (const m of r.messages.filter((x) => x.level === "error")) {
      expect(m.problem).toContain("x-components-soft");
      expect(m.problem).not.toContain("components.x-");
      expect(m.fix).toContain("a class belongs to no component");
    }
  });
  it("a variable that nothing in the mixin sets is an error", async () => {
    const { r } = await run(themed(["components.mixins.un"], { components: { mixins: { un: { css: { width: { local: "w" } } } } } }));
    expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path])).toEqual([["ref.local-unset", "utilities.mixins[0]"]]);
  });
  it("what is wrong inside a mixin that a part uses too is said once", async () => {
    const cycle = await run(one({ a: { use: ["colors.mixins.b"] }, b: { use: ["colors.mixins.a"] } }, { components: { c: { use: ["colors.mixins.a"] } } }));
    expect(cycle.said.filter(([c]) => c === "build.mixin-cycle")).toHaveLength(1);
  });
});

describe("one name, one class", () => {
  const clash = async (theme: R) => (await run(theme)).r.messages.filter((m) => m.code === "name.clash").map((m) => [m.path, m.problem]);
  it("a component, a part, another mixin and a utility: the error names both", async () => {
    const problem = (name: string, was: string, path: string) => `the class "${name}" would be printed for ${was} and for ${path}`;
    expect(await clash(themed(["colors.mixins.control"], { components: { "colors-control": red } }))).toEqual([["utilities.mixins[0]", problem("x-colors-control", "components.colors-control", "colors.mixins.control")]]);
    expect(await clash(themed(["colors.mixins.control"], { components: { colors: { parts: { root: red, control: red } } } }))).toEqual([["utilities.mixins[0]", problem("x-colors-control", "components.colors.parts.control", "colors.mixins.control")]]);
    expect(await clash(themed(["colors.mixins.tone"], { colors: { ...THEME["colors"], mixins: { "tone-a": red, tone: { a: red } } } }))).toEqual([]);
    expect(await clash(themed(["colors.mixins"].map((x) => `${x}.tone`).concat("colors.mixins.tone-a"), { colors: { ...THEME["colors"], mixins: { "tone-a": red, tone: { a: red } } } }))).toEqual([["utilities.mixins[0]", problem("x-colors-tone-a", "colors.mixins.tone-a", "colors.mixins.tone.a")]]);
  });
});

const textFrom = (text: string): ScanText => {
  const t = textOf("a.tsx", text, "x-");
  return { files: 1, classes: new Set(t.classes), has: (n) => t.classes.includes(n), word: (w) => t.words.includes(w) };
};
describe("what prints, and the counts", () => {
  const theme = (more: R = {}): R => themed(["colors.mixins.control", "colors.mixins.tone"], {}, { spacing: true, ...more });
  const app = async (text: string | undefined, t = theme(), config: R = {}) => {
    const r = await build(t as never, { prefix: "x", adapters: ["css"], ...config } as never, { adapters: { css }, packageJson: { name: "app" }, ...(text !== undefined && { scan: { files: 1, vars: [], text: () => textFrom(text) } }) } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const sheet = r.outputs["css"]!["theme.css"] as string;
    return { r, classes: [...new Set([...sheet.matchAll(/\.x-([\w-]+)/g)].map((m) => m[1]!))].filter((c) => c !== "button") };
  };
  it("an app prints the ones it writes, with all their rules, and those keep names; a class with several rules counts once", async () => {
    const { r, classes } = await app(`"x-colors-control x-p-sm"`);
    expect(classes).toEqual(["colors-control", "p-sm"]);
    const all = new Set(r.model!.rules.flatMap((x) => (x.owner.kind === "utility" ? [x.owner.name] : [])));
    expect(r.summary!.classes).toEqual([{ instance: "css", kept: 2, total: all.size }]);
    expect((r.outputs["css"]!["theme.css"] as string)).toContain(".x-colors-control:where(:hover)");
    const kept = await app(`"x-p-sm"`, theme({ keep: ["colors-tone-loud"] }));
    expect(kept.classes).toEqual(["colors-tone-loud", "p-sm"]);
    expect(kept.r.messages.filter((m) => m.code === "value.utility-keep-unknown")).toEqual([]);
    expect((await app(`"x-p-sm"`, theme({ keep: ["colors-contrl"] }))).r.messages.filter((m) => m.code === "value.utility-keep-unknown").map((m) => m.fix)).toEqual(['write "colors-control", or remove it']);
  });
  it("without a scan, and in a published theme, all of them print", async () => {
    for (const config of [{}, { package: "@acme/theme" }]) expect((await app(undefined, theme(), config)).classes).toEqual(expect.arrayContaining(["colors-control", "colors-tone-calm", "colors-tone-loud", "p-sm"]));
  });
  it("the summary has them as the family mixins, plain", async () => {
    const { r } = await app(undefined, themed(["colors.mixins.control", "colors.mixins.tone"]));
    const u = r.summary!.css![0]!.utilities!;
    expect([u.classes, u.plain.classes, u.prefixed.classes, Object.keys(u.families), u.families["mixins"]!.plain.classes]).toEqual([3, 3, 0, ["mixins"], 3]);
    expect(u.plain.raw).toBe(u.families["mixins"]!.plain.raw);
  });
  it("the manifest gets no list of them, and no key", async () => {
    const read = async (t: R) => JSON.parse((await app(undefined, t)).r.files["manifest.json"] as string) as R;
    const [a, b] = [await read(theme()), await read({ ...THEME, utilities: { spacing: true } })];
    expect(Object.keys(a)).toEqual(Object.keys(b));
    expect(a["utilities"]).toEqual(b["utilities"]);
  });
});

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
function project(text: string, theme: R, prefix = "x"): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-mixins-"));
  dirs.push(dir);
  const put = (f: string, t: string): void => (mkdirSync(dirname(join(dir, f)), { recursive: true }), writeFileSync(join(dir, f), t));
  put("package.json", JSON.stringify({ name: "app", private: true, type: "module" }));
  put("theme.json", JSON.stringify(theme));
  put("refract.config.json", JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], prefix }));
  put("src/A.tsx", text);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  return dir;
}
describe("a name in the app's files", () => {
  const theme = themed(["colors.mixins.control", "typography.mixins.size", "components.mixins.control-box"], { typography: { mixins: { size: { sm: { css: { fontWeight: 600 } }, lg: { css: { fontWeight: 700 } } } } } }, { colors: { states: ["hover"] } });
  const fixes = async (text: string, t = theme, prefix = "x"): Promise<string[]> =>
    (await buildFiles({ cwd: project(text, t, prefix) })).messages.filter((m) => m.code === "value.utility-class-unknown").flatMap((m) => m.names!.map((n) => `${n.name} = ${n.fix}`));
  it("the class itself says nothing, a typo names it, a step no mixin has says so", async () => {
    expect(await fixes(`<p className="x-colors-control x-typography-size-sm x-components-control-box" />`)).toEqual([]);
    expect(await fixes(`<p className="x-colors-contrl" />`)).toEqual([`x-colors-contrl = write "x-colors-control"`]);
    expect(await fixes(`<p className="x-typography-size-xl" />`)).toEqual(["x-typography-size-xl = no listed mixin has that name: write a class of the theme (refract check --list=utilities lists them)"]);
  });
  it("a prefix on one, listed by a family or not: a mixin class takes none", async () => {
    const say = (c: string) => `${c} = a mixin class takes no prefix: write "x-colors-control", or put the condition in the mixin`;
    expect(await fixes(`<p className="x-md:colors-control x-hover:colors-control" />`)).toEqual([say("x-hover:colors-control"), say("x-md:colors-control")]);
    expect(await fixes(`<p className="md:colors-control" />`, theme, "")).toEqual([`md:colors-control = a mixin class takes no prefix: write "colors-control", or put the condition in the mixin`]);
    // the state of a selector after it is that class
    expect(await fixes(`<p className="x-colors-control:hover" />`)).toEqual([]);
  });
  it("one built from parts is not found", async () => {
    expect(await fixes('<p className={"x-typography-size-" + s} />')).toEqual([`x-typography-size- = a name built from parts is not found: write the names whole, or list them in utilities.keep without the theme prefix, as "typography-size-sm"`]);
  });
});

describe("check --list=utilities", () => {
  const cli = (dir: string, ...args: string[]): string => execFileSync("node", [join(PKG, "dist", "cli", "bin.cjs"), "check", ...args], { cwd: dir, encoding: "utf8" });
  it("a mixins line, a line a domain; with a filter, every declaration under its condition", () => {
    const dir = project(`<p className="x-colors-control" />`, themed(["colors.mixins", "components.mixins"].flatMap((d) => (d === "colors.mixins" ? [`${d}.control`, `${d}.tone`] : [`${d}.control-box`])), {}, { spacing: true }));
    const text = cli(dir, "--list=utilities");
    expect(text).toMatch(/\n {2}mixins {2}4 classes, 1 used, \d+\.\d kB printed\n/);
    expect(text).toContain("\n    colors-  control tone-calm tone-loud   1 used\n");
    expect(text).toContain("\n    components-  control-box\n");
    const some = cli(dir, "--list=utilities", "colors-");
    expect(some).toContain("\n    x-colors-control  color: var(--x-color-ink); background: var(--x-color-ink); hover { color: var(--x-color-brand) }  used\n");
    expect(some).toContain("\n    x-colors-tone-loud  color: red\n");
    expect(cli(dir, "--list=utilities", "components-")).toContain("border-width: var(--x-components-mixins-control-box-line)");
    const every = project("", themed(["colors.mixins.all"], { containers: { card: { sizes: { md: 440 } } }, colors: { ...THEME["colors"], mixins: { all: { at: { md: red }, states: { focusVisible: red }, when: [{ if: { container: { card: "md" } }, ...red }, { if: { mode: { theme: "dark" } }, ...red }, { if: { env: [{ dir: "rtl" }], aria: "busy" }, ...red }, { if: { within: { part: "button.root", state: "hover" } }, ...red }], pseudo: { before: { css: { content: '""' } } } } } } }));
    const line = cli(every, "--list=utilities", "colors-");
    for (const words of ["md {", "focus-visible {", "@card/md {", "theme=dark {", "aria-busy:rtl {", "within(button.root:hover) {", "::before {"]) expect(line).toContain(` ${words} `);
    const list = (JSON.parse(cli(dir, "--list=utilities", "colors-", "--json")) as R)["result"].list.themes[0].utilities;
    expect(list[0].classes[0]).toEqual({ name: "x-colors-control", css: "color: var(--x-color-ink); background: var(--x-color-ink); hover { color: var(--x-color-brand) }", used: true });
  });
});
