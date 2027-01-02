// Step 195 (M1.T8.S6): `refract audit`, through core's own bin with this package installed into a temp project by symlink (as core's command-discovery tests do).
// Needs both packages built (`pnpm -r build`): without the builds the tests fail, they do not skip. Temp projects under the OS temp dir, removed afterwards.
import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isLarge } from "../src/audit.js";
import { envelope } from "../src/envelope.js";

const TOOLS = join(__dirname, "..");
const CORE = join(TOOLS, "..", "refract");
const CSS = join(TOOLS, "..", "refract-css");
const BIN = join(CORE, "dist", "cli", "bin.cjs");
const made: string[] = [];
beforeAll(() => {
  expect(existsSync(BIN), "run pnpm -r build first (core's dist/cli/bin.cjs)").toBe(true);
  expect(existsSync(join(TOOLS, "dist", "bin.cjs")), "run pnpm -r build first (tools' dist/bin.cjs)").toBe(true);
});
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

/** A project with the given files; `installed` links this package in (and declares it in package.json). */
const project = (files: Record<string, string>, installed = true): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-audit-"));
  made.push(dir);
  const deps = installed ? { "@refractkit/tools": "*" } : {};
  const all: Record<string, string> = { "package.json": JSON.stringify({ name: "app", devDependencies: deps }), "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }] }), ...files };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CORE, join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(CSS, join(dir, "node_modules", "@refractkit", "css"), "dir");
  if (installed) {
    symlinkSync(TOOLS, join(dir, "node_modules", "@refractkit", "tools"), "dir");
  }
  return dir;
};
const run = (cwd: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, [BIN, "audit", ...args], { cwd, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
type J = { ok: boolean; themes: Record<string, any>[]; messages?: any[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Env = { refract: string; command: string; ok: boolean; counts: { error: number; warning: number; note: number }; messages: Record<string, any>[]; findings: Record<string, any>[]; result?: { themes: Record<string, any>[] } }; // eslint-disable-line @typescript-eslint/no-explicit-any
/** `--json`: `env` is the envelope as printed; `j` is its `result` with `ok` and `messages` beside it (what these tests read). */
const json = (cwd: string, ...args: string[]): { code: number | null; j: J; env: Env } => {
  const r = run(cwd, "--json", ...args);
  const env = JSON.parse(r.out) as Env;
  return { code: r.code, j: { ok: env.ok, themes: env.result?.themes ?? [], messages: env.messages }, env };
};
const ref = (path: string) => ({ ref: path });
/** A theme with one card whose root has the given text and background colours (a token each) and css. */
const card = (text: string, background: string, css: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({ format: 2, colors: { muted: text, surface: background }, components: { card: { parts: { root: { css: { color: ref("colors.muted"), background: ref("colors.surface"), ...css } } } } }, ...extra });

describe("refract audit", () => {
  it("#9ca3af on #f3f4f6 is a problem in WCAG 2 (2.30:1, needs 4.5), exit 1: one line names the pair, the ratio, both tokens, the part and the contexts", () => {
    const r = run(project({ "theme.json": card("#9ca3af", "#f3f4f6") }));
    expect(r.code).toBe(1);
    const lines = r.out.split("\n");
    expect(lines[0]).toMatch(/^theme /);
    expect(lines[1]).toBe("1 pairing in 1 part: 1 problem (1 context), 0 disabled exempt, 0 not measurable");
    expect(lines[2]).toBe("#9ca3af on #f3f4f6  2.30:1 (needs 4.5, size unknown)  text colors.muted  background colors.surface  — card.root, 1 context");
  });

  it("#4b5563 on #f3f4f6 passes, exit 0", () => {
    const r = run(project({ "theme.json": card("#4b5563", "#f3f4f6") }));
    expect(r.code).toBe(0);
    expect(r.out).toContain("1 pairing in 1 part: 0 problems (0 contexts), 0 disabled exempt, 0 not measurable");
  });

  it("large text by size: 3.23:1 passes at 24px, fails at 16px (needs 4.5), 18.66px needs bold, and an unknown size fails saying so", () => {
    const at = (css: Record<string, unknown>) => run(project({ "theme.json": card("#8f8f8f", "#ffffff", css) }));
    const big = at({ fontSize: "24px" });
    expect(big.code).toBe(0);
    expect(big.out).toContain("0 problems");
    const small = at({ fontSize: "16px" });
    expect(small.code).toBe(1);
    expect(small.out).toContain("#8f8f8f on #ffffff  3.23:1 (needs 4.5)");
    expect(small.out).not.toContain("size unknown");
    expect(at({ fontSize: "18.66px" }).code).toBe(1);
    expect(at({ fontSize: "18.66px", fontWeight: 700 }).code).toBe(0);
    expect(at({ fontSize: "1.5rem" }).code).toBe(0);
    const unknown = at({});
    expect(unknown.code).toBe(1);
    expect(unknown.out).toContain("(needs 4.5, size unknown)");
  });

  it("isLarge: 24px, or 18.66px with weight 700; null when the size is unknown", () => {
    expect([[24, 400], [23.9, 400], [18.66, 700], [18.65, 700], [18.66, 600], [18.66, null]].map(([size, weight]) => isLarge({ size: size as number, weight }))).toEqual([true, false, true, false, false, false]);
    expect(isLarge({ size: null, weight: 700 })).toBeNull();
  });

  it("--apca: #757575 on white passes WCAG 2 (4.61:1) and fails APCA (Lc 72.0, needs 75); at 24px it passes APCA (needs 60)", () => {
    const dir = project({ "theme.json": card("#757575", "#ffffff", { fontSize: "16px" }) });
    expect(run(dir).code).toBe(0);
    const r = run(dir, "--apca");
    expect(r.code).toBe(1);
    expect(r.out).toContain("#757575 on #ffffff  Lc 72.0 (needs Lc 75)");
    expect(run(project({ "theme.json": card("#757575", "#ffffff", { fontSize: "24px" }) }), "--apca").code).toBe(0);
  });

  it("--apca: black on #767676 passes WCAG 2 (4.62:1) and fails APCA at any size (Lc 32)", () => {
    const dir = project({ "theme.json": card("#000000", "#767676", { fontSize: "24px" }) });
    expect(run(dir).code).toBe(0);
    const r = run(dir, "--apca");
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/#000000 on #767676 {2}Lc 3\d\.\d \(needs Lc 60\)/);
  });

  it("the example context names the mode and the state, modes first; the token cell names the mode it was read in", () => {
    const theme = JSON.stringify({
      format: 2,
      colors: { ink: ["#9ca3af", "#ffffff"], paper: "#f3f4f6", wash: "#e5e7eb" },
      components: { card: { parts: { root: { css: { color: ref("colors.ink"), background: ref("colors.paper") }, states: { hover: { css: { background: ref("colors.wash") } } } } } } },
    });
    const r = run(project({ "theme.json": theme }), "--verbose");
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/#9ca3af on #f3f4f6 {2}2\.30:1 \(needs 4\.5, size unknown\) {2}text colors\.ink\[theme=light\] {2}background colors\.paper {2}— card\.root, 1 context, e\.g\. \[theme=light\]$/m);
    expect(r.out).toMatch(/#9ca3af on #e5e7eb {2}2\.\d\d:1 .*text colors\.ink\[theme=light\] {2}background colors\.wash {2}— card\.root, 1 context, e\.g\. \[theme=light,hover\]$/m);
    // --verbose lists the contexts under the problem
    expect(r.out).toMatch(/^ {4}card\.root\[theme=light,hover\]$/m);
    // the dark cell passes: white on #f3f4f6 is worse still, so it is a problem too, with its own token cell
    expect(r.out).toMatch(/text colors\.ink\[theme=dark\]/);
  });

  it("a disabled state is exempt: counted, never a problem (exit 0), listed under --verbose only", () => {
    const theme = JSON.stringify({
      format: 2,
      colors: { ink: "#111111", paper: "#ffffff", faint: "#cccccc" },
      components: { button: { parts: { root: { css: { color: ref("colors.ink"), background: ref("colors.paper") }, states: { disabled: { css: { color: ref("colors.faint") } } } } } } },
    });
    const dir = project({ "theme.json": theme });
    const r = run(dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain("2 pairings in 1 part: 0 problems (0 contexts), 1 disabled exempt, 0 not measurable");
    expect(r.out).not.toContain("#cccccc");
    const v = run(dir, "--verbose");
    expect(v.out).toMatch(/^disabled \(exempt\): button\.root\[disabled\] {2}#cccccc on #ffffff/m);
  });

  it("a non-root part is paired with its root's background; a translucent layer is composited over it", () => {
    const theme = JSON.stringify({
      format: 2,
      colors: { ink: "#111111", paper: "#ffffff", light: "#9ca3af", white: "#ffffff" },
      components: {
        card: {
          parts: {
            root: { css: { color: ref("colors.ink"), background: ref("colors.paper") } },
            label: { css: { color: ref("colors.light") } },
            badge: { css: { color: ref("colors.white"), background: "rgba(0, 0, 0, 0.5)" } },
          },
        },
      },
    });
    const r = run(project({ "theme.json": theme }));
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/^#9ca3af on #ffffff {2}2\.53:1 .*— card\.label, 1 context/m);
    // white text on 50% black over white is #808080 (3.95:1)
    expect(r.out).toMatch(/^#ffffff on #808080 {2}3\.94:1 /m);
  });

  it("a component that styles a part and not its root is measured on the part's own background, or skipped without one", () => {
    const theme = (css: Record<string, string>) => JSON.stringify({ format: 2, colors: { ink: "#111111" }, components: { card: { parts: { title: { css } } } } });
    const own = run(project({ "theme.json": theme({ color: "#9ca3af", background: "#f3f4f6" }) }));
    expect(own.code).toBe(1);
    expect(own.out).toMatch(/^#9ca3af on #f3f4f6 {2}2\.30:1 .*— card\.title, 1 context/m);
    const none = run(project({ "theme.json": theme({ color: "#111111" }) }));
    expect(none.code).toBe(0);
  });

  it("a translucent layer with nothing opaque under it is not measurable: counted, not guessed", () => {
    const theme = JSON.stringify({ format: 2, colors: { white: "#ffffff" }, components: { card: { parts: { root: { css: { color: ref("colors.white"), background: "rgba(0, 0, 0, 0.5)" } } } } } });
    const dir = project({ "theme.json": theme });
    const r = run(dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain("0 pairings in 0 parts: 0 problems (0 contexts), 0 disabled exempt, 1 not measurable");
    expect(run(dir, "--verbose").out).toMatch(/^not measurable \(translucent\): card\.root/m);
    const { j } = json(dir);
    expect(j.themes[0]!["skipped"]).toMatchObject([{ part: "card.root", reason: "translucent" }]);
  });

  it("--json: result.themes is [{ theme, built, method, checked, parts, rows, problems, exempt, skipped }]; every row with its verdict, the problems grouped", () => {
    const { code, j } = json(project({ "theme.json": card("#9ca3af", "#f3f4f6", { fontSize: "16px" }) }));
    expect(code).toBe(1);
    expect(j.ok).toBe(false);
    expect(Object.keys(j.themes[0]!)).toEqual(["theme", "built", "method", "checked", "parts", "rows", "problems", "exempt", "skipped"]);
    expect(j.themes[0]).toMatchObject({ built: true, method: "wcag2", checked: 1, parts: 1, exempt: 0, skipped: [] });
    expect(j.themes[0]!["rows"][0]).toMatchObject({ part: "card.root", verdict: "fail", needs: 4.5, size: 16, wcag2: 2.3, text: { color: "#9ca3af", token: { path: "colors.muted", when: {} } }, background: { color: "#f3f4f6", token: { path: "colors.surface" } } });
    expect(j.themes[0]!["problems"][0]).toMatchObject({ text: "#9ca3af", background: "#f3f4f6", textToken: "colors.muted", backgroundToken: "colors.surface", contexts: 1, parts: ["card.root"], sizeUnknown: false });
    const ok = json(project({ "theme.json": card("#000000", "#ffffff") }));
    expect(ok.code).toBe(0);
    expect(ok.j.ok).toBe(true);
  });

  it("--json is the one envelope: success (exit 0), a failure (exit 1), a usage error (exit 2)", () => {
    const keys = ["refract", "command", "ok", "counts", "messages", "findings", "result"];
    const ok = json(project({ "theme.json": card("#000000", "#ffffff") }));
    expect(ok.code).toBe(0);
    expect(Object.keys(ok.env)).toEqual(keys);
    expect(ok.env).toMatchObject({ command: "audit", ok: true, counts: { error: 0, warning: 0, note: 0 }, messages: [], findings: [] });
    // the version of the core tools imports, the one core's own envelope prints
    expect(ok.env.refract).toBe((JSON.parse(readFileSync(join(CORE, "package.json"), "utf8")) as { version: string }).version);
    expect(Object.keys(ok.env.result!)).toEqual(["themes"]);

    const problem = json(project({ "theme.json": card("#9ca3af", "#f3f4f6") }));
    expect(problem.code).toBe(1);
    expect(Object.keys(problem.env)).toEqual(keys);
    expect(problem.env.ok).toBe(false);
    expect(problem.env.result!.themes[0]!["problems"].length).toBe(1);

    const config = JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: ["css"] });
    const broken = json(project({ "refract.config.json": config, "a.json": card("#000000", "#ffffff"), "b.json": "{ not json" }));
    expect(broken.code).toBe(1);
    expect(Object.keys(broken.env)).toEqual(keys);
    expect(broken.env.ok).toBe(false);
    // counts match messages + findings
    const all = [...broken.env.messages, ...broken.env.findings];
    expect(broken.env.counts).toEqual({ error: all.filter((m) => m.level === "error").length, warning: all.filter((m) => m.level === "warning").length, note: all.filter((m) => m.level === "note").length });
    expect(broken.env.counts.error).toBeGreaterThan(0);

    const usage = json(project({ "theme.json": card("#000000", "#ffffff") }), "--bogus");
    expect(usage.code).toBe(2);
    expect(Object.keys(usage.env)).toEqual(["refract", "command", "ok", "counts", "messages", "findings"]);
    expect(usage.env).toMatchObject({ command: "audit", ok: false, counts: { error: 1, warning: 0, note: 0 }, findings: [] });
    expect(usage.env.messages[0]).toMatchObject({ code: "cli.usage" });
    expect("result" in usage.env).toBe(false);
  });

  it("a unit test of the envelope: a project.* message is a finding, the rest are messages, counts counts both, no result at exit 2", () => {
    const m = (code: string, level: string) => ({ code, level, path: "", problem: "p" });
    const e = envelope("audit", 1, [m("project.stale", "error"), m("build.x", "warning"), m("config.no-config", "note")], { themes: [] });
    expect(e).toMatchObject({ command: "audit", ok: false, counts: { error: 1, warning: 1, note: 1 } });
    expect(e.findings.map((x) => x.code)).toEqual(["project.stale"]);
    expect(e.messages.map((x) => x.code)).toEqual(["build.x", "config.no-config"]);
    expect(Object.keys(envelope("audit", 2, [], { themes: [] }))).not.toContain("result");
  });

  it("--json carries the messages of the model-only load, so its error and note counts match core's check --json here (check also has an adapter's messages and project findings, so counts can be lower)", () => {
    // no config file: core's `config.no-config` note is in both
    const dir = project({ "theme.json": card("#000000", "#ffffff") });
    rmSync(join(dir, "refract.config.json"));
    const core = JSON.parse(spawnSync(process.execPath, [BIN, "check", "--json"], { cwd: dir, encoding: "utf8" }).stdout) as { counts: unknown; messages: { code: string }[] };
    const tools = json(dir).env;
    expect(core.messages.some((x) => x.code === "config.no-config")).toBe(true);
    // core's check also runs the adapters and the content scan, so it may hold messages a model-only load does not: ours are among them, counted the same
    const codes = core.messages.map((x) => x.code);
    for (const m of tools.messages) expect(codes).toContain(m["code"]);
    expect(tools.counts.error).toBe((core.counts as { error: number }).error);
    expect(tools.counts.note).toBe((core.counts as { note: number }).note);
    expect(tools.counts.note).toBeGreaterThan(0);
  });

  it("an internal error (exit 70) under --json is an envelope with cli.internal and no result; the stack goes to stderr", () => {
    const dir = project({ "theme.json": card("#000000", "#ffffff") });
    // a preload that makes the first stdout write of `audit` throw, to reach the bin's catch
    const boom = join(dir, "boom.cjs");
    writeFileSync(boom, `const w = process.stdout.write.bind(process.stdout); let n = 0;\nprocess.stdout.write = (s, ...a) => { if (process.argv[2] === "audit" && n++ === 0) throw new Error("boom"); return w(s, ...a); };\n`);
    const r = spawnSync(process.execPath, ["--require", boom, join(TOOLS, "dist", "bin.cjs"), "audit", "--json"], { cwd: dir, encoding: "utf8" });
    expect(r.status).toBe(70);
    const env = JSON.parse(r.stdout) as Env;
    expect(Object.keys(env)).toEqual(["refract", "command", "ok", "counts", "messages", "findings"]);
    expect(env).toMatchObject({ command: "audit", ok: false, counts: { error: 1, warning: 0, note: 0 }, findings: [] });
    expect(env.messages[0]).toMatchObject({ code: "cli.internal", level: "error", problem: "boom", fix: "please report it" });
    expect(r.stderr).toContain("hit an internal error");
  });

  it("two themes, one broken: the other is audited, the broken one is a theme with messages, exit 1 (even when the other passes)", () => {
    const config = JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: ["css"] });
    const dir = project({ "refract.config.json": config, "a.json": card("#000000", "#ffffff"), "b.json": "{ not json" });
    const r = run(dir);
    expect(r.code).toBe(1);
    expect(r.out).toContain("theme a");
    expect(r.err).toContain("theme b: did not build");
    const { j } = json(dir);
    expect(j.ok).toBe(false);
    expect(j.themes.map((t) => t["theme"])).toEqual(["a", "b"]);
    expect(j.themes.map((t) => t["built"])).toEqual([true, false]);
    expect(j.themes[1]!["messages"]).toBeUndefined();
    expect(j.messages!.length).toBeGreaterThan(0);
    expect(j.messages!.find((m) => m["level"] === "error")).toMatchObject({ theme: "b" });
    expect(j.themes[0]!["problems"]).toEqual([]);
  });

  it("--theme picks a theme by name; an adapter name or an unknown name is exit 2 and lists the theme names", () => {
    const config = JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: ["css"] });
    const dir = project({ "refract.config.json": config, "a.json": card("#9ca3af", "#f3f4f6"), "b.json": card("#000000", "#ffffff") });
    const all = json(dir);
    expect(all.j.themes.map((t) => t["theme"])).toEqual(["a", "b"]);
    const b = json(dir, "--theme", "b");
    expect(b.code).toBe(0);
    expect(b.j.themes.map((t) => t["theme"])).toEqual(["b"]);
    for (const bad of ["css", "nope"]) {
      const r = run(dir, `--theme=${bad}`);
      expect(r.code).toBe(2);
      expect(r.err).toContain(`no theme is called ${bad}; the themes are a, b`);
    }
  });

  it("a TS theme through the bin", () => {
    const ts = `export default ${card("#9ca3af", "#f3f4f6", { fontSize: "16px" })};\n`;
    const r = run(project({ "theme.ts": ts }));
    expect(r.code).toBe(1);
    expect(r.out).toContain("#9ca3af on #f3f4f6  2.30:1 (needs 4.5)");
  });

  it("a theme that does not build prints its messages and exits 1", () => {
    const bad = JSON.stringify({ format: 2, colors: { ink: "#111111" }, components: { card: { parts: { root: { css: { color: ref("colors.nope") } } } } } });
    const r = run(project({ "theme.json": bad }));
    expect(r.code).toBe(1);
    expect(r.err).toContain("did not build");
    expect(r.err).toContain("colors.nope");
  });

  it("a usage error is exit 2", () => {
    const r = run(project({ "theme.json": card("#000000", "#ffffff") }), "--bogus");
    expect(r.code).toBe(2);
    expect(r.err).toContain("unknown option --bogus");
  });

  it("an adapter that is not installed does not fail the audit", () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "scss" }] }), "theme.json": card("#000000", "#ffffff") });
    expect(run(dir).code).toBe(0);
  });

  it("without the package installed it names @refractkit/tools, exit 2", () => {
    const r = run(project({ "theme.json": card("#000000", "#ffffff") }, false));
    expect(r.code).toBe(2);
    expect(r.err).toContain("install @refractkit/tools (npm install -D @refractkit/tools)");
  });
});

describe("refract audit: islands (Q1094)", () => {
  it("each island is audited on its own model, named under its parent, in the text and in --json", async () => {
    const golden = join(TOOLS, "..", "theme-fixtures", "golden");
    const bin = join(TOOLS, "dist", "bin.cjs");
    // the two runs at the same time: one after the other they came close to the limit on CI. An audit that finds something exits 1, so the output is read either way
    const audit = (...args: string[]): Promise<string> =>
      promisify(execFile)(process.execPath, [bin, "audit", ...args], { cwd: golden, encoding: "utf8", maxBuffer: 1 << 28 }).then(
        (r) => r.stdout,
        (e: { stdout: string }) => e.stdout,
      );
    const [text, json] = await Promise.all([audit(), audit("--json")]);
    const j = JSON.parse(json).result as J;
    expect(j.themes.map((t) => [t["theme"], t["island"]?.parent])).toEqual([["diffract", undefined], ["blue", "diffract"]]);
    expect(text).toMatch(/^theme blue \(island of diffract, data-df-brand="blue"\)/m);
  }, 180000);
});
