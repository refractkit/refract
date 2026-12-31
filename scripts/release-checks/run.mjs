// Release checks (M1.T9.S9, step 263a; ADR 0006 decisions 1 and 3, ADR 0005 decision 5).
//
//   node scripts/release-checks/run.mjs [--cells pnpm-link,output-hash,...] [--keep] [--strict] [--break workspace|global]
//   --break: a deliberate fault in the styled-apps cell (styled-apps.mjs); that cell must then fail.
//   --strict: a missing tool fails its cell (CI); only a cell that does not apply to the OS (Docker off Linux) is skipped.
//
// The pnpm, npm and Node are the runner's latest on purpose: a release check shows what a new user gets. Yarn is pinned (berry through corepack).
//
// Packs the 0.2 packages (scripts/first-hour/packs.mjs, `@refractkit/manifest` included), then runs the cells below, each in a fresh
// temp folder outside the workspace. A cell whose tool is missing reports `skipped` with the reason (in CI every cell for that OS
// must run). Needs the network (the package managers fetch the tools they are not shipped with; Docker pulls its base image).
// Writes scripts/out/release-checks.json and scripts/out/output-hashes-<os>.json, prints a Markdown table. Not part of `pnpm test`.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { makePacks, repackJson } from "../first-hour/packs.mjs";
import { BREAKS, styledApps } from "./styled-apps.mjs";

// CI turns on pnpm's frozen lockfile; the fixture apps have none, so every pnpm run here may write one
process.env.npm_config_frozen_lockfile = "false";
process.env.pnpm_config_frozen_lockfile = "false";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const flag = (n) => {
  const i = args.findIndex((a) => a === n || a.startsWith(`${n}=`));
  if (i < 0) return undefined;
  return args[i].includes("=") ? args[i].slice(n.length + 1) : args[i + 1];
};
const keep = args.includes("--keep");
const strict = args.includes("--strict");
const ALL = ["pnpm-link", "output-hash", "docker-check", "bun", "yarn-node-modules", "npm-workspaces", "yarn-workspaces", "pnpm-deploy-legacy", "pnpm-peer-manifest", "styled-apps"];
const wanted = (flag("--cells") ?? ALL.join(",")).split(",").map((s) => s.trim()).filter(Boolean);
for (const c of wanted)
  if (!ALL.includes(c)) {
    console.error(`release-checks: unknown cell "${c}" (${ALL.join(", ")})`);
    process.exit(2);
  }
const broken = flag("--break");
if (broken !== undefined && (!BREAKS.includes(broken) || !wanted.includes("styled-apps"))) {
  console.error(`release-checks: --break takes ${BREAKS.join(" or ")} and needs the styled-apps cell`);
  process.exit(2);
}

const WIN = process.platform === "win32";
const OS = { darwin: "macos", linux: "linux", win32: "windows" }[process.platform] ?? process.platform;
const work = mkdtempSync(join(tmpdir(), "refract-release-checks-"));
// pnpm packs of everything the cells install; the manifest is the stub (cell 1 links the real one).
const PACKAGES = ["refract", "refract-css", "refract-json", "refract-tools", "refract-starter", "refract-dtcg", "refract-manifest"];
const INSTALLED = ["@refractkit/core", "@refractkit/css", "@refractkit/json", "@refractkit/tools", "@refractkit/starter", "@refractkit/dtcg"];
const LEAN = ["@refractkit/core", "@refractkit/css"];
const fwd = (p) => p.replace(/\\/g, "/");
/**
 * The findings each cell is expected to report (an id per known, documented behaviour that is not a pass-or-fail of the cell).
 * With --strict a cell that ran must report exactly this set: a finding that goes away or a new one fails the run.
 *  - bun-file-copy:           Bun older than 1.5 copies a file: folder, so the app sees a rebuild only after the next `bun install`
 *  - deploy-files:            pnpm deploy drops the gitignored refract/ unless the app's `files` lists it
 *  - deploy-after-build-only: a build inside the deployed folder cannot reach the theme by its workspace path (nor a .ts in node_modules)
 *  - styled-private:          the styled-components adapter can't be published yet; take the line out with its "private": true, at its first release
 *  - workspace-stub:          a workspace package with the stub installed resolves the stub, not the app's link
 */
/** Whether the Bun of this machine links `link:` folders (1.5 or newer); the bun cell sets it. */
let bunLinks = false;
const EXPECTED = {
  bun: ["bun-file-copy"],
  "pnpm-deploy-legacy": ["deploy-files", "deploy-after-build-only"],
  "pnpm-peer-manifest": ["workspace-stub"],
  "styled-apps": ["styled-private"],
};
class Skip extends Error {}
class NotApplicable extends Skip {}

// ---- running things -------------------------------------------------------------------------------------------------------------------
const quoteWin = (a) => (/[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
/** Runs a command (through a shell on Windows, where the package managers are .cmd files); resolves { code, out }. */
function run(cmd, cmdArgs, { cwd, env, ms = 480000 } = {}) {
  return new Promise((res) => {
    const c = WIN
      ? spawn([quoteWin(cmd), ...cmdArgs.map(quoteWin)].join(" "), { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], shell: true })
      : spawn(cmd, cmdArgs, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const timer = setTimeout(() => (c.kill("SIGKILL"), (out += `\n[killed after ${ms / 1000}s]`)), ms);
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (out += d));
    c.on("error", (e) => (clearTimeout(timer), res({ code: 127, out: `${out}${e.message}` })));
    c.on("close", (code) => (clearTimeout(timer), res({ code: code ?? 1, out })));
  });
}
const tail = (s, n = 6) => s.trim().split("\n").slice(-n).join(" | ").slice(0, 700);
const sh = async (cmd, a, o) => {
  const r = await run(cmd, a, o);
  if (r.code !== 0) throw new Error(`${[cmd, ...a].join(" ")} exited ${r.code}: ${tail(r.out)}`);
  return r.out;
};
const YARN_ENV = { COREPACK_ENABLE_DOWNLOAD_PROMPT: "0", YARN_ENABLE_IMMUTABLE_INSTALLS: "false", YARN_ENABLE_TELEMETRY: "0", YARN_ENABLE_GLOBAL_CACHE: "false" };
const YARN_VERSION = "4.9.2";
/** { cmd, prefix, env } for each package manager; the yarn is Yarn berry through corepack. */
const PM = {
  pnpm: { cmd: "pnpm", pre: [], env: {} },
  npm: { cmd: "npm", pre: [], env: {} },
  yarn: { cmd: "corepack", pre: ["yarn"], env: YARN_ENV },
  bun: { cmd: "bun", pre: [], env: {} },
};
const pmRun = (pm, a, o = {}) => sh(PM[pm].cmd, [...PM[pm].pre, ...a, ...(pm === "pnpm" && (a.includes("install") || a.includes("add")) ? ["--no-frozen-lockfile"] : [])], { ...o, env: { ...PM[pm].env, ...o.env } });
async function need(cmd, a = ["--version"], what = cmd, inapplicable = false) {
  const r = await run(cmd, a, { ms: 60000, cwd: work });
  if (r.code !== 0) {
    const msg = `${what} is not installed (or does not start): ${tail(r.out, 2)}`;
    if (inapplicable) throw new NotApplicable(msg);
    if (strict) throw new Error(msg);
    throw new Skip(msg);
  }
  // the first line may be a download notice (corepack, pnpm): take the first version number
  return /\d+\.\d+\.\d+[\w.-]*/.exec(r.out)?.[0] ?? r.out.trim().split("\n")[0];
}

// ---- what the cells share -------------------------------------------------------------------------------------------------------------
let tgz;
const spec = (pm, name) => (pm === "pnpm" ? fwd(tgz[name]) : pm === "yarn" ? `${name}@file:${fwd(tgz[name])}` : `file:${fwd(tgz[name])}`);
/** Installs packs as dev dependencies; `ws` is a workspace's name (pnpm, yarn) or folder (npm). */
async function addPacks(pm, cwd, names, ws) {
  const specs = names.map((n) => spec(pm, n));
  const a =
    pm === "pnpm" ? [...(ws ? ["--filter", ws] : []), "add", "-D", ...specs]
    : pm === "npm" ? ["install", "-D", "--no-audit", "--no-fund", ...(ws ? ["-w", ws] : []), ...specs]
    : pm === "yarn" ? [...(ws ? ["workspace", ws] : []), "add", "-D", ...specs]
    : ["add", "-d", ...specs];
  await pmRun(pm, a, { cwd });
}
const install = (pm, cwd) => pmRun(pm, pm === "npm" ? ["install", "--no-audit", "--no-fund"] : ["install"], { cwd });
/** The refract bin script, found from a folder up the tree (pm independent, no .bin shim, so the same on Windows). */
function refractBin(from) {
  for (let d = resolve(from); ; d = dirname(d)) {
    const pj = join(d, "node_modules", "@refractkit", "core", "package.json");
    if (existsSync(pj)) {
      const bin = JSON.parse(readFileSync(pj, "utf8")).bin;
      return join(dirname(pj), typeof bin === "string" ? bin : bin.refract);
    }
    if (dirname(d) === d) throw new Error(`no @refractkit/core installed above ${from}`);
  }
}
const refract = (cwd, a, { from, ...o } = {}) => run(process.execPath, [refractBin(from ?? cwd), ...a], { cwd, ...o });
const refractOk = async (cwd, a, o) => {
  const r = await refract(cwd, a, o);
  if (r.code !== 0) throw new Error(`refract ${a.join(" ")} exited ${r.code}: ${tail(r.out)}`);
  return r.out;
};
/** The `init --json` envelope; no change may be an install (the packs are installed first). */
function initEnv(out) {
  const line = out.split("\n").find((l) => l.startsWith('{"refract"'));
  if (line === undefined) throw new Error(`init printed no JSON envelope: ${tail(out)}`);
  const env = JSON.parse(line);
  if (env.ok !== true) throw new Error(`init failed: ${JSON.stringify(env.messages).slice(0, 400)}`);
  const changes = [...(env.result.changes ?? []), ...(env.result.packages ?? []).flatMap((p) => p.changes ?? [])];
  const installs = changes.filter((c) => c.kind === "install");
  if (installs.length > 0) throw new Error(`init installed from the registry: ${installs.map((c) => c.command).join("; ")}`);
  return { env, changes };
}
const THEME = `import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
  components: {
    button: {
      css: { background: ref("colors.brand"), color: ref("colors.surface"), paddingInline: ref("layout.spacing"), border: "none" },
      axes: { kind: { solid: {}, soft: { css: { color: ref("colors.text") } } } },
    },
  },
} satisfies RawThemeInput;
`;
const PAGE = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>release checks</title>\n</head>\n<body>\n<main>\n</main>\n</body>\n</html>\n`;
const readJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const writeJson = (f, o) => writeFileSync(f, `${JSON.stringify(o, null, 2)}\n`);
const mk = (...p) => (mkdirSync(join(...p), { recursive: true }), join(...p));

/** Does the importing of a module under `dir` work in Node? Returns the module's export names (run as a file, so no shell quoting). */
async function nodeImport(dir, specifier, expr = "") {
  const f = join(dir, `check-${Math.random().toString(36).slice(2, 8)}.mjs`);
  writeFileSync(f, `const m = await import(${JSON.stringify(specifier)});\nconsole.log(JSON.stringify({ keys: Object.keys(m), value: ${expr || "null"} }));\n`);
  const r = await run(process.execPath, [f], { cwd: dir, ms: 60000 });
  rmSync(f, { force: true });
  if (r.code !== 0) {
    const line = r.out.split("\n").find((l) => /Error/.test(l)) ?? tail(r.out, 3);
    throw new Error(`import("${specifier}") failed: ${line.trim()}`);
  }
  return JSON.parse(r.out.trim().split("\n").pop());
}

// ---- export paths: every `exports` subpath of every packed package resolves ----------------------------------------------------------
function listFiles(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listFiles(join(dir, e.name), base) : [`./${fwd(relative(base, join(dir, e.name)))}`]));
}
function leaves(v) {
  if (typeof v === "string") return [v];
  if (v === null || typeof v !== "object") return [];
  return Object.values(v).flatMap(leaves);
}
/** The specifiers an `exports` field offers for a package (wildcards expanded from the files that match, up to two each). */
function subpathsOf(name, pkgDir, exportsField) {
  if (exportsField === undefined) return [];
  const map = typeof exportsField === "string" || Object.keys(exportsField).every((k) => !k.startsWith(".")) ? { ".": exportsField } : exportsField;
  const files = listFiles(pkgDir);
  const out = [];
  for (const [key, target] of Object.entries(map)) {
    if (target === null) continue;
    if (!key.includes("*")) {
      out.push(key === "." ? name : `${name}/${key.slice(2)}`);
      continue;
    }
    const patterns = leaves(target).filter((t) => t.includes("*"));
    if (patterns.length === 0) out.push(`${name}/${key.slice(2).replace("*", "probe")}`);
    const re = patterns.length > 0 ? new RegExp(`^${patterns[0].replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace("\\*", "(.+)").replace("*", "(.+)")}$`) : undefined;
    for (const f of re ? files.filter((x) => re.test(x)).slice(0, 2) : []) out.push(`${name}/${key.slice(2).replace("*", re.exec(f)[1])}`);
  }
  return out;
}
/** Unpacks every pack as `<dir>/node_modules/<name>`, then resolves every export subpath from a script in `<dir>`. Returns { count, packages }. */
async function exportsCheck(dir) {
  const specs = [];
  const missing = [];
  let leafCount = 0;
  for (const [name, f] of Object.entries(tgz)) {
    const dest = mk(dir, "node_modules", ...name.split("/"));
    const un = mkdtempSync(join(work, "un-"));
    // relative to `un`: GNU tar (Git for Windows) reads "C:/…" as a remote host
    const t = spawnSync("tar", ["xzf", relative(un, f).split(sep).join("/")], { cwd: un, encoding: "utf8" });
    if (t.status !== 0) throw new Error(`could not unpack ${name}: ${String(t.stderr || t.error || "").trim().slice(0, 300)}`);
    cpSync(join(un, "package"), dest, { recursive: true });
    const ex = readJson(join(dest, "package.json")).exports;
    for (const s of subpathsOf(name, dest, ex)) specs.push(s);
    // every leaf of every entry (types, import, require, default, nested conditions) names a file that is in the pack
    const files = listFiles(dest);
    for (const leaf of leaves(ex)) {
      const ok = leaf.includes("*") ? files.some((f) => new RegExp(`^${leaf.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".+")}$`).test(f)) : existsSync(join(dest, leaf));
      if (!ok) missing.push(`${name}: ${leaf}`);
      leafCount++;
    }
  }
  if (missing.length > 0) throw new Error(`${missing.length} of ${leafCount} exports targets are not in their pack: ${missing.slice(0, 5).join("; ")}`);
  writeJson(join(dir, "specs.json"), specs);
  writeFileSync(
    join(dir, "resolve.mjs"),
    `import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const bad = [];
const how = { import: 0, require: 0 };
for (const s of JSON.parse(readFileSync(new URL("./specs.json", import.meta.url), "utf8"))) {
  try { const f = fileURLToPath(import.meta.resolve(s)); if (!existsSync(f)) throw Object.assign(new Error("no file " + f), { code: "FILE_MISSING" }); how.import++; }
  catch (e1) { try { if (!existsSync(require.resolve(s))) throw new Error("no file"); how.require++; } catch (e2) { bad.push(s + ": " + String(e1.code ?? e1.message)); } }
}
console.log(JSON.stringify({ bad, how }));
`,
  );
  const r = await run(process.execPath, ["resolve.mjs"], { cwd: dir, ms: 60000 });
  if (r.code !== 0) throw new Error(`resolve.mjs failed: ${tail(r.out)}`);
  const { bad, how } = JSON.parse(r.out.trim().split("\n").pop());
  if (bad.length > 0) throw new Error(`${bad.length} of ${specs.length} export subpaths do not resolve: ${bad.slice(0, 5).join("; ")}`);
  return { count: specs.length, leaves: leafCount, how, dir };
}
/** The stub: importing it (ESM and CJS) throws the line that names the fix. */
async function stubThrows(dir) {
  const msg = /link your theme's manifest/;
  writeFileSync(join(dir, "stub-esm.mjs"), `await import("@refractkit/manifest");\n`);
  writeFileSync(join(dir, "stub-cjs.cjs"), `require("@refractkit/manifest");\n`);
  const esm = await run(process.execPath, ["stub-esm.mjs"], { cwd: dir, ms: 60000 });
  const cjs = await run(process.execPath, ["stub-cjs.cjs"], { cwd: dir, ms: 60000 });
  if (esm.code === 0 || !msg.test(esm.out)) throw new Error(`the stub does not throw its message on import: exit ${esm.code}: ${tail(esm.out, 3)}`);
  if (cjs.code === 0 || !msg.test(cjs.out)) throw new Error(`the stub does not throw its message on require: exit ${cjs.code}: ${tail(cjs.out, 3)}`);
}

// ---- a plain app, any package manager (cells 1, 4, 5) ----------------------------------------------------------------------------------
/** The `link:` check: a symlink (a junction on Windows: Node's lstat reports both as links) that leads to the folder the build wrote. */
function linkKind(dir, linkDir) {
  const p = join(dir, "node_modules", "@refractkit", "manifest");
  let st;
  try {
    st = lstatSync(p);
  } catch {
    throw new Error("node_modules/@refractkit/manifest does not exist");
  }
  if (!st.isSymbolicLink()) throw new Error(`node_modules/@refractkit/manifest is not a symlink or junction (a ${st.isDirectory() ? "copied folder" : "file"})`);
  const real = (x) => realpathSync.native(x).toLowerCase();
  if (real(p) !== real(join(dir, linkDir))) throw new Error(`the link leads to ${realpathSync(p)}, not to ${linkDir}`);
  return WIN ? "junction (lstat isSymbolicLink)" : "symlink";
}
async function plainApp(pm, dir, findings) {
  const notes = [];
  await sh("npm", ["init", "-y"], { cwd: dir });
  const pkg = readJson(join(dir, "package.json"));
  notes.push(`npm init -y: type ${JSON.stringify(pkg.type ?? "(none)")}`);
  if (pm === "yarn") {
    pkg.packageManager = `yarn@${YARN_VERSION}`;
    writeJson(join(dir, "package.json"), pkg);
    writeFileSync(join(dir, ".yarnrc.yml"), "nodeLinker: node-modules\nenableImmutableInstalls: false\nenableTelemetry: false\n");
    writeFileSync(join(dir, "yarn.lock"), "");
  }
  writeFileSync(join(dir, "index.html"), PAGE.replace("<main>\n", `<main>\n<script type="module" src="/main.js"></script>\n`));
  writeFileSync(join(dir, "main.js"), `import button from "./refract/components/button.js";\n\ndocument.querySelector("main").setAttribute("data-built", JSON.stringify(button({ kind: "soft" })));\n`);
  await addPacks(pm, dir, INSTALLED);
  const first = initEnv(await refractOk(dir, ["init", "--json"]));
  notes.push(`init: ${first.changes.length} changes, no install`);
  writeFileSync(join(dir, "theme.ts"), THEME);
  await refractOk(dir, ["build"]);
  // 1. the alias folder (./refract/, what `@refract-theme` points at): a copy in a `type: module` folder must import and answer
  const comp = join(dir, "refract", "components", "button.js");
  if (!existsSync(comp)) throw new Error(`refract/components/button.js was not written (refract/ has ${readdirSync(join(dir, "refract")).join(", ")})`);
  const probeDir = mk(dir, "..", `${dir.split(sep).pop()}-alias-probe`);
  cpSync(join(dir, "refract"), join(probeDir, "refract"), { recursive: true });
  writeJson(join(probeDir, "package.json"), { type: "module" });
  const am = await nodeImport(probeDir, pathToFileURL(join(probeDir, "refract", "components", "button.js")).href, "m.default({ kind: 'soft' })");
  if (am.value?.className !== `${readJson(join(dir, "package.json")).name}-button` || !String(Object.keys(am.value)).includes("kind")) throw new Error(`the alias folder's component answered ${JSON.stringify(am.value)}`);
  notes.push(`alias folder refract/ (as a type: module copy): component answers ${JSON.stringify(am.value)}`);
  // in place, under the app's own "type": the folder's package.json says `type: module`, so plain Node reads its .js as modules
  const inPlace = await nodeImport(dir, pathToFileURL(comp).href, "m.default({ kind: 'soft' })");
  if (JSON.stringify(inPlace.value) !== JSON.stringify(am.value)) throw new Error(`the alias folder imported in place (type ${JSON.stringify(pkg.type ?? "(none)")}) answered ${JSON.stringify(inPlace.value)}`);
  notes.push(`alias folder refract/ in place, under type ${JSON.stringify(pkg.type ?? "(none)")}: plain Node imports it`);
  // 2. link: true; a version range of the stub (what installing the published stub leaves) is replaced by init
  writeFileSync(join(dir, "refract.config.ts"), `import type { RefractConfig } from "@refractkit/core/config";\n\nexport default {\n  link: true,\n} satisfies RefractConfig;\n`);
  const withStub = readJson(join(dir, "package.json"));
  (withStub.devDependencies ??= {})["@refractkit/manifest"] = "^0.2.0";
  writeJson(join(dir, "package.json"), withStub);
  const second = initEnv(await refractOk(dir, ["init", "--json"]));
  const linkSpec = readJson(join(dir, "package.json")).devDependencies["@refractkit/manifest"];
  const want = pm === "npm" || (pm === "bun" && !bunLinks) ? "file:theme/out/manifest" : "link:theme/out/manifest";
  if (linkSpec !== want) throw new Error(`init left "@refractkit/manifest": ${JSON.stringify(linkSpec)} (wanted ${JSON.stringify(want)}); changes: ${second.changes.filter((c) => c.kind !== "keep").map((c) => c.what).join(" | ").slice(0, 300)}`);
  notes.push(`init replaced the stub's range with ${linkSpec}`);
  if (!existsSync(join(dir, "theme", "out", "manifest", "package.json"))) await refractOk(dir, ["build"]);
  await install(pm, dir);
  const m = join(dir, "node_modules", "@refractkit", "manifest");
  if (pm === "bun" && existsSync(m) && !lstatSync(m).isSymbolicLink()) {
    // bun installs a file: folder as a copy: a later refract build is not seen until the next bun install
    findings.add("bun-file-copy");
    notes.push("FINDING bun-file-copy: bun copies the file: manifest (no link), so the app sees a rebuild only after the next `bun install`");
  } else if (pm === "bun" && !(existsSync(m) && lstatSync(m).isSymbolicLink())) throw new Error("bun install made no link of the link: manifest");
  else notes.push(`linked as a ${linkKind(dir, "theme/out/manifest")}`);
  // 3. resolve and import through the link; the helper `scope` export
  const c = await nodeImport(dir, "@refractkit/manifest/components/button", "m.default({ kind: 'soft' })");
  if (!c.value || !JSON.stringify(c.value).includes("button")) throw new Error(`the linked component returned ${JSON.stringify(c.value)}`);
  const s = await nodeImport(dir, "@refractkit/manifest", "typeof m.scope === 'function' ? JSON.stringify(m.scope({})) : 'no scope'");
  if (!s.keys.includes("scope")) throw new Error(`the linked manifest has no scope export (exports: ${s.keys.join(", ")})`);
  notes.push(`linked component and scope() import in Node`);
  // 4. a build through the package manager's own runner (pnpm exec, yarn, bunx), then the output is still there
  const runner = pm === "pnpm" ? ["pnpm", ["exec", "refract", "build"]] : pm === "yarn" ? ["corepack", ["yarn", "refract", "build"]] : ["bun", ["x", "refract", "build"]];
  await sh(runner[0], runner[1], { cwd: dir, env: PM[pm].env });
  if (!existsSync(join(dir, "theme", "out", "manifest", "components", "button.js"))) throw new Error(`${runner[0]} ${runner[1].join(" ")} left no theme/out/manifest/components/button.js`);
  notes.push(`\`${runner[0]} ${runner[1].join(" ")}\` builds`);
  return notes;
}

// ---- cells ----------------------------------------------------------------------------------------------------------------------------
const CELLS = {};

CELLS["pnpm-link"] = async (dir) => {
  const pm = await need("pnpm");
  const findings = new Set();
  const notes = await plainApp("pnpm", dir, findings);
  const ex = await exportsCheck(mk(dir, "..", `${dir.split(sep).pop()}-exports`));
  await stubThrows(ex.dir);
  notes.push(`${ex.count} export subpaths of ${Object.keys(tgz).length} packs resolve to files (import ${ex.how.import}, require ${ex.how.require}); ${ex.leaves} exports targets are in their packs; the stub throws on import and require`);
  return { pm: `pnpm ${pm}`, note: notes.join("; "), findings };
};

const hashDir = (dir, prefix, into) => {
  for (const f of listFiles(dir).sort()) into[`${prefix}${f.slice(2)}`] = createHash("sha256").update(readFileSync(join(dir, f))).digest("hex");
};
CELLS["output-hash"] = async (dir) => {
  const pm = await need("pnpm");
  const golden = join(root, "packages", "theme-fixtures", "golden");
  for (const d of ["theme", "types"]) cpSync(join(golden, d), join(dir, d), { recursive: true });
  writeJson(join(dir, "package.json"), { name: "golden-app", version: "0.0.0", private: true });
  writeFileSync(
    join(dir, "refract.config.ts"),
    `export default {
  prefix: "df",
  themes: [
    { name: "diffract", theme: "./theme/theme.ts" },
    { name: "blue", theme: "./theme/brand-blue.ts", route: "island" },
  ],
  adapters: [{ use: "css", forcedColors: true }, { use: "json" }, { use: "dtcg" }],
};
`,
  );
  await addPacks("pnpm", dir, ["@refractkit/core", "@refractkit/css", "@refractkit/json", "@refractkit/dtcg"]);
  await refractOk(dir, ["build"]);
  const files = {};
  hashDir(join(dir, "refract"), "refract/", files);
  for (const f of readdirSync(join(dir, "theme")).filter((x) => x.endsWith(".tokens.d.ts"))) files[`theme/${f}`] = createHash("sha256").update(readFileSync(join(dir, "theme", f))).digest("hex");
  const n = Object.keys(files).length;
  if (n < 10) throw new Error(`only ${n} files written`);
  mkdirSync(join(root, "scripts", "out"), { recursive: true });
  writeJson(join(root, "scripts", "out", `output-hashes-${OS}.json`), { os: OS, node: process.version, files });
  const crlf = Object.keys(files).filter((f) => readFileSync(join(dir, f)).includes("\r\n"));
  return { pm: `pnpm ${pm}`, note: `${n} files hashed into scripts/out/output-hashes-${OS}.json${crlf.length > 0 ? `; ${crlf.length} with CRLF (${crlf.slice(0, 3).join(", ")})` : "; no CRLF"}` };
};

CELLS["docker-check"] = async (dir) => {
  if (OS === "windows") throw new NotApplicable("the Docker cell runs on Linux (and on a Mac that has Docker)");
  await need("docker", ["version", "--format", "{{.Server.Version}}"], "Docker (the daemon must run)", OS !== "linux");
  const pm = await need("pnpm");
  // The documented Dockerfile (scripts/first-hour/Dockerfile.next is its text): the build stage only; no workspace file in a plain app; the packs are vendored.
  const full = readFileSync(join(root, "scripts", "first-hour", "Dockerfile.next"), "utf8");
  const buildStage = full.slice(0, full.indexOf("FROM node:24-slim AS run"));
  const anchor = "COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./\n";
  if (!buildStage.includes(anchor)) throw new Error("Dockerfile.next has no `COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./` line");
  writeFileSync(join(dir, "Dockerfile"), buildStage.replace(anchor, "COPY package.json pnpm-lock.yaml ./\nCOPY vendor ./vendor\n"));
  writeFileSync(join(dir, ".dockerignore"), "node_modules\nrefract\n.git\n");
  writeJson(join(dir, "package.json"), { name: "acme-site", version: "1.0.0", private: true, packageManager: `pnpm@${pm}`, scripts: { build: "node -e \"console.log('app built')\"" } });
  writeFileSync(join(dir, "index.html"), PAGE);
  const vendor = mk(dir, "vendor");
  const copies = LEAN.map((n) => {
    const f = join(vendor, tgz[n].split(/[\\/]/).pop());
    cpSync(tgz[n], f);
    return `./vendor/${f.split(/[\\/]/).pop()}`;
  });
  await sh("pnpm", ["add", "-D", ...copies, "--no-frozen-lockfile"], { cwd: dir });
  initEnv(await refractOk(dir, ["init", "--json"]));
  writeFileSync(join(dir, "theme.ts"), THEME);
  const tag = `refract-release-checks:${Date.now().toString(36)}`;
  try {
    await sh("docker", ["build", "--progress=plain", "-t", tag, "."], { cwd: dir });
    const chk = await run("docker", ["run", "--rm", tag, "pnpm", "exec", "refract", "build", "--check"]);
    if (chk.code !== 0) throw new Error(`refract build --check in the build stage exited ${chk.code}: ${tail(chk.out)}`);
    const all = await run("docker", ["run", "--rm", tag, "pnpm", "exec", "refract", "check"]);
    if (all.code !== 0) throw new Error(`refract check in the build stage exited ${all.code}: ${tail(all.out)}`);
    const bad = all.out.split("\n").filter((l) => /dockerignore/i.test(l) && !/^\.dockerignore: note\[project\.dockerignore\] refract: the pattern "refract" hides refract\/ from an image/.test(l));
    if (bad.length > 0) throw new Error(`refract check reports the .dockerignore beyond the output-folder note: ${bad.join(" | ").slice(0, 300)}`);
    return { pm: `pnpm ${pm} (in node:24-slim)`, note: `image built; \`refract build --check\` exit 0 (${chk.out.split("\n").filter((l) => /warning\[|error\[/.test(l)).join(" | ").slice(0, 300) || "no message"}); \`refract check\` exit 0` };
  } finally {
    await run("docker", ["rmi", "-f", tag]);
  }
};

CELLS.bun = async (dir) => {
  const v = await need("bun");
  // Bun links a `link:` folder from 1.5 on, and init writes that; for an older one it writes `file:`, which Bun copies
  const [major, minor] = String(v).split(".").map(Number);
  bunLinks = major > 1 || (major === 1 && minor >= 5);
  if (bunLinks) EXPECTED.bun = [];
  const findings = new Set();
  const notes = await plainApp("bun", dir, findings);
  return { pm: `bun ${v}`, note: notes.join("; "), findings };
};

CELLS["yarn-node-modules"] = async (dir) => {
  const v = await need("corepack", ["--version"], "corepack");
  // berry through corepack: the version is the one the app's packageManager field names
  mkdirSync(dir, { recursive: true });
  const findings = new Set();
  const notes = await plainApp("yarn", dir, findings);
  const y = (await pmRun("yarn", ["--version"], { cwd: dir })).trim().split("\n").pop();
  return { pm: `yarn ${y} (corepack ${v}, nodeLinker node-modules)`, note: notes.join("; "), findings };
};

// ---- the workspaces (cells 6, 7, 8) ----------------------------------------------------------------------------------------------------
/** A workspace of packages/ui (the theme package) and apps/web (a plain app). Returns { ui, web }. */
function workspaceFiles(pm, dir) {
  const ui = mk(dir, "packages", "ui");
  const web = mk(dir, "apps", "web");
  const rootPkg = { name: "acme-mono", private: true, version: "0.0.0" };
  if (pm === "npm") rootPkg.workspaces = ["packages/*", "apps/*"];
  if (pm === "yarn") {
    rootPkg.workspaces = ["packages/*", "apps/*"];
    rootPkg.packageManager = `yarn@${YARN_VERSION}`;
    writeFileSync(join(dir, ".yarnrc.yml"), "nodeLinker: node-modules\nenableImmutableInstalls: false\nenableTelemetry: false\n");
    writeFileSync(join(dir, "yarn.lock"), "");
  }
  writeJson(join(dir, "package.json"), rootPkg);
  if (pm === "pnpm") writeFileSync(join(dir, "pnpm-workspace.yaml"), `packages:\n  - "packages/*"\n  - "apps/*"\n`);
  writeJson(join(ui, "package.json"), { name: "acme-ui", version: "0.0.0", private: true, type: "module" });
  writeJson(join(web, "package.json"), { name: "acme-web", version: "0.0.0", private: true, type: "module" });
  writeFileSync(join(web, "index.html"), PAGE.replace("<main>\n", `<main>\n<script type="module" src="/main.js"></script>\n`));
  writeFileSync(join(web, "main.js"), `import button from "./refract/components/button.js";\n\ndocument.querySelector("main").setAttribute("data-built", JSON.stringify(button({ kind: "soft" })));\n`);
  return { ui, web };
}
async function workspaceInit(pm, dir) {
  const { ui, web } = workspaceFiles(pm, dir);
  await install(pm, dir);
  const uiWs = pm === "npm" ? "packages/ui" : "acme-ui";
  const webWs = pm === "npm" ? "apps/web" : "acme-web";
  await addPacks(pm, dir, INSTALLED, uiWs);
  await addPacks(pm, dir, INSTALLED, webWs);
  const { changes } = initEnv(await refractOk(dir, ["init", "--theme", "packages/ui", "--app", "apps/web", "--json"], { from: ui }));
  // the theme-package line (docs guide l.9-20): the app lists the theme package
  const dep = readJson(join(web, "package.json")).devDependencies?.["acme-ui"];
  const wantDep = pm === "npm" ? "*" : "workspace:*";
  if (dep !== wantDep) throw new Error(`the app's devDependencies "acme-ui" is ${JSON.stringify(dep)}, the docs say ${JSON.stringify(wantDep)} (changes: ${changes.filter((c) => c.kind !== "keep").map((c) => c.what).join(" | ").slice(0, 300)})`);
  writeFileSync(join(ui, "theme.ts"), THEME);
  await install(pm, dir);
  const script = pm === "pnpm" ? ["--filter", "acme-web", "run", "theme:build"] : pm === "npm" ? ["run", "theme:build", "-w", "apps/web"] : ["workspace", "acme-web", "run", "theme:build"];
  await pmRun(pm, script, { cwd: dir });
  const comp = join(web, "refract", "components", "button.js");
  if (!existsSync(comp)) throw new Error(`apps/web/refract/components/button.js was not written (apps/web/refract has ${existsSync(join(web, "refract")) ? readdirSync(join(web, "refract")).join(", ") : "nothing"})`);
  if (existsSync(join(ui, "refract", "theme.css"))) throw new Error("the theme package printed a theme.css (its config has adapters: [])");
  const m = await nodeImport(web, pathToFileURL(comp).href, "m.default({ kind: 'soft' })");
  return { ui, web, note: `init --theme packages/ui --app apps/web: ${changes.length} changes, no install; app lists acme-ui as ${JSON.stringify(dep)}; the app builds its own refract/ and its component imports in Node (${JSON.stringify(m.value)})` };
}
CELLS["npm-workspaces"] = async (dir) => {
  const v = await need("npm");
  const r = await workspaceInit("npm", dir);
  return { pm: `npm ${v}`, note: r.note };
};
CELLS["yarn-workspaces"] = async (dir) => {
  const v = await need("corepack", ["--version"], "corepack");
  const r = await workspaceInit("yarn", dir);
  const y = (await pmRun("yarn", ["--version"], { cwd: dir })).trim();
  return { pm: `yarn ${y} (corepack ${v}, nodeLinker node-modules)`, note: r.note };
};
/** A workspace whose app has `link: true`: the app and (optionally) more packages are apps of the theme package, each linking its own manifest. */
async function linkedWorkspace(dir, extra = []) {
  const { ui, web } = workspaceFiles("pnpm", dir);
  const cfg = `import type { RefractConfig } from "@refractkit/core/config";\n\nexport default {\n  prefix: "acme",\n  themes: [{ theme: "../../packages/ui/theme.ts" }],\n  link: true,\n} satisfies RefractConfig;\n`;
  const apps = [{ dir: web, name: "acme-web", flag: "apps/web" }, ...extra];
  for (const x of extra) {
    mk(x.dir);
    writeJson(join(x.dir, "package.json"), x.pkg);
    writeFileSync(join(x.dir, "index.js"), `export * from "@refractkit/manifest";\nexport { default as button } from "@refractkit/manifest/components/button";\n`);
  }
  for (const x of apps) writeFileSync(join(x.dir, "refract.config.ts"), cfg);
  writeFileSync(join(ui, "theme.ts"), THEME);
  await install("pnpm", dir);
  for (const n of ["acme-ui", ...apps.map((x) => x.name)]) await addPacks("pnpm", dir, LEAN, n);
  const flags = apps.flatMap((x) => ["--app", x.flag]);
  const { changes } = initEnv(await refractOk(dir, ["init", "--theme", "packages/ui", ...flags, "--json"], { from: ui }));
  const lines = changes.filter((c) => c.kind === "edit" && (c.lines ?? []).some((l) => l.includes("@refractkit/manifest"))).map((c) => `${c.path}: ${c.lines.join(" ")}`);
  for (const x of apps) await refractOk(x.dir, ["build"]);
  return { ui, web, apps, lines };
}

CELLS["pnpm-deploy-legacy"] = async (dir) => {
  const pm = await need("pnpm");
  const findings = new Set();
  // the guide's route: build the app in the workspace (workspaceInit ran the app's `refract build`), then deploy what it built
  const r = await workspaceInit("pnpm", dir);
  const base = `${dir.split(sep).pop()}-deployed`;
  // as init leaves the app: the output is gitignored, and deploy packs by the same rules, so a plain deploy drops it
  const plain = join(dir, "..", `${base}-plain`);
  await sh("pnpm", ["--filter", "acme-web", "deploy", "--legacy", plain], { cwd: dir });
  if (!existsSync(join(plain, "refract", "components", "button.js"))) findings.add("deploy-files");
  // deploying what the build wrote: the app lists its built output in `files` (which beats the .gitignore line)
  const wpkg = readJson(join(r.web, "package.json"));
  wpkg.files = ["index.html", "main.js", "refract.config.ts", "refract"];
  writeJson(join(r.web, "package.json"), wpkg);
  const out = join(dir, "..", base);
  await sh("pnpm", ["--filter", "acme-web", "deploy", "--legacy", out], { cwd: dir });
  const comp = join(out, "refract", "components", "button.js");
  if (!existsSync(comp)) throw new Error(`the deployed folder holds no built output (refract/components/button.js); it has ${readdirSync(out).join(", ")}`);
  const m = await nodeImport(out, pathToFileURL(comp).href, "m.default({ kind: 'soft' })");
  if (!JSON.stringify(m.value).includes("button")) throw new Error(`the deployed component returned ${JSON.stringify(m.value)}`);
  const notes = [r.note, `build, then deploy --legacy with the built output in the app's files list: the deployed folder holds refract/ and its component imports in Node (${JSON.stringify(m.value)})`];
  if (findings.has("deploy-files")) notes.push("FINDING deploy-files: without `files` the gitignored refract/ is not deployed (deploy packs by the .gitignore rules)");
  // the variant the guide warns about: a build inside the deployed folder
  rmSync(join(out, "refract"), { recursive: true, force: true });
  const b = await refract(out, ["build"]);
  const cfg = readFileSync(join(out, "refract.config.ts"), "utf8");
  if (b.code === 0) notes.push("a build inside the deployed folder also works: the known finding is gone");
  else {
    findings.add("deploy-after-build-only");
    let n = `FINDING deploy-after-build-only: \`refract build\` in the deployed folder exits ${b.code}: ${tail(b.out, 2).slice(0, 160)}; the app's config says ${cfg.match(/theme: "[^"]+"/)?.[0]}, a workspace path deploy does not copy`;
    const pkgThemeDir = join(out, "node_modules", "acme-ui");
    writeFileSync(join(out, "refract.config.ts"), cfg.replace(/theme: "[^"]+"/, 'theme: "./node_modules/acme-ui/theme.ts"'));
    const t = await refract(out, ["build"]);
    n += existsSync(join(pkgThemeDir, "theme.ts")) && /Stripping types is currently unsupported/.test(t.out) ? "; the theme at node_modules/acme-ui/theme.ts fails: Node does not strip types under node_modules" : `; THE node_modules PROBE ANSWERED DIFFERENTLY (exit ${t.code}): ${tail(t.out, 2).slice(0, 200)}`;
    if (!/Stripping types is currently unsupported/.test(t.out)) throw new Error(n);
    cpSync(join(dir, "packages", "ui", "theme.ts"), join(out, "theme.ts"));
    writeFileSync(join(out, "refract.config.ts"), cfg.replace(/theme: "[^"]+"/, 'theme: "./theme.ts"'));
    const p = await refract(out, ["build"]);
    n += p.code === 0 ? "; with theme.ts copied beside the config it builds" : `; even with theme.ts beside the config it fails: ${tail(p.out, 1)}`;
    notes.push(n);
  }
  // link: true: a plain `pnpm deploy` failed on the linked manifest up to pnpm 12.16 (ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY) and works on
  // 12.30; either outcome is accepted, a working plain deploy must carry an importable manifest, and --legacy must always deploy it
  const lw = await linkedWorkspace(mk(dir, "..", `${dir.split(sep).pop()}-linkws`));
  const lwPkg = readJson(join(lw.web, "package.json"));
  lwPkg.files = ["index.html", "main.js", "refract.config.ts", "theme/out/manifest"];
  writeJson(join(lw.web, "package.json"), lwPkg);
  await install("pnpm", join(lw.web, "..", ".."));
  const lroot = join(lw.web, "..", "..");
  const button = async (d, what) => {
    const v = await nodeImport(d, "@refractkit/manifest/components/button", "m.default({ kind: 'soft' })");
    if (!JSON.stringify(v.value).includes("button")) throw new Error(`${what}: the deployed linked manifest returned ${JSON.stringify(v.value)}`);
    return JSON.stringify(v.value);
  };
  const plainDir = join(lroot, "..", `${base}-link-plain`);
  const pd = await run("pnpm", ["--filter", "acme-web", "deploy", plainDir], { cwd: lroot });
  let plainOut;
  if (pd.code === 0) plainOut = `plain \`pnpm deploy\` works (the manifest's button imports there: ${await button(plainDir, "plain deploy")})`;
  else if (/ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY/.test(pd.out)) plainOut = "plain `pnpm deploy` fails with ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY";
  else throw new Error(`a plain pnpm deploy of the link: workspace failed with another error: exit ${pd.code}: ${tail(pd.out, 3)}`);
  const ldir = join(lroot, "..", `${base}-link`);
  await sh("pnpm", ["--filter", "acme-web", "deploy", "--legacy", ldir], { cwd: lroot });
  notes.push(`link: true: init wrote ${lw.lines.join("; ")}; ${plainOut} (pnpm ${pm}); --legacy deploys and the manifest's button imports there (${await button(ldir, "--legacy")})`);
  return { pm: `pnpm ${pm}`, note: notes.join("; "), findings };
};

/** A library that peers on "@refractkit/manifest": "*" resolves a real manifest when its workspace package links it like an app (pnpm workspace). */
CELLS["pnpm-peer-manifest"] = async (dir) => {
  const pm = await need("pnpm");
  const findings = new Set();
  const libPkg = (name, devDependencies) => ({ name, version: "0.0.0", type: "module", main: "index.js", ...(devDependencies === undefined ? {} : { devDependencies }) });
  const peers = { "@refractkit/manifest": "*" };
  const stubDev = { "@refractkit/manifest": spec("pnpm", "@refractkit/manifest") };
  // a workspace library that has the stub installed (and lists the peer): the variant that resolves the stub
  const extra = [
    { dir: join(dir, "packages", "lib"), name: "acme-lib", flag: "packages/lib", pkg: libPkg("acme-lib") },
  ];
  const lw = await linkedWorkspace(dir, extra);
  const lib = extra[0].dir;
  const libLines = lw.lines.filter((l) => l.startsWith("packages/lib/"));
  if (!libLines.some((l) => /link:theme\/out\/manifest/.test(l))) throw new Error(`init --app packages/lib wrote no link: line (it wrote: ${lw.lines.join(" | ") || "none"})`);
  // the peer, added once the link exists (before it, a pnpm install would fetch the stub from the registry)
  const lp = readJson(join(lib, "package.json"));
  lp.peerDependencies = peers;
  writeJson(join(lib, "package.json"), lp);
  const libStub = mk(dir, "packages", "lib-stub");
  writeJson(join(libStub, "package.json"), { ...libPkg("acme-lib-stub", stubDev), peerDependencies: peers });
  writeFileSync(join(libStub, "index.js"), readFileSync(join(lib, "index.js")));
  // a library installed from a pack, like a published one (no dev dependency in its pack)
  const packed = mk(dir, "..", `${dir.split(sep).pop()}-libpack`);
  cpSync(join(lib, "index.js"), join(packed, "index.js"));
  writeJson(join(packed, "package.json"), { ...libPkg("acme-lib-packed"), peerDependencies: peers });
  await sh("pnpm", ["pack", "--pack-destination", dirname(packed)], { cwd: packed });
  const wp = readJson(join(lw.web, "package.json"));
  wp.devDependencies["acme-lib"] = "workspace:*";
  wp.devDependencies["acme-lib-stub"] = "workspace:*";
  wp.devDependencies["acme-lib-packed"] = `file:${fwd(join(dirname(packed), "acme-lib-packed-0.0.0.tgz"))}`;
  writeJson(join(lw.web, "package.json"), wp);
  await install("pnpm", dir);
  const probe = async (name) => {
    try {
      const m = await nodeImport(lw.web, name, "m.button ? JSON.stringify(m.button({ kind: 'soft' })) : 'no button'");
      return { ok: /button/.test(String(m.value)), text: `resolves a real manifest (button ${m.value})` };
    } catch (e) {
      return { ok: false, text: /link your theme's manifest/.test(e.message) ? "resolves the STUB (throws \"link your theme's manifest: run `refract init`\")" : `fails: ${e.message.slice(0, 200)}` };
    }
  };
  const linked = await probe("acme-lib");
  const packedR = await probe("acme-lib-packed");
  const stubR = await probe("acme-lib-stub");
  const kind = (() => {
    try {
      return lstatSync(join(lib, "node_modules", "@refractkit", "manifest")).isSymbolicLink() ? "link" : "copy";
    } catch {
      return "none";
    }
  })();
  if (!linked.ok) throw new Error(`workspace library linked like an app (init --app wrote ${libLines.join("; ")}) does not resolve a real manifest: ${linked.text}`);
  if (!packedR.ok) throw new Error(`a library installed from a pack does not resolve the app's linked manifest: ${packedR.text}`);
  const notes = [`init --app packages/lib wrote ${libLines.join("; ")}`, `workspace library linked like an app (its node_modules entry is a ${kind}): ${linked.text}`, `library installed from a pack: ${packedR.text}`];
  if (!stubR.ok) {
    findings.add("workspace-stub");
    notes.push(`FINDING workspace-stub: workspace library with workspace:* and the stub installed in it: ${stubR.text}`);
  }
  return { pm: `pnpm ${pm}`, note: notes.join("; "), findings };
};

/** The styled-components output from packed packages, in a fresh Vite app and a fresh Next app (styled-apps.mjs). */
CELLS["styled-apps"] = async (dir) => {
  const v = await need("npm");
  const { notes, findings } = await styledApps(dir, { root, run, sh, refractBin, initEnv, broken });
  return { pm: `npm ${v}`, note: notes.join("; "), findings };
};

// ---- main -----------------------------------------------------------------------------------------------------------------------------
const rows = [];
let startMs = performance.now();
console.error(`release-checks: ${wanted.join(", ")} in ${work} (${OS})`);
try {
  tgz = makePacks({ root, work, packages: PACKAGES });
} catch (e) {
  console.error(`release-checks: packing failed: ${e.message}`);
  process.exit(1);
}
console.error(`release-checks: packed ${Object.keys(tgz).length} packages in ${Math.round((performance.now() - startMs) / 100) / 10} s`);
for (const name of wanted) {
  const dir = mkdtempSync(join(work, `${name}-`));
  const app = mk(dir, "app");
  const t0 = performance.now();
  const row = { cell: name, os: OS, pm: "", ok: false, ms: 0, note: "", findings: [] };
  try {
    const r = await CELLS[name](app);
    const got = [...(r.findings ?? [])].sort();
    Object.assign(row, { ok: true, status: "pass", pm: r.pm, note: r.note, findings: got });
    // the known findings are part of the cell's contract: with --strict the set must be the expected one, in both directions
    const want = [...(EXPECTED[name] ?? [])].sort();
    const gone = want.filter((x) => !got.includes(x));
    const added = got.filter((x) => !want.includes(x));
    if (gone.length + added.length > 0) {
      row.note = `${gone.length > 0 ? `expected finding(s) not seen: ${gone.join(", ")}` : ""}${added.length > 0 ? `${gone.length > 0 ? "; " : ""}unexpected finding(s): ${added.join(", ")}` : ""}; ${row.note}`;
      if (strict) Object.assign(row, { ok: false, status: "fail" });
    }
  } catch (e) {
    if (e instanceof Skip) Object.assign(row, { ok: null, status: "skipped", note: e.message });
    else Object.assign(row, { ok: false, status: "fail", note: e instanceof Error ? e.message : String(e) });
  }
  row.ms = Math.round(performance.now() - t0);
  rows.push(row);
  console.error(`  ${row.status.padEnd(7)}${row.findings.length > 0 ? ` (finding: ${row.findings.join(", ")})` : ""} ${name} (${(row.ms / 1000).toFixed(1)}s): ${row.note.slice(0, 300)}`);
}

mkdirSync(join(root, "scripts", "out"), { recursive: true });
// the JSON keeps the full notes; the table below is cut
writeJson(join(root, "scripts", "out", "release-checks.json"), { date: new Date().toISOString(), os: OS, node: process.version, expectedFindings: EXPECTED, rows });
const cell = (x) => String(x).replace(/\|/g, "\\|").replace(/\n/g, " ");
const short = (x) => (x.length > 200 ? `${x.slice(0, 197)}...` : x);
const md = [`Release checks ${new Date().toISOString()} (${OS} ${process.arch}, Node ${process.version}); full notes in scripts/out/release-checks.json`, "", "| Cell | OS | Package manager | Result | Findings | Seconds | Note |", "| --- | --- | --- | --- | --- | ---: | --- |"];
for (const r of rows) md.push(`| ${r.cell} | ${r.os} | ${cell(r.pm || "-")} | ${r.status} | ${r.findings.join(", ") || "-"} | ${(r.ms / 1000).toFixed(1)} | ${cell(short(r.note))} |`);
const count = (f) => rows.filter(f).length;
md.push("", `${count((r) => r.status === "pass")} pass, ${count((r) => r.status === "fail")} fail, ${count((r) => r.status === "skipped")} skipped, ${rows.reduce((n, r) => n + r.findings.length, 0)} known findings`);
console.log(md.join("\n"));
if (!keep) rmSync(work, { recursive: true, force: true });
else console.error(`release-checks: kept ${work}`);
process.exit(rows.some((r) => r.status === "fail") ? 1 : 0);
