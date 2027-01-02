// `refract check --list=strategies`: the theme as `composed` and as `atomic`. Run in memory against temp projects.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it, vi } from "vitest";
import { main } from "../../src/cli/index";

let builds = 0;
vi.mock("../../src/build.js", async (original) => {
  const real = await original<typeof import("../../src/build.js")>();
  return { ...real, build: (...args: Parameters<typeof real.build>) => (builds++, real.build(...args)) };
});

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const made: string[] = [];
const project = (config: Record<string, unknown>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-strategies-"));
  made.push(dir);
  writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ prefix: "st", ...config }));
  writeFileSync(join(dir, "theme.json"), JSON.stringify(THEME));
  writeFileSync(join(dir, "package.json"), '{"name":"app"}');
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  for (const name of ["css", "json", "scss"]) symlinkSync(join(PKG, "..", `refract-${name}`), join(dir, "node_modules", "@refractkit", name), "dir");
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const style = { padding: { ref: "layout.spacing.md" }, color: { ref: "colors.ink" }, backgroundColor: { ref: "colors.paper" }, display: "flex" };
const THEME = {
  format: 2,
  colors: { ink: "#111111", paper: "#ffffff" },
  layout: { spacing: { base: 4, scale: { md: 4 } } },
  components: Object.fromEntries(["card", "panel", "sheet", "tile"].map((name) => [name, { css: style }])),
};

const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const json = async (cwd: string, ...argv: string[]): Promise<J> => JSON.parse((await run(cwd, ...argv, "--json")).out);
const strategies = async (dir: string): Promise<J> => (await json(dir, "check", "--list=strategies")).result.list.themes[0].strategies;
/** The section's lines, from its header to the next unindented line. */
const section = (out: string): string[] => {
  const lines = out.split("\n");
  const rest = lines.slice(lines.indexOf("strategies") + 1);
  return rest.slice(0, rest.findIndex((l) => !l.startsWith(" ")));
};
const CSS = { adapters: [{ use: "css" }] };

/** What a real `check` with this config reports: the CSS line and, under atomic, the class strings; and the manifest's class names. */
const real = async (config: Record<string, unknown>) => {
  const dir = project(config);
  const theme = (await json(dir, "check")).result.summary.themes[0];
  await run(dir, "build");
  const manifest = JSON.parse(readFileSync(join(dir, "refract", "manifest.json"), "utf8")) as J;
  const names = Object.values(manifest.components as J).flatMap((c: J) => Object.values(c.parts as J).map((p: J) => p.className as string));
  return { css: theme.css[0] as J, classStrings: theme.classStrings as J | undefined, bytes: names.join("").length };
};

describe("refract check --list=strategies", () => {
  it("both rows equal what a real build with that strategy reports, and (yours) follows the config", async () => {
    const composed = await real(CSS);
    const atomic = await real({ ...CSS, strategy: "atomic" });
    const row = (x: Awaited<ReturnType<typeof real>>) => ({ raw: x.css.raw, gzip: x.css.gzip, classStrings: { bytes: x.bytes, median: x.classStrings?.perPart.median ?? 0, max: x.classStrings?.perPart.max ?? 0 } });
    expect(atomic.classStrings!.bytes.total).toBe(atomic.bytes);
    expect(atomic.bytes).toBeGreaterThan(composed.bytes);
    for (const config of ["composed", "atomic"]) {
      const dir = project({ ...CSS, strategy: config });
      expect(await strategies(dir)).toEqual({ config, composed: row(composed), atomic: row(atomic) });
      const r = await run(dir, "check", "--list=strategies");
      expect(r.code).toBe(0);
      const lines = section(r.out);
      expect(lines[0]).toMatch(config === "composed" ? /^ {2}composed \(yours\) {2}.+ gzip +class strings .+: 1 class per part$/ : /^ {2}composed {10}.+: 1 class per part$/);
      expect(lines[1]).toMatch(config === "atomic" ? /^ {2}atomic \(yours\) {4}.+: 1 class and [\d.]+ shared per part \(median\), \d+ shared at most$/ : /^ {2}atomic {12}.+: 1 class and [\d.]+ shared per part \(median\), \d+ shared at most$/);
      expect(lines[2]).toMatch(/^ {2}an element repeats its part's class string, so HTML grows with atomic /);
    }
  });

  it("a strategy the config cannot have says why in place of its sizes; exit 0", async () => {
    const dir = project({ adapters: [{ use: "css", files: "components" }] });
    const r = await run(dir, "check", "--list=strategies");
    expect(r.code).toBe(0);
    expect(section(r.out)).toEqual([expect.stringContaining("composed (yours)"), '  atomic: not available: files: "components" is not available under strategy "atomic": atoms are shared across components']);
    expect(r.out + r.err).not.toContain("config.atomic-files");
    expect((await strategies(dir)).atomic).toEqual({ error: 'files: "components" is not available under strategy "atomic": atoms are shared across components' });
  });

  it("a strict budget the other form is over, and a message code of an instance left out, do not make it unavailable", async () => {
    const adapters = [{ use: "css" }, { use: "scss" }];
    const both = await strategies(project({ adapters }));
    const [small, large] = [both.composed.raw, both.atomic.raw].sort((a: number, b: number) => a - b);
    expect(large).toBeGreaterThan(small!);
    // the config is the smaller form and fits its budget; the other one is over it
    const config = both.composed.raw === small ? "composed" : "atomic";
    const dir = project({ adapters, strategy: config, budget: { css: `${(small! + 1) / 1000}kB`, strict: true }, messages: { "scss.no-form": "off" } });
    expect(await strategies(dir)).toEqual({ ...both, config });
  });

  it("only this section builds a second time", async () => {
    const dir = project(CSS);
    for (const [argv, expected] of [[["check"], 1], [["check", "--list"], 1], [["check", "--list=strategies"], 2]] as const) {
      builds = 0;
      await run(dir, ...argv);
      expect(builds, argv.join(" ")).toBe(expected);
    }
    expect((await run(dir, "check", "--list")).out).not.toContain("strategies");
  });

  it("no CSS adapter, and --only leaving it out: nothing to compare", async () => {
    for (const [config, only] of [[{ adapters: [{ use: "json" }] }, []], [{ adapters: [{ use: "css" }, { use: "json" }] }, ["--only", "json"]]] as const) {
      const dir = project(config);
      builds = 0;
      const r = await run(dir, "check", "--list=strategies", ...only);
      expect(section(r.out)).toEqual(["  nothing to compare: the CSS adapter (@refractkit/css) is not in this build"]);
      expect(builds).toBe(1);
      expect((await json(dir, "check", "--list=strategies", ...only)).result.list.themes[0].strategies).toEqual({ config: "composed", error: "nothing to compare: the CSS adapter (@refractkit/css) is not in this build" });
    }
  });
  it("shows the other form when the config's own build stops at a strict budget", async () => {
    const r = await run(project({ ...CSS, budget: { css: "0.1kB", strict: true } }), "check", "--list=strategies");
    expect(r.code).toBe(1);
    const lines = section(r.out);
    expect(lines[0]).toMatch(/composed \(yours\): not available: .*0\.1/);
    expect(lines[1]).toMatch(/^ {2}atomic .+ gzip/);
  });
});
