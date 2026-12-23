// The first-hour run (M1.T8.S8 part a, step 225a; ADR 0006 decisions 1, 3, 8).
//
//   node scripts/first-hour/run.mjs [--fixtures next,vite,html,monorepo] [--container] [--keep] [--cold] [--from packs|npm]
//
// Packs the 0.2 packages, makes fresh fixture apps in a temp folder (never inside the workspace), installs the packs, runs `refract init`, adds
// one component, builds, serves the build and checks in headless Chromium that the page's button carries the theme's style. Every step is timed;
// the budget line per fixture is the sum from "install packs" through "page checked" against 300 s. Needs the network (create-next-app, create-vite,
// the framework's own dependencies); not part of `pnpm test`. Writes scripts/out/first-hour.json and prints the table as Markdown.
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createServer as createNetServer } from "node:net";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const flag = (n) => {
  const i = args.findIndex((a) => a === n || a.startsWith(`${n}=`));
  if (i < 0) return undefined;
  return args[i].includes("=") ? args[i].slice(n.length + 1) : args[i + 1];
};
const keep = args.includes("--keep");
const cold = args.includes("--cold");
const from = flag("--from") ?? "packs";
const ALL = ["next", "vite", "html", "monorepo"];
const container = args.includes("--container");
const wanted = (flag("--fixtures") ?? (container ? "container" : ALL.join(","))).split(",").map((s) => s.trim()).filter(Boolean);
if (container && !wanted.includes("container")) wanted.push("container");
for (const f of wanted) if (!ALL.includes(f) && f !== "container") fail2(`unknown fixture "${f}" (next, vite, html, monorepo, container)`);
if (from !== "packs" && from !== "npm") fail2(`--from takes packs or npm, not "${from}"`);
if (from === "npm") fail2("--from npm: 0.2.0 is not published yet (M1.T9.S18); run with --from packs");
function fail2(msg) {
  console.error(`first-hour: ${msg}`);
  process.exit(2);
}

const BUDGET = 300;
// The packages of the first hour, in install order. The JSON adapter depends on @refractkit/dtcg, so that one is packed too.
const PACKAGES = ["refract", "refract-css", "refract-json", "refract-tools", "refract-starter", "refract-dtcg"];
const work = mkdtempSync(join(tmpdir(), "refract-first-hour-"));
const packDir = join(work, "packs");
// --cold gives pnpm an empty package store for the run (the first run on a new machine); without it the user's store is used (a warm second run).
if (cold) process.env.npm_config_store_dir = process.env.pnpm_config_store_dir = process.env.PNPM_STORE_DIR = join(work, "pnpm-store");
const children = new Set();
const killAll = () => {
  for (const c of children) {
    try {
      process.kill(-c.pid, "SIGTERM");
    } catch {
      /* gone */
    }
  }
};
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => (killAll(), process.exit(130)));

/** Runs a command without a shell; resolves { code, out } (stdout and stderr together). */
function run(cmd, cmdArgs, { cwd, env } = {}) {
  return new Promise((res) => {
    const c = spawn(cmd, cmdArgs, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true });
    children.add(c);
    let out = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (out += d));
    c.on("error", (e) => res({ code: 127, out: `${out}${e.message}` }));
    c.on("close", (code) => (children.delete(c), res({ code: code ?? 1, out })));
  });
}
const freePort = () =>
  new Promise((res, rej) => {
    const s = createNetServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
    s.on("error", rej);
  });
/** Starts a long-running server command; resolves once its output matches `ready` (event-driven, with a deadline); `stop()` kills the group. */
function serve(cmd, cmdArgs, cwd, ready, ms = 60000) {
  return new Promise((res, rej) => {
    const c = spawn(cmd, cmdArgs, { cwd, stdio: ["ignore", "pipe", "pipe"], detached: true });
    children.add(c);
    let out = "";
    const closed = new Promise((r) => c.on("close", r));
    const stop = async () => {
      try {
        process.kill(-c.pid, "SIGTERM");
      } catch {
        /* gone */
      }
      await closed;
      children.delete(c);
    };
    const timer = setTimeout(async () => (await stop(), rej(new Error(`server not ready in ${ms / 1000}s: ${out.slice(-400)}`))), ms);
    const on = (d) => {
      out += d;
      if (ready.test(out)) (clearTimeout(timer), res({ stop }));
    };
    c.stdout.on("data", on);
    c.stderr.on("data", on);
    c.on("close", (code) => (clearTimeout(timer), rej(new Error(`server exited ${code}: ${out.slice(-400)}`))));
  });
}
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };
/** A static server over a folder (the plain-HTML fixture's host). */
function staticServer(dir, port) {
  const s = createServer((req, res) => {
    const p = decodeURIComponent((req.url ?? "/").split("?")[0]);
    let f = resolve(dir, `.${p === "/" ? "/index.html" : p}`);
    if (!f.startsWith(resolve(dir)) || !existsSync(f) || statSync(f).isDirectory()) return (res.writeHead(404), res.end("not found"));
    res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
    res.end(readFileSync(f));
  });
  return new Promise((r) => s.listen(port, "127.0.0.1", () => r({ stop: () => new Promise((d) => s.close(() => d())) })));
}

const results = [];
/** Things the run found that block or shape the 0.2.0 release set (not failures of the run). */
const releaseItems = [];
const tail = (s) => s.trim().split("\n").slice(-6).join(" | ").slice(0, 600);
/** One timed step; a failure is recorded and ends the fixture. `sum: false` keeps it out of the budget line. */
async function step(fx, name, command, fn, { sum = true } = {}) {
  const t0 = performance.now();
  let ok = true;
  let note = "";
  try {
    note = (await fn()) ?? "";
  } catch (e) {
    ok = false;
    note = e instanceof Error ? e.message : String(e);
  }
  const seconds = Math.round(((performance.now() - t0) / 1000) * 10) / 10;
  fx.steps.push({ step: name, command, seconds, ok, sum, result: note });
  console.error(`  ${ok ? "ok  " : "FAIL"} ${name} (${seconds}s)${ok ? "" : `: ${note.slice(0, 300)}`}`);
  if (!ok) throw Object.assign(new Error(`${name} failed`), { handled: true });
}
const sh = async (cmd, a, o) => {
  const r = await run(cmd, a, o);
  if (r.code !== 0) throw new Error(`${[cmd, ...a].join(" ")} exited ${r.code}: ${tail(r.out)}`);
  return r.out;
};
const edit = (file, fn) => writeFileSync(file, fn(readFileSync(file, "utf8")));

// ---- packs ---------------------------------------------------------------------------------------------------------------------------------
/** Repacks the JSON adapter's pack with its `@refractkit/dtcg` dependency set to `depSpec` (the tarball it names is the one on disk), written to `dest`. */
function repackJson(jsonTgz, depSpec, dest) {
  const unp = mkdtempSync(join(work, "unpack-"));
  let r = spawnSync("tar", ["xzf", jsonTgz, "-C", unp]);
  if (r.status !== 0) throw new Error("could not unpack the json pack");
  const pj = join(unp, "package", "package.json");
  const j = JSON.parse(readFileSync(pj, "utf8"));
  if (j.dependencies?.["@refractkit/dtcg"] !== undefined) {
    j.dependencies["@refractkit/dtcg"] = depSpec;
    writeFileSync(pj, JSON.stringify(j, null, 2));
  }
  r = spawnSync("tar", ["czf", dest, "-C", unp, "package"]);
  if (r.status !== 0) throw new Error("could not repack the json pack");
}
async function makePacks() {
  mkdirSync(packDir, { recursive: true });
  const tgz = {};
  for (const p of PACKAGES) {
    const dir = join(root, "packages", p);
    if (!existsSync(join(dir, "dist"))) throw new Error(`packages/${p} is not built: run pnpm -r build first`);
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const r = spawnSync("pnpm", ["pack", "--pack-destination", packDir], { cwd: dir, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`pnpm pack ${p}: ${r.stderr || r.stdout}`);
    if (pkg.private === true) releaseItems.push(`${pkg.name} is private: must be public before 0.2.0 (the pack works only because pnpm packs private packages; init --starter installs it)`);
    tgz[pkg.name] = join(packDir, `${pkg.name.replace(/^@/, "").replace("/", "-")}-${pkg.version}.tgz`);
    if (!existsSync(tgz[pkg.name])) throw new Error(`pack of ${pkg.name} not at ${tgz[pkg.name]}`);
  }
  // A pack of the JSON adapter depends on @refractkit/dtcg at its own version, which is not on the registry: point that dependency at the dtcg pack.
  repackJson(tgz["@theme-registry/refract-json"], `file:${tgz["@refractkit/dtcg"]}`, tgz["@theme-registry/refract-json"]);
  releaseItems.push("@refractkit/dtcg is a sixth pack: the JSON adapter depends on it, so the release set (M1.T9.S18) must include it; its pack here is repacked to point at that tarball");
  const bad = [];
  for (const [name, f] of Object.entries(tgz)) {
    const t = spawnSync("tar", ["xzf", f, "-O", "package/package.json"], { encoding: "utf8" }).stdout;
    if (/workspace:/.test(t)) bad.push(name);
  }
  if (bad.length > 0) throw new Error(`a workspace: range is left in the pack of ${bad.join(", ")}`);
  return tgz;
}
const sumOf = (fx) => Math.round(fx.steps.filter((s) => s.sum).reduce((a, s) => a + s.seconds, 0) * 10) / 10;

// ---- the component and the page ----------------------------------------------------------------------------------------------------------
/** The getting-started's first component (ADR 0004's single-part shorthand: the part's keys sit on the component, one axis `kind`). */
function componentText(name, brand, spacing, text, surface) {
  return `  components: {
    ${name}: {
      css: {
        background: ref("${brand}"),
        color: ref("${surface}"),
        paddingInline: ref("${spacing}"),
        paddingBlock: ref("${spacing}"),
        border: "none",
      },
      axes: {
        kind: {
          solid: {},
          soft: { css: { color: ref("${text}") } },
        },
      },
    },
  },
`;
}
/** Text edit of the theme file: the `ref` import and the `components` block. */
function addComponent(file, block) {
  edit(file, (t) => {
    const imp = /^import type \{ RawThemeInput \} from "([^"]+)";/m.exec(t);
    if (imp === null) throw new Error(`${file} has no RawThemeInput import to extend`);
    let out = t.replace(imp[0], `import { ref } from "${imp[1]}";\n${imp[0]}`);
    const end = out.lastIndexOf("} satisfies RawThemeInput;");
    if (end < 0) throw new Error(`${file} has no "} satisfies RawThemeInput;" line`);
    return `${out.slice(0, end)}${block}${out.slice(end)}`;
  });
}

// ---- the check -----------------------------------------------------------------------------------------------------------------------------
let chromium;
function loadChromium() {
  if (chromium) return chromium;
  const req = createRequire(join(root, "packages", "browser-tests", "package.json"));
  chromium = req("playwright-core").chromium;
  return chromium;
}
/** Loads the page, reads the button's computed background and padding, and compares them with the theme's own variables resolved by the browser. */
async function checkPage(url, { prefix, name, vars, seed }) {
  const browser = await loadChromium().launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const resp = await page.goto(url, { waitUntil: "load" });
    if (!resp || !resp.ok()) throw new Error(`${url} answered ${resp?.status()}`);
    await page.waitForSelector(`.${prefix}-${name}`, { timeout: 15000 });
    const r = await page.evaluate(
      ({ prefix, name, vars, seed }) => {
        const toRgb = (css) => {
          const c = document.createElement("canvas");
          c.width = c.height = 1;
          const g = c.getContext("2d");
          g.fillStyle = "#000";
          g.fillStyle = css;
          g.fillRect(0, 0, 1, 1);
          return [...g.getImageData(0, 0, 1, 1).data];
        };
        const btn = document.querySelector(`.${prefix}-${name}`);
        const cs = getComputedStyle(btn);
        const probe = document.createElement("div");
        probe.style.cssText = `position:absolute;background-color:var(${vars.bg});padding-left:var(${vars.pad});color:var(${vars.text})`;
        document.body.appendChild(probe);
        const ps = getComputedStyle(probe);
        const bare = document.createElement("button");
        document.body.appendChild(bare);
        const out = {
          attr: btn.getAttribute(`data-${prefix}-${name}-kind`),
          bg: cs.backgroundColor,
          wantBg: ps.backgroundColor,
          padding: cs.paddingLeft,
          wantPadding: ps.paddingLeft,
          color: cs.color,
          wantColor: ps.color,
          uaBg: getComputedStyle(bare).backgroundColor,
          cssVar: getComputedStyle(document.documentElement).getPropertyValue(vars.bg).trim(),
          padVar: getComputedStyle(document.documentElement).getPropertyValue(vars.pad).trim(),
          textVar: getComputedStyle(document.documentElement).getPropertyValue(vars.text).trim(),
          bgRgb: toRgb(cs.backgroundColor),
          seedRgb: toRgb(seed),
        };
        probe.remove();
        bare.remove();
        return out;
      },
      { prefix, name, vars, seed },
    );
    const bad = [];
    if (r.cssVar === "") bad.push(`variable ${vars.bg} is not set on :root`);
    if (r.padVar === "") bad.push(`variable ${vars.pad} is not set on :root`);
    if (r.textVar === "") bad.push(`variable ${vars.text} is not set on :root`);
    if (r.bgRgb.some((v, i) => Math.abs(v - r.seedRgb[i]) > 2)) bad.push(`background rgba(${r.bgRgb}) is not the seed ${seed} (rgba(${r.seedRgb})) written in theme.ts`);
    if (r.bg !== r.wantBg) bad.push(`background ${r.bg} is not the resolved ${vars.bg} ${r.wantBg}`);
    if (r.bg === r.uaBg) bad.push(`background ${r.bg} is the browser default`);
    if (r.padding !== r.wantPadding || r.padding === "0px") bad.push(`padding-left ${r.padding} is not the resolved ${vars.pad} ${r.wantPadding}`);
    if (r.attr === "soft" && r.color !== r.wantColor) bad.push(`soft colour ${r.color} is not the resolved ${vars.text} ${r.wantColor}`);
    if (errors.length > 0) bad.push(`page errors: ${errors.join("; ")}`);
    if (bad.length > 0) throw new Error(bad.join("; "));
    return `background ${r.bg} = seed ${seed}, padding-left ${r.padding}, soft colour ${r.color}`;
  } finally {
    await browser.close();
  }
}

/** The `init --json` envelope's changes: none may be an install from the registry (acceptance 3). */
function initChanges(out) {
  const line = out.split("\n").find((l) => l.startsWith('{"refract"'));
  if (line === undefined) throw new Error(`init printed no JSON envelope: ${tail(out)}`);
  const env = JSON.parse(line);
  if (env.ok !== true) throw new Error(`init failed: ${JSON.stringify(env.messages).slice(0, 400)}`);
  const installs = env.result.changes.filter((c) => c.kind === "install");
  if (installs.length > 0) throw new Error(`init installed from the registry: ${installs.map((c) => c.command).join("; ")}`);
  if (env.result.build !== undefined && env.result.build.ok === false) throw new Error("the first build failed");
  return { env, text: `${env.result.changes.length} changes, no install (${env.result.changes.map((c) => c.kind).join(",")})` };
}

/** The `warn` changes of an init envelope (a single app's, or every package's in a monorepo run). */
const warningsOf = (env) => [...(env.result.changes ?? []), ...(env.result.packages ?? []).flatMap((p) => p.changes ?? [])].filter((c) => c.kind === "warn").map((c) => c.what);
/** Does what init's warning says for an untouched template stylesheet ("delete these template rules"): the file is emptied. Returns the files. */
function followStylesheetWarnings(dir, warnings) {
  const done = [];
  for (const w of warnings) {
    const m = /^([^:]+): the untouched create-/.exec(w);
    if (m === null) continue;
    writeFileSync(join(dir, m[1]), "/* the template's element rules deleted, as `refract init` says (they would beat the theme's layers) */\n");
    if (!done.includes(m[1])) done.push(m[1]);
  }
  return done;
}
/** The brand seed as written in a theme file (a hex colour). */
function seedOf(themeFile) {
  const m = /brand:\s*"(#[0-9a-fA-F]{3,8})"/.exec(readFileSync(themeFile, "utf8"));
  if (m === null) throw new Error(`no hex brand seed in ${themeFile}`);
  return m[1];
}
const pageMarkup = (prefix, name, jsx = false) => `<button ${jsx ? "className" : "class"}="${prefix}-${name}" data-${prefix}-${name}-kind="soft">Save</button>`;
const TINY = { brand: "colors.brand", spacing: "layout.spacing", text: "colors.text", surface: "colors.surface" };
const tinyVars = (p) => ({ bg: `--${p}-color-brand`, pad: `--${p}-spacing`, text: `--${p}-color-text` });

// ---- fixtures -----------------------------------------------------------------------------------------------------------------------------
async function scaffold(fx, cmd, a, cwd) {
  await step(fx, "scaffold the app", [cmd, ...a].join(" "), async () => (await sh(cmd, a, { cwd }), "app created"), { sum: false });
}
const installPacks = (fx, cwd, tgz, filter) =>
  step(fx, "install packs", `pnpm ${filter ? `--filter ${filter} ` : ""}add -D <packs>`, async () => {
    const specs = PACKAGES.filter((p) => p !== "refract-dtcg").map((p) => tgz[JSON.parse(readFileSync(join(root, "packages", p, "package.json"), "utf8")).name]);
    const a = ["add", "-D", ...specs];
    await sh("pnpm", filter ? ["--filter", filter, ...a] : a, { cwd });
    return `${specs.length} packs`;
  });

async function fixtureNext(fx, tgz) {
  const dir = join(work, "next", "acme-next");
  mkdirSync(dirname(dir), { recursive: true });
  await scaffold(fx, "pnpm", ["create", "next-app@latest", "acme-next", "--ts", "--app", "--no-tailwind", "--no-eslint", "--no-src-dir", "--no-react-compiler", "--import-alias", "@/*", "--use-pnpm", "--disable-git", "--yes"], dirname(dir));
  await installPacks(fx, dir, tgz);
  let prefix = "acme";
  let initWarn = [];
  await step(fx, "refract init", "pnpm exec refract init --json", async () => {
    const { env, text } = initChanges(await sh("pnpm", ["exec", "refract", "init", "--json"], { cwd: dir }));
    prefix = env.result.prefix.value;
    initWarn = warningsOf(env);
    return text;
  });
  await step(fx, "follow init's stylesheet warning", "delete the template's element rules", async () => {
    const done = followStylesheetWarnings(dir, initWarn);
    if (done.length === 0) throw new Error(`init gave no "untouched create-* stylesheet" warning (warnings: ${initWarn.map((w) => w.slice(0, 80)).join(" | ") || "none"})`);
    return `emptied ${done.join(", ")}`;
  });
  await step(fx, "add the component", "edit theme.ts, app/page.tsx", async () => {
    addComponent(join(dir, "theme.ts"), componentText("button", TINY.brand, TINY.spacing, TINY.text, TINY.surface));
    writeFileSync(join(dir, "app", "page.tsx"), `export default function Home() {\n  return <main>${pageMarkup(prefix, "button", true)}</main>;\n}\n`);
    return "button component, page markup";
  });
  await step(fx, "build", "pnpm build", async () => (await sh("pnpm", ["build"], { cwd: dir }), "next build (prebuild: refract build)"));
  const port = await freePort();
  let srv;
  try {
    await step(fx, "serve and check the page", `pnpm exec next start -p ${port}`, async () => {
      srv = await serve("pnpm", ["exec", "next", "start", "-p", String(port)], dir, /Ready|ready|Local:/);
      return checkPage(`http://127.0.0.1:${port}/`, { prefix, name: "button", vars: tinyVars(prefix), seed: seedOf(join(dir, "theme.ts")) });
    });
  } finally {
    await srv?.stop();
  }
}

async function fixtureVite(fx, tgz) {
  const dir = join(work, "vite", "acme-vite");
  mkdirSync(dirname(dir), { recursive: true });
  await scaffold(fx, "pnpm", ["create", "vite@latest", "acme-vite", "--template", "react-ts", "--no-interactive"], dirname(dir));
  await step(fx, "install app dependencies", "pnpm install", async () => (await sh("pnpm", ["install"], { cwd: dir }), "ok"), { sum: false });
  await installPacks(fx, dir, tgz);
  let prefix = "acme";
  let initWarn = [];
  await step(fx, "refract init --starter", "pnpm exec refract init --starter --json", async () => {
    const { env, text } = initChanges(await sh("pnpm", ["exec", "refract", "init", "--starter", "--json"], { cwd: dir }));
    prefix = env.result.prefix.value;
    initWarn = warningsOf(env);
    return text;
  });
  await step(fx, "follow init's stylesheet warning", "delete the template's element rules", async () => {
    const done = followStylesheetWarnings(dir, initWarn);
    if (done.length === 0) throw new Error(`init gave no "untouched create-* stylesheet" warning (warnings: ${initWarn.map((w) => w.slice(0, 80)).join(" | ") || "none"})`);
    return `emptied ${done.join(", ")}`;
  });
  const hasButton = existsSync(join(dir, "src", "components", "button.theme.ts"));
  const name = hasButton ? "badge" : "button";
  await step(fx, "add the component", "edit theme.ts, src/App.tsx", async () => {
    // the starter's own role names (see `refract check --list tokens`): the brand seed, spacing and the text and surface roles
    addComponent(join(dir, "theme.ts"), componentText(name, "colors.brand", "layout.spacing", "colors.text", "colors.surface"));
    writeFileSync(join(dir, "src", "App.tsx"), `export default function App() {\n  return <main>${pageMarkup(prefix, name, true)}</main>;\n}\n`);
    return `${name} component, page markup`;
  });
  await step(fx, "build", "pnpm build", async () => (await sh("pnpm", ["build"], { cwd: dir }), "tsc -b && vite build (prebuild: refract build)"));
  const port = await freePort();
  let srv;
  try {
    await step(fx, "serve and check the page", `pnpm exec vite preview --port ${port}`, async () => {
      srv = await serve("pnpm", ["exec", "vite", "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"], dir, /Local:/);
      return checkPage(`http://127.0.0.1:${port}/`, { prefix, name, vars: starterVars(dir, prefix), seed: seedOf(join(dir, "theme.ts")) });
    });
  } finally {
    await srv?.stop();
  }
}
/** The starter's variables for the three roles the component reads, taken from the built theme.css (the names are the build's, not guessed). */
function starterVars(dir, prefix) {
  const css = readFileSync(join(dir, "refract", "theme.css"), "utf8");
  const find = (re, what) => {
    const m = re.exec(css);
    if (m === null) throw new Error(`no ${what} variable in refract/theme.css`);
    return m[1];
  };
  return { bg: find(new RegExp(`(--${prefix}-color-brand)\\s*:`), "brand"), pad: find(new RegExp(`(--${prefix}-spacing)\\s*:`), "spacing"), text: find(new RegExp(`(--${prefix}-color-text)\\s*:`), "text") };
}

async function fixtureHtml(fx, tgz) {
  const dir = join(work, "html", "acme-site");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), `${JSON.stringify({ name: "acme-site", version: "1.0.0", private: true }, null, 2)}\n`);
  writeFileSync(join(dir, "index.html"), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>acme</title>\n</head>\n<body>\n<main>\n</main>\n</body>\n</html>\n`);
  await installPacks(fx, dir, tgz);
  let prefix = "acme";
  await step(fx, "refract init", "pnpm exec refract init --json", async () => {
    const { env, text } = initChanges(await sh("pnpm", ["exec", "refract", "init", "--json"], { cwd: dir }));
    prefix = env.result.prefix.value;
    return text;
  });
  await step(fx, "add the link line", 'index.html: <link rel="stylesheet" href="/refract/theme.css">', async () => {
    const html = readFileSync(join(dir, "index.html"), "utf8");
    if (html.includes("/refract/theme.css")) return "init had added it";
    edit(join(dir, "index.html"), (t) => t.replace("</head>", `<link rel="stylesheet" href="/refract/theme.css">\n</head>`));
    return "added by the script";
  });
  await step(fx, "add the component", "edit theme.ts, index.html", async () => {
    addComponent(join(dir, "theme.ts"), componentText("button", TINY.brand, TINY.spacing, TINY.text, TINY.surface));
    edit(join(dir, "index.html"), (t) => t.replace("<main>\n", `<main>\n${pageMarkup(prefix, "button")}\n`));
    return "button component, page markup";
  });
  await step(fx, "build", "pnpm exec refract build", async () => (await sh("pnpm", ["exec", "refract", "build"], { cwd: dir }), "refract/theme.css written"));
  const port = await freePort();
  const srv = await staticServer(dir, port);
  try {
    await step(fx, "serve and check the page", `static server on ${port}`, () => checkPage(`http://127.0.0.1:${port}/`, { prefix, name: "button", vars: tinyVars(prefix), seed: seedOf(join(dir, "theme.ts")) }));
  } finally {
    await srv.stop();
  }
  // The other two packs (outside the budget line): refract audit and the json adapter.
  await step(
    fx,
    "refract audit",
    "pnpm exec refract audit --json",
    async () => {
      const r = await run("pnpm", ["exec", "refract", "audit", "--json"], { cwd: dir });
      if (r.code !== 0 && r.code !== 1) throw new Error(`audit exited ${r.code}: ${tail(r.out)}`);
      if (/Error:|at .*\(.*:\d+:\d+\)/.test(r.out) && !r.out.includes('{"refract"')) throw new Error(`audit crashed: ${tail(r.out)}`);
      return `exit ${r.code}${r.code === 1 ? " (findings)" : ""}`;
    },
    { sum: false },
  );
  await step(
    fx,
    "json adapter",
    "refract.config.ts adapters css + json; refract build",
    async () => {
      writeFileSync(join(dir, "refract.config.ts"), `import type { RefractConfig } from "@theme-registry/refract/config";\n\nexport default {\n  adapters: [{ use: "css" }, { use: "json" }],\n} satisfies RefractConfig;\n`);
      await sh("pnpm", ["exec", "refract", "build"], { cwd: dir });
      const f = join(dir, "refract", "theme.json");
      if (!existsSync(f)) throw new Error(`refract/theme.json was not written (refract has ${readdirSync(join(dir, "refract")).join(", ")})`);
      const j = JSON.parse(readFileSync(f, "utf8"));
      return `theme.json with keys ${Object.keys(j).join(", ")}`;
    },
    { sum: false },
  );
}

async function fixtureMonorepo(fx, tgz) {
  const dir = join(work, "monorepo", "acme-mono");
  mkdirSync(join(dir, "packages", "ui"), { recursive: true });
  mkdirSync(join(dir, "apps"), { recursive: true });
  writeFileSync(join(dir, "package.json"), `${JSON.stringify({ name: "acme-mono", private: true, version: "0.0.0" }, null, 2)}\n`);
  writeFileSync(join(dir, "pnpm-workspace.yaml"), `packages:\n  - "packages/*"\n  - "apps/*"\n`);
  writeFileSync(join(dir, "packages", "ui", "package.json"), `${JSON.stringify({ name: "acme-ui", version: "0.0.0", private: true, type: "module" }, null, 2)}\n`);
  await scaffold(fx, "pnpm", ["create", "vite@latest", "web", "--template", "react-ts", "--no-interactive"], join(dir, "apps"));
  const web = join(dir, "apps", "web");
  edit(join(web, "package.json"), (t) => t.replace(/"name": "[^"]+"/, '"name": "acme-web"'));
  await step(fx, "install workspace dependencies", "pnpm install", async () => (await sh("pnpm", ["install"], { cwd: dir }), "ok"), { sum: false });
  await installPacks(fx, dir, tgz, "acme-ui");
  await step(fx, "install packs (app)", "pnpm --filter acme-web add -D <packs>", async () => {
    const specs = PACKAGES.filter((p) => p !== "refract-dtcg").map((p) => tgz[JSON.parse(readFileSync(join(root, "packages", p, "package.json"), "utf8")).name]);
    await sh("pnpm", ["--filter", "acme-web", "add", "-D", ...specs], { cwd: dir });
    return `${specs.length} packs`;
  });
  let prefix = "acme";
  let initWarn = [];
  const bin = join(dir, "packages", "ui", "node_modules", ".bin", "refract");
  await step(fx, "refract init --theme --app", "refract init --theme packages/ui --app apps/web --json", async () => {
    const { env, text } = initChanges(await sh(bin, ["init", "--theme", "packages/ui", "--app", "apps/web", "--json"], { cwd: dir }));
    prefix = env.result.packages.find((p) => p.role === "app").prefix;
    initWarn = warningsOf(env);
    return text;
  });
  await step(fx, "follow init's stylesheet warning", "delete the template's element rules", async () => {
    const done = followStylesheetWarnings(web, initWarn);
    if (done.length === 0) throw new Error(`init gave no "untouched create-* stylesheet" warning (warnings: ${initWarn.map((w) => w.slice(0, 80)).join(" | ") || "none"})`);
    return `emptied ${done.map((f) => `apps/web/${f}`).join(", ")}`;
  });
  await step(fx, "add the component", "edit packages/ui/theme.ts, apps/web/src/App.tsx", async () => {
    addComponent(join(dir, "packages", "ui", "theme.ts"), componentText("button", TINY.brand, TINY.spacing, TINY.text, TINY.surface));
    writeFileSync(join(web, "src", "App.tsx"), `export default function App() {\n  return <main>${pageMarkup(prefix, "button", true)}</main>;\n}\n`);
    return "button component in packages/ui, page markup in the app";
  });
  await step(fx, "build", "pnpm --dir apps/web build", async () => (await sh("pnpm", ["--dir", "apps/web", "build"], { cwd: dir }), "tsc -b && vite build (prebuild: refract build)"));
  const port = await freePort();
  let srv;
  try {
    await step(fx, "serve and check the page", `pnpm exec vite preview --port ${port}`, async () => {
      srv = await serve("pnpm", ["exec", "vite", "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"], web, /Local:/);
      return checkPage(`http://127.0.0.1:${port}/`, { prefix, name: "button", vars: tinyVars(prefix), seed: seedOf(join(dir, "packages", "ui", "theme.ts")) });
    });
  } finally {
    await srv?.stop();
  }
}

// ---- the container cell (step 225b: ADR 0006 decision 3, Q1291) ----------------------------------------------------------------------------
const docker = async (a, o) => sh("docker", a, o);
/** Waits (bounded retries, no timer left running) until the container answers on the port. */
async function waitHttp(url, ms = 45000) {
  const end = Date.now() + ms;
  let last = "";
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
      last = `status ${r.status}`;
    } catch (e) {
      last = String(e.cause?.code ?? e.message);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${url} did not answer within ${ms / 1000}s (${last})`);
}
async function fixtureContainer(fx, tgz) {
  const dir = join(work, "container", "acme-next");
  const cloneDir = join(work, "container", "clone");
  mkdirSync(dirname(dir), { recursive: true });
  const dockerfileSrc = readFileSync(join(root, "scripts", "first-hour", "Dockerfile.next"), "utf8");
  const tag = `refract-first-hour-next:${Date.now().toString(36)}`;
  const buildTag = `${tag}-build`;
  const cname = `refract-first-hour-${process.pid}`;
  let started = false;
  try {
    await scaffold(fx, "pnpm", ["create", "next-app@latest", "acme-next", "--ts", "--app", "--no-tailwind", "--no-eslint", "--no-src-dir", "--no-react-compiler", "--import-alias", "@/*", "--use-pnpm", "--disable-git", "--yes"], dirname(dir));
    // The .dockerignore exists before init, so init checks it (Q1102): it must hide none of the build's inputs.
    writeFileSync(join(dir, ".dockerignore"), "node_modules\n.next\nrefract\n.git\n");
    await step(fx, "install packs (vendored)", "pnpm add -D ./vendor/<packs>.tgz", async () => {
      const vendor = join(dir, "vendor");
      mkdirSync(vendor, { recursive: true });
      const files = {};
      for (const [name, f] of Object.entries(tgz)) {
        files[name] = join(vendor, f.split("/").pop());
        cpSync(f, files[name]);
      }
      // the JSON pack's dtcg dependency points at the vendored tarball, relative to the project
      repackJson(tgz["@theme-registry/refract-json"], `file:./vendor/${files["@refractkit/dtcg"].split("/").pop()}`, files["@theme-registry/refract-json"]);
      const specs = PACKAGES.filter((p) => p !== "refract-dtcg").map((p) => `./vendor/${files[JSON.parse(readFileSync(join(root, "packages", p, "package.json"), "utf8")).name].split("/").pop()}`);
      await sh("pnpm", ["add", "-D", ...specs], { cwd: dir });
      return `${specs.length} packs (and the dtcg pack), ${Object.keys(files).length} tarballs in vendor/`;
    });
    let prefix = "acme";
    let initWarn = [];
    await step(fx, "refract init", "pnpm exec refract init --json", async () => {
      const { env, text } = initChanges(await sh("pnpm", ["exec", "refract", "init", "--json"], { cwd: dir }));
      prefix = env.result.prefix.value;
      initWarn = warningsOf(env);
      const dockerWarn = initWarn.filter((w) => /dockerignore/i.test(w));
      if (dockerWarn.length > 0) throw new Error(`init warns about the .dockerignore: ${dockerWarn.join(" | ").slice(0, 300)}`);
      return `${text}; no .dockerignore warning`;
    });
    await step(fx, "follow init's stylesheet warning", "delete the template's element rules", async () => {
      const done = followStylesheetWarnings(dir, initWarn);
      if (done.length === 0) throw new Error(`init gave no "untouched create-* stylesheet" warning`);
      return `emptied ${done.join(", ")}`;
    });
    await step(fx, "add the component", "edit theme.ts, app/page.tsx", async () => {
      addComponent(join(dir, "theme.ts"), componentText("button", TINY.brand, TINY.spacing, TINY.text, TINY.surface));
      writeFileSync(join(dir, "app", "page.tsx"), `export default function Home() {\n  return <main>${pageMarkup(prefix, "button", true)}</main>;\n}\n`);
      return "button component, page markup";
    });
    await step(fx, "repo: standalone output, Dockerfile, commit", "next.config.ts output: standalone; Dockerfile; git commit", async () => {
      const cfgFile = ["next.config.ts", "next.config.mjs", "next.config.js"].map((f) => join(dir, f)).find(existsSync);
      if (cfgFile === undefined) throw new Error("no next.config.* in the scaffold");
      edit(cfgFile, (t) => {
        if (!/const nextConfig[^=]*=\s*\{/.test(t)) throw new Error(`${cfgFile} is not the stock shape (const nextConfig = {...})`);
        return t.replace(/(const nextConfig[^=]*=\s*\{)/, '$1\n  output: "standalone",');
      });
      // The documented Dockerfile, read from scripts/first-hour/Dockerfile.next. The one derived line is the vendor/ stand-in for the registry
      // (the packs are not published); the docs' copy drops it.
      const anchor = "COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./\n";
      if (!dockerfileSrc.includes(anchor)) throw new Error("Dockerfile.next has no `COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./` line");
      if (!existsSync(join(dir, "pnpm-workspace.yaml"))) throw new Error("the scaffold has no pnpm-workspace.yaml, which the Dockerfile copies");
      writeFileSync(join(dir, "Dockerfile"), dockerfileSrc.replace(anchor, `${anchor}COPY vendor ./vendor\n`));
      const g = (a) => sh("git", a, { cwd: dir, env: { GIT_AUTHOR_NAME: "first-hour", GIT_AUTHOR_EMAIL: "first-hour@example.invalid", GIT_COMMITTER_NAME: "first-hour", GIT_COMMITTER_EMAIL: "first-hour@example.invalid" } });
      await g(["init", "-q", "-b", "main"]);
      await g(["add", "-A"]);
      await g(["-c", "commit.gpgsign=false", "commit", "-q", "-m", "fixture"]);
      const files = (await g(["ls-files"])).split("\n");
      if (files.some((f) => f.startsWith("refract/"))) throw new Error("the refract/ folder is committed");
      for (const need of ["theme.ts", "Dockerfile", ".dockerignore", "pnpm-lock.yaml"]) if (!files.includes(need)) throw new Error(`${need} is not in the repo`);
      if (!files.some((f) => f.startsWith("vendor/") && f.endsWith(".tgz"))) throw new Error("vendor/*.tgz is not in the repo");
      return `${files.length} files committed; no refract/ folder; vendored ${files.filter((f) => f.startsWith("vendor/")).length} tarballs`;
    });
    await step(fx, "clone", "git clone <repo> <fresh folder>", async () => {
      await sh("git", ["clone", "-q", dir, cloneDir]);
      if (existsSync(join(cloneDir, "refract"))) throw new Error("the clone has a refract/ folder");
      if (existsSync(join(cloneDir, "node_modules"))) throw new Error("the clone has node_modules");
      return "fresh clone: no refract/ folder, no node_modules";
    });
    let log = "";
    await step(fx, "docker build", `docker build --no-cache --progress=plain -t ${tag} .`, async () => {
      log = await docker(["build", "--no-cache", "--progress=plain", "-t", tag, "."], { cwd: cloneDir });
      // pnpm 12 prints a script's command as `$ <command>`; the install's own `prepare$ refract build --soft` is a different line
      const rb = log.search(/\$ refract build\s*$/m);
      const nb = log.search(/\$ next build\s*$/m);
      if (rb < 0) throw new Error(`the build log has no "$ refract build" line (the prebuild)`);
      if (nb < 0) throw new Error(`the build log has no "$ next build" line`);
      if (rb > nb) throw new Error("`refract build` ran after `next build`");
      return `built ${tag}; build log: \`refract build\` (line ${log.slice(0, rb).split("\n").length}) runs before \`next build\` (line ${log.slice(0, nb).split("\n").length})`;
    });
    const port = await freePort();
    await step(fx, "docker run", `docker run -d -p ${port}:3000 ${tag}`, async () => {
      await docker(["run", "-d", "--name", cname, "-p", `127.0.0.1:${port}:3000`, tag]);
      started = true;
      await waitHttp(`http://127.0.0.1:${port}/`);
      return `container ${cname} answers on ${port}`;
    });
    await step(fx, "check the page", "headless Chromium on the container's port", () =>
      checkPage(`http://127.0.0.1:${port}/`, { prefix, name: "button", vars: tinyVars(prefix), seed: seedOf(join(cloneDir, "theme.ts")) }),
    );
    await step(
      fx,
      "refract build --check in the build stage",
      "docker run --rm <build stage> pnpm exec refract build --check",
      async () => {
        await docker(["build", "-q", "--target", "build", "-t", buildTag, "."], { cwd: cloneDir });
        const r = await run("docker", ["run", "--rm", buildTag, "pnpm", "exec", "refract", "build", "--check"]);
        if (r.code !== 0) throw new Error(`refract build --check exited ${r.code}: ${tail(r.out)}`);
        return `exit 0 (${tail(r.out).slice(0, 120)})`;
      },
      { sum: false },
    );
    await step(
      fx,
      "refract check in the build stage",
      "docker run --rm <build stage> pnpm exec refract check",
      async () => {
        const r = await run("docker", ["run", "--rm", buildTag, "pnpm", "exec", "refract", "check"]);
        // The output folder `refract/` is gitignored and in the .dockerignore on purpose: the note "the image must run refract build" is the documented
        // behaviour (ADR 0006, "A missing or hidden folder is named"). A warning or error, or a finding about any other path (a build input), is not.
        const lines = r.out.split("\n").filter((l) => /dockerignore/i.test(l));
        const bad = lines.filter((l) => !/^\.dockerignore: note\[project\.dockerignore\] refract: the pattern "refract" hides refract\/ from an image/.test(l));
        if (bad.length > 0) throw new Error(`refract check reports the .dockerignore beyond the output-folder note: ${bad.join(" | ").slice(0, 400)}`);
        return `exit ${r.code}; only the expected note (pattern "refract" hides the output folder; the image runs refract build); no build input hidden`;
      },
      { sum: false },
    );
  } finally {
    if (started) console.error(`  cleanup: docker rm -f ${cname}: exit ${(await run("docker", ["rm", "-f", cname])).code}`);
    if (!keep)
      for (const t of [tag, buildTag]) {
        const r = await run("docker", ["rmi", "-f", t]);
        console.error(`  cleanup: docker rmi ${t}: exit ${r.code}${r.code === 0 ? "" : ` ${tail(r.out)}`}`);
      }
    else releaseItems.push(`images kept: ${tag}, ${buildTag}`);
  }
}

// ---- main ---------------------------------------------------------------------------------------------------------------------------------
const FIXTURES = { container: fixtureContainer, next: fixtureNext, vite: fixtureVite, html: fixtureHtml, monorepo: fixtureMonorepo };
const meta = {
  date: new Date().toISOString(),
  node: process.version,
  pnpm: spawnSync("pnpm", ["-v"], { encoding: "utf8", cwd: work }).stdout.trim(),
  store: cold ? "cold (empty store)" : "warm (user store)",
  machine: `${process.platform} ${process.arch}, ${spawnSync("uname", ["-sr"], { encoding: "utf8" }).stdout.trim()}`,
  from,
  work,
};
console.error(`first-hour: ${wanted.join(", ")} in ${work}`);
let tgz;
try {
  tgz = await makePacks();
} catch (e) {
  console.error(`first-hour: packing failed: ${e.message}`);
  process.exit(1);
}
for (const name of wanted) {
  const fx = { fixture: name, steps: [], ok: true };
  console.error(`${name}:`);
  try {
    await FIXTURES[name](fx, tgz);
  } catch (e) {
    fx.ok = false;
    if (!e.handled) fx.steps.push({ step: "run", command: "", seconds: 0, ok: false, sum: false, result: e.message });
    if (!e.handled) console.error(`  FAIL ${e.message}`);
  }
  fx.sum = sumOf(fx);
  fx.withinBudget = fx.ok && fx.sum <= BUDGET;
  results.push(fx);
}
killAll();

const out = { ...meta, budgetSeconds: BUDGET, releaseItems, fixtures: results };
mkdirSync(join(root, "scripts", "out"), { recursive: true });
writeFileSync(join(root, "scripts", "out", "first-hour.json"), `${JSON.stringify(out, null, 2)}\n`);
const md = [`First-hour run ${meta.date} (${meta.machine}, Node ${meta.node}, pnpm ${meta.pnpm}, ${meta.store}, from ${from})`, ""];
for (const fx of results) {
  md.push(`### ${fx.fixture}`, "", "| Step | Command | Seconds | Result |", "| --- | --- | ---: | --- |");
  for (const s of fx.steps) md.push(`| ${s.step}${s.sum ? "" : " (not in sum)"} | \`${s.command.replace(/\|/g, "\\|")}\` | ${s.seconds} | ${s.ok ? "pass" : "FAIL"}: ${s.result.replace(/\|/g, "\\|").replace(/\n/g, " ").slice(0, 200)} |`);
  md.push(`| **Sum, install packs through page checked** | | **${fx.sum}** | ${fx.ok ? (fx.sum <= BUDGET ? `within ${BUDGET} s` : `OVER ${BUDGET} s`) : "FAIL (fixture did not finish)"} |`, "");
}
md.push("### Release items", "", ...releaseItems.map((r) => `- ${r}`), "");
console.log(md.join("\n"));
if (!keep) rmSync(work, { recursive: true, force: true });
else console.error(`first-hour: kept ${work}`);
process.exit(results.every((f) => f.ok) ? 0 : 1);
