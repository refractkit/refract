// M1 step 277 (review R30): `main` picks the form. A terminal (or FORCE_COLOR) gets the pretty form of `pretty.ts`; a pipe, a file, a test gets the line form the other tests of this folder hold
// byte for byte. The terminal is injected (`isTTY`, `columns`, `env`, `now`), so no real one is needed; milliseconds and the temp folder are normalised in the snapshots.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import type { MainOptions } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const made: string[] = [];
const project = (files: Record<string, string>, link = true): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-pretty-"));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  if (link) symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const norm = (t: string, dir: string): string => t.split(dir).join("<dir>").replace(/\brefract \d+\.\d+\.\d+(?:-[\w.]+)? /g, "refract <version> ").replace(/\b\d+ ms\b/g, "N ms").replace(/(pnpm exec|npx|yarn|bunx) refract check/g, "<runner> refract check").replace(/\n\s+(\.\/refract\/manifest\.json)/g, " $1").split(String.fromCharCode(27)).join("<ESC>");
const NOW = (): Date => new Date(2026, 11, 26, 12, 4, 31);
const run = async (dir: string, argv: string[], o: Partial<MainOptions> = {}) => {
  let out = "";
  let err = "";
  let both = "";
  const code = await main(argv, { cwd: dir, stdout: { write: (t) => void ((out += t), (both += t)) }, stderr: { write: (t) => void ((err += t), (both += t)) }, now: NOW, ...o });
  return { code, out: norm(out, dir), err: norm(err, dir), both: norm(both, dir) };
};
const tty = { isTTY: true, columns: 100, env: { NO_COLOR: "1" } };
const GOOD = JSON.stringify({ format: 2, colors: { ink: "#111111", surface: ["#ffffff", "#111827"] } });
const BAD = JSON.stringify({ format: 2, colors: { ink: "#111111", accent: { ladder: "#2563eb", base: 1100 } } }, null, 2);
const base = (theme: string): Record<string, string> => ({ "refract.config.json": JSON.stringify({ prefix: "x", adapters: [{ use: "css" }] }), "theme.json": theme, "package.json": '{"name":"app"}' });

describe("the form is picked by the terminal", () => {
  it("not a TTY: the line form, whatever the colour variables say", async () => {
    const dir = project(base(GOOD));
    const piped = await run(dir, ["build"]);
    expect(piped.out).toMatch(/^wrote \d+ files to /m);
    expect(piped.out).not.toContain("Done");
    const forcedOff = await run(project(base(GOOD)), ["build"], { isTTY: false, env: { FORCE_COLOR: "0" } });
    expect(forcedOff.out).toBe(piped.out.replace(/^token types: .*\n/m, "token types: theme.tokens.d.ts\n"));
    expect((await run(dir, ["build", "--json"], { isTTY: true, env: {} })).out).toMatch(/^\{"refract":/);
  });
  it("a trimmed build shows the tokens line under the CSS row (R13)", async () => {
    const dir = project({ ...base(JSON.stringify({ format: 2, colors: { ink: "#111111", unused: "#222222" }, components: { box: { css: { color: { ref: "colors.ink" } } } } })), "index.html": '<p style="color: var(--x-color-ink)"></p>' });
    const r = await run(dir, ["build"], tty);
    const rows = r.out.split("\n").map((l) => l.trim());
    const at = rows.findIndex((l) => /^✓ CSS\b/.test(l));
    expect(at).toBeGreaterThanOrEqual(0);
    expect(rows.slice(at + 1, at + 5).join(" ").replace(/\s+/g, " ")).toMatch(/Tokens 1 of 2 printed \(1 unread; tokens: "all" keeps them, tokens: \{ keep \} keeps some; refract check --list=trimmed names them\)/);
  });
  it("a TTY, NO_COLOR: the pretty form without escape codes", async () => {
    const dir = project(base(GOOD));
    const r = await run(dir, ["build"], tty);
    expect(r.code).toBe(0);
    expect(r.both).not.toContain("<ESC>");
    expect(r.both).toMatchSnapshot();
    // a second build writes nothing: the verdict says so
    expect((await run(dir, ["build"], tty)).out).toContain("Done  no changes (");
  });
  it("FORCE_COLOR without a TTY: the pretty form with colour", async () => {
    const dir = project(base(GOOD));
    const r = await run(dir, ["build"], { isTTY: false, env: { FORCE_COLOR: "1" } });
    expect(r.out).toContain("<ESC>[2m");
    expect(r.out).toContain("Done");
  });
});

describe("build, check and the errors, on a terminal", () => {
  it("a JSON theme error has its line and column; the verdict says nothing was written", async () => {
    const dir = project(base(BAD));
    const r = await run(dir, ["build"], tty);
    expect(r.code).toBe(1);
    expect(r.both).toMatchSnapshot();
  });
  it("a TypeScript theme error has the file and the path, no position", async () => {
    const { "theme.json": _drop, ...files } = base(GOOD);
    void _drop;
    const dir = project(files);
    writeFileSync(join(dir, "theme.ts"), "export default { format: 2, colors: { accent: { ladder: '#2563eb', base: 1100 } } };\n");
    const r = await run(dir, ["build"], tty);
    expect(r.code).toBe(1);
    expect(r.both).toMatchSnapshot();
  });
  it("a usage error has no file and no path", async () => {
    const r = await run(project(base(GOOD)), ["build", "--bogus"], tty);
    expect(r.code).toBe(2);
    expect(r.both).toMatchSnapshot();
  });
  it("check: the rows of what was checked and the notes", async () => {
    const dir = project(base(GOOD));
    await run(dir, ["build"], tty);
    const r = await run(dir, ["check"], tty);
    expect(r.code).toBe(0);
    expect(r.both).toMatchSnapshot();
  });
  it("build --check: a stale folder fails and says nothing was written", async () => {
    const dir = project(base(GOOD));
    const r = await run(dir, ["build", "--check"], tty);
    expect(r.code).toBe(1);
    expect(r.both).toContain("nothing written (--check)");
  });
  it("Failed counts the files the build wrote to the folder, the number the line form prints (the token types file is not one)", async () => {
    const files = base(GOOD);
    const line = await run(project(files, false), ["build"]);
    expect(line.code).toBe(1);
    const n = /^wrote (\d+) files? to /m.exec(line.out)?.[1];
    expect(n).toBeDefined();
    const pretty = await run(project(files, false), ["build"], tty);
    expect(pretty.out).toContain(`wrote ${n} file${n === "1" ? "" : "s"} to ./refract`);
  });
  it("--soft: the errors print as warnings, the verdict counts them", async () => {
    const r = await run(project(base(BAD)), ["build", "--soft"], tty);
    expect(r.code).toBe(0);
    expect(r.both).toMatchSnapshot();
  });
  it("two themes and two adapters: a group per theme", async () => {
    const dir = project({
      ...base(GOOD),
      "refract.config.json": JSON.stringify({ prefix: "x", themes: ["./theme.json", { name: "winter", theme: "./winter.json", out: "winter" }], adapters: ["css"] }),
      "winter.json": GOOD,
    });
    const r = await run(dir, ["build"], tty);
    expect(r.both).toMatchSnapshot();
  });
  it("80 columns wrap the fix; the ASCII set under TERM=linux", async () => {
    const dir = project(base(BAD));
    expect((await run(dir, ["build"], { ...tty, columns: 80 })).both).toMatchSnapshot();
    const ascii = await run(dir, ["build"], { isTTY: true, columns: 100, env: { NO_COLOR: "1", TERM: "linux" } });
    expect(ascii.both).toContain("x  ");
    expect(ascii.both).not.toContain("✗");
  });
});

describe("watch, on a terminal", () => {
  it("prints the [refract] tag, the trigger and the verdict per run: built, changed, an error, fixed", async () => {
    const dir = project(base(GOOD));
    const ac = new AbortController();
    let both = "";
    let tick = 0;
    const now = (): Date => new Date(2026, 11, 26, 12, 4, 31 + 10 * tick++);
    const done = main(["build", "--watch"], { cwd: dir, stdout: { write: (t) => void (both += t) }, stderr: { write: (t) => void (both += t) }, signal: ac.signal, ...tty, now });
    const until = (re: RegExp): Promise<void> =>
      new Promise((ok, fail) => {
        const t0 = Date.now();
        const poll = setInterval(() => {
          if (re.test(both)) {
            clearInterval(poll);
            ok();
          } else if (Date.now() - t0 > 8000) {
            clearInterval(poll);
            fail(new Error(both));
          }
        }, 50);
      });
    await until(/built in \d+ ms/);
    writeFileSync(join(dir, "theme.json"), JSON.stringify({ format: 2, colors: { ink: "#222222", surface: ["#ffffff", "#111827"] } }));
    await until(/rebuilt in \d+ ms/);
    writeFileSync(join(dir, "theme.json"), BAD);
    await until(/kept the last output/);
    writeFileSync(join(dir, "theme.json"), GOOD);
    await until(/fixed/);
    ac.abort();
    expect(await done).toBe(0);
    expect(norm(both, dir).replace(/ ·? ?(css|types|core) (size )?[-+]?[\d.]+ ?(kB|B)/g, "")).toMatchSnapshot();
    // four waits of up to 8 s each: the test's own limit is above their sum (the default 5 s was below it, and the suite running in parallel timed it out once in three runs)
  }, 40000);

  it("says which tokens a used-tokens build left out under the first line (R13)", async () => {
    const dir = project({ ...base(JSON.stringify({ format: 2, colors: { ink: "#111111", unused: "#222222" }, components: { box: { css: { color: { ref: "colors.ink" } } } } })), "index.html": '<p style="color: var(--x-color-ink)"></p>' });
    const ac = new AbortController();
    let both = "";
    const done = main(["build", "--watch"], { cwd: dir, stdout: { write: (t) => void (both += t) }, stderr: { write: (t) => void (both += t) }, signal: ac.signal, ...tty });
    for (let i = 0; i < 160 && !/built in \d+ ms/.test(both); i++) await new Promise((r) => setTimeout(r, 50));
    ac.abort();
    expect(await done).toBe(0);
    expect(both.replace(/\s+/g, " ")).toMatch(/built in \d+ ms.*tokens: 1 of 2 printed \(1 unread; content scan: .*refract check --list=trimmed names them\)/);
  });
});
