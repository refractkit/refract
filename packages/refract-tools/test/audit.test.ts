// Step 195 (M1.T8.S6): `refract audit`, through core's own bin with this package installed into a temp project by symlink (as core's command-discovery tests do).
// Needs both packages built (`pnpm -r build`): without the builds the tests fail, they do not skip. Temp projects under the OS temp dir, removed afterwards.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isLarge } from "../src/audit";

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
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  symlinkSync(CORE, join(dir, "node_modules", "@theme-registry", "refract"), "dir");
  symlinkSync(CSS, join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
  if (installed) {
    mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
    symlinkSync(TOOLS, join(dir, "node_modules", "@refractkit", "tools"), "dir");
  }
  return dir;
};
const run = (cwd: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, [BIN, "audit", ...args], { cwd, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
type J = { ok: boolean; themes: Record<string, any>[]; messages?: any[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
const json = (cwd: string, ...args: string[]): { code: number | null; j: J } => {
  const r = run(cwd, "--json", ...args);
  return { code: r.code, j: JSON.parse(r.out) as J };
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

  it("--json: { ok, themes: [{ theme, method, checked, parts, rows, problems, exempt, skipped }] }; every row with its verdict, the problems grouped", () => {
    const { code, j } = json(project({ "theme.json": card("#9ca3af", "#f3f4f6", { fontSize: "16px" }) }));
    expect(code).toBe(1);
    expect(Object.keys(j)).toEqual(["ok", "themes"]);
    expect(j.ok).toBe(false);
    expect(Object.keys(j.themes[0]!)).toEqual(["theme", "method", "checked", "parts", "rows", "problems", "exempt", "skipped"]);
    expect(j.themes[0]).toMatchObject({ method: "wcag2", checked: 1, parts: 1, exempt: 0, skipped: [] });
    expect(j.themes[0]!["rows"][0]).toMatchObject({ part: "card.root", verdict: "fail", needs: 4.5, size: 16, wcag2: 2.3, text: { color: "#9ca3af", token: { path: "colors.muted", when: {} } }, background: { color: "#f3f4f6", token: { path: "colors.surface" } } });
    expect(j.themes[0]!["problems"][0]).toMatchObject({ text: "#9ca3af", background: "#f3f4f6", textToken: "colors.muted", backgroundToken: "colors.surface", contexts: 1, parts: ["card.root"], sizeUnknown: false });
    const ok = json(project({ "theme.json": card("#000000", "#ffffff") }));
    expect(ok.code).toBe(0);
    expect(ok.j.ok).toBe(true);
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
    expect(j.themes[1]!["messages"].length).toBeGreaterThan(0);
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
  it("each island is audited on its own model, named under its parent, in the text and in --json", () => {
    const golden = join(TOOLS, "..", "theme-fixtures", "golden");
    const bin = join(TOOLS, "dist", "bin.js");
    const text = spawnSync(process.execPath, [bin, "audit"], { cwd: golden, encoding: "utf8", maxBuffer: 1 << 28 }).stdout;
    const j = JSON.parse(spawnSync(process.execPath, [bin, "audit", "--json"], { cwd: golden, encoding: "utf8", maxBuffer: 1 << 28 }).stdout) as J;
    expect(j.themes.map((t) => [t["theme"], t["island"]?.parent])).toEqual([["diffract", undefined], ["blue", "diffract"]]);
    expect(text).toMatch(/^theme blue \(island of diffract, data-df-brand="blue"\)/m);
  }, 60000);
});
