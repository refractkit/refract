// Step 196 (M1.T8.S7) and its review fixes (Q1094-Q1096): `refract explain`, through core's own bin with this package installed into a temp project by symlink (as the audit tests do).
// Needs both packages built (`pnpm -r build`): without the builds the tests fail, they do not skip. Temp projects under the OS temp dir, removed afterwards.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { explain, nearest } from "../src/explain";

const TOOLS = join(__dirname, "..");
const CORE = join(TOOLS, "..", "refract");
const CSS = join(TOOLS, "..", "refract-css");
const BIN = join(CORE, "dist", "cli", "bin.js");
const made: string[] = [];
beforeAll(() => {
  expect(existsSync(BIN), "run pnpm -r build first (core's dist/cli/bin.js)").toBe(true);
  expect(existsSync(join(TOOLS, "dist", "bin.js")), "run pnpm -r build first (tools' dist/bin.js)").toBe(true);
});
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const project = (files: Record<string, string>, config: unknown = { prefix: "acme", adapters: [{ use: "css" }] }): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-explain-"));
  made.push(dir);
  const all: Record<string, string> = { "package.json": JSON.stringify({ name: "app", devDependencies: { "@refractkit/tools": "*" } }), "refract.config.json": JSON.stringify(config), ...files };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  symlinkSync(CORE, join(dir, "node_modules", "@theme-registry", "refract"), "dir");
  symlinkSync(CSS, join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(TOOLS, join(dir, "node_modules", "@refractkit", "tools"), "dir");
  return dir;
};
const run = (cwd: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, [BIN, "explain", ...args], { cwd, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
type A = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** `--json`: `env` is the envelope as printed; `j` is its `result` with `ok`, `messages` and `findings` beside it (what these tests read). */
const json = (cwd: string, ...args: string[]): { code: number | null; j: A; env: A } => {
  const r = run(cwd, "--json", ...args);
  const env = JSON.parse(r.out) as A;
  return { code: r.code, j: { ok: env["ok"], messages: env["messages"], findings: env["findings"], ...env["result"] }, env };
};

// a [light, dark] role, an alias of it, a part that reads them, a kind axis, hover, pressed, disabled and a duration
const THEME = JSON.stringify({
  format: 2,
  colors: { surface: ["#ffffff", "#16181d"], ink: ["#111111", "#eeeeee"], wash: ["#f0f0f0", "#222222"], fg: "{colors.ink}", unused: "#abcdef" },
  animation: { duration: { fast: 100 } },
  components: {
    button: {
      axes: { kind: { solid: {}, soft: { css: { background: "{colors.wash}" }, states: { hover: { css: { background: "{colors.surface}" } } } } } },
      parts: {
        root: {
          element: "button",
          css: { color: "{colors.fg}", background: "{colors.surface}", transitionDuration: "{animation.duration.fast}" },
          states: { hover: { css: { background: "{colors.wash}" } }, pressed: { css: { background: "{colors.ink}" } }, disabled: { css: { color: "{colors.wash}" } } },
        },
        icon: { css: { width: "1em" } },
      },
    },
  },
});
// a part declaration that depends on a mode: a generated `--_…` variable; a component-local variable; a padded mode
const MODED = JSON.stringify({
  format: 2,
  modes: { density: ["comfortable", "compact"] },
  layout: { spacing: { sm: 8, xs: 4 } },
  components: { card: { parts: { root: { css: { padding: "{layout.spacing.sm}" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "{layout.spacing.xs}" } }] } } } },
});
// an island: its own file extends the theme and changes a colour
const ISLAND_CONFIG = { prefix: "acme", themes: [{ name: "main", theme: "./main.ts" }, { name: "blue", theme: "./blue.ts", route: "island" }], adapters: [{ use: "css" }] };
const islandProject = (): string =>
  project(
    {
      "main.ts": `import { ref } from "@theme-registry/refract";\nexport default ${THEME.replace(/"\{([\w.-]+)\}"/g, 'ref("$1")')};\n`,
      "blue.ts": `import main from "./main.ts";\nexport default { extends: main, colors: { ink: ["#0000ff", "#8888ff"] } };\n`,
    },
    ISLAND_CONFIG,
  );

describe("refract explain: a variable (acceptance 1)", () => {
  const dir = project({ "theme.json": THEME });
  it("the default value, the [theme=dark] line with its value and source path, and the parts that read it with property and band", () => {
    const r = run(dir, "--variable", "--acme-color-surface");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^--acme-color-surface = #ffffff \(defaults\) {2}from colors\.surface$/m);
    expect(r.out).toMatch(/^\[theme=dark\] {2}#16181d {2}from colors\.surface$/m);
    expect(r.out).toMatch(/^ {2}button\.root {2}background {2}band base$/m);
    expect(r.out).toMatch(/^ {2}button\.root {2}background {2}band interactive {2}\[hover,not disabled,kind=soft\]$/m);
  });
  it("without the prefix and without the dashes it is the same answer", () => {
    const a = run(dir, "--variable", "--acme-color-surface").out;
    expect(run(dir, "--variable", "color-surface").out).toBe(a);
    expect(run(dir, "--variable=acme-color-surface").out).toBe(a);
  });
  it("the source of a mode cell is the raw-theme path of the entry that holds there, when it is written as a mode table", () => {
    const theme = JSON.stringify({ format: 2, colors: { surface: { base: "#ffffff", modes: { theme: { dark: "#16181d" } } } } });
    const r = run(project({ "theme.json": theme }), "--variable", "color-surface");
    expect(r.out).toMatch(/^\[theme=dark\] {2}#16181d {2}from colors\.surface\.modes\.theme\.dark$/m);
  });
  it("an alias is followed to the entry that holds the value (via), and its readers are the parts at the end of the chain, each with the chain", () => {
    const fg = run(dir, "--variable", "color-fg").out;
    expect(fg).toMatch(/^--acme-color-fg = #111111 \(defaults\) {2}from colors\.ink {2}via colors\.ink$/m);
    expect(fg).toMatch(/^\[theme=dark\] {2}#eeeeee {2}from colors\.ink {2}via colors\.ink$/m);
    expect(fg).toMatch(/^ {2}button\.root {2}color {2}band base$/m);
    const ink = run(dir, "--variable", "color-ink").out;
    expect(ink).toMatch(/^ {2}token colors\.fg$/m);
    expect(ink).toMatch(/^ {2}button\.root {2}color {2}band base {2}via colors\.fg$/m);
    expect(ink).toMatch(/^ {2}button\.root {2}background {2}band selected {2}\[pressed\]$/m);
  });
  it("a variable nothing reads says so", () => {
    expect(run(dir, "--variable", "color-unused").out).toMatch(/^read by nothing: no part or token reads it$/m);
  });
  it("--mode names the cell: the given modes, the others at their defaults, and says so; a mode the token does not vary by is listed", () => {
    const theme = JSON.stringify({ format: 2, modes: { tone: ["plain", "loud"] }, colors: { x: { base: ["#ffffff", "#16181d"], modes: { tone: { loud: ["#ff0000", "#aa0000"] } } } } });
    const d = project({ "theme.json": theme });
    const r = run(d, "--variable", "color-x", "--mode", "theme=dark");
    expect(r.out.split("\n")[0]).toMatch(/^--acme-color-x in theme=dark, others at defaults \(tone\) = #16181d {2}from colors\.x\.base$/);
    expect(r.out).not.toMatch(/\(defaults\) {2}from/);
    expect(run(d, "--variable", "color-x", "--mode", "theme=dark", "--mode", "tone=loud").out.split("\n")[0]).toMatch(/^--acme-color-x in theme=dark,tone=loud = #aa0000 {2}from /);
  });
});

describe("refract explain: a class and a selector (acceptance 2)", () => {
  const dir = project({ "theme.json": THEME });
  it("a selector with an axis attribute and :hover: the part, the context, the winning background with its source path, grouped by band with the non-base band first", () => {
    const r = run(dir, '.acme-button[data-acme-button-kind="soft"]:hover');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/-> {2}button\.root$/m);
    expect(r.out).toMatch(/^context {2}\[kind=soft,hover\]$/m);
    expect(r.out).toMatch(/^ {2}background-color {2}#ffffff {2}from components\.button\.axes\.kind\.soft\.states\.hover/m);
    expect(r.out.indexOf("band interactive")).toBeGreaterThan(-1);
    expect(r.out.indexOf("band interactive")).toBeLessThan(r.out.indexOf("band base"));
    expect(r.out).not.toMatch(/ignored/);
  });
  it("properties print as CSS names and a time keeps its unit; --property filters (a name or its family)", () => {
    const r = run(dir, "--class", "acme-button");
    expect(r.out).toMatch(/^ {2}transition-duration {2}100ms {2}from components\.button\.parts\.root {2}\(reads animation\.duration\.fast\)$/m);
    const only = run(dir, "--class", "acme-button", "--property", "background");
    expect(only.out).toMatch(/background-color/);
    expect(only.out).not.toMatch(/transition-duration/);
  });
  it("--state hover on --class gives the same declarations", () => {
    const sel = run(dir, ".acme-button:hover").out.split("\n").slice(1).join("\n");
    const cls = run(dir, "--class", "acme-button", "--state", "hover").out.split("\n").slice(1).join("\n");
    expect(cls).toBe(sel);
    expect(cls).toMatch(/background-color {2}#f0f0f0 {2}from components\.button\.parts\.root\.states\.hover/);
  });
  it("the selectors the build prints for states: [aria-pressed=\"true\"], the disabled list, hover with :not(disabled)", () => {
    const pressed = run(dir, '.acme-button:where([aria-pressed="true"])');
    expect(pressed.out).toMatch(/^context {2}\[pressed\]$/m);
    expect(pressed.out).toMatch(/^band selected$/m);
    expect(pressed.out).toMatch(/background-color {2}#111111 {2}from components\.button\.parts\.root\.states\.pressed/);
    const disabled = run(dir, '.acme-button:where(:disabled, [disabled], [aria-disabled="true"])');
    expect(disabled.out).toMatch(/^context {2}\[disabled\]$/m);
    expect(disabled.out).toMatch(/^band invalid-disabled$/m);
    const hover = run(dir, '.acme-button:where(:hover:not(:disabled, [disabled], [aria-disabled="true"]))');
    expect(hover.out).toMatch(/^context {2}\[hover\]$/m);
    for (const r of [pressed, disabled, hover]) expect(r.out).not.toMatch(/ignored/);
  });
  it("a mode attribute on an ancestor sets the mode; an unknown pseudo-class, a tag and :not() of something else are listed under ignored", () => {
    const r = run(dir, '[data-acme-theme=dark] button.acme-button:hover:foo:not(.x)');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^context {2}\[theme=dark,hover\]$/m);
    expect(r.out).toMatch(/^ignored: .*:foo/m);
    expect(r.out).toMatch(/^ignored: .*:not\(\.x\)/m);
    expect(r.out).toMatch(/^ignored: .*button/m);
  });
  it("an axis value the axis does not have is ignored, not guessed", () => {
    const r = run(dir, '.acme-button[data-acme-button-kind="bogus"]');
    expect(r.out).toMatch(/^ignored: \[data-acme-button-kind="bogus"\] \(not a value of kind\)$/m);
    expect(r.out).toMatch(/^context {2}\(defaults\)$/m);
  });
  it("a selector list answers each selector; + and ~ are siblings, listed as ignored, never ancestry; ancestors show their states", () => {
    const list = run(dir, ".acme-button:hover, .acme-button-icon");
    expect(list.out.match(/-> {2}button\./g)).toHaveLength(2);
    const sib = run(dir, ".acme-button + .acme-button-icon");
    expect(sib.out).toMatch(/^ignored: \.acme-button \(a sibling combinator \+ is not ancestry\)$/m);
    expect(sib.out).toMatch(/^context {2}\(defaults\)$/m);
    const anc = run(dir, ":where(.acme-button:hover) .acme-button-icon");
    expect(anc.out).toMatch(/^context {2}\(defaults\) {2}in button\.root\[hover\]$/m);
  });
  it("a class list answers each class, as --class or as the bare argument; the one that is none is named (a warning, exit 0) after the others are answered", () => {
    const a = run(dir, "--class", "acme-button acme-button-icon");
    expect(a.code).toBe(0);
    expect(a.out.match(/-> {2}button\./g)).toHaveLength(2);
    expect(run(dir, "acme-button acme-button-icon").out).toBe(a.out);
    const miss = run(dir, "--class", "acme-button acme-buton");
    expect(miss.code).toBe(0);
    expect(miss.out).toMatch(/-> {2}button\.root/);
    expect(miss.err).toMatch(/no class called acme-buton/);
  });
  it("an unknown state lists at most eight names", () => {
    const r = run(dir, "--class", "acme-button", "--state", "nope");
    const line = r.out.split("\n").find((l) => l.startsWith("ignored:"))!;
    expect(line).toMatch(/the states are (?:[\w-]+, ){8}…\)/);
  });
});

describe("refract explain: generated names, errors, --json, --mode (acceptance 3)", () => {
  it("a generated --_… variable names its part, property and mode table, with the tokens the cells read, from the manifest's variables", () => {
    const dir = project({ "theme.json": MODED }, { prefix: "df", adapters: [{ use: "css" }] });
    const css = run(dir, "--variable", "--_df-card-root-padding");
    expect(css.code).toBe(0);
    expect(css.out).toMatch(/^--_df-card-root-padding {2}generated for card\.root, property padding; it switches by density$/m);
    expect(css.out).toMatch(/^\[density=compact\] {2}4px \(layout\.spacing\.xs\) {2}from components\.card\.parts\.root\.when\[0\]/m);
    expect(css.out).toMatch(/^tokens {2}layout\.spacing\.xs, layout\.spacing\.sm$/m);
    expect(json(dir, "--variable", "_df-card-root-padding").j.answers[0].generated).toMatchObject({ kind: "part-variable", part: "card.root", property: "padding", css: "padding", modes: ["density"] });
  });
  it("a component-local variable names its path and the token it reads", () => {
    const theme = JSON.stringify({ format: 2, layout: { spacing: { md: 12 } }, components: { card: { parts: { root: { vars: { pad: "{layout.spacing.md}" }, css: { padding: { local: "pad" } } } } } } });
    const r = run(project({ "theme.json": theme }), "--variable", "--acme-card-pad");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^--acme-card-pad {2}a component-local variable, components\.card\.pad, reading layout\.spacing\.md$/m);
  });
  it("a mode toggle names its mode, value and attribute and the tokens that vary by it", () => {
    const r = run(project({ "theme.json": THEME }), "--variable", "acme-theme-dark");
    expect(r.out).toMatch(/^--acme-theme-dark {2}the toggle of the mode theme = dark, set by data-acme-theme/m);
    expect(r.out).toMatch(/tokens that vary by theme {2}colors\.surface, colors\.ink, colors\.wash/);
  });
  it("an unknown name exits 2 with the nearest names and the theme; a global element says it is not explainable yet", () => {
    const dir = project({ "theme.json": THEME });
    const v = run(dir, "--variable", "--acme-color-surfce");
    expect(v.code).toBe(2);
    expect(v.err).toMatch(/no variable called --acme-color-surfce in the theme /);
    expect(v.err).toMatch(/nearest: --acme-color-surface/);
    const c = run(dir, "--class", "acme-buton");
    expect(c.code).toBe(2);
    expect(c.err).toMatch(/nearest: acme-button/);
    const s = run(dir, ".nothing-here");
    expect(s.code).toBe(2);
    expect(s.err).toMatch(/no class called \.nothing-here/);
    const j = json(dir, "--class", "acme-buton");
    expect(j.code).toBe(2);
    expect(j.j).toMatchObject({ ok: false });
    expect(j.env.messages.find((m: A) => m.code === "cli.usage").fix).toContain("nearest: acme-button");
    expect("result" in j.env).toBe(false);
    const g = project({ "theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" }, globals: { elements: { body: { css: { color: "{colors.ink}" } } } } }) });
    const body = run(g, "body");
    expect(body.code).toBe(2);
    expect(body.err).toMatch(/body is a global element of the theme: global elements are not explainable yet/);
  });
  it("--json: one answer of each kind, exact shapes", () => {
    const dir = project({ "theme.json": THEME });
    const v = json(dir, "--variable", "color-surface").env.result;
    expect(v).toEqual({
      themes: [{ theme: "theme", built: true }],
      answers: [
        {
          theme: "theme",
          target: { kind: "variable", text: "--acme-color-surface", matched: [{ kind: "token", path: "colors.surface" }] },
          context: { axes: {}, states: [], aria: {}, modes: {}, ancestors: [] },
          value: "#ffffff",
          from: { source: "colors.surface" },
          cells: [{ when: { theme: "dark" }, value: "#16181d", source: "colors.surface" }],
          readers: [
            { kind: "part", name: "button.root", property: "background", css: "background", band: "base", when: {}, source: "components.button.parts.root" },
            { kind: "part", name: "button.root", property: "background", css: "background", band: "interactive", when: { states: ["hover"], not: ["disabled"], axes: { kind: "soft" } }, source: "components.button.axes.kind.soft.states.hover" },
          ],
        },
      ],
    });
    const t = json(dir, "--variable", "acme-theme-dark").j.answers[0];
    expect(t).toEqual({
      theme: "theme",
      target: { kind: "variable", text: "--acme-theme-dark", matched: [{ kind: "mode", mode: "theme" }] },
      context: { axes: {}, states: [], aria: {}, modes: {}, ancestors: [] },
      tokens: ["colors.surface", "colors.ink", "colors.wash", "colors.fg"],
      generated: { kind: "toggle", mode: "theme", value: "dark", attribute: "data-acme-theme", default: "light", values: ["light", "dark"] },
    });
    const g = json(project({ "theme.json": MODED }, { prefix: "df", adapters: [{ use: "css" }] }), "--variable", "--_df-card-root-padding").j.answers[0];
    expect(g).toEqual({
      theme: "theme",
      target: { kind: "variable", text: "--_df-card-root-padding", matched: [{ kind: "part", part: "card.root" }] },
      context: { axes: {}, states: [], aria: {}, modes: {}, ancestors: [] },
      part: "card.root",
      cells: [{ when: { density: "compact" }, value: "4px (layout.spacing.xs)", source: "components.card.parts.root.when[0].css.padding" }],
      tokens: ["layout.spacing.xs", "layout.spacing.sm"],
      generated: { kind: "part-variable", part: "card.root", property: "padding", css: "padding", modes: ["density"], base: "8px (layout.spacing.sm)" },
      readers: [{ kind: "part", name: "card.root", property: "padding", css: "padding", band: "base", when: {}, source: "components.card.parts.root" }],
    });
    const c = json(dir, ".acme-button:hover", "--mode", "theme=dark", "--property", "background").j.answers[0];
    expect(c).toEqual({
      theme: "theme",
      target: { kind: "selector", text: ".acme-button:hover", matched: [{ kind: "part", part: "button.root" }] },
      context: { axes: {}, states: ["hover"], aria: {}, modes: { theme: "dark" }, ancestors: [] },
      part: "button.root",
      declarations: [{ property: "backgroundColor", css: "background-color", value: "#222222", source: "components.button.parts.root.states.hover", band: "interactive", token: { path: "colors.wash", when: { theme: "dark" } } }],
    });
  });
  it("--json is the one envelope: success (exit 0), a failure (exit 1), a usage error (exit 2)", () => {
    const keys = ["refract", "command", "ok", "counts", "messages", "findings", "result"];
    const dir = project({ "theme.json": THEME });
    const ok = json(dir, "--variable", "color-surface");
    expect(ok.code).toBe(0);
    expect(Object.keys(ok.env)).toEqual(keys);
    // every message of the project load: the notes and warnings count too
    const all = [...ok.env.messages, ...ok.env.findings];
    expect(ok.env).toMatchObject({ command: "explain", ok: true, findings: [] });
    expect(ok.env.counts).toEqual({ error: 0, warning: all.filter((m: A) => m.level === "warning").length, note: all.filter((m: A) => m.level === "note").length });
    expect(ok.env.refract).toBe((JSON.parse(readFileSync(join(CORE, "package.json"), "utf8")) as { version: string }).version);
    expect(Object.keys(ok.env.result)).toEqual(["themes", "answers"]);

    const broken = json(project({ "theme.json": "{ not json" }, { prefix: "acme", adapters: [{ use: "css" }] }), "--class", "acme-button");
    expect(broken.code).toBe(1);
    expect(Object.keys(broken.env)).toEqual(keys);
    expect(broken.env.ok).toBe(false);
    expect(broken.env.result).toMatchObject({ answers: [] });
    expect(broken.env.counts.error).toBe([...broken.env.messages, ...broken.env.findings].filter((m: A) => m.level === "error").length);
    expect(broken.env.counts.error).toBeGreaterThan(0);

    const usage = json(dir, "--class", "a", "--variable", "b");
    expect(usage.code).toBe(2);
    expect(Object.keys(usage.env)).toEqual(["refract", "command", "ok", "counts", "messages", "findings"]);
    expect(usage.env).toMatchObject({ command: "explain", ok: false, counts: { error: 1, warning: 0, note: 0 }, findings: [] });
    expect(usage.env.messages[0].code).toBe("cli.usage");
    expect("result" in usage.env).toBe(false);
  });
  it("--json: a partly matched class list answers the rest (exit 0): a warning per unmatched name, result.nearest; nothing matched is exit 2 with no result", () => {
    const dir = project({ "theme.json": THEME });
    const r = json(dir, "--class", "acme-button acme-buton");
    expect(r.code).toBe(0);
    expect(r.env).toMatchObject({ ok: true, counts: { error: 0 } });
    expect(r.env.messages.filter((m: A) => m.code === "cli.usage" && m.level === "warning")).toHaveLength(1);
    expect(r.env.result.answers).toHaveLength(1);
    expect(r.env.result.nearest).toEqual(["acme-button"]);
    expect(r.env.messages.find((m: A) => m.code === "cli.usage")).toMatchObject({ level: "warning", fix: "nearest: acme-button" });
    expect(Object.keys(r.env.result)).toEqual(["themes", "answers", "nearest"]);
    const none = json(dir, "--class", "acme-buton");
    expect(none.code).toBe(2);
    expect("result" in none.env).toBe(false);
  });
  it("--json: a theme with an error makes the exit 1 and ok false, the answers of the themes that built kept (counts and ok agree)", () => {
    const dir = project({ "a.json": THEME, "b.json": "{ not json" }, { prefix: "acme", themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: [{ use: "css" }] });
    const r = json(dir, "--class", "acme-button");
    expect(r.code).toBe(1);
    expect(r.env.ok).toBe(false);
    expect(r.env.counts.error).toBeGreaterThan(0);
    expect(r.env.result.answers.length).toBeGreaterThan(0);
  });
  it("--json lists the themes that did not build with their messages", () => {
    const dir = project({ "a.json": THEME, "b.json": "{ not json" }, { prefix: "acme", themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: [{ use: "css" }] });
    const r = json(dir, "--class", "acme-button");
    expect(r.code).toBe(1);
    expect(r.j.themes.map((t: A) => [t.theme, t.built])).toEqual([["a", true], ["b", false]]);
    expect(r.j.themes[1].messages).toBeUndefined();
    expect(r.j.messages.find((m: A) => m.level === "error")).toMatchObject({ theme: "b" });
  });
  it("--mode theme=dark narrows a selector's context; a mode the theme does not have is listed as ignored", () => {
    const dir = project({ "theme.json": THEME });
    const bad = run(dir, "--variable", "color-surface", "--mode", "tone=loud");
    expect(bad.code).toBe(0);
    expect(bad.out).toMatch(/^ignored: --mode tone=loud \(no mode tone; the modes are theme\)$/m);
  });
  it("usage errors exit 2: nothing to explain, two targets, a bad --mode", () => {
    const dir = project({ "theme.json": THEME });
    expect(run(dir).code).toBe(2);
    expect(run(dir, "--class", "a", "--variable", "b").code).toBe(2);
    expect(run(dir, "--variable", "x", "--mode", "theme").code).toBe(2);
    expect(run(dir, "--help").code).toBe(0);
  });
  it("several themes: each theme that has the name answers, prefixed with its name; --theme limits", () => {
    const dir = project(
      { "a.json": THEME, "b.json": THEME },
      { prefix: "acme", themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: [{ use: "css" }] },
    );
    const r = run(dir, "--class", "acme-button");
    expect(r.out).toMatch(/^theme a$/m);
    expect(r.out).toMatch(/^theme b$/m);
    const one = run(dir, "--class", "acme-button", "--theme", "b").out;
    expect(one.match(/-> {2}button\.root/g)).toHaveLength(1);
    expect(one).not.toMatch(/^theme /m);
    expect(json(dir, "--class", "acme-button", "--theme", "b").j.answers.map((a: A) => a.theme)).toEqual(["b"]);
  });
});

describe("refract explain: islands (Q1094)", () => {
  it("an island's attribute in a selector answers from the island's model; without it the theme answers", () => {
    const dir = islandProject();
    const on = run(dir, '[data-acme-brand="blue"] .acme-button');
    expect(on.code).toBe(0);
    expect(on.out).toMatch(/^theme blue \(island of main, data-acme-brand="blue"\)$/m);
    expect(on.out).toMatch(/^ {4}color {2}#0000ff {2}from components\.button\.parts\.root {2}\(reads colors\.fg\[theme=light\]\)$/m);
    expect(on.out).not.toMatch(/ignored/);
    const off = run(dir, ".acme-button");
    expect(off.out).toMatch(/color {2}#111111 /);
    expect(off.out).not.toMatch(/island/);
  });
  it("--theme blue answers from the island; --theme nope lists every theme and island", () => {
    const dir = islandProject();
    const r = run(dir, "--variable", "color-ink", "--theme", "blue");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^theme blue \(island of main/m);
    expect(r.out).toMatch(/--acme-color-ink = #0000ff/);
    const bad = run(dir, "--class", "x", "--theme", "nope");
    expect(bad.code).toBe(2);
    expect(bad.err).toMatch(/the themes are main; the islands are blue \(island of main\)/);
  });
  it("a variable the island overrides gets [island blue] lines; one it keeps does not", () => {
    const dir = islandProject();
    const ink = run(dir, "--variable", "color-ink");
    expect(ink.out).toMatch(/^\[island blue\]\[theme=light\] {2}#0000ff {2}from colors\.ink/m);
    expect(ink.out).toMatch(/^\[island blue\]\[theme=dark\] {2}#8888ff {2}from colors\.ink/m);
    expect(run(dir, "--variable", "color-surface").out).not.toMatch(/island/);
    const j = json(dir, "--variable", "color-ink").j.answers[0];
    expect(j.islands).toEqual([{ island: "blue", attribute: 'data-acme-brand="blue"', cells: [{ when: { theme: "light" }, value: "#0000ff", source: "colors.ink" }, { when: { theme: "dark" }, value: "#8888ff", source: "colors.ink" }] }]);
  });
});

describe("refract explain: the golden's own selectors (round trip)", () => {
  const GOLDEN = join(TOOLS, "..", "theme-fixtures", "golden");
  it("every part selector of the golden theme.css, and each under an island's attribute, answers the part it belongs to with nothing ignored", async () => {
    const css = readFileSync(join(GOLDEN, "expected", "css-only", "theme.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const selectors = new Set<string>();
    for (const m of css.matchAll(/(?:^|[;{}])\s*([^;{}@]+?)\s*\{/g)) if (/\.df-/.test(m[1]!)) selectors.add(m[1]!.trim());
    expect(selectors.size).toBeGreaterThan(15);
    const all = [...selectors];
    for (const prefix of ["", '[data-df-brand="blue"] ']) {
      let out = "";
      const code = await explain([all.map((s) => `${prefix}${s}`).join(", "), "--json"], { cwd: GOLDEN, stdout: { write: (t: string) => (out += t) }, stderr: { write: () => undefined } });
      expect(code).toBe(0);
      const j = (JSON.parse(out) as { result: { answers: A[] } }).result;
      expect(j.answers).toHaveLength(all.length);
      j.answers.forEach((a, i) => {
        // an island's model has no axes registry (core): its axis attributes are the only thing that may be listed, and say so
        expect((a.ignored ?? []).filter((x: string) => !(prefix !== "" && /the island's model has no axes registry/.test(x))), all[i]).toEqual([]);
        expect(a.part, all[i]).toBe(/df-button-icon/.test(all[i]!.split(" ").pop()!) ? "button.icon" : "button.root");
        expect(a.island !== undefined, all[i]).toBe(prefix !== "");
      });
    }
  }, 120000);
});

describe("refract explain: the unit helpers", () => {
  it("nearest: within a third of the name, nearest first, at most three", () => {
    expect(nearest("--acme-colr-surface", ["--acme-color-surface", "--acme-color-ink", "--x"])).toEqual(["--acme-color-surface"]);
    expect(nearest("zzzz", ["--acme-color-surface"])).toEqual([]);
  });
});
