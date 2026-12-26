// Types-refresh gate (R-CORE-8, M1.T8.S13): with `refract build --watch` running, a save that adds, renames or removes a token makes
// `theme.tokens.d.ts` hold the new path set within 1 s (p95 over 20 saves) on the Diffract-size synthetic theme (81 components, scale 1).
// Scale 4 and the worked example (packages/theme-fixtures/golden) are reported, not gated.
//
//   pnpm -r build && pnpm types:refresh               # needs packages/refract/dist
//   node scripts/types-refresh.mjs [--sizes 1,4] [--saves 20] [--warmup 3] [--limit-ms 1000] [--cap-ms 10000] [--no-example]
//   node scripts/types-refresh.mjs --limit-ms 300             # a real slow path: the real latency is over the limit, so the gate must fail (exit 1, numbers printed)
//   node scripts/types-refresh.mjs --self-test-timeout --sizes 1 --no-example --cap-ms 3000
//                                                            # the cleanup proof: a save whose expected set the CLI never writes; exit 1 after the cap, watcher and temp folder gone
//
// Method: per size, a temp project holds the theme as `theme.ts` (markers stripped, as completion.mjs writes it) with a node_modules link to
// the package. The built CLI (`dist/cli/bin.cjs build --watch`) is spawned; the run waits for its first `[refract] built` line. Then N saves
// cycle add / rename / remove of one token path (each a real `writeFileSync` of the theme file). Each save waits for two things, with a 10 s cap
// and no polling: an `fs.watch` event on the theme's folder that shows the types file holding the expected path set (the CLI writes it by
// rename, so the folder is watched, not the file), and the CLI's next `[refract] ... changed` line (so the next save never lands in a build in
// flight; a person does not save twice a second). Build lines are counted, not matched, so a duplicate fs event cannot shift a waiter, and each save
// is armed 100 ms after the last line. The first 3 saves are warm-up and discarded (the cold first one is printed apart). A save's latency is the larger
// of two clocks: the types file's mtime minus the save's mtime, and the wall time from the write call to the folder event that shows the right set.
// p95 is the nearest rank (the 19th of 20). Also printed: each clock, the max, and the build line's own time. The watcher runs in its own process
// group and is killed (the group) and the temp folder removed on every exit path: normal, a timeout, an exception, a rejection, a signal.
// The mtime backdate of the first version is gone: --limit-ms 300 covers "the gate can fail" with a real latency, and a utimes call could add a build.
// Exit 0 when p95 at scale 1 is within the limit, 1 when it is not (or a save times out), 2 for usage / a missing build.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, watch as fsWatch, writeFileSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generate } from "./completion-theme.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PKG = join(ROOT, "packages/refract");
const BIN = join(PKG, "dist/cli/bin.cjs");
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? dflt : process.argv[i + 1];
};
const LIMIT_MS = +arg("limit-ms", 1000) || 1000;
const CAP_MS = +arg("cap-ms", 10_000) || 10_000;
const WARMUP = +arg("warmup", 3);
const SETTLE_MS = +arg("settle-ms", 100);
const SELF_TEST = process.argv.includes("--self-test-timeout");
const SAVES = +arg("saves", 20) || 20;
const SIZES = String(arg("sizes", "1,4")).split(",").map(Number);
const EXAMPLE = !process.argv.includes("--no-example");

if (!existsSync(BIN)) {
  console.error("types:refresh: packages/refract/dist/cli/bin.cjs is missing; run `pnpm -r build` first");
  process.exit(2);
}
{
  // a stale dist times old code: any src file newer than the built CLI stops the run
  let newest = { t: 0, f: "" };
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const f = join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (statSync(f).mtimeMs > newest.t) newest = { t: statSync(f).mtimeMs, f };
    }
  };
  walk(join(PKG, "src"));
  if (newest.t > statSync(BIN).mtimeMs) {
    console.error(`types:refresh: ${newest.f} is newer than packages/refract/dist; run \`pnpm -r build\` first`);
    process.exit(2);
  }
}

const sorted = (a) => [...a].sort((x, y) => x - y);
const stats = (a) => {
  const s = sorted(a);
  return { min: s[0], median: s[Math.floor(s.length / 2)], p95: s[Math.ceil(0.95 * s.length) - 1], max: s[s.length - 1] };
};
const fmt = (s, n) => `min ${s.min.toFixed(0)} · median ${s.median.toFixed(0)} · p95 (nearest rank, #${Math.ceil(0.95 * n)} of ${n}) ${s.p95.toFixed(0)} · max ${s.max.toFixed(0)} ms`;

const work = mkdtempSync(join(tmpdir(), "refract-types-refresh-"));
const children = [];
const alive = (c) => c.exitCode === null && c.signalCode === null;
/** Kills every watcher (its whole process group on POSIX) and removes the temp folder. Sync, so an exit handler can run it. */
const cleanup = () => {
  for (const c of children) {
    if (!alive(c)) continue;
    try {
      if (process.platform === "win32") c.kill("SIGKILL");
      else process.kill(-c.pid, "SIGKILL");
    } catch {
      // already gone
    }
  }
  rmSync(work, { recursive: true, force: true });
};
process.on("exit", cleanup);
for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.on(sig, () => (cleanup(), process.exit(code)));
process.on("uncaughtException", (e) => (console.error(`types:refresh: uncaught ${e?.stack ?? e}`), cleanup(), process.exit(1)));
process.on("unhandledRejection", (e) => (console.error(`types:refresh: unhandled rejection ${e?.stack ?? e}`), cleanup(), process.exit(1)));

/** The text of save `k` (add, rename, remove, repeating) from the base text, and what the types file must then show. */
const NAMES = ["probeAlpha", "probeBeta"];
function variant(base, k) {
  // the self-test expects a path the CLI never writes, so the wait must time out
  if (SELF_TEST) return { text: base + `\n// save ${k}\n`, has: ["probeNeverWritten"], not: [], what: "never" };
  const m = /^( *)colors: \{\n/m.exec(base);
  if (!m) throw new Error("no `colors: {` line to add a token under");
  const at = m.index + m[0].length;
  const put = (name) => base.slice(0, at) + `${m[1]}  ${name}: "#123456",\n` + base.slice(at);
  const step = k % 3;
  if (step === 0) return { text: put(NAMES[0]), has: [NAMES[0]], not: [NAMES[1]], what: "add" };
  if (step === 1) return { text: put(NAMES[1]), has: [NAMES[1]], not: [NAMES[0]], what: "rename" };
  return { text: base, has: [], not: [NAMES[0], NAMES[1]], what: "remove" };
}

/** Starts the watcher in `dir` (its own process group on POSIX) and returns what the saves need. */
function startWatcher(dir) {
  // this script reads the line form (`[refract] … changed → …`): FORCE_COLOR would turn the watcher's output into the terminal form
  const env = { ...process.env };
  delete env.FORCE_COLOR;
  const child = spawn(process.execPath, [BIN, "build", "--watch"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" });
  children.push(child);
  let buf = "";
  let errTail = "";
  /** The `[refract] … changed` lines, in order: a save waits for the next one by count. */
  const changed = [];
  const waiters = [];
  const settle = () => {
    for (const w of [...waiters]) if (w.test()) (waiters.splice(waiters.indexOf(w), 1), w.done(w.value()));
  };
  const firstLine = { value: undefined };
  child.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (firstLine.value === undefined && line.startsWith("[refract]") && line.includes("built")) firstLine.value = line;
      else if (/^\[refract\] .* changed → /.test(line)) changed.push(line);
    }
    settle();
  });
  child.stderr.on("data", (d) => (errTail = (errTail + d).slice(-2000)));
  const exited = new Promise((res) => child.on("exit", (code, sig) => res({ code, sig })));
  /** A promise that rejects after the cap, whose waiter is removed. */
  const waitFor = (test, value, what) =>
    new Promise((done, fail) => {
      const w = { test, value, done };
      waiters.push(w);
      const timer = setTimeout(() => {
        const i = waiters.indexOf(w);
        if (i >= 0) waiters.splice(i, 1);
        fail(new Error(`timed out after ${CAP_MS} ms waiting for ${what}`));
      }, CAP_MS);
      timer.unref();
      const orig = w.done;
      w.done = (v) => (clearTimeout(timer), orig(v));
      settle();
    });
  const capped = (p, what) => {
    let timer;
    return Promise.race([p, new Promise((_, rej) => (timer = setTimeout(() => rej(new Error(`timed out after ${CAP_MS} ms waiting for ${what}`)), CAP_MS)).unref())]).finally(() => clearTimeout(timer));
  };
  const first = (what) => waitFor(() => firstLine.value !== undefined, () => firstLine.value, what);
  const nthChanged = (n, what) => waitFor(() => changed.length > n, () => changed[n], what);
  const stop = async () => {
    if (!alive(child)) return { code: child.exitCode, sig: child.signalCode };
    const signal = (sig) => {
      try {
        if (process.platform === "win32") child.kill(sig);
        else process.kill(-child.pid, sig);
      } catch {
        // gone
      }
    };
    signal("SIGTERM");
    const killer = setTimeout(() => signal("SIGKILL"), 5000);
    const r = await exited;
    clearTimeout(killer);
    return r;
  };
  return { first, nthChanged, changedCount: () => changed.length, stop, errTail: () => errTail, capped };
}

/** One size (or the worked example): the saves and their latencies. */
async function run(label, setup) {
  const dir = join(work, label.replace(/\W+/g, "-"));
  mkdirSync(join(dir, "node_modules/@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules/@refractkit/core"), "dir");
  // the css adapter, so the watch builds with no error (an error keeps the last output, types included)
  symlinkSync(join(ROOT, "packages/refract-css"), join(dir, "node_modules/@refractkit/css"), "dir");
  const { themeRel, text: base, extra } = setup(dir);
  const themeFile = join(dir, themeRel);
  const typesFile = join(dirname(themeFile), "theme.tokens.d.ts");
  writeFileSync(themeFile, base);
  const w = startWatcher(dir);
  const result = { label, saves: [], cold: undefined };
  try {
    const first = await w.first("the first build line");
    const firstMs = +/\((\d+) ms\)/.exec(first)?.[1];
    if (!existsSync(typesFile)) throw new Error(`the first build wrote no ${typesFile}`);
    result.firstBuildMs = firstMs;
    result.tokenPaths = (readFileSync(typesFile, "utf8").match(/: true;/g) ?? []).length;
    for (let k = 0; k < WARMUP + SAVES; k++) {
      const v = variant(base, k);
      const ok = (t) => v.has.every((n) => t.includes(`"colors.${n}"`)) && v.not.every((n) => !t.includes(`"colors.${n}"`));
      // let a late build line of the last save (a duplicate event) land before this save counts, so lines are counted from here
      await new Promise((r) => setTimeout(r, SETTLE_MS));
      const before = w.changedCount();
      let wallDone = 0;
      let resolveTypes;
      const typesSeen = new Promise((res) => (resolveTypes = res));
      let sawSave = 0;
      const folder = fsWatch(dirname(typesFile), (_ev, name) => {
        if (name === basename(themeFile) && sawSave === 0) sawSave = performance.now();
        if (name !== "theme.tokens.d.ts") return;
        let t;
        try {
          t = readFileSync(typesFile, "utf8");
        } catch {
          return;
        }
        if (ok(t) && wallDone === 0) {
          wallDone = performance.now();
          resolveTypes(statSync(typesFile).mtimeMs);
        }
      });
      const label2 = `save ${k + 1} (${v.what})`;
      // both waits are armed before the save and awaited together, so neither can reject unhandled
      const both = Promise.all([w.capped(typesSeen, `the types file after ${label2}`), w.nthChanged(before, `the build line of ${label2}`)]);
      const t0 = performance.now();
      writeFileSync(themeFile, v.text);
      const saveMtime = statSync(themeFile).mtimeMs;
      try {
        const [typesMtime, bl] = await both;
        const mtimeMs = typesMtime - saveMtime;
        const wall = wallDone - t0;
        const save = { what: v.what, saw: sawSave - t0, mtimeMs, wall, ms: Math.max(mtimeMs, wall), buildMs: +/\((\d+) ms\)/.exec(bl)?.[1] };
        if (k === 0) result.cold = save;
        if (k >= WARMUP) result.saves.push(save);
      } finally {
        folder.close();
      }
    }
  } catch (e) {
    result.error = `${e.message}\n--- watcher stderr (tail) ---\n${w.errTail()}`;
  }
  const ended = await w.stop();
  result.ended = ended;
  result.extra = extra;
  return result;
}

const synthetic = (n) => (dir) => {
  const g = generate(n);
  const text = g.text.split(/, "\/\*@\w+\*\/"/).join("").replace(/\/\*@\w+\*\//g, "");
  writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ themes: [{ name: "main", theme: "./theme.ts" }], adapters: [{ use: "css" }] }));
  return { themeRel: "theme.ts", text, extra: `${g.components} components, ${g.tokenPaths} token paths` };
};
const example = (dir) => {
  const golden = join(ROOT, "packages/theme-fixtures/golden");
  cpSync(join(golden, "theme"), join(dir, "theme"), { recursive: true });
  cpSync(join(golden, "types"), join(dir, "types"), { recursive: true });
  // the worked example's config without the adapters that are not built yet (an error would keep the last output)
  const config = readFileSync(join(golden, "refract.config.ts"), "utf8").split("\n").filter((l) => !/use: "(scss|styled-components)"/.test(l)).join("\n");
  writeFileSync(join(dir, "refract.config.ts"), config);
  const text = readFileSync(join(dir, "theme/theme.ts"), "utf8");
  return { themeRel: "theme/theme.ts", text, extra: "the worked example (theme-fixtures golden, with its brand island)" };
};

const results = [];
let failed = false;
let leftover = "";
try {
  for (const n of SIZES) results.push({ gated: n === 1, ...(await run(`scale ${n}`, synthetic(n))) });
  if (EXAMPLE) results.push({ gated: false, ...(await run("worked example", example)) });
  for (const r of results) {
    console.log(`\n${r.label}${r.gated ? ` (gated: p95 <= ${LIMIT_MS} ms)` : " (reported)"}: ${r.extra}${r.tokenPaths ? `, ${r.tokenPaths} paths in the first types file` : ""}`);
    if (r.error) {
      console.log(`  FAILED: ${r.error}`);
      failed = true;
      continue;
    }
    const s = stats(r.saves.map((x) => x.ms));
    const n = r.saves.length;
    console.log(`  first build ${r.firstBuildMs} ms; cold first save ${r.cold.ms.toFixed(0)} ms (discarded with the ${WARMUP - 1} after it); then ${n} saves`);
    console.log(`  gate value = max(mtime clock, wall clock) per save: ${fmt(s, n)}`);
    console.log(`  mtime clock (save mtime -> types mtime): ${fmt(stats(r.saves.map((x) => x.mtimeMs)), n)}`);
    console.log(`  wall clock (write call -> types seen):   ${fmt(stats(r.saves.map((x) => x.wall)), n)}`);
    console.log(`  this script's own fs.watch saw the save after:  ${fmt(stats(r.saves.map((x) => x.saw)), n)}`);
    console.log(`  the build line's own time:               ${fmt(stats(r.saves.map((x) => x.buildMs)), n)}`);
    for (const what of ["add", "rename", "remove"]) {
      const m = r.saves.filter((x) => x.what === what).map((x) => x.ms);
      if (m.length) console.log(`    ${what.padEnd(6)} n=${m.length} median ${stats(m).median.toFixed(0)} max ${stats(m).max.toFixed(0)} ms`);
    }
    if (r.gated && s.p95 > LIMIT_MS) {
      console.log(`  FAIL: p95 ${s.p95.toFixed(0)} ms is over ${LIMIT_MS} ms (max ${s.max.toFixed(0)} ms)`);
      failed = true;
    } else if (r.gated) console.log(`  pass: p95 ${s.p95.toFixed(0)} ms <= ${LIMIT_MS} ms (max ${s.max.toFixed(0)} ms)`);
  }
} finally {
  cleanup();
  const live = children.filter(alive).length;
  leftover = `${existsSync(work) ? "temp folder LEFT" : "temp folder removed"}, ${live === 0 ? "no watcher process left" : `${live} watcher(s) STILL RUNNING`} (${children.length} spawned)`;
  if (existsSync(work) || live > 0) failed = true;
}
console.log(`\ncleanup: ${leftover}`);
process.exit(failed ? 1 : 0);
