// Step 193c (M1.T8.S2c): `refract check --list`. Run in memory against temp projects under the OS temp dir; every temp folder is removed afterwards.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const STARTER_PKG = join(PKG, "..", "refract-starter");
const made: string[] = [];
const project = (files: Record<string, string>, starter = false): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-list-"));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  if (starter) symlinkSync(STARTER_PKG, join(dir, "node_modules", "@refractkit", "starter"), "dir");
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
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const envelope = (out: string): J => JSON.parse(out);
const CONFIG = JSON.stringify({ adapters: [{ use: "css" }], prefix: "st" });
const files = (theme: unknown, extra: Record<string, string> = {}): Record<string, string> => ({ "refract.config.json": CONFIG, "theme.json": JSON.stringify(theme), "package.json": '{"name":"app"}', ...extra });
const names = (dir: string): string[] => readdirSync(dir).filter((n) => n !== "node_modules").sort();
/** The lines of one section: from its header to the next unindented line. */
const section = (out: string, name: string): string[] => {
  const lines = out.split("\n");
  const at = lines.findIndex((l) => l === name || l.endsWith(`: ${name}`));
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => !l.startsWith(" "));
  return end < 0 ? rest : rest.slice(0, end);
};
const list = async (dir: string, ...args: string[]): Promise<J> => envelope((await run(dir, "check", "--json", ...(args.some((a) => a.startsWith("--list")) ? [] : ["--list"]), ...args)).out).result.list.themes[0];

const ROLES = { format: 2, colors: { fill: ["#2563eb", "#60a5fa"], white: "#ffffff", accent: { ladder: "#3366cc", modes: { theme: { dark: "#99bbff" } } } } };

describe("refract check --list: tokens, modes and seeds", () => {
  it("a light/dark role is two exact lines with its variable; modes and the ladder seed; nothing is written", async () => {
    const dir = project(files(ROLES));
    const before = names(dir);
    const r = await run(dir, "check", "--list");
    expect(r.code).toBe(0);
    expect(section(r.out, "modes")).toEqual(["  theme  light (default), dark  flips"]);
    const tokens = section(r.out, "tokens");
    expect(tokens).toContain("  colors.fill  #2563eb  --st-color-fill");
    expect(tokens).toContain("  colors.fill[theme=dark]  #60a5fa");
    expect(tokens).toContain("  colors.white  #ffffff  --st-color-white");
    expect(section(r.out, "seeds")).toEqual(["  colors.accent  #3366cc / #99bbff  seed → 600"]);
    expect(names(dir)).toEqual(before);
  });

  it("two modes at once: every varying mode is named; an on/off mode is a cell of its own", async () => {
    const dir = project(files({ format: 2, modes: { tone: ["neutral", "danger"], dense: [true] }, colors: { x: { base: "#111111", modes: { tone: { danger: "#aa0000" }, theme: { dark: { base: "#eeeeee", modes: { tone: { danger: "#ffaaaa" } } } } } } }, layout: { gutters: { base: 8, modes: { dense: { true: 4 } } } } }));
    const r = await run(dir, "check", "--list");
    const tokens = section(r.out, "tokens");
    expect(tokens).toContain("  colors.x  #111111  --st-color-x");
    expect(tokens).toContain("  colors.x[tone=neutral,theme=dark]  #eeeeee");
    expect(tokens).toContain("  colors.x[tone=danger,theme=light]  #aa0000");
    expect(tokens).toContain("  colors.x[tone=danger,theme=dark]  #ffaaaa");
    expect(tokens).toContain("  layout.gutters  8px  --st-gutter");
    expect(tokens).toContain("  layout.gutters[dense=true]  4px");
    expect(section(r.out, "modes")).toEqual(["  tone  neutral (default), danger  flips", "  dense  false (default), true  flips", "  theme  light (default), dark  flips"]);
  });

  it("lengths print in the token's unit with the px in parentheses; a length seed is its exact text; hand steps and plain tokens are not seeds", async () => {
    const dir = project(files({ format: 2, colors: { plain: "#336699" }, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, touch: 44, modes: { density: { compact: { base: 3 } } } } }, typography: { fontSize: { base: 16, scale: "major-third" } } }));
    const r = await run(dir, "check", "--list");
    expect(section(r.out, "seeds")).toEqual(["  layout.spacing  4px", "  layout.spacing[density=compact]  3px", "  typography.fontSize  1rem (16px)", "  typography.fontSize.scale.ratio  1.25"]);
    const tokens = section(r.out, "tokens");
    expect(tokens).toContain("  layout.spacing.touch  44px  --st-spacing-touch");
    expect(tokens).toContain("  layout.spacing.sm  8px  --st-spacing-sm");
    expect(tokens).toContain("  layout.spacing.sm[density=compact]  6px");
    expect(tokens).toContain("  typography.fontSize.lg  1.25rem (20px)  --st-text-lg");
    const t = await list(dir);
    expect(t.seeds[0]).toEqual({ path: "layout.spacing", value: "4px", kind: "length", modes: [{ when: { density: "compact" }, value: "3px", kind: "length" }] });
  });

  it("a width value is its own line and an `at` entry in JSON", async () => {
    const dir = project(files({ format: 2, layout: { gutters: { base: 16, when: [{ if: { at: "md" }, value: 24 }] } } }));
    const r = await run(dir, "check", "--list");
    expect(section(r.out, "tokens")).toEqual(["  layout.gutters  16px  --st-gutter", "  layout.gutters[at=md]  24px"]);
    const t = (await list(dir)).tokens[0];
    expect(t.at).toEqual([{ when: { at: "md" }, value: "24px", kind: "length" }]);
  });

  it("a translucent colour, a shadow with its units, an external and a var, a token with no variable, a live seed", async () => {
    const dir = project(files({ format: 2, external: { prefix: "parent" }, colors: { glass: "rgb(0 0 0 / 0.5)", ext: { external: "colors.surface" }, v: { var: "--x", fallback: "#fff" }, ink: "#475569", lv: { ladder: "#7c3aed", live: true } }, effects: { shadow: { soft: { offsetX: 0, offsetY: 2, blur: 8, color: { ref: "colors.ink" } } } }, animation: { keyframes: { spin: { from: { transform: "rotate(0deg)" }, to: { transform: "rotate(360deg)" } } } } }));
    const r = await run(dir, "check", "--list");
    const tokens = section(r.out, "tokens");
    expect(tokens).toContain("  colors.glass  #00000080  --st-color-glass");
    expect(tokens).toContain("  effects.shadow.soft  offsetX: 0px offsetY: 2px blur: 8px color: #475569  --st-shadow-soft");
    expect(tokens).toContain("  colors.ext  external colors.surface  --st-color-ext");
    expect(tokens).toContain("  colors.v  var(--x, #fff)  --st-color-v");
    expect(tokens).toContain("  colors.lv  #7c3aed  --st-color-lv  live");
    expect(tokens).toContain("  colors.lv.500  #9365ff  --st-color-lv-500  live");
    expect(section(r.out, "seeds")).toEqual(["  colors.lv  #7c3aed  seed → 600  live"]);
    const j = await list(dir);
    const shadow = j.tokens.find((x: J) => x.path === "effects.shadow.soft");
    expect(shadow).toMatchObject({ kind: "shadow", name: "--st-shadow-soft" });
    expect(j.tokens.find((x: J) => x.path === "colors.glass")).toMatchObject({ kind: "color", value: "#00000080" });
    const kf = j.tokens.find((x: J) => x.path.startsWith("animation.keyframes"));
    expect(kf.name).toBeNull();
    expect(j.tokens.find((x: J) => x.path === "colors.lv").live).toBe(true);
    expect(j.tokens.find((x: J) => x.path === "colors.ink").live).toBeUndefined();
  });
});

describe("refract check --list: mapped", () => {
  const HOT = { format: 2, colors: { hot: { ladder: "#00aa33", modes: { theme: { dark: "oklch(70% 0.35 145)" } } }, pick: { ref: "colors.hot" }, plain: "#336699" } };

  it("a seed outside sRGB in the dark cell: mapped lists that cell with the source; the count note agrees with the distinct paths", async () => {
    const dir = project(files(HOT));
    const r = await run(dir, "check", "--list");
    const mapped = section(r.out, "mapped");
    expect(mapped).toContain("  colors.hot[theme=dark]  #00bf34  from colors.hot");
    expect(mapped.some((l) => l.startsWith("  colors.hot[theme=light]"))).toBe(false);
    expect(mapped).toContain("  colors.pick[theme=dark]  #00bf34  from colors.hot");
    expect(mapped.some((l) => l.includes("colors.plain"))).toBe(false);
    const env = envelope((await run(dir, "check", "--list", "--json")).out);
    const t = env.result.list.themes[0];
    const note = [...env.messages, ...env.findings].find((m: J) => m.code === "value.mapped-count");
    expect(note.problem).toContain("`refract check --list=mapped` to show");
    expect(Number(/^(\d+) of \d+ colours/.exec(note.problem)![1])).toBe(new Set(t.mapped.map((m: J) => m.path)).size);
    expect(t.mapped.every((m: J) => Array.isArray(m.sources) && m.source === undefined && m.kind === "color")).toBe(true);
    // the seed itself: its light cell is inside sRGB
    expect(t.seeds[0]).toEqual({ path: "colors.hot", value: "#00aa33", kind: "color", step: 500, modes: [{ when: { theme: "dark" }, value: "oklch(70% 0.35 145)", kind: "color", step: 500 }] });
  });

  it("a brand: its mapped cells are [brand=...], the count per brand agrees with its note, and the brand mode is listed", async () => {
    const dir = project(files({ format: 2, colors: { fill: "#445566", pick: { ref: "colors.fill" }, ink: "#111111" }, brands: { ocean: { colors: { fill: "oklch(65% 0.33 200)" } } } }));
    const r = await run(dir, "check", "--list");
    expect(section(r.out, "modes")).toContain("  brand  default (default), ocean  flips  (brands)");
    expect(section(r.out, "tokens")).toContain("  colors.fill[brand=ocean]  #00a3aa");
    expect(section(r.out, "mapped")).toEqual(["  colors.fill[brand=ocean]  #00a3aa  from colors.fill", "  colors.pick[brand=ocean]  #00a3aa  from colors.fill"]);
    const env = envelope((await run(dir, "check", "--list", "--json")).out);
    const t = env.result.list.themes[0];
    expect(t.mapped).toEqual([
      { path: "colors.fill", when: { brand: "ocean" }, value: "#00a3aa", kind: "color", sources: ["colors.fill"] },
      { path: "colors.pick", when: { brand: "ocean" }, value: "#00a3aa", kind: "color", sources: ["colors.fill"] },
    ]);
    const note = [...env.messages, ...env.findings].find((m: J) => m.code === "value.mapped-count");
    expect(note).toBeTruthy();
    expect(Number(/^(\d+) of \d+ colours/.exec(note.problem)![1])).toBe(new Set(t.mapped.map((m: J) => m.path)).size);
  });
});

describe("refract check --list: sections, prefix, themes", () => {
  it("--list=modes prints only that section; a comma list picks several; a bad name is exit 2", async () => {
    const dir = project(files(ROLES));
    const r = await run(dir, "check", "--list=modes");
    expect(r.out).toContain("modes\n  theme  light (default), dark  flips\n");
    expect(r.out).not.toMatch(/^tokens$/m);
    expect(r.out).not.toMatch(/^mapped$/m);
    const two = await run(dir, "check", "--list=seeds,mapped");
    expect(two.out).toMatch(/^seeds$/m);
    expect(two.out).toMatch(/^mapped$/m);
    expect(two.out).not.toMatch(/^modes$/m);
    expect(Object.keys(await list(dir, "--list=modes"))).toEqual(["theme", "modes"]);
    expect((await run(dir, "check", "--list=bogus")).code).toBe(2);
    expect((await run(dir, "build", "--list")).code).toBe(2);
    expect((await run(dir, "check", "colors.fill")).code).toBe(2);
  });

  it("the prefix matches whole segments; one that matches nothing says so with the nearest path", async () => {
    const dir = project(files({ format: 2, colors: { a: { x: "#111111", y: "#222222" }, accent: "#333333" } }));
    const r = await run(dir, "check", "--list=tokens", "colors.a");
    expect(section(r.out, "tokens")).toEqual(["  colors.a.x  #111111  --st-color-a-x", "  colors.a.y  #222222  --st-color-a-y"]);
    expect((await run(dir, "check", "--list=tokens", "colors.accent")).out).toContain("  colors.accent  #333333  --st-color-accent");
    const none = await run(dir, "check", "--list=tokens", "colors.accnt");
    expect(section(none.out, "tokens")).toEqual(["  no token starts with colors.accnt (nearest: colors.accent)"]);
    expect((await list(dir, "--list=tokens", "colors.accnt")).unmatched).toEqual({ prefix: "colors.accnt", nearest: "colors.accent" });
  });

  it("--json has the documented shape, and a theme with an error lists nothing", async () => {
    const dir = project(files(ROLES));
    const t = await list(dir);
    expect(Object.keys(t)).toEqual(["theme", "modes", "seeds", "tokens", "mapped", "variables"]);
    expect(t.modes[0]).toEqual({ name: "theme", values: ["light", "dark"], default: "light", flip: true });
    expect(t.tokens.find((x: J) => x.path === "colors.fill")).toEqual({ path: "colors.fill", name: "--st-color-fill", value: "#2563eb", kind: "color", modes: [{ when: { theme: "dark" }, value: "#60a5fa", kind: "color" }] });
    const broken = project(files({ format: 2, colors: { ink: { ref: "colors.nope" } } }));
    const b = await run(broken, "check", "--list", "--json");
    expect(b.code).toBe(1);
    expect(envelope(b.out).result.list.themes).toEqual([]);
  });

  it("several themes: each section header is prefixed with the theme", async () => {
    const dir = project({
      "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }], themes: [{ name: "one", theme: "./one.json", out: "out-one" }, { name: "two", theme: "./two.json", out: "out-two" }] }),
      "one.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }),
      "two.json": JSON.stringify({ format: 2, colors: { ink: "#222222" } }),
      "package.json": '{"name":"app"}',
    });
    const r = await run(dir, "check", "--list");
    expect(r.code).toBe(0);
    for (const t of ["one", "two"]) for (const s of ["modes", "seeds", "tokens", "mapped"]) expect(r.out.split("\n")).toContain(`${t}: ${s}`);
    expect(envelope((await run(dir, "check", "--list", "--json")).out).result.list.themes.map((x: J) => x.theme)).toEqual(["one", "two"]);
  });

  it("the starter theme lists both modes, and a named spacing token with its exact compact value", async () => {
    if (!existsSync(join(STARTER_PKG, "dist", "index.esm.js"))) throw new Error("build the starter first: pnpm -r build");
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": 'import { starter } from "@refractkit/starter";\nexport default { format: 2, extends: starter };\n', "package.json": '{"name":"app"}' }, true);
    const r = await run(dir, "check", "--list");
    expect(r.code).toBe(0);
    expect(section(r.out, "modes")).toEqual(["  density  comfortable (default), compact  flips", "  theme  light (default), dark  flips"]);
    const tokens = section(r.out, "tokens");
    expect(tokens).toContain("  layout.spacing.sm  8px  --st-spacing-sm");
    expect(tokens).toContain("  layout.spacing.sm[density=compact]  6px");
  });
});

describe("refract check --list=breakpoints and --list=containers (step 284)", () => {
  const WIDTHS = { format: 2, breakpoints: { lg: "64em", sm: 640, md: "768px" }, containers: { card: { sizes: { md: "30rem", sm: "20rem" } } }, colors: { ink: "#111111" } };

  it("each is asked for by name: a bare --list leaves them out, and the lines show the width as written with its px", async () => {
    const dir = project(files(WIDTHS));
    const bare = await run(dir, "check", "--list");
    expect(bare.out).not.toMatch(/^breakpoints$/m);
    expect(bare.out).not.toMatch(/^containers$/m);
    const r = await run(dir, "check", "--list=breakpoints,containers");
    expect(r.code).toBe(0);
    expect(section(r.out, "breakpoints")).toEqual(["  sm  640px", "  md  768px", "  lg  64em (1024px)"]);
    expect(section(r.out, "containers")).toEqual(["  card.sm  320px", "  card.md  480px"]);
    expect(r.out).not.toMatch(/^tokens$/m);
  });

  it("--json: breakpoints and containers are [{ name, width }], smallest first", async () => {
    const dir = project(files(WIDTHS));
    const l = await list(dir, "--list=breakpoints,containers");
    expect(l.breakpoints).toEqual([{ name: "sm", width: "640px" }, { name: "md", width: "768px" }, { name: "lg", width: "64em (1024px)" }]);
    expect(l.containers).toEqual([{ name: "card.sm", width: "320px" }, { name: "card.md", width: "480px" }]);
    expect(l.tokens).toBeUndefined();
  });

  it("a theme with none says so; several themes prefix the header; a wrong section names the new ones", async () => {
    const dir = project(files({ format: 2, colors: { ink: "#111111" } }));
    expect(section((await run(dir, "check", "--list=breakpoints")).out, "breakpoints")).toEqual(["  none: the theme declares no breakpoints"]);
    expect(section((await run(dir, "check", "--list=containers")).out, "containers")).toEqual(["  none: no container has a size"]);
    const many = project({
      "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }], themes: [{ name: "one", theme: "./one.json", out: "out-one" }, { name: "two", theme: "./two.json", out: "out-two" }] }),
      "one.json": JSON.stringify(WIDTHS),
      "two.json": JSON.stringify({ format: 2, breakpoints: { md: 700 }, colors: { ink: "#222222" } }),
      "package.json": '{"name":"app"}',
    });
    const r = await run(many, "check", "--list=breakpoints");
    expect(r.out.split("\n")).toEqual(expect.arrayContaining(["one: breakpoints", "two: breakpoints", "  md  700px"]));
    const bad = await run(dir, "check", "--list=widths");
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("breakpoints, containers, trimmed");
  });

  it("a rem breakpoint shows its px at 16 a rem; a container size is in px, a rem size by the theme's root size; $sizes list under each container", async () => {
    const dir = project(files({ format: 2, rootSize: 10, breakpoints: { xs: "30rem", md: 768 }, containers: { card: { sizes: { md: "30rem", sm: "20rem" } }, box: {} }, colors: { ink: "#111111" } }));
    const l = await list(dir, "--list=breakpoints,containers");
    expect(l.breakpoints).toEqual([{ name: "xs", width: "30rem (480px)" }, { name: "md", width: "768px" }]);
    expect(l.containers).toEqual([{ name: "card.sm", width: "200px" }, { name: "card.md", width: "300px" }]);
    const shared = project(files({ format: 2, containers: { $sizes: { sm: "20rem" }, card: {}, box: {} }, colors: { ink: "#111111" } }));
    expect((await list(shared, "--list=containers")).containers.map((c: J) => c.name)).toEqual(["card.sm", "box.sm"]);
  });

  it("a container with no sizes is not 'no containers'", async () => {
    const dir = project(files({ format: 2, containers: { card: {} }, colors: { ink: "#111111" } }));
    const r = await run(dir, "check", "--list=containers");
    expect(section(r.out, "containers")).toEqual(["  none: no container has a size"]);
    expect((await list(dir, "--list=containers")).containers).toEqual([]);
  });

  it("--help names them", async () => {
    const r = await run(project(files({ format: 2 })), "--help");
    expect(r.out).toContain("--list=breakpoints and --list=containers");
  });
});
