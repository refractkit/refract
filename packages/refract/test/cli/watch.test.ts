// Step 192a (M1.T8.S1a): `refract build --watch` and `refract dev -- <cmd>`. The loop runs in memory against temp projects (a real `fs.watch`, a real 50 ms debounce);
// the child and signal tests run the built bin as a real process, and every process a test starts is killed in `finally`.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, closeSync, existsSync, openSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { ownOutput, RECHECK_MS, watchLoop } from "../../src/cli/watch";
import type { LoopDeps, Sources, Watcher } from "../../src/cli/watch";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const BIN = join(PKG, "dist", "cli", "bin.cjs");
const made: string[] = [];
const project = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-watch-"));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const theme = (ink: string, extra: object = {}): string => JSON.stringify({ format: 2, colors: { ink }, layout: { spacing: { base: 4, scale: { md: 4 } } }, ...extra });
const CONFIG = JSON.stringify({ prefix: "x", adapters: [{ use: "css" }] });
const base = (extra: Record<string, string> = {}): Record<string, string> => ({ "refract.config.json": CONFIG, "theme.json": theme("#111111"), "package.json": '{"name":"app"}', ...extra });
const css = (dir: string): string => readFileSync(join(dir, "refract", "theme.css"), "utf8");
/** The printed value of the ink colour (the printer turns a hex seed into oklch, so the tests compare printed values). */
const ink = (dir: string): string => /--x-color-ink: ([^;]+);/.exec(css(dir))?.[1] ?? "none";
/** A window in which every run that a change started has printed (a run takes a few ms after a 50 ms debounce). */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 600));
const mtime = (dir: string): number => statSync(join(dir, "refract", "theme.css")).mtimeMs;

/** A `build --watch` in memory: `runs(n)` resolves when n runs have printed their end (text: the counts line; --json: an envelope line), within 4 s. */
function watching(cwd: string, ...flags: string[]) {
  const ac = new AbortController();
  let out = "";
  let err = "";
  let seen = 0;
  const waiters: { n: number; ok: () => void; fail: (e: Error) => void; timer: NodeJS.Timeout }[] = [];
  const count = (): number => (flags.includes("--json") ? out.split("\n").filter((l) => l.startsWith("{")).length : (out.match(/^\[refract\] .*\(\d+ ms\)$/gm) ?? []).length);
  const poke = (): void => {
    seen = count();
    for (const w of waiters.filter((x) => seen >= x.n)) {
      clearTimeout(w.timer);
      waiters.splice(waiters.indexOf(w), 1);
      w.ok();
    }
  };
  const done = main(["build", "--watch", ...flags], {
    cwd,
    stdout: { write: (t) => ((out += t), poke()) },
    stderr: { write: (t) => void (err += t) },
    signal: ac.signal,
  });
  return {
    get out() {
      return out;
    },
    get err() {
      return err;
    },
    runs: (n: number): Promise<void> =>
      new Promise((ok, fail) => {
        if (seen >= n) return ok();
        const timer = setTimeout(() => fail(new Error(`run ${n} did not print within 10 s; ${seen} did.\nstdout:\n${out}\nstderr:\n${err}`)), 4000);
        waiters.push({ n, ok, fail, timer });
      }),
    runCount: (): number => count(),
    stop: async (): Promise<number> => {
      ac.abort();
      return done;
    },
  };
}

describe("1. build --watch rebuilds on a change", () => {
  it("a seed edit rewrites theme.css; the same content writes nothing; an include file, and a new file the glob matches, rebuild", async () => {
    const dir = project({
      ...base({ "refract.config.json": JSON.stringify({ prefix: "x", adapters: [{ use: "css" }], themes: [{ theme: "./theme.json", include: ["src/**/*.theme.json"], out: "./refract" }] }) }),
      "src/card.theme.json": JSON.stringify({ components: { card: { css: { padding: 8 } } } }),
    });
    const w = watching(dir);
    try {
      await w.runs(1);
      const first = ink(dir);
      expect(first).not.toBe("none");
      expect(css(dir)).toMatch(/\.x-card\b/);
      // a seed edit
      writeFileSync(join(dir, "theme.json"), theme("#222222"));
      await w.runs(2); // (the wait is bounded at 10 s; the 2 s of the spec is a dev-machine figure, not asserted on a loaded CI box)
      const second = ink(dir);
      expect(second).not.toBe(first);
      // the same content again starts no run; the same theme written another way (pretty-printed) does, and writes nothing: the mtime is the old one and the output says so
      const old = new Date(mtime(dir) - 60_000);
      utimesSync(join(dir, "refract", "theme.css"), old, old);
      writeFileSync(join(dir, "theme.json"), theme("#222222"));
      await settle(); // a run that the same content started would print within this window
      expect(w.runCount()).toBe(2);
      writeFileSync(join(dir, "theme.json"), JSON.stringify(JSON.parse(theme("#222222")), null, 2));
      await w.runs(3);
      await settle();
      expect(w.runCount()).toBe(3);
      expect(statSync(join(dir, "refract", "theme.css")).mtimeMs).toBeCloseTo(old.getTime(), -2);
      expect(w.out).toMatch(/theme\.json changed → no changes \(\d+ ms\)/);
      // an include file
      writeFileSync(join(dir, "src", "card.theme.json"), JSON.stringify({ components: { card: { css: { padding: 12 } } } }));
      await w.runs(4);
      expect(css(dir)).toMatch(/12px|0\.75rem/);
      // a new file the glob matches
      mkdirSync(join(dir, "src", "menu"), { recursive: true });
      writeFileSync(join(dir, "src", "menu", "menu.theme.json"), JSON.stringify({ components: { menu: { css: { margin: 0 } } } }));
      await w.runs(5);
      expect(css(dir)).toMatch(/\.x-menu\b/);
      expect(await w.stop()).toBe(0);
    } finally {
      await w.stop();
    }
  });

  it("a watch says which tokens a used-tokens build left out (R13): on the first run, and again only when they change", async () => {
    const dir = project(base({ "index.html": '<p style="color: var(--x-color-ink)"></p>' }));
    const w = watching(dir);
    try {
      await w.runs(1);
      const line = /^\[refract\] tokens: \d+ of \d+ printed \(\d+ unread; content scan: [^;]+; tokens: "all" keeps them, tokens: \{ keep \} keeps some; refract check --list=trimmed names them\)$/gm;
      expect(w.out.match(line)).toHaveLength(1);
      writeFileSync(join(dir, "theme.json"), theme("#222222"));
      await w.runs(2);
      await settle();
      expect(w.out.match(line)).toHaveLength(1); // the same tokens are left out: nothing new to say
      writeFileSync(join(dir, "index.html"), '<p style="color: var(--x-color-ink); margin: var(--x-spacing-md)"></p>');
      await w.runs(3);
      await settle();
      expect(w.out.match(line)).toHaveLength(2);
      expect(await w.stop()).toBe(0);
    } finally {
      await w.stop();
    }
  });

  it("a rebuild of unchanged output prints nothing to the output folder: no file's mtime moves", async () => {
    const dir = project(base());
    const w = watching(dir);
    try {
      await w.runs(1);
      const files = ["theme.css", "manifest.json", "index.js", ".refract-files"].map((f) => join(dir, "refract", f));
      const stale = new Date(Date.now() - 60_000);
      for (const f of files) utimesSync(f, stale, stale);
      writeFileSync(join(dir, "theme.json"), JSON.stringify(JSON.parse(theme("#111111")), null, 2));
      await w.runs(2);
      for (const f of files) expect(statSync(f).mtimeMs, f).toBeCloseTo(stale.getTime(), -2);
    } finally {
      await w.stop();
    }
  });

  it("a watch run is readable (comments after expressions); a plain build is not", async () => {
    const dir = project(base({ "theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" }, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, live: true } } }) }));
    const w = watching(dir);
    try {
      await w.runs(1);
      const watched = css(dir);
      expect(await w.stop()).toBe(0);
      rmSync(join(dir, "refract"), { recursive: true });
      expect((await main(["build"], { cwd: dir, stdout: { write: () => 0 }, stderr: { write: () => 0 } }))).toBe(0);
      expect(watched).toMatch(/\/\* [=≈] [^*]+ \*\//);
      expect(css(dir)).not.toMatch(/\/\* [=≈] [^*]+ \*\//);
    } finally {
      await w.stop();
    }
  });
});

describe("2. an invalid edit keeps the last output", () => {
  it("a typo key logs its message, theme.css stays byte-identical, and the next valid edit rebuilds", async () => {
    const dir = project(base());
    const w = watching(dir);
    try {
      await w.runs(1);
      const good = css(dir);
      writeFileSync(join(dir, "theme.json"), theme("#111111", { colrs: { x: "#fff" } }));
      await w.runs(2);
      expect(w.err).toContain("error[shape.unknown-key]");
      expect(w.err).toContain("[refract] 1 error(s) in theme, kept the last output");
      expect(css(dir)).toBe(good);
      writeFileSync(join(dir, "theme.json"), theme("#333333"));
      await w.runs(3);
      expect(css(dir)).not.toBe(good);
      expect(await w.stop()).toBe(0);
    } finally {
      await w.stop();
    }
  });

  it("a theme that does not parse, and a config that does not load, keep the output; fixing either shows", async () => {
    const dir = project(base());
    const w = watching(dir);
    try {
      await w.runs(1);
      const good = css(dir);
      writeFileSync(join(dir, "theme.json"), "{ not json");
      await w.runs(2);
      expect(css(dir)).toBe(good);
      writeFileSync(join(dir, "refract.config.json"), "{ nope");
      await w.runs(3);
      expect(css(dir)).toBe(good);
      writeFileSync(join(dir, "refract.config.json"), CONFIG);
      writeFileSync(join(dir, "theme.json"), theme("#444444"));
      await w.runs(4);
      expect(css(dir)).not.toBe(good);
    } finally {
      await w.stop();
    }
  });

  it("--json: each rebuild is one parseable envelope line, and stdout carries nothing else", async () => {
    const dir = project(base());
    const w = watching(dir, "--json");
    try {
      await w.runs(1);
      writeFileSync(join(dir, "theme.json"), theme("#111111", { colrs: {} }));
      await w.runs(2);
      writeFileSync(join(dir, "theme.json"), theme("#555555"));
      await w.runs(3);
      await w.stop();
      const lines = w.out.split("\n").filter((l) => l !== "");
      expect(lines).toHaveLength(3);
      const envs = lines.map((l) => JSON.parse(l) as { ok: boolean; command: string });
      expect(envs.map((e) => e.ok)).toEqual([true, false, true]);
      expect((envs[1] as unknown as { messages: { code: string }[] }).messages.map((m) => m.code)).toEqual(["shape.unknown-key"]);
      expect(envs.map((e) => (e as unknown as { seq: number }).seq)).toEqual([1, 2, 3]);
      expect(envs.map((e) => (e as unknown as { trigger: string[] }).trigger)).toEqual([["start"], ["theme.json"], ["theme.json"]]);
      expect(envs[0]!.command).toBe("build");
    } finally {
      await w.stop();
    }
  });
});

/** Resolves when `ok()` holds (checked every 25 ms), or fails after `ms`. A test's own wait for a file another process makes. */
const until = (ok: () => boolean, ms = 10_000): Promise<void> =>
  new Promise((done, fail) => {
    const t0 = Date.now();
    const tick = (): void => (ok() ? done() : Date.now() - t0 > ms ? fail(new Error("timed out waiting")) : void setTimeout(tick, 25));
    tick();
  });

describe("1b. modules the theme and the config import (a fresh worker per rebuild)", () => {
  const PALETTE = (ink: string): string => `export const ink = "${ink}";\n`;
  const THEME_TS = `import { ink } from "./palette.ts";\nexport default { format: 2, colors: { ink }, layout: { spacing: { base: 4, scale: { md: 4 } } } };\n`;
  it("editing ./palette.ts rebuilds with the new value; editing theme.ts after that still sees the new palette", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": THEME_TS, "palette.ts": PALETTE("#111111"), "package.json": '{"name":"app"}' });
    const w = watching(dir);
    try {
      await w.runs(1);
      const first = ink(dir);
      writeFileSync(join(dir, "palette.ts"), PALETTE("#222222"));
      await w.runs(2);
      const second = ink(dir);
      expect(second).not.toBe(first);
      expect(w.out).toContain("palette.ts changed");
      // theme.ts edited: a seed it has (the spacing) changes, and the colour stays the new palette's
      writeFileSync(join(dir, "theme.ts"), THEME_TS.replace("md: 4", "md: 8"));
      await w.runs(3);
      expect(ink(dir)).toBe(second);
      expect(css(dir)).toMatch(/--x-spacing-md: 32px/);
    } finally {
      await w.stop();
    }
  });

  it("a config module that imports a helper: editing the helper rebuilds", async () => {
    const config = (prefix: string): string => `export const prefix = "${prefix}";\n`;
    const dir = project({
      "refract.config.ts": `import { prefix } from "./helper.ts";\nexport default { prefix, adapters: [{ use: "css" }] };\n`,
      "helper.ts": config("x"),
      "theme.json": theme("#111111"),
      "package.json": '{"name":"app"}',
    });
    const w = watching(dir);
    try {
      await w.runs(1);
      expect(css(dir)).toContain("--x-color-ink");
      writeFileSync(join(dir, "helper.ts"), config("y"));
      await w.runs(2);
      expect(css(dir)).toContain("--y-color-ink");
      expect(css(dir)).not.toContain("--x-color-ink");
    } finally {
      await w.stop();
    }
  });

  it("an extends chain: theme -> mid -> base, an edit of the far end rebuilds", async () => {
    const base = (ink: string): string => `export default { format: 2, colors: { ink: "${ink}" }, layout: { spacing: { base: 4, scale: { md: 4 } } } };\n`;
    const dir = project({
      "refract.config.json": CONFIG,
      "theme.ts": `import mid from "./mid.ts";\nexport default { extends: mid };\n`,
      "mid.ts": `import base from "./base.ts";\nexport default { extends: base };\n`,
      "base.ts": base("#111111"),
      "package.json": '{"name":"app"}',
    });
    const w = watching(dir);
    try {
      await w.runs(1);
      const first = ink(dir);
      writeFileSync(join(dir, "base.ts"), base("#333333"));
      await w.runs(2);
      expect(ink(dir)).not.toBe(first);
    } finally {
      await w.stop();
    }
  });
});

describe("1b2. a value that cannot leave the worker", () => {
  it("a theme with a function in it is loaded in this thread instead and reported like any other fault, not a crash", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": `export default { format: 2, colors: { ink: "#111111" }, junk: () => 1 };\n`, "package.json": '{"name":"app"}' });
    const w = watching(dir);
    try {
      await w.runs(1);
      expect(w.err).toContain("junk");
      expect(await w.stop()).toBe(0);
    } finally {
      await w.stop();
    }
  });
});

describe("1c. what a save looks like", () => {
  it("a rename-save (a temporary file written, then renamed over the theme) rebuilds", async () => {
    const dir = project(base());
    const w = watching(dir);
    try {
      await w.runs(1);
      const first = ink(dir);
      writeFileSync(join(dir, ".theme.json.swp"), theme("#444444"));
      renameSync(join(dir, ".theme.json.swp"), join(dir, "theme.json"));
      await w.runs(2);
      expect(ink(dir)).not.toBe(first);
    } finally {
      await w.stop();
    }
  });

  it("deleting the theme file logs a message and keeps the output; recreating it rebuilds", async () => {
    const dir = project(base());
    const w = watching(dir);
    try {
      await w.runs(1);
      const good = css(dir);
      rmSync(join(dir, "theme.json"));
      await w.runs(2);
      expect(w.err).toContain("theme.json");
      expect(css(dir)).toBe(good);
      writeFileSync(join(dir, "theme.json"), theme("#555555"));
      await w.runs(3);
      expect(css(dir)).not.toBe(good);
    } finally {
      await w.stop();
    }
  });

  it("an include folder deleted and made again is watched again; a glob base that did not exist is watched once it does", async () => {
    const dir = project({
      ...base({ "refract.config.json": JSON.stringify({ prefix: "x", adapters: [{ use: "css" }], themes: [{ theme: "./theme.json", include: ["src/**/*.theme.json", "later/**/*.theme.json"], out: "./refract" }] }) }),
      "src/a.theme.json": JSON.stringify({ components: { card: { css: { padding: 8 } } } }),
    });
    const w = watching(dir);
    try {
      await w.runs(1);
      expect(css(dir)).toMatch(/\.x-card\b/);
      rmSync(join(dir, "src"), { recursive: true });
      await w.runs(2);
      expect(css(dir)).not.toMatch(/\.x-card\b/);
      mkdirSync(join(dir, "src"));
      writeFileSync(join(dir, "src", "b.theme.json"), JSON.stringify({ components: { menu: { css: { margin: 0 } } } }));
      await w.runs(3);
      expect(css(dir)).toMatch(/\.x-menu\b/);
      mkdirSync(join(dir, "later"));
      writeFileSync(join(dir, "later", "c.theme.json"), JSON.stringify({ components: { tab: { css: { margin: 0 } } } }));
      await w.runs(4);
      expect(css(dir)).toMatch(/\.x-tab\b/);
    } finally {
      await w.stop();
    }
  });
});

describe("1d. a failed rebuild keeps the last output per theme", () => {
  const two = (b: object, a = theme("#111111")): Record<string, string> => ({
    "refract.config.json": JSON.stringify({ prefix: "x", adapters: [{ use: "css" }], themes: [{ name: "a", theme: "./a.json", out: "./out-a" }, { name: "b", theme: "./b.json", out: "./out-b" }] }),
    "a.json": a,
    "b.json": JSON.stringify({ format: 2, colors: { ink: "#222222" }, ...b }),
    "package.json": '{"name":"app"}',
  });
  const read = (dir: string, t: string): string => readFileSync(join(dir, `out-${t}`, "theme.css"), "utf8");

  it("a typo in the second theme keeps its files, and the first theme still updates", async () => {
    const dir = project(two({}));
    const w = watching(dir);
    try {
      await w.runs(1);
      const b0 = read(dir, "b");
      const a0 = read(dir, "a");
      writeFileSync(join(dir, "a.json"), theme("#999999"));
      writeFileSync(join(dir, "b.json"), JSON.stringify({ format: 2, colors: { ink: "#222222" }, colrs: {} }));
      await w.runs(2);
      expect(read(dir, "b")).toBe(b0);
      expect(read(dir, "a")).not.toBe(a0);
      expect(w.err).toContain("[refract] 1 error(s) in b, kept the last output");
      expect(w.out).toMatch(/→ css: \d+ files?/);
    } finally {
      await w.stop();
    }
  });

  it("the first run writes what `refract build` would: the healthy theme is written, the one with a typo is not", async () => {
    const dir = project(two({ colrs: {} }));
    const w = watching(dir);
    try {
      await w.runs(1);
      expect(existsSync(join(dir, "out-a", "theme.css"))).toBe(true);
      expect(existsSync(join(dir, "out-b", "theme.css"))).toBe(false);
      expect(w.err).toContain("[refract] 1 error(s) in b\n");
      expect(w.err).not.toContain("kept the last output");
    } finally {
      await w.stop();
    }
  });
});

describe("1e. the terminal lines", () => {
  it("says what it watches, then one line per rebuild with the changed file, the files per output and the time", async () => {
    const dir = project(base());
    const w = watching(dir);
    try {
      await w.runs(1);
      await until(() => w.out.includes("watching"));
      expect(w.out).toMatch(/^\[refract\] built → types: 1 file, css: \d+ files, core: \d+ files \(\d+ ms\)$/m);
      expect(w.out).toMatch(/^\[refract\] watching theme\.json \(\d+ files\)$/m);
      writeFileSync(join(dir, "theme.json"), theme("#777777"));
      await w.runs(2);
      expect(w.out).toMatch(/^\[refract\] theme\.json changed → css: \d+ files?(, core: \d+ files?)? \(\d+ ms\)$/m);
    } finally {
      await w.stop();
    }
  });
});

describe("1g. the token types (step 199)", () => {
  it("--watch rewrites theme.tokens.d.ts on a change that adds, renames or removes a token, and only then (changed-only)", async () => {
    const dir = project(base());
    const file = join(dir, "theme.tokens.d.ts");
    const w = watching(dir);
    try {
      await w.runs(1);
      expect(readFileSync(file, "utf8")).toContain('"colors.ink": true');
      // a value change keeps the paths: no types in the run's line
      writeFileSync(join(dir, "theme.json"), theme("#222222"));
      await w.runs(2);
      expect(w.out).toMatch(/^\[refract\] theme\.json changed → css: \d+ files?(, core: \d+ files?)? \(\d+ ms\)$/m);
      // a new token: written, and said
      writeFileSync(join(dir, "theme.json"), theme("#222222", { colors: { ink: "#222222", accent: "#ff0000" } }));
      await w.runs(3);
      expect(readFileSync(file, "utf8")).toContain('"colors.accent": true');
      expect(w.out).toMatch(/^\[refract\] theme\.json changed → types: 1 file, css: /m);
      // a rename
      writeFileSync(join(dir, "theme.json"), theme("#222222", { colors: { ink: "#222222", signal: "#ff0000" } }));
      await w.runs(4);
      expect(readFileSync(file, "utf8")).toContain('"colors.signal": true');
      expect(readFileSync(file, "utf8")).not.toContain("colors.accent");
      // a removal
      writeFileSync(join(dir, "theme.json"), theme("#222222"));
      await w.runs(5);
      expect(readFileSync(file, "utf8")).not.toContain("colors.signal");
      // writing the types beside the theme does not start a run of its own
      expect(w.runCount()).toBe(5);
    } finally {
      await w.stop();
    }
  });
});

describe("1g2. the watcher's own writes (step 202)", () => {
  /** True when no run prints within `ms` after `from` runs have (a bounded wait on the output, not a fixed sleep of the test's own). */
  const quiet = (w: ReturnType<typeof watching>, from: number, ms: number): Promise<boolean> =>
    new Promise((res) => {
      const t0 = Date.now();
      const tick = (): void => (w.runCount() > from ? res(false) : Date.now() - t0 >= ms ? res(true) : void setTimeout(tick, 25));
      tick();
    });

  it("a save that changes the token paths produces exactly one build line: the types file the watcher writes starts no second run", async () => {
    const dir = project(base());
    const w = watching(dir);
    try {
      await w.runs(1);
      writeFileSync(join(dir, "theme.json"), theme("#222222", { colors: { ink: "#222222", accent: "#ff0000" } }));
      await w.runs(2);
      expect(readFileSync(join(dir, "theme.tokens.d.ts"), "utf8")).toContain('"colors.accent": true');
      // a second run would be "theme.tokens.d.ts changed → no changes", about a build's time later
      expect(await quiet(w, 2, 1500)).toBe(true);
      expect(w.out).not.toMatch(/theme\.tokens\.d\.ts changed/);
      expect(w.runCount()).toBe(2);
    } finally {
      await w.stop();
    }
  });

  it("with the css adapter missing the watch still writes the token types, and reports the adapter error", async () => {
    const dir = project(base());
    rmSync(join(dir, "node_modules", "@refractkit", "css"), { force: true });
    const w = watching(dir);
    try {
      await w.runs(1);
      expect(w.err).toMatch(/adapter\.not-installed/);
      writeFileSync(join(dir, "theme.json"), theme("#222222", { colors: { ink: "#222222", accent: "#ff0000" } }));
      await w.runs(2);
      expect(readFileSync(join(dir, "theme.tokens.d.ts"), "utf8")).toContain('"colors.accent": true');
      expect(w.out).toMatch(/theme\.json changed → types: 1 file/);
      expect(w.err.match(/adapter\.not-installed/g)!.length).toBeGreaterThanOrEqual(1);
    } finally {
      await w.stop();
    }
  });
});

describe("1h. a workspace theme's token types (Q1104)", () => {
  it("an app's --watch writes the token types of the shared theme in packages/ui on start and when a token is added; a plain refract build in the app does not touch them", async () => {
    const dir = project({
      "pnpm-workspace.yaml": 'packages:\n  - "packages/*"\n  - "apps/*"\n',
      "package.json": '{"name":"root","private":true}',
      "packages/ui/package.json": '{"name":"acme-ui"}',
      "packages/ui/theme.json": theme("#111111"),
      "apps/web/package.json": '{"name":"acme-web"}',
      "apps/web/refract.config.json": JSON.stringify({ prefix: "x", adapters: [{ use: "css" }], themes: [{ theme: "../../packages/ui/theme.json" }] }),
    });
    const app = join(dir, "apps", "web");
    mkdirSync(join(app, "node_modules", "@refractkit"), { recursive: true });
    symlinkSync(CSS_PKG, join(app, "node_modules", "@refractkit", "css"), "dir");
    symlinkSync(PKG, join(app, "node_modules", "@refractkit", "core"), "dir");
    const file = join(dir, "packages", "ui", "theme.tokens.d.ts");
    const w = watching(app);
    try {
      await w.runs(1);
      expect(readFileSync(file, "utf8")).toContain('"colors.ink": true');
      expect(existsSync(join(app, "theme.tokens.d.ts"))).toBe(false);
      expect(w.out).toMatch(/built → types: 1 file, css: /);
      writeFileSync(join(dir, "packages", "ui", "theme.json"), theme("#111111", { colors: { ink: "#111111", accent: "#ff0000" } }));
      await w.runs(2);
      expect(readFileSync(file, "utf8")).toContain('"colors.accent": true');
    } finally {
      await w.stop();
    }
    // `refract build` writes only what is inside the app: the shared theme's file is as the app's watch left it, and a missing one stays missing
    rmSync(file);
    let out = "";
    expect(await main(["build"], { cwd: app, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (out += t) } }), out).toBe(0);
    expect(existsSync(file)).toBe(false);
    expect(existsSync(join(app, "refract", "theme.css"))).toBe(true);
  });
});

describe("1g3. a watch whose output is redirected into the project (step 289)", () => {
  it("ownOutput names the file a descriptor writes to, by inode, and nothing else", () => {
    const dir = project({ "a.log": "", "b.log": "" });
    const fd = openSync(join(dir, "a.log"), "w");
    try {
      const own = ownOutput([fd, 999999]);
      expect(own(join(dir, "a.log"))).toBe(true);
      expect(own(join(dir, "b.log"))).toBe(false);
      expect(own(join(dir, "missing.log"))).toBe(false);
    } finally {
      closeSync(fd);
    }
  });

  it("build --watch > watch.log inside the project does not rebuild on its own log; a real edit still does", async () => {
    const dir = project(base());
    const log = join(dir, "watch.log");
    const fd = openSync(log, "w");
    const p = spawn(process.execPath, [BIN, "build", "--watch"], { cwd: dir, stdio: ["ignore", fd, fd] });
    try {
      const lines = (): string[] => readFileSync(log, "utf8").split("\n").filter((l) => l.startsWith("[refract]"));
      await until(() => lines().length >= 2, 8000);
      await new Promise((r) => setTimeout(r, 1500));
      expect(lines().filter((l) => /changed/.test(l))).toEqual([]);
      writeFileSync(join(dir, "theme.json"), theme("#222222"));
      await until(() => lines().some((l) => l.includes("theme.json changed")), 8000);
      await new Promise((r) => setTimeout(r, 1500));
      expect(lines().filter((l) => /changed/.test(l))).toHaveLength(1);
    } finally {
      p.kill("SIGKILL");
      closeSync(fd);
    }
  });
});

describe("1g4. a watch piped through tee into the project (review of step 289, M1)", () => {
  it("build --watch 2>&1 | tee watch.log does not rebuild on its own log; a real edit still does", async () => {
    const dir = project(base());
    const log = join(dir, "watch.log");
    const p = spawn("sh", ["-c", `exec 2>&1; "${process.execPath}" "${BIN}" build --watch | tee watch.log`], { cwd: dir, stdio: "ignore", detached: true });
    const lines = (): string[] => (existsSync(log) ? readFileSync(log, "utf8").split("\n").filter((l) => l.startsWith("[refract]")) : []);
    try {
      await until(() => lines().length >= 2, 8000);
      await new Promise((r) => setTimeout(r, 1500));
      expect(lines().filter((l) => /changed/.test(l))).toEqual([]);
      writeFileSync(join(dir, "theme.json"), theme("#222222"));
      await until(() => lines().some((l) => l.includes("theme.json changed")), 8000);
      await new Promise((r) => setTimeout(r, 1500));
      expect(lines().filter((l) => /changed/.test(l))).toHaveLength(1);
    } finally {
      try {
        process.kill(-p.pid!, "SIGKILL");
      } catch {
        // gone
      }
    }
  });
});

describe("1g5. a log file in the project (step 305)", () => {
  it("a log another process writes (dev.log, existing or new) starts no run; a real edit still does", async () => {
    const dir = project(base({ "src/app.css": ".a { color: var(--x-color-ink); }\n", "dev.log": "started\n" }));
    const w = watching(dir);
    try {
      await w.runs(1);
      await settle();
      writeFileSync(join(dir, "dev.log"), "started\nmore output\n");
      writeFileSync(join(dir, "other.log"), "new\n");
      writeFileSync(join(dir, "other.log"), "new\nagain\n");
      await settle();
      expect(w.runCount()).toBe(1);
      expect(w.out).not.toMatch(/\.log changed/);
      writeFileSync(join(dir, "theme.json"), theme("#222222"));
      await w.runs(2);
      expect(w.out).toContain("theme.json changed");
    } finally {
      await w.stop();
    }
  });
});

describe("1g6. a file the project's .gitignore covers (step 314)", () => {
  it("a write to a gitignored glob (run.out), a gitignored folder (tmp/, coverage/) or a file in it starts no run; a file it does not cover still does", async () => {
    const dir = project(base({ "src/app.css": ".a { color: var(--x-color-ink); }\n", ".gitignore": "# output\ntmp/\ncoverage/**\n*.out\n", "run.out": "one\n", "coverage/lcov.txt": "a\n" }));
    const w = watching(dir);
    try {
      await w.runs(1);
      await settle();
      writeFileSync(join(dir, "run.out"), "one\ntwo\n");
      writeFileSync(join(dir, "new.out"), "x\n");
      mkdirSync(join(dir, "tmp"));
      writeFileSync(join(dir, "tmp", "out.txt"), "x\n");
      writeFileSync(join(dir, "coverage", "lcov.txt"), "a\nb\n");
      writeFileSync(join(dir, "coverage", "new.txt"), "a\n");
      await settle();
      expect(w.runCount()).toBe(1);
      expect(w.out).not.toMatch(/changed/);
      // a text file nothing ignores is still a change of the project
      writeFileSync(join(dir, "notes.txt"), "uses --x-color-ink\n");
      await w.runs(2);
      expect(w.out).toContain("notes.txt changed");
    } finally {
      await w.stop();
    }
  });
});

const gitInit = (dir: string): void => {
  spawnSync("git", ["init", "-q"], { cwd: dir });
};

describe("1g7. the watch asks git what it ignores in a git project, and reads no pattern it cannot read elsewhere (step 314)", () => {
  const CSS = ".a { color: var(--x-color-ink); }\n";
  const git = (extra: Record<string, string>, ignore: string): string => {
    const dir = project(base({ "src/app.css": CSS, ".gitignore": ignore, ...extra }));
    gitInit(dir);
    return dir;
  };
  it("a brace pattern (*.{gen,tmp2}) is literal to git: a.gen is a project file and its var read rebuilds", async () => {
    for (const repo of [true, false]) {
      const dir = project(base({ "src/app.css": CSS, ".gitignore": "*.{gen,tmp2}\n" }));
      if (repo) gitInit(dir);
      const w = watching(dir);
      try {
        await w.runs(1);
        await settle();
        writeFileSync(join(dir, "a.gen"), "uses --x-color-ink\n");
        await w.runs(2);
        expect(w.out).toContain("a.gen changed");
      } finally {
        await w.stop();
      }
    }
  });
  it("a negation (!keep.out) and an anchored pattern (/rootonly.txt) are git's rule", async () => {
    const dir = git({ "sub/x.txt": "x\n" }, "*.out\n!keep.out\n/rootonly.txt\n");
    const w = watching(dir);
    try {
      await w.runs(1);
      await settle();
      writeFileSync(join(dir, "skip.out"), "x\n");
      writeFileSync(join(dir, "rootonly.txt"), "x\n");
      await settle();
      expect(w.runCount()).toBe(1);
      writeFileSync(join(dir, "keep.out"), "uses --x-color-ink\n");
      await w.runs(2);
      expect(w.out).toContain("keep.out changed");
      writeFileSync(join(dir, "sub", "rootonly.txt"), "uses --x-color-ink\n");
      await w.runs(3);
      expect(w.out).toContain("rootonly.txt changed");
    } finally {
      await w.stop();
    }
  });
  it("a nested .gitignore re-include (!*.snap) makes the file a project file again", async () => {
    const dir = git({ "sub/.gitignore": "!*.snap\n", "sub/a.snap": "x\n" }, "*.snap\n");
    const w = watching(dir);
    try {
      await w.runs(1);
      await settle();
      writeFileSync(join(dir, "top.snap"), "x\n");
      await settle();
      expect(w.runCount()).toBe(1);
      writeFileSync(join(dir, "sub", "b.snap"), "uses --x-color-ink\n");
      await w.runs(2);
      expect(w.out).toContain("b.snap changed");
    } finally {
      await w.stop();
    }
  });
  it("deleting a gitignored folder prints no change", async () => {
    const dir = git({ "tmp/out.txt": "x\n" }, "tmp/\n");
    const w = watching(dir);
    try {
      await w.runs(1);
      await settle();
      rmSync(join(dir, "tmp"), { recursive: true });
      await settle();
      expect(w.runCount()).toBe(1);
      expect(w.out).not.toMatch(/tmp changed/);
    } finally {
      await w.stop();
    }
  });
});

describe("1f. the writes", () => {
  it("a file keeps its mode, and a rebuild leaves no temporary file behind", async () => {
    const dir = project(base());
    const w = watching(dir);
    try {
      await w.runs(1);
      const f = join(dir, "refract", "theme.css");
      chmodSync(f, 0o640);
      writeFileSync(join(dir, "theme.json"), theme("#888888"));
      await w.runs(2);
      if (process.platform !== "win32") expect(statSync(f).mode & 0o777).toBe(0o640);
      expect(readdirSync(join(dir, "refract")).filter((n) => n.endsWith(".tmp"))).toEqual([]);
    } finally {
      await w.stop();
    }
  });

  it("the first run removes the temporary files of a dead process, and leaves a live one's", async () => {
    const dir = project(base());
    mkdirSync(join(dir, "refract"), { recursive: true });
    const dead = spawnSync(process.execPath, ["-e", "0"]).pid;
    writeFileSync(join(dir, "refract", `.theme.css.${dead}.tmp`), "x");
    writeFileSync(join(dir, "refract", `.theme.css.${process.ppid}.tmp`), "y");
    const w = watching(dir);
    try {
      await w.runs(1);
      expect(existsSync(join(dir, "refract", `.theme.css.${dead}.tmp`))).toBe(false);
      expect(existsSync(join(dir, "refract", `.theme.css.${process.ppid}.tmp`))).toBe(true);
    } finally {
      await w.stop();
    }
  });
});

describe("3. refract dev", () => {
  const run = async (cwd: string, ...argv: string[]) => {
    let out = "";
    const code = await main(argv, { cwd, stdout: { write: (t) => void (out += t) }, stderr: { write: (t) => void (out += t) } });
    return { code, out };
  };
  it("with no command it is exit 2 cli.usage; so is --check or an unknown flag", async () => {
    const dir = project(base());
    for (const argv of [["dev"], ["dev", "--"], ["dev", "--json"], ["dev", "--check", "--", "x"], ["dev", "--nope", "--", "x"]]) {
      const r = await run(dir, ...argv);
      expect(r.code, argv.join(" ")).toBe(2);
    }
    const j = JSON.parse((await run(dir, "dev", "--json")).out) as { messages: { code: string }[]; ok: boolean };
    expect(j.ok).toBe(false);
    expect(j.messages.map((m) => m.code)).toEqual(["cli.usage"]);
    expect(existsSync(join(dir, "refract"))).toBe(false);
  });

  it("the child starts after the first build, receives stdin, and the run exits with the child's code (3)", async () => {
    const child = `const fs=require('fs');const built=fs.existsSync('refract/theme.css');process.stdin.setEncoding('utf8');process.stdin.once('data',(d)=>{process.stdout.write('built='+built+' line='+d.split('\\n')[0]+'\\n',()=>process.exit(3))});console.log('ready');\n`;
    const dir = project(base({ "child.js": child }));
    const p = spawn(process.execPath, [BIN, "dev", "--", process.execPath, "child.js"], { cwd: dir, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d: Buffer) => void (out += d.toString()));
    try {
      const closed = new Promise<number | null>((done) => p.on("close", (c) => done(c)));
      await new Promise<void>((ok, fail) => {
        const timer = setTimeout(() => fail(new Error(`no ready: ${out}`)), 8000);
        p.stdout.on("data", () => out.includes("ready") && (clearTimeout(timer), ok()));
      });
      p.stdin.write("hello\n");
      expect(await closed).toBe(3);
      expect(out).toContain("built=true line=hello");
    } finally {
      p.kill("SIGKILL");
    }
  });

  it("--json: the child's stdout goes to stderr, so stdout is the envelopes only", async () => {
    const dir = project(base({ "child.js": "process.stdout.write('from child\\n',()=>process.exit(0))\n" }));
    const p = spawn(process.execPath, [BIN, "dev", "--json", "--", process.execPath, "child.js"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d: Buffer) => void (out += d.toString()));
    p.stderr.on("data", (d: Buffer) => void (err += d.toString()));
    try {
      const code = await new Promise<number | null>((done) => p.on("close", (c) => done(c)));
      expect(code).toBe(0);
      expect(out.trim().split("\n").map((l) => (JSON.parse(l) as { command: string }).command)).toEqual(["dev"]);
      expect(err).toContain("from child");
    } finally {
      p.kill("SIGKILL");
    }
  });

  it("a command that does not exist is exit 127 after the first build", async () => {
    const dir = project(base());
    const r = await run(dir, "dev", "--", "refract-no-such-command-xyz");
    expect(r.code).toBe(127);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
  });

  it("the first build fails: the child still starts, with no output", async () => {
    const dir = project(base({ "theme.json": "{ nope", "child.js": "process.stdout.write('child up\\n',()=>process.exit(4))\n" }));
    const r = await run(dir, "dev", "--", process.execPath, "child.js");
    expect(r.code).toBe(4);
    expect(r.out).toContain("child up");
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(false);
  });
});

describe("4. signals (the built bin as a process)", () => {
  const child = `process.on('SIGINT',()=>process.stdout.write('child got SIGINT\\n',()=>process.exit(0)));process.on('SIGTERM',()=>process.stdout.write('child got SIGTERM\\n',()=>process.exit(0)));console.log('ready');setTimeout(()=>process.exit(9),20000);\n`;
  for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143]] as const) {
    it(`${sig} during dev exits ${code} even though the child exits 0 on it; the child got the signal`, async () => {
      const dir = project(base({ "child.js": child }));
      const p = spawn(process.execPath, [BIN, "dev", "--", process.execPath, "child.js"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      p.stdout.on("data", (d: Buffer) => void (out += d.toString()));
      try {
        const closed = new Promise<number | null>((done) => p.on("close", (c) => done(c)));
        await new Promise<void>((ok, fail) => {
          const timer = setTimeout(() => fail(new Error(`no ready: ${out}`)), 8000);
          p.stdout.on("data", () => out.includes("ready") && (clearTimeout(timer), ok()));
        });
        p.kill(sig);
        expect(await closed).toBe(code);
        expect(out).toContain(`child got ${sig}`);
      } finally {
        p.kill("SIGKILL");
      }
    });
  }

  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  const posix = process.platform !== "win32";
  /** The built bin running `dev -- node <script>`; `out` has what it printed, `closed` the exit code. Every process is killed in the test's `finally` (`stop`). */
  const dev = (dir: string, args: string[] = [], opts: { detached?: boolean } = {}) => {
    const p = spawn(process.execPath, [BIN, "dev", "--", ...args], { cwd: dir, stdio: ["ignore", "pipe", "pipe"], detached: opts.detached === true });
    let out = "";
    p.stdout.on("data", (d: Buffer) => void (out += d.toString()));
    p.stderr.on("data", (d: Buffer) => void (out += d.toString()));
    return {
      p,
      get out() {
        return out;
      },
      closed: new Promise<number | null>((done) => p.on("close", (c) => done(c))),
      ready: (): Promise<void> => until(() => out.includes("ready")),
      stop: (): void => {
        try {
          if (opts.detached === true && p.pid !== undefined) process.kill(-p.pid, "SIGKILL");
        } catch {
          // gone
        }
        p.kill("SIGKILL");
      },
    };
  };
  const pidOf = (dir: string, name = "child.pid"): number => Number(readFileSync(join(dir, name), "utf8"));
  const STUBBORN = `require('fs').writeFileSync('child.pid',String(process.pid));process.on('SIGINT',()=>console.log('child ignores SIGINT'));process.on('SIGTERM',()=>console.log('child ignores SIGTERM'));console.log('ready');setInterval(()=>{},1000);\n`;

  it("a child that ignores SIGTERM is killed 5 s later: the bin exits 143 and the child is dead", async () => {
    const dir = project(base({ "child.js": STUBBORN }));
    const d = dev(dir, [process.execPath, "child.js"]);
    try {
      await d.ready();
      const t0 = Date.now();
      d.p.kill("SIGTERM");
      expect(await d.closed).toBe(143);
      expect(Date.now() - t0).toBeLessThan(9000);
      expect(alive(pidOf(dir))).toBe(false);
    } finally {
      d.stop();
    }
  }, 20_000);

  it.skipIf(!posix)("a second SIGINT is SIGKILL to the child at once: exit 130, the child dead", async () => {
    const dir = project(base({ "child.js": STUBBORN }));
    const d = dev(dir, [process.execPath, "child.js"]);
    try {
      await d.ready();
      const t0 = Date.now();
      d.p.kill("SIGINT");
      await until(() => d.out.includes("child ignores SIGINT"));
      d.p.kill("SIGINT");
      expect(await d.closed).toBe(130);
      expect(Date.now() - t0).toBeLessThan(4000);
      expect(alive(pidOf(dir))).toBe(false);
    } finally {
      d.stop();
    }
  }, 20_000);

  it.skipIf(!posix)("the terminal's SIGINT (sent to the bin's whole process group) reaches the child exactly once", async () => {
    const child = `let n=0;require('fs').writeFileSync('child.pid',String(process.pid));process.on('SIGINT',()=>{n++;console.log('child SIGINT #'+n);setTimeout(()=>process.exit(0),500)});console.log('ready');setInterval(()=>{},1000);\n`;
    const dir = project(base({ "child.js": child }));
    const d = dev(dir, [process.execPath, "child.js"], { detached: true });
    try {
      await d.ready();
      process.kill(-d.p.pid!, "SIGINT"); // what the terminal does: every process of the foreground group
      expect(await d.closed).toBe(130);
      expect(d.out.match(/child SIGINT #/g)).toHaveLength(1);
    } finally {
      d.stop();
    }
  }, 20_000);

  it.skipIf(!posix)("dev -- sh -c \"node grandchild.js\": after SIGINT the grandchild is dead too", async () => {
    const grand = `require('fs').writeFileSync('grand.pid',String(process.pid));console.log('ready');setInterval(()=>{},1000);\n`;
    const dir = project(base({ "grandchild.js": grand }));
    const d = dev(dir, ["sh", "-c", `${JSON.stringify(process.execPath)} grandchild.js`]);
    try {
      await d.ready();
      const pid = pidOf(dir, "grand.pid");
      d.p.kill("SIGINT");
      expect(await d.closed).toBe(130);
      await until(() => !alive(pid), 4000);
    } finally {
      d.stop();
    }
  }, 20_000);

  it("a SIGINT during the first build: the child is never started, exit 130", async () => {
    const slow = `import { writeFileSync } from "node:fs";\nwriteFileSync("loading", "1");\nconst t = Date.now();\nwhile (Date.now() - t < 1500);\nexport default { format: 2, colors: { ink: "#111111" } };\n`;
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": slow, "child.js": `require('fs').writeFileSync('started','1');\n`, "package.json": '{"name":"app"}' });
    const d = dev(dir, [process.execPath, "child.js"]);
    try {
      await until(() => existsSync(join(dir, "loading")));
      d.p.kill("SIGINT");
      expect(await d.closed).toBe(130);
      expect(existsSync(join(dir, "started"))).toBe(false);
    } finally {
      d.stop();
    }
  }, 20_000);

  it("the child's PATH has the project's node_modules/.bin first", async () => {
    const dir = project(base({ "child.js": "process.stdout.write('PATH0=' + process.env.PATH.split(require('path').delimiter)[0] + '\\n',()=>process.exit(0))\n" }));
    const d = dev(dir, [process.execPath, "child.js"]);
    try {
      expect(await d.closed).toBe(0);
      expect(d.out).toContain(`PATH0=${join(realpathSync(dir), "node_modules", ".bin")}`);
    } finally {
      d.stop();
    }
  });

  it("SIGINT to build --watch (no child) exits 130", async () => {
    const dir = project(base());
    const p = spawn(process.execPath, [BIN, "build", "--watch"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d: Buffer) => void (out += d.toString()));
    try {
      const closed = new Promise<number | null>((done) => p.on("close", (c) => done(c)));
      await new Promise<void>((ok, fail) => {
        const timer = setTimeout(() => fail(new Error(`no first build: ${out}`)), 8000);
        p.stdout.on("data", () => /^\[refract\] .*\(\d+ ms\)$/m.test(out) && (clearTimeout(timer), ok()));
      });
      p.kill("SIGINT");
      expect(await closed).toBe(130);
    } finally {
      p.kill("SIGKILL");
    }
  });
});

describe("5. watchLoop with a fake watcher and a manual timer", () => {
  /** A loop over a real folder whose watchers and timer are fakes: `events[dir]` delivers a name, `fire()` runs the pending debounce. */
  const harness = (cwd: string, read: (s: Sources, n: number) => void | Promise<void>) => {
    const events = new Map<string, (name: string | null) => void>();
    const timers: (() => void)[] = [];
    /** The second look after new watchers, apart from the debounce. */
    const checks: (() => void)[] = [];
    let runs = 0;
    let stop!: () => void;
    const stopped = new Promise<void>((r) => (stop = r));
    const deps: LoopDeps = {
      cwd,
      rebuild: async (s) => {
        runs++;
        await read(s, runs);
      },
      watch: (dir, onEvent): Watcher => {
        events.set(dir, onEvent);
        return { close: () => void events.delete(dir) };
      },
      timer: (fn, ms) => {
        const list = ms === RECHECK_MS ? checks : timers;
        list.push(fn);
        return () => void (list.includes(fn) && list.splice(list.indexOf(fn), 1));
      },
      stop: stopped,
      fatal: (e) => {
        throw e;
      },
    };
    const done = watchLoop(deps);
    return {
      events,
      timers,
      checks,
      runs: () => runs,
      ready: () => new Promise((r) => setImmediate(r)),
      end: async () => {
        stop();
        await done;
      },
    };
  };

  it("finds an edit and a new file whose event a new watcher did not report, once, a moment after it started", async () => {
    const cwd = project({ "theme.json": "0", "src/a.txt": "0" });
    const h = harness(cwd, (s) => {
      s.file(join(cwd, "theme.json"));
      s.includeEntries(cwd, ["src/*.txt"]);
    });
    await h.ready();
    expect(h.checks).toHaveLength(1);
    writeFileSync(join(cwd, "theme.json"), "1");
    writeFileSync(join(cwd, "src", "b.txt"), "0"); // no event for either
    expect(h.timers).toHaveLength(0);
    h.checks.shift()!();
    expect(h.timers).toHaveLength(1);
    h.timers.shift()!();
    await h.ready();
    expect(h.runs()).toBe(2);
    // the watchers stand: no further look
    expect(h.checks).toHaveLength(0);
    await h.end();
  });

  it("the second look starts no run when nothing changed", async () => {
    const cwd = project({ "theme.json": "0" });
    const h = harness(cwd, (s) => s.file(join(cwd, "theme.json")));
    await h.ready();
    h.checks.shift()!();
    expect(h.timers).toHaveLength(0);
    expect(h.runs()).toBe(1);
    await h.end();
  });

  it("debounces events into one run, queues one run behind one in flight, ignores unwatched names", async () => {
    const cwd = project({ "theme.json": "0" });
    const touch = (n: number): void => writeFileSync(join(cwd, "theme.json"), String(n));
    let release: (() => void) | undefined;
    let held: Promise<void> | undefined;
    const h = harness(cwd, async (s, n) => {
      s.file(join(cwd, "theme.json"));
      if (n === 2) {
        held = new Promise<void>((r) => (release = r));
        await held;
      }
    });
    await h.ready();
    expect(h.runs()).toBe(1);
    const events = h.events.get(cwd)!;
    expect(events).toBeDefined();
    events("other.txt");
    expect(h.timers).toHaveLength(0);
    events("theme.json"); // the content is the one the run read: not a change
    expect(h.timers).toHaveLength(0);
    touch(1);
    events("theme.json");
    events("theme.json");
    expect(h.timers).toHaveLength(1); // two events, one pending run
    h.timers.shift()!();
    await h.ready();
    expect(h.runs()).toBe(2); // in flight, held
    touch(2);
    events("theme.json");
    h.timers.shift()!();
    touch(3);
    events("theme.json");
    h.timers.shift()!();
    release!();
    await held;
    await h.ready();
    expect(h.runs()).toBe(3); // three changes behind the run in flight make exactly one more
    await h.end();
    expect(h.runs()).toBe(3);
  });

  it("an output folder is never a trigger when the run named it with ignore(); without that a glob that matches its files would feed the loop", async () => {
    for (const ignored of [true, false]) {
      const cwd = project({ "theme.json": "0", "refract/css-data.json": "{}" });
      const h = harness(cwd, (s) => {
        s.file(join(cwd, "theme.json"));
        s.includeEntries(cwd, ["**/*.json"]);
        if (ignored) s.ignore(join(cwd, "refract"));
      });
      await h.ready();
      h.events.get(join(cwd, "refract"))?.("css-data.json");
      h.events.get(cwd)?.("refract");
      const fed = h.timers.length;
      await h.end();
      // watched: the folders under the glob's base; the output folder is one of them
      expect(fed > 0, `ignored=${ignored}`).toBe(!ignored);
    }
  });

  it("a source inside an output folder still rebuilds when its content changes", async () => {
    const cwd = project({ "theme.json": "0", "refract/palette.json": "a" });
    const h = harness(cwd, (s) => {
      s.file(join(cwd, "theme.json"));
      s.file(join(cwd, "refract", "palette.json"));
      s.ignore(join(cwd, "refract"));
    });
    await h.ready();
    const events = h.events.get(join(cwd, "refract"))!;
    expect(events).toBeDefined();
    events("palette.json");
    expect(h.timers).toHaveLength(0); // unchanged
    writeFileSync(join(cwd, "refract", "palette.json"), "b");
    events("palette.json");
    expect(h.timers).toHaveLength(1);
    await h.end();
  });

  it("an include glob never watches node_modules, .git or a build folder, and a ! entry's files are no trigger", async () => {
    const cwd = project({ "theme.json": "0", "src/a.theme.json": "{}", "src/skip.theme.json": "{}", "dist/x.theme.json": "{}", ".git/y.theme.json": "{}" });
    const h = harness(cwd, (s) => {
      s.file(join(cwd, "theme.json"));
      s.includeEntries(cwd, ["**/*.theme.json", "!src/skip.theme.json"]);
    });
    await h.ready();
    const watched = [...h.events.keys()].map((d) => d.slice(cwd.length));
    expect(watched).toContain("/src");
    expect(watched.some((d) => /node_modules|\.git|dist/.test(d))).toBe(false);
    const src = h.events.get(join(cwd, "src"))!;
    src("skip.theme.json");
    expect(h.timers).toHaveLength(0);
    src("new.theme.json"); // not there: a glob match is judged by the name; a file that does not exist is judged the same
    expect(h.timers).toHaveLength(1);
    await h.end();
  });

  it("a glob base that is not there is watched through its nearest existing parent, and its appearing rebuilds", async () => {
    const cwd = project({ "theme.json": "0" });
    const h = harness(cwd, (s) => {
      s.file(join(cwd, "theme.json"));
      s.includeEntries(cwd, ["later/deep/*.theme.json"]);
    });
    await h.ready();
    expect(h.events.has(cwd)).toBe(true);
    h.events.get(cwd)!("later");
    expect(h.timers).toHaveLength(1);
    await h.end();
  });

  it("a watcher that reports an error is dropped, said, and the folders are watched again", async () => {
    const cwd = project({ "theme.json": "0" });
    let onError: ((e: Error) => void) | undefined;
    let watches = 0;
    const timers: (() => void)[] = [];
    const said: string[] = [];
    let stop!: () => void;
    const stopped = new Promise<void>((r) => (stop = r));
    const done = watchLoop({
      cwd,
      rebuild: async (s) => void s.file(join(cwd, "theme.json")),
      watch: (_d, _e, err): Watcher => {
        watches++;
        onError = err;
        return { close: () => undefined };
      },
      timer: (fn, ms) => {
        if (ms !== RECHECK_MS) timers.push(fn);
        return () => undefined;
      },
      stop: stopped,
      warn: (t) => said.push(t),
      fatal: (e) => {
        throw e;
      },
    });
    await new Promise((r) => setImmediate(r));
    const before = watches;
    onError!(new Error("EMFILE"));
    expect(said.join()).toContain("EMFILE");
    timers.shift()!();
    expect(watches).toBeGreaterThan(before);
    stop();
    await done;
  });
});
