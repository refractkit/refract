// Step 193a (M1.T8.S2a): `refract check`. Run in memory against temp projects under the OS temp dir; every temp folder is removed afterwards.
// GIT_CEILING_DIRECTORIES keeps git from finding a repository above the OS temp dir, so "outside git" is outside git wherever the temp dir is.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { blankSass, checkProject, peerCopies, peerStarts } from "../../src/cli/check";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const made: string[] = [];
/** A temp folder; the project is `<root>/<sub>`. */
const project = (files: Record<string, string>, sub = ""): string => {
  const root = mkdtempSync(join(tmpdir(), "refract-chk-"));
  made.push(root);
  const dir = sub === "" ? root : join(root, sub);
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) put(dir, name, text);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
const put = (root: string, name: string, text: string): void => {
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), text);
};
let ceiling: string | undefined;
beforeAll(() => {
  ceiling = process.env["GIT_CEILING_DIRECTORIES"];
  process.env["GIT_CEILING_DIRECTORIES"] = [realpathSync(tmpdir()), tmpdir()].join(process.platform === "win32" ? ";" : ":");
});
afterAll(() => {
  if (ceiling === undefined) delete process.env["GIT_CEILING_DIRECTORIES"];
  else process.env["GIT_CEILING_DIRECTORIES"] = ceiling;
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
const envelope = (out: string): Record<string, any> => JSON.parse(out); // eslint-disable-line @typescript-eslint/no-explicit-any
const theme = (extra: Record<string, unknown> = {}): string => JSON.stringify({ format: 2, colors: { ink: "#111111" }, layout: { spacing: { base: 4, scale: { md: 4 } } }, ...extra });
const CONFIG = JSON.stringify({ adapters: [{ use: "css" }] });
const base = (extra: Record<string, string> = {}): Record<string, string> => ({ "refract.config.json": CONFIG, "theme.json": theme(), "package.json": '{"name":"app"}', ...extra });
const snapshot = (dir: string, rel = ""): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const p = rel === "" ? e.name : `${rel}/${e.name}`;
    const s = lstatSync(join(dir, p));
    out[p] = `${s.size}:${s.mtimeMs}`;
    if (e.isDirectory()) Object.assign(out, snapshot(dir, p));
  }
  return out;
};

const git = (cwd: string, ...args: string[]): void => void spawnSync("git", args, { cwd, stdio: "ignore" });
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "check-corpus");
/** A theme with a button: root (hover, disabled) and icon parts; the prefix is `app` (the package name), so the mixins are `app-button` and `app-button-icon`. */
const BUTTON = JSON.stringify({
  format: 2,
  colors: { ink: "#111111" },
  layout: { spacing: { base: 4, scale: { md: 4 } } },
  components: { button: { parts: { root: { css: { color: "red" }, states: { hover: { css: { color: "blue" } }, disabled: { css: { opacity: 0.5 } } } }, icon: { css: { width: "1em" } } } } },
});
/** The message lines of a run (stderr), without the project findings and the blank ones. */
const lines = (err: string): string[] => err.split("\n").filter((l) => l !== "" && !l.includes("project."));

describe("1. theme messages and the summary", () => {
  it("a clean theme: exit 0, nothing written (also on a built folder: ledger and package.json untouched), the summary printed", async () => {
    const dir = project(base());
    const before = snapshot(dir);
    const r = await run(dir, "check");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/checked \d+ files? for refract\/ \(nothing written\)/);
    expect(r.out).toContain("scanned 0 .scss/.sass files");
    expect(r.out).toContain("0 errors");
    expect(snapshot(dir)).toEqual(before);
    expect(existsSync(join(dir, "refract"))).toBe(false);
    // a built folder, with the ledger (and a package.json under `package`): sizes and mtimes unchanged
    for (const config of [{ adapters: [{ use: "css" }] }, { adapters: [{ use: "css" }], package: "@app/theme" }]) {
      const built = project({ ...base(), "refract.config.json": JSON.stringify(config) });
      expect((await run(built, "build")).code).toBe(0);
      const after = snapshot(built);
      expect(Object.keys(after).some((k) => k.endsWith(".refract-files"))).toBe(true);
      expect((await run(built, "check")).code).toBe(0);
      expect(snapshot(built)).toEqual(after);
    }
  });

  it("a typo key: exit 1, every message in one run, the same message lines in the same order as build", async () => {
    const files = base({ "theme.json": theme({ colorz: { a: "#fff" }, layoutt: {} }) });
    const c = await run(project(files), "check");
    const b = await run(project(files), "build");
    expect(c.code).toBe(1);
    expect(b.code).toBe(1);
    expect(lines(c.err).filter((l) => l.includes("shape.unknown-key")).length).toBe(2);
    expect(lines(c.err)).toEqual(lines(b.err));
  });

  const corpus = ["components-17-instance-parts", "states-02-extending-a-core-state", "colors-05-functions"];
  for (const name of corpus)
    it(`corpus theme ${name}: check prints the message lines build prints, in order, and the same summary lines`, async () => {
      const make = (): string => {
        const dir = project({ "refract.config.json": CONFIG, "package.json": '{"name":"app"}' });
        copyFileSync(join(FIXTURES, `${name}.txt`), join(dir, "theme.ts"));
        return dir;
      };
      const c = await run(make(), "check");
      const b = await run(make(), "build");
      expect(c.code).toBe(b.code);
      expect(lines(c.err)).toEqual(lines(b.err));
      expect(lines(c.err).length).toBeGreaterThan(0);
      const summary = (out: string): string[] => out.split("\n").filter((l) => /^(derivations|css|live|brand|island|\w+: padded)/.test(l));
      expect(summary(c.out)).toEqual(summary(b.out));
    });

  it("two themes and --only: the same messages as build, and only the named theme is checked", async () => {
    const config = JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: ["css"] });
    const files = { "refract.config.json": config, "a.json": theme({ colorz: {} }), "b.json": theme(), "package.json": '{"name":"app"}' };
    const c = await run(project(files), "check");
    const b = await run(project(files), "build");
    expect(c.code).toBe(1);
    expect(lines(c.err)).toEqual(lines(b.err));
    expect(c.out).toContain("refract-b/");
    const onlyB = await run(project(files), "check", "--only", "b");
    const buildB = await run(project(files), "build", "--only", "b");
    expect(onlyB.code).toBe(0);
    expect(lines(onlyB.err)).toEqual(lines(buildB.err));
    expect(onlyB.out).toContain("for refract-b/");
    expect(onlyB.out).not.toMatch(/for refract\//);
  });

  it("--json: result { summary, scanned }; the project messages are the top-level findings (with a file), not in messages, and counts covers both", async () => {
    const dir = project(base({ "theme.json": BUTTON, "src/a.scss": ".x { @include button($unlayered: true); }\n" }));
    const r = await run(dir, "check", "--json");
    const j = envelope(r.out);
    expect(r.code).toBe(0);
    expect(j).toMatchObject({ command: "check", ok: true });
    expect(j["result"].summary.themes).toHaveLength(1);
    expect(j["result"].scanned).toBe(1);
    expect(j["result"].findings).toBeUndefined();
    expect(j["findings"].map((m: { code: string }) => m.code)).toEqual(["project.folder-missing", "project.scss-unlayered"]);
    expect(j["messages"].some((m: { code: string }) => m.code.startsWith("project."))).toBe(false);
    expect(j["findings"].every((m: { file?: string }) => typeof m.file === "string")).toBe(true);
    expect(j["counts"].warning).toBe(2);
    expect(j["result"].files).toBeUndefined();
  });

  it("--watch and --check are usage errors (exit 2)", async () => {
    const dir = project(base());
    for (const flag of ["--watch", "--check", "--bogus"]) expect((await run(dir, "check", flag)).code, flag).toBe(2);
  });
});

describe("2. the output folder and .dockerignore", () => {
  it("no output folder: project.folder-missing, a warning naming refract build, exit 0", async () => {
    const r = await run(project(base()), "check");
    expect(r.code).toBe(0);
    expect(r.err).toContain("warning[project.folder-missing]");
    expect(r.err).toContain("run refract build");
  });

  it("a built folder has no folder-missing", async () => {
    const dir = project(base());
    expect((await run(dir, "build")).code).toBe(0);
    const r = await run(dir, "check");
    expect(r.code).toBe(0);
    expect(r.err).not.toContain("project.");
  });

  it("Q1077: a .dockerignore hiding a folder git does not track is a note (the image must run refract build, no ! line), exit 0", async () => {
    const dir = project(base({ ".dockerignore": "refract/*\n" }));
    expect((await run(dir, "build")).code).toBe(0);
    const r = await run(dir, "check");
    expect(r.code).toBe(0);
    expect(r.err).toContain("note[project.dockerignore]");
    expect(r.err).toContain("the image must run refract build");
    expect(r.err).not.toContain("!refract/");
    // build --check keeps its warning
    expect((await run(dir, "build", "--check")).err).toContain("warning[project.dockerignore]");
  });

  it("Q1077: when git tracks the folder it is an error with the !refract/ line, exit 1", async () => {
    const dir = project(base({ ".dockerignore": "refract/*\n" }));
    git(dir, "init", "-q");
    expect((await run(dir, "build")).code).toBe(0);
    git(dir, "add", "refract");
    const r = await run(dir, "check");
    expect(r.code).toBe(1);
    expect(r.err).toContain("error[project.dockerignore]");
    expect(r.err).toContain("!refract/");
  });

  it("a theme whose build stopped still gets the folder and .dockerignore findings, and no peer or SCSS findings", async () => {
    const dir = project(base({ "theme.json": theme({ colorz: {} }), ".dockerignore": "refract\n", "src/a.scss": "@include button($unlayered: true);\n" }));
    const text = await run(dir, "check");
    expect(text.out).toContain("the build stopped");
    const r = await run(dir, "check", "--json");
    const j = envelope(r.out);
    expect(r.code).toBe(1);
    expect(j["findings"].map((m: { code: string }) => m.code).sort()).toEqual(["project.dockerignore", "project.folder-missing"]);
    expect(j["messages"].some((m: { code: string }) => m.code === "shape.unknown-key")).toBe(true);
  });
});

describe("3. peer copies (Q1076)", () => {
  // no adapter declares a peer yet (the manifest's `peers` is {}), so the lookup is tested on its own functions, with real folders
  const pkg = (root: string, rel: string, name: string, version: string): void => put(root, `${rel}/package.json`, JSON.stringify({ name, version }));
  const workspace = (): string => {
    const root = mkdtempSync(join(tmpdir(), "refract-chk-ws-"));
    made.push(root);
    put(root, "pnpm-workspace.yaml", 'packages:\n  - "packages/*"\n  - apps/*\n');
    put(root, "package.json", '{"name":"root","private":true}');
    put(root, "packages/ui/package.json", JSON.stringify({ name: "ui", version: "1.0.0" }));
    put(root, "apps/web/package.json", JSON.stringify({ name: "web", dependencies: { ui: "workspace:*" } }));
    put(root, "apps/other/package.json", JSON.stringify({ name: "other", dependencies: { lodash: "1" } }));
    return root;
  };

  it("the workspace fixture: ui has react 18.2.0, web (which depends on ui) has 18.3.1: one finding naming both with versions", () => {
    const root = workspace();
    pkg(root, "packages/ui/node_modules/react", "react", "18.2.0");
    pkg(root, "apps/web/node_modules/react", "react", "18.3.1");
    pkg(root, "apps/other/node_modules/react", "react", "17.0.0");
    const ui = join(root, "packages", "ui");
    const starts = peerStarts(ui, ["ui"]);
    expect(starts).toEqual([join(root, "apps", "web")]);
    const found = peerCopies(ui, join(ui, "refract"), ["react"], starts);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ code: "project.peer-copies", level: "warning" });
    expect(found[0]!.problem).toContain("react resolves to 2 copies");
    expect(found[0]!.problem).toContain(`${join(realpathSync(root), "packages", "ui", "node_modules", "react")} (18.2.0)`);
    expect(found[0]!.problem).toContain(`${join(realpathSync(root), "apps", "web", "node_modules", "react")} (18.3.1)`);
    expect(found[0]!.fix).toContain("dedupe react");
  });

  it("a pnpm-style store: both packages link to one real folder: no finding", () => {
    const root = workspace();
    pkg(root, "node_modules/.pnpm/react@18.2.0/node_modules/react", "react", "18.2.0");
    for (const rel of ["packages/ui", "apps/web"]) {
      mkdirSync(join(root, rel, "node_modules"), { recursive: true });
      symlinkSync(join(root, "node_modules/.pnpm/react@18.2.0/node_modules/react"), join(root, rel, "node_modules", "react"), "dir");
    }
    const ui = join(root, "packages", "ui");
    expect(peerCopies(ui, join(ui, "refract"), ["react"], peerStarts(ui, ["ui"]))).toEqual([]);
  });

  it("a side that finds none is named: <peer> is not reachable from <folder>", () => {
    const root = workspace();
    pkg(root, "packages/ui/node_modules/react", "react", "18.2.0");
    const ui = join(root, "packages", "ui");
    const found = peerCopies(ui, join(ui, "refract"), ["react"], peerStarts(ui, ["ui"]));
    expect(found).toHaveLength(1);
    expect(found[0]!.problem).toBe("react is not reachable from apps/web");
  });

  it("a single app: the project is the one start; one copy, or a stray copy in a parent folder reached from both sides, is nothing", () => {
    const root = mkdtempSync(join(tmpdir(), "refract-chk-app-"));
    made.push(root);
    put(root, "app/package.json", '{"name":"app"}');
    const app = join(root, "app");
    expect(peerStarts(app, ["app"])).toEqual([app]);
    pkg(root, "node_modules/react", "react", "3.0.0"); // question 160: a stray copy above the project
    expect(peerCopies(app, join(app, "refract"), ["react"], [app])).toEqual([]);
    pkg(root, "app/node_modules/react", "react", "18.0.0");
    expect(peerCopies(app, join(app, "refract"), ["react"], [app])).toEqual([]);
  });

  it("question 160: with the output outside the project's tree, the app's copy and the stray copy next to the output are two copies", () => {
    const root = mkdtempSync(join(tmpdir(), "refract-chk-out-"));
    made.push(root);
    put(root, "app/package.json", '{"name":"app"}');
    pkg(root, "app/node_modules/react", "react", "18.0.0");
    pkg(root, "ui/node_modules/react", "react", "3.0.0");
    const app = join(root, "app");
    const found = peerCopies(app, join(root, "ui", "refract"), ["react"], [app]);
    expect(found).toHaveLength(1);
    expect(found[0]!.problem).toContain("(3.0.0)");
    expect(found[0]!.problem).toContain("(18.0.0)");
  });

  it("a build whose manifest has no peers gives no peer finding (the on-disk manifest is never read)", async () => {
    const dir = project(base({ "refract/manifest.json": JSON.stringify({ manifest: 1, peers: { react: ">=18" } }) }));
    put(dir, "node_modules/react/package.json", '{"name":"react","version":"1.0.0"}');
    put(dir, "refract/node_modules/react/package.json", '{"name":"react","version":"2.0.0"}');
    expect((await run(dir, "check")).err).not.toContain("peer-copies");
  });
});

describe("4. SCSS $unlayered includes", () => {
  const FILE = ".a { color: red; }\n// @include card($unlayered: true);\n.b {\n  @include button(\n    $size: lg,\n    $unlayered: true\n  );\n}\n.c { @include button($size: sm); }\n";
  it("a Refract part: a warning with file:line, the part and the state, disabled and env rules it beats; a plain warning does not fail --strict", async () => {
    const dir = project(base({ "theme.json": BUTTON, "src/app.scss": FILE }));
    expect((await run(dir, "build")).code).toBe(0); // the output folder is there
    const r = await run(dir, "check");
    expect(r.code).toBe(0);
    const hits = r.err.split("\n").filter((l) => l.includes("project.scss-unlayered"));
    expect(hits).toHaveLength(1);
    expect(hits[0]).toContain("src/app.scss:4");
    expect(hits[0]).toContain("button.root");
    expect(hits[0]).toContain("state rules (hover)");
    expect(hits[0]).toContain("disabled rules (disabled)");
    expect(r.out).toContain("scanned 1 .scss/.sass file");
    const strict = await run(dir, "check", "--strict");
    expect(strict.err).toContain("warning[project.scss-unlayered]");
    expect(strict.code).toBe(0);
  });

  it("strategy: atomic prints a line about the class strings after the CSS line; composed prints none", async () => {
    const dir = project(base({ "theme.json": BUTTON }));
    expect((await run(dir, "build")).out).not.toContain("classes:");
    put(dir, "refract.config.json", JSON.stringify({ adapters: [{ use: "css" }], strategy: "atomic" }));
    const lines = (await run(dir, "build")).out.split("\n");
    const at = lines.findIndex((l) => l.startsWith("css: "));
    expect(lines[at + 1]).toMatch(/^shared classes: \d+ \(\d+ on two or more parts\), [\d.]+ per part \(median\), \d+ at most \(button\.\w+\)$/);
  });

  it("--strict raises the unbuilt-feature warnings (build.not-yet) to errors: counts and text agree, exit 1", async () => {
    const dir = project(base({ "refract.config.json": JSON.stringify({ adapters: [{ use: "css", sourceMap: true }] }) }));
    const plain = await run(dir, "check");
    expect(plain.err).toContain("warning[build.not-yet]");
    expect(plain.code).toBe(0);
    const strict = await run(dir, "check", "--strict");
    expect(strict.err).toContain("error[build.not-yet]");
    expect(strict.code).toBe(1);
    expect(strict.out).toContain("1 error");
    expect(envelope((await run(dir, "check", "--strict", "--json")).out).counts.error).toBe(1);
  });

  it("an unknown mixin, strings, comments and url(http://…) give no finding; .sass is read; node_modules and hidden folders are not", async () => {
    const dir = project(
      base({
        "theme.json": BUTTON,
        "src/a.scss": '@include app-button($unlayered: true);\n.x { content: "@include button($unlayered: true)"; background: url(http://x.test/a.png); }\n.y { content: "a)"; @include lib.other($unlayered: true); }\n/* @include button($unlayered: true) */\n',
        "src/b.sass": ".z\n  @include button-icon($unlayered: true)\n",
        "node_modules/z/z.scss": "@include button($unlayered: true);\n",
        ".cache/c.scss": "@include button($unlayered: true);\n",
        "lib/ns.scss": "@use 'x' as ns;\n.q { @include ns.button($unlayered: true); }\n",
      }),
    );
    const j = envelope((await run(dir, "check", "--json")).out);
    const hits = j["findings"].filter((m: { code: string }) => m.code === "project.scss-unlayered").map((m: { file: string; path: string }) => `${m.file} ${m.path}`);
    expect(hits).toEqual(["lib/ns.scss button.root", "src/b.sass button.icon"]);
    expect(j["result"].scanned).toBe(3);
  });

  it("finds a mixin however Sass writes it: a leading digit, `_` for `-`, the indented `+`; `$unlayered: false` is no finding, and an axis value is no rule the include beats", async () => {
    const css = { css: { color: "red" }, states: { hover: { css: { color: "blue" } } } };
    const dir = project(
      base({
        "theme.json": JSON.stringify({ format: 2, components: { "2col": { parts: { root: css } }, tab_bar: { axes: { size: { sm: { css: { top: 1 } } } }, parts: { root: css } } } }),
        "src/a.scss": ".a { @include df.\\32 col($unlayered: true); }\n.b { @include df.tab_bar($unlayered: true); }\n.c { @include df.tab-bar($size: sm, $unlayered: false); }\n",
        "src/b.sass": ".d\n  +df.tab-bar($unlayered: true)\n  width: calc(1px +tab-bar($unlayered: true))\n",
        "src/c.scss": ".e { width: 1px\n +tab-bar($unlayered: true); }\n",
      }),
    );
    const j = envelope((await run(dir, "check", "--json")).out);
    const hits = j["findings"].filter((m: { code: string }) => m.code === "project.scss-unlayered");
    expect(hits.map((m: { file: string; line: number; path: string }) => `${m.file}:${m.line} ${m.path}`)).toEqual(["src/a.scss:1 2col.root", "src/a.scss:2 tab_bar.root", "src/b.sass:2 tab_bar.root"]);
    for (const m of hits) expect(m.problem).toContain("state rules (hover)");
    for (const m of hits) expect(m.problem).not.toContain("size=");
  });

  it("two includes in one file are two findings (line and column are part of the identity)", async () => {
    const dir = project(base({ "theme.json": BUTTON, "src/a.scss": ".a { @include button($unlayered: true); }\n.b { @include button($unlayered: true); }\n" }));
    const j = envelope((await run(dir, "check", "--json")).out);
    expect(j["findings"].filter((m: { code: string }) => m.code === "project.scss-unlayered").map((m: { line: number }) => m.line)).toEqual([1, 2]);
  });

  it("blankSass keeps offsets and lines", () => {
    const t = '// a\n"x)"/* y\n */ url(http://q) @include a("s")';
    const b = blankSass(t);
    expect(b).toHaveLength(t.length);
    expect(b.split("\n")).toHaveLength(3);
    expect(b).toContain("@include a(");
    expect(b).not.toContain("http");
  });
});

describe("5. checkProject on its own", () => {
  it("a missing folder and a hiding .dockerignore, outside git: a warning and a note", () => {
    const dir = project(base({ ".dockerignore": "refract\n" }));
    const m = checkProject({ cwd: dir, dir: join(dir, "refract"), files: {} });
    expect(m.map((x) => `${x.level}:${x.code}`)).toEqual(["warning:project.folder-missing", "note:project.dockerignore"]);
  });
});
