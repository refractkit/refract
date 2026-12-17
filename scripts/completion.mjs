// Completion gate (goal 10): tsserver completion inside a theme file answers within 500 ms on a Diffract-size theme
// (81 components) and on a 4x theme (324), in the 0.2 grammar, written `export default {…} satisfies RawThemeInput` (Q576), with the
// types from the package's public entry. Also reports the time to first diagnostics, the re-diagnosis after a keystroke (Q578: 500 ms
// at 1x, 1,000 ms at 4x), a full `tsc --noEmit` and the generated file's line count.
//
//   pnpm -r build && pnpm completion:check           # needs packages/refract/dist
//   node scripts/completion.mjs [--variant satisfies-input,define,annotated,satisfies,plain-fn,split] [--launches N] [--sizes 1,4] [--probes a,b] [--tsc-runs N]
//
// Method (ported from the P7 probe, notes/scratch/probes-0.2/p7-schema/completion.mjs): a real `tsserver` process; per
// probe: open the file, `semanticDiagnosticsSync` (first diagnostics, timed), then 3 completion requests, each after a
// one-character `change` in a comment line just above the probe (so the checker has been discarded, as after a keystroke), then 3
// `semanticDiagnosticsSync` after a change each (re-diagnosis); 3 launches per probe; module-export completions on (VS Code's default).
// Each probe also names an entry its answer must hold (`expect`); a fast empty or wrong answer fails. Reported: the
// median over launches of the 1st and the 3rd request. Two clocks are recorded: tsserver's own `elapsed time` from its log
// ("log", the P7 number) and the wall time around the request ("wall", includes the protocol). The verdict is the larger of
// the two: a run fails (exit 1) when either median passes 500 ms. Nothing is tuned: a stop is a valid result.
// Output: a table on stdout and scripts/out/completion.json (gitignored).
import { spawn, execSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generate } from "./completion-theme.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PKG = join(ROOT, "packages/refract");
const LIMIT_MS = 500;
/** Re-diagnosis after a keystroke (Q578): 500 ms at 1x, 1,000 ms at 4x. */
const REDIAG_LIMIT = (n) => (n <= 1 ? 500 : 1000);
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? dflt : process.argv[i + 1];
};
const LAUNCHES = +arg("launches", 3) || 3;
const SIZES = String(arg("sizes", "1,4")).split(",").map(Number);
const TSC_RUNS = +arg("tsc-runs", 3) || 3;
const VARIANTS = String(arg("variant", "satisfies-input")).split(",");
const ONLY = arg("probes", "") ? String(arg("probes")).split(",") : null;

const require = createRequire(join(ROOT, "package.json"));
const TS = dirname(require.resolve("typescript/package.json"));
const ts = require("typescript");
const uptime = () => execSync("uptime").toString().replace(/.*load averages?: /, "").trim();
const median = (a) => {
  const b = a.filter(Number.isFinite).sort((x, y) => x - y);
  return b.length ? b[Math.floor(b.length / 2)] : null;
};
const r1 = (x) => (x === null ? null : +x.toFixed(1));

if (!existsSync(join(PKG, "dist/index.d.ts"))) {
  console.error("completion: packages/refract/dist is missing; run `pnpm -r build` first");
  process.exit(2);
}

// ---- the probes: where the cursor sits. `marker` names a place in the generated theme; `code` replaces it; the cursor is
// `code.length - back` characters in. `expect` names an entry the answer must hold (a gate that only times a wrong or empty answer
// proves nothing); `expectCount: "tokens"` wants one entry per generated token path.
const PROBES = [
  { name: "css: { |  (property names)", marker: "css", code: "", back: 0, expect: "transform" },
  { name: 'ref("|  (token paths)', marker: "css", code: 'p1: ref("")', back: 2, expectCount: "tokens" },
  { name: 'ref("colors.|', marker: "css", code: 'p1: ref("colors.")', back: 2, expectCount: "tokens" },
  { name: "colors.<token>: { |  (inside a token)", marker: "token", code: "", back: 0, expect: "base" },
  { name: "states: { |  (of a part)", marker: "states", code: "", back: 0, expect: "hover" },
  { name: "axis value: { |", marker: "axis", code: "", back: 0, expect: "css" },
  { name: "brands.<b>.typography: { |", marker: "brand", code: "", back: 0, expect: "fontSize" },
  { name: "utilities.colors: { |", marker: "utilities", code: "", back: 0, expect: "states" },
  { name: "css: { pa|  (partial key)", marker: "css", code: "pa", back: 0, expect: "transform" },
  { name: 'css: { color: "|  (a value)', marker: "value", code: 'p1: ""', back: 1 },
  { name: 'use: ["|"]', marker: "use", code: '""', back: 1, quoted: true },
  { name: "css: { |  (last component)", marker: "csslast", code: "", back: 0, expect: "transform" },
].filter((p) => !ONLY || ONLY.some((o) => p.name.includes(o)));

/** The theme text for one probe: the active marker becomes the code, every other marker nothing. A comment line is put above the probe's line
 * (the keystroke goes there, as it would at the cursor's line). Returns the cursor and the keystroke position as line/offset (1-based). */
function build(text, probe) {
  const tag = (m, quoted) => (quoted ? `"/*@${m}*/"` : `/*@${m}*/`);
  let t = text;
  for (const m of new Set([...text.matchAll(/\/\*@(\w+)\*\//g)].map((x) => x[1]))) {
    if (m === probe.marker) continue;
    t = t.split(`, ${tag(m, true)}`).join("").split(tag(m, false)).join("");
  }
  const at = t.indexOf(tag(probe.marker, probe.quoted));
  if (at < 0) throw new Error(`marker ${probe.marker} not in the theme`);
  const lineStart = t.lastIndexOf("\n", at) + 1;
  const indent = /^\s*/.exec(t.slice(lineStart))[0];
  t = t.slice(0, at) + probe.code + t.slice(at + tag(probe.marker, probe.quoted).length);
  // the comment line above the probe's line; the keystroke is one character inside it
  t = t.slice(0, lineStart) + `${indent}// .\n` + t.slice(lineStart);
  const comment = t.slice(0, lineStart).split("\n").length;
  const cursor = at + `${indent}// .\n`.length + probe.code.length - probe.back;
  const before = t.slice(0, cursor);
  return { text: t, line: before.split("\n").length, offset: cursor - (before.lastIndexOf("\n") + 1) + 1, changeLine: comment, changeOffset: indent.length + 5 };
}

// ---- the runtime check: the source of the package, transpiled to a temp dir (no build of internals, no extra dependency)
async function loadCheck(dir) {
  const out = join(dir, "rt");
  const walk = (d) => {
    for (const e of readdirSync(join(PKG, "src", d), { withFileTypes: true })) {
      const rel = join(d, e.name);
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith(".ts") && !e.name.endsWith(".d.ts")) {
        const js = ts.transpileModule(readFileSync(join(PKG, "src", rel), "utf8"), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
        mkdirSync(dirname(join(out, rel)), { recursive: true });
        writeFileSync(join(out, rel.replace(/\.ts$/, ".js")), js);
      }
    }
  };
  walk("");
  writeFileSync(join(out, "package.json"), '{"type":"module"}');
  const schema = await import(pathToFileURL(join(out, "core/schema/index.js")).href);
  const subs = await import(pathToFileURL(join(out, "subsystems/index.js")).href);
  return (theme) => schema.checkShape(subs.RawTheme, theme).filter((m) => m.level === "error");
}

// ---- a tsserver launch
async function launch(file, probe, built, n, dir) {
  const logFile = join(dir, `tsserver-${n}.log`);
  const child = spawn("node", [join(TS, "lib/tsserver.js"), "--logVerbosity", "verbose", "--logFile", logFile], { stdio: ["pipe", "pipe", "inherit"] });
  let dead = null, buf = "", seq = 0;
  const waiting = new Map();
  child.stdout.on("data", (d) => {
    buf += d.toString();
    for (;;) {
      const m = buf.match(/Content-Length: (\d+)\r?\n\r?\n/);
      if (!m) return;
      const s = m.index + m[0].length, len = +m[1];
      if (Buffer.byteLength(buf.slice(s)) < len) return;
      const msg = JSON.parse(buf.slice(s, s + len));
      buf = buf.slice(s + len);
      if (msg.type === "response" && waiting.has(msg.request_seq)) {
        waiting.get(msg.request_seq)(msg);
        waiting.delete(msg.request_seq);
      }
    }
  });
  child.on("exit", (code, sig) => {
    dead = `tsserver exited (code ${code}, signal ${sig})`;
    for (const [, f] of waiting) f({ dead: true });
    waiting.clear();
  });
  const send = (command, args) =>
    new Promise((res) => {
      if (dead) return res({ msg: { dead: true }, ms: 0, seq: -1 });
      const s = ++seq;
      const t0 = performance.now();
      waiting.set(s, (msg) => res({ msg, ms: performance.now() - t0, seq: s }));
      child.stdin.write(JSON.stringify({ seq: s, type: "request", command, arguments: args }) + "\n");
    });
  const r = { reqs: [] };
  await send("configure", { preferences: { includeCompletionsForModuleExports: true } });
  await send("open", { file, fileContent: built.text, scriptKindName: "TS" });
  const d = await send("semanticDiagnosticsSync", { file });
  r.diag = { seq: d.seq, wall: d.ms, errors: d.msg.body?.length ?? null };
  for (let i = 1; i <= 3; i++) {
    child.stdin.write(JSON.stringify({ seq: ++seq, type: "request", command: "change", arguments: { file, line: built.changeLine, offset: built.changeOffset, endLine: built.changeLine, endOffset: built.changeOffset, insertString: "x" } }) + "\n");
    const c = await send("completionInfo", { file, line: built.line, offset: built.offset, triggerKind: 1 });
    if (c.msg.dead) {
      r.died = `${dead} before request #${i}`;
      break;
    }
    const entries = c.msg.body?.entries ?? [];
    r.reqs.push({ seq: c.seq, wall: c.ms, entries: entries.length, first: entries.slice(0, 3).map((e) => e.name), names: i === 1 ? entries.map((e) => e.name) : undefined });
  }
  // re-diagnosis: a one-character change (the keystroke), then the diagnostics again, three times
  r.rediag = [];
  for (let i = 0; i < 3 && !r.died; i++) {
    child.stdin.write(JSON.stringify({ seq: ++seq, type: "request", command: "change", arguments: { file, line: built.changeLine, offset: built.changeOffset, endLine: built.changeLine, endOffset: built.changeOffset, insertString: "y" } }) + "\n");
    const g = await send("semanticDiagnosticsSync", { file });
    if (g.msg.dead) {
      r.died = `${dead} during re-diagnosis`;
      break;
    }
    r.rediag.push({ seq: g.seq, wall: g.ms });
  }
  child.stdin.write(JSON.stringify({ seq: ++seq, type: "request", command: "exit" }) + "\n");
  child.stdin.end();
  child.kill();
  await new Promise((res) => setTimeout(res, 250));
  const log = existsSync(logFile) ? readFileSync(logFile, "utf8") : "";
  const perf = new Map([...log.matchAll(/Perf \d+\s+\[[\d:.]+\] (\d+)::(\w+): elapsed time \(in milliseconds\) ([\d.]+)/g)].map((m) => [+m[1], +m[3]]));
  r.diag.log = perf.get(r.diag.seq) ?? NaN;
  for (const q of r.reqs) q.log = perf.get(q.seq) ?? NaN;
  for (const q of r.rediag) q.log = perf.get(q.seq) ?? NaN;
  rmSync(logFile, { force: true });
  return r;
}

// ---- run
const work = mkdtempSync(join(tmpdir(), "refract-completion-"));
const out = { date: new Date().toISOString(), node: process.version, typescript: ts.version, limitMs: LIMIT_MS, clock: "log = tsserver `elapsed time`; wall = around the request; verdict = max of the two medians", loadBefore: uptime(), launches: LAUNCHES, sizes: {} };
let failed = false;
try {
  const check = await loadCheck(work);
  for (const n of SIZES) for (const variant of VARIANTS) {
    const dir = join(work, `x${n}-${variant}`);
    mkdirSync(join(dir, "node_modules/@theme-registry"), { recursive: true });
    symlinkSync(PKG, join(dir, "node_modules/@theme-registry/refract"), "dir");
    const g = generate(n, variant);
    // the generated theme is a valid 0.2 theme: zero shape errors
    const errs = check(JSON.parse(JSON.stringify({ format: 2, ...g.data })));
    if (errs.length) {
      console.error(`completion: the generated ${n}x theme fails the shape check (${errs.length} errors):`);
      for (const m of errs.slice(0, 10)) console.error("  ", m.code ?? "", m.path ?? "", m.problem ?? m.message ?? JSON.stringify(m));
      process.exit(2);
    }
    const file = join(dir, "theme.ts");
    writeFileSync(file, g.text.split(/, "\/\*@\w+\*\/"/).join("").replace(/\/\*@\w+\*\//g, "")); // the file tsc reads has no markers
    writeFileSync(join(dir, "tokens.d.ts"), g.tokens);
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", skipLibCheck: true, types: [] }, include: ["theme.ts", "tokens.d.ts"] }, null, 1));
    const size = { variant, components: g.components, tokenPaths: g.tokenPaths, lines: g.text.split("\n").length - 1, shapeErrors: 0, tsc: { runs: [] }, probes: [] };
    // full tsc
    for (let i = 0; i < TSC_RUNS; i++) {
      const t0 = performance.now();
      let diag = "";
      try {
        execSync(`node ${JSON.stringify(join(TS, "lib/tsc.js"))} --noEmit -p ${JSON.stringify(dir)}`, { stdio: "pipe" });
      } catch (e) {
        diag = String(e.stdout ?? "").split("\n").slice(0, 5).join("\n");
      }
      size.tsc.runs.push(Math.round(performance.now() - t0));
      if (diag) size.tsc.errors = diag;
    }
    size.tsc.median = median(size.tsc.runs);
    // tsserver probes
    for (const probe of PROBES) {
      const built = build(g.text, probe);
      const ls = [];
      for (let i = 1; i <= LAUNCHES; i++) ls.push(await launch(file, probe, built, i, dir));
      const pick = (i, k) => ls.map((l) => l.reqs[i]?.[k] ?? NaN);
      const row = {
        probe: probe.name,
        died: ls.filter((l) => l.died).map((l) => l.died),
        diagnostics: { log: r1(median(ls.map((l) => l.diag.log))), wall: r1(median(ls.map((l) => l.diag.wall))), errors: ls[0].diag.errors },
        first: { log: r1(median(pick(0, "log"))), wall: r1(median(pick(0, "wall"))), all: pick(0, "log").map(r1) },
        third: { log: r1(median(pick(2, "log"))), wall: r1(median(pick(2, "wall"))), all: pick(2, "log").map(r1) },
        entries: ls[0].reqs[0]?.entries ?? null,
        sample: ls[0].reqs[0]?.first ?? null,
      };
      const rd = ls.flatMap((l) => l.rediag);
      row.rediag = { log: r1(median(rd.map((x) => x.log))), wall: r1(median(rd.map((x) => x.wall))), samples: rd.length };
      row.verdictMs = Math.max(row.first.log ?? Infinity, row.first.wall ?? Infinity, row.third.log ?? Infinity, row.third.wall ?? Infinity);
      row.rediagVerdictMs = Math.max(row.rediag.log ?? Infinity, row.rediag.wall ?? Infinity);
      // the answer must hold what the probe is for (a fast empty answer is not a pass)
      const names = ls[0].reqs[0]?.names ?? [];
      row.contentError = null;
      if (probe.expect && !names.includes(probe.expect)) row.contentError = `no "${probe.expect}" among ${names.length} entries (${names.slice(0, 6).join(", ")})`;
      if (probe.expectCount === "tokens" && names.length !== g.tokenPaths) row.contentError = `${names.length} entries, ${g.tokenPaths} token paths`;
      if (probe.expectCount === "tokens" && g.tokenPaths && !names.includes("colors.white")) row.contentError ??= 'no "colors.white"';
      row.namesSample = names.slice(0, 12);
      row.rediagLimit = REDIAG_LIMIT(n);
      row.pass = row.died.length === 0 && row.verdictMs <= LIMIT_MS && row.rediagVerdictMs <= row.rediagLimit && row.contentError === null;
      if (!row.pass) failed = true;
      size.probes.push(row);
    }
    out.sizes[VARIANTS.length === 1 && variant === "satisfies-input" ? `${n}x` : `${n}x/${variant}`] = size;
  }
  out.loadAfter = uptime();
} finally {
  rmSync(work, { recursive: true, force: true });
}

// ---- report
const pad = (s, w) => String(s).padEnd(w);
console.log(`completion gate: bar ${LIMIT_MS} ms per request, re-diagnosis ${REDIAG_LIMIT(1)} ms at 1x / ${REDIAG_LIMIT(4)} ms at 4x (median of ${LAUNCHES} launches; times are log/wall: tsserver's own elapsed time / around the request) | node ${out.node} | typescript ${out.typescript}`);
console.log(`load before: ${out.loadBefore}`);
for (const [label, s] of Object.entries(out.sizes)) {
  console.log(`\n${label}: ${s.components} components, ${s.tokenPaths} token paths, ${s.lines} lines | tsc --noEmit ${s.tsc.median} ms (runs ${s.tsc.runs.join(", ")})${s.tsc.errors ? " | TSC ERRORS:\n" + s.tsc.errors : ""}`);
  console.log(`  ${pad("probe", 38)} ${pad("first diag", 14)} ${pad("re-diag", 14)} ${pad("1st req", 14)} ${pad("3rd req", 14)} ${pad("entries", 8)} verdict`);
  for (const p of s.probes) {
    const v = p.died.length ? "DIED" : p.contentError ? "WRONG ANSWER: " + p.contentError : p.verdictMs > LIMIT_MS ? "OVER " + LIMIT_MS : p.rediagVerdictMs > p.rediagLimit ? "RE-DIAG OVER " + p.rediagLimit : "ok";
    console.log(`  ${pad(p.probe, 38)} ${pad(`${p.diagnostics.log}/${p.diagnostics.wall}`, 14)} ${pad(`${p.rediag.log}/${p.rediag.wall}`, 14)} ${pad(`${p.first.log}/${p.first.wall}`, 14)} ${pad(`${p.third.log}/${p.third.wall}`, 14)} ${pad(p.entries, 8)} ${v}`);
  }
}
console.log(`\nload after: ${out.loadAfter}`);
mkdirSync(join(ROOT, "scripts/out"), { recursive: true });
writeFileSync(join(ROOT, "scripts/out/completion.json"), JSON.stringify(out, null, 2));
if (failed) {
  console.error(`\ncompletion: a bar does not hold (latency, re-diagnosis, a wrong or empty answer, or a dead tsserver). Nothing is tuned; the table above is the result.`);
  process.exit(1);
}
