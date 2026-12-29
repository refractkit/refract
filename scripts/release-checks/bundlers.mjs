// Smoke test of the bundler plugins, on the packed packages.
//
//   node scripts/release-checks/bundlers.mjs [--apps vite,next] [--break vite|next] [--keep]
//
// Packs core, the CSS adapter and the two plugins (`pnpm pack`), makes a fresh Vite app and a fresh Next app in a temp folder outside the
// workspace, installs the packs with npm (so `refract init` finds them and installs nothing from the registry), runs `init`, then checks:
// init wires the config, the build's CSS holds a rule of the theme, `dev` serves it, a theme edit changes the served CSS, and an invalid
// theme fails the bundler's own build. `--break <app>` takes the plugin out of that app's config after `init`: the run must then fail.
// The two apps run side by side. Needs the network (create-vite, create-next-app and their dependencies) and `pnpm -r build` first.
// Not part of `pnpm test`.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { makePacks } from "../first-hour/packs.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : (args[i + 1] ?? "");
};
const keep = args.includes("--keep");
const broken = flag("--break");
const apps = (flag("--apps") ?? "vite,next").split(",");
const usage = apps.some((a) => a !== "vite" && a !== "next") || (broken !== undefined && !apps.includes(broken));
if (usage) {
  console.error("usage: bundlers.mjs [--apps vite,next] [--break vite|next] [--keep]");
  process.exit(2);
}

const work = mkdtempSync(join(tmpdir(), "refract-bundlers-"));
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", FORCE_COLOR: "0", NO_COLOR: "1" };
const children = new Set();
const signalGroup = (child, signal) => {
  try {
    process.kill(-child.pid, signal);
  } catch {
    /* gone */
  }
};
// whatever ends the script, its servers end with it
process.on("exit", () => {
  for (const c of children) signalGroup(c, "SIGKILL");
});
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(sig, () => {
    console.log(`temp folder kept: ${work}`);
    process.exit(130);
  });
}

/** Starts a command in its own process group. `done` resolves with the exit code once the output is closed. */
function start(cmd, cmdArgs, cwd) {
  const child = spawn(cmd, cmdArgs, { cwd, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  children.add(child);
  const p = { child, out: "", exited: false };
  child.stdout.on("data", (d) => (p.out += d));
  child.stderr.on("data", (d) => (p.out += d));
  p.done = new Promise((res) => {
    child.on("error", (e) => ((p.out += e.message), (p.exited = true), res(127)));
    child.on("close", (code) => ((p.exited = true), children.delete(child), res(code ?? 1)));
  });
  p.stop = async () => {
    signalGroup(child, "SIGTERM");
    const hard = setTimeout(() => signalGroup(child, "SIGKILL"), 5000);
    await p.done;
    clearTimeout(hard);
    // a grandchild that closed its output can outlive the leader
    signalGroup(child, "SIGKILL");
  };
  return p;
}
/** Runs a command to its end, with a deadline; returns { code, out }. */
async function run(cmd, cmdArgs, cwd, ms = 300000) {
  const p = start(cmd, cmdArgs, cwd);
  let late = false;
  const timer = setTimeout(() => ((late = true), p.stop()), ms);
  const code = await p.done;
  clearTimeout(timer);
  signalGroup(p.child, "SIGKILL"); // a worker that outlived its command
  return { code: late ? 124 : code, out: p.out };
}
const tail = (s, n = 15) => s.trim().split("\n").slice(-n).join("\n");
async function sh(cmd, cmdArgs, cwd) {
  const r = await run(cmd, cmdArgs, cwd);
  if (r.code !== 0) throw new Error(`${[cmd, ...cmdArgs].join(" ")} exited ${r.code}:\n${tail(r.out)}`);
  return r.out;
}
const freePort = () =>
  new Promise((res, rej) => {
    const s = createServer();
    s.on("error", rej);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      // 4173 is Vite's preview port: something else may want it
      s.close(() => res(port === 4173 ? freePort() : port));
    });
  });
const get = async (url, accept = "*/*") => {
  const r = await fetch(url, { headers: { accept }, signal: AbortSignal.timeout(30000) });
  return { status: r.status, text: await r.text() };
};
/** Asks the dev server for the theme's CSS until `ok(css)`, for at most `ms`. */
async function waitForCss(server, read, ok, what, ms = 45000) {
  const end = Date.now() + ms;
  let last = "no answer yet";
  while (Date.now() < end && !server.exited) {
    try {
      const css = await read();
      if (ok(css)) return css;
      last = `the served CSS is: ${css.slice(0, 200)}`;
    } catch (e) {
      last = e.message;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${what}: ${last}\n--- dev server ---\n${tail(server.out, 8)}`);
}

const theme = (offset, extra = "") => `import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb" },
  components: { button: { css: { outlineOffset: "${offset}" } } },${extra}
} satisfies RawThemeInput;
`;
const themeRule = (prefix, offset) => new RegExp(`\\.${prefix}-button[^{}]*\\{[^{}]*outline-offset:\\s*${offset}`);
const page = (name, prefix) => `export default function ${name}() {\n  return <button className="${prefix}-button">Save</button>;\n}\n`;
/** Every `.css` file under a folder, joined. */
const cssUnder = (dir) =>
  !existsSync(dir)
    ? ""
    : readdirSync(dir, { recursive: true })
        .filter((f) => f.endsWith(".css"))
        .map((f) => readFileSync(join(dir, f), "utf8"))
        .join("\n");

const APPS = {
  vite: {
    packs: ["@refractkit/core", "@refractkit/css", "@refractkit/vite"],
    scaffold: ["npm", ["create", "--yes", "vite@latest", "acme-vite", "--", "--template", "react-ts", "--no-interactive"]],
    config: "vite.config.ts",
    wired: [/from ["']@refractkit\/vite["']/, /plugins:\s*\[[^\]]*refract\(\)/],
    unwire: (t) => t.replace(/^import .*@refractkit\/vite.*\n/m, "").replace(/,?\s*refract\(\)/, ""),
    pageFile: "src/App.tsx",
    pageName: "App",
    output: "dist",
    bundlerBuild: ["vite", "build"],
    dev: (port) => ["vite", "--port", String(port), "--strictPort", "--host", "127.0.0.1"],
    async servedCss(base) {
      const html = await get(`${base}/`);
      if (html.status !== 200) throw new Error(`/ answered ${html.status}`);
      const entry = await get(`${base}/src/main.tsx`);
      if (entry.status !== 200) throw new Error(`/src/main.tsx answered ${entry.status}: ${entry.text.slice(0, 300)}`);
      const url = /["'](\/[^"']*theme\.css[^"']*)["']/.exec(entry.text)?.[1];
      if (url === undefined) throw new Error("the page's entry imports no theme.css");
      const css = await get(`${base}${url}${url.includes("?") ? "&" : "?"}direct`, "text/css");
      if (css.status !== 200) throw new Error(`${url} answered ${css.status}`);
      return css.text;
    },
  },
  next: {
    packs: ["@refractkit/core", "@refractkit/css", "@refractkit/next"],
    scaffold: ["npx", ["--yes", "create-next-app@latest", "acme-next", "--ts", "--app", "--no-tailwind", "--no-eslint", "--no-src-dir", "--no-react-compiler", "--import-alias", "@/*", "--use-npm", "--disable-git", "--skip-install", "--yes"]],
    config: "next.config.ts",
    wired: [/from ["']@refractkit\/next["']/, /export default withRefract\(/],
    unwire: (t) => t.replace(/^import .*@refractkit\/next.*\n/m, "").replace(/export default withRefract\((\w+)\)/, "export default $1"),
    pageFile: "app/page.tsx",
    pageName: "Home",
    output: ".next/static",
    bundlerBuild: ["next", "build"],
    dev: (port) => ["next", "dev", "-p", String(port), "-H", "127.0.0.1"],
    async servedCss(base) {
      const html = await get(`${base}/`);
      if (html.status !== 200) throw new Error(`/ answered ${html.status}`);
      const links = [...html.text.matchAll(/<link[^>]+href="([^"]+\.css[^"]*)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
      const sheets = await Promise.all(links.map((l) => get(`${base}${l}`, "text/css")));
      return sheets.map((s) => s.text).join("\n");
    },
  },
};

/** One app, from scaffold to the invalid build. Lines are collected and printed together, so two apps do not interleave. */
async function smoke(name, tgz) {
  const app = APPS[name];
  const lines = [];
  const times = { setup: 0, checks: 0 };
  let phase = "setup";
  const step = async (title, fn) => {
    const t0 = performance.now();
    try {
      const note = await fn();
      const s = (performance.now() - t0) / 1000;
      times[phase] += s;
      lines.push(`  ok    ${title} (${s.toFixed(1)}s)${note ? `: ${note}` : ""}`);
    } catch (e) {
      lines.push(`  FAIL  ${title}: ${e.message}`);
      throw e;
    }
  };
  const parent = join(work, name);
  const dir = join(parent, `acme-${name}`);
  const at = (f) => join(dir, f);
  const read = (f) => readFileSync(at(f), "utf8");
  let ok = true;
  let prefix;
  try {
    await step("make the app", async () => {
      mkdirSync(parent, { recursive: true });
      await sh(app.scaffold[0], app.scaffold[1], parent);
      const pkg = JSON.parse(read("package.json"));
      return `${name} ${{ ...pkg.dependencies, ...pkg.devDependencies }[name]}`;
    });
    await step("npm install, with the packs", async () => void (await sh("npm", ["install", "--no-audit", "--no-fund", "-D", ...app.packs.map((p) => tgz[p])], dir)));
    phase = "checks";
    await step("refract init wires the config", async () => {
      const out = await sh("npx", ["--no-install", "refract", "init", "--json"], dir);
      const envelope = JSON.parse(out.split("\n").find((l) => l.startsWith('{"refract"')) ?? "null");
      if (envelope?.ok !== true) throw new Error(`init failed: ${tail(out)}`);
      const installs = envelope.result.changes.filter((c) => c.kind === "install");
      if (installs.length > 0) throw new Error(`init wanted to install: ${installs.map((c) => c.command).join("; ")}`);
      prefix = envelope.result.prefix.value;
      const config = read(app.config);
      for (const re of app.wired) if (!re.test(config)) throw new Error(`${app.config} has no ${re}:\n${config}`);
      if (/refract dev/.test(JSON.parse(read("package.json")).scripts.dev)) throw new Error("the dev script is wrapped");
      return app.config;
    });
    if (broken === name) {
      writeFileSync(at(app.config), app.unwire(read(app.config)));
      lines.push(`  --    --break ${name}: the plugin is taken out of ${app.config}`);
    }
    writeFileSync(at("theme.ts"), theme("7px"));
    writeFileSync(at(app.pageFile), page(app.pageName, prefix));
    await step("npm run build: the CSS holds the theme's rule", async () => {
      await sh("npm", ["run", "build"], dir);
      if (!themeRule(prefix, "7px").test(cssUnder(at(app.output)))) throw new Error(`the theme's CSS is missing from ${app.output}`);
    });
    // no output on disk: from here on only the plugin can write it
    const clear = () => [name === "vite" ? "dist" : ".next", "refract"].forEach((d) => rmSync(at(d), { recursive: true, force: true }));
    clear();
    await step(`${app.bundlerBuild.join(" ")} on its own: the plugin builds the theme`, async () => {
      await sh("npx", ["--no-install", ...app.bundlerBuild], dir);
      if (!themeRule(prefix, "7px").test(cssUnder(at(app.output)))) throw new Error(`the theme's CSS is missing from ${app.output}`);
    });
    clear();
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const server = start("npx", ["--no-install", ...app.dev(port)], dir);
    try {
      await step("dev serves the page with the theme's CSS", async () => {
        await waitForCss(server, () => app.servedCss(base), (css) => themeRule(prefix, "7px").test(css), "the theme's CSS is not served");
        return `port ${port}`;
      });
      await step("a theme edit changes the served CSS", async () => {
        writeFileSync(at("theme.ts"), theme("11px"));
        await waitForCss(server, () => app.servedCss(base), (css) => themeRule(prefix, "11px").test(css), "the edit did not reach the served CSS");
      });
      await step("an invalid theme in dev: the terminal says it, the last styles stay, a valid save recovers", async () => {
        writeFileSync(at("theme.ts"), theme("13px", "\n  colorz: {},"));
        const end = Date.now() + 30000;
        while (!server.out.includes("error[shape.unknown-key] colorz")) {
          if (Date.now() > end || server.exited) throw new Error(`the message did not reach the terminal:\n${tail(server.out, 8)}`);
          await new Promise((r) => setTimeout(r, 200));
        }
        if (!themeRule(prefix, "11px").test(await app.servedCss(base))) throw new Error("the last good styles are gone");
        writeFileSync(at("theme.ts"), theme("15px"));
        await waitForCss(server, () => app.servedCss(base), (css) => themeRule(prefix, "15px").test(css), "the valid save did not reach the served CSS");
      });
    } finally {
      await server.stop();
    }
    await step(`an invalid theme fails ${app.bundlerBuild.join(" ")}`, async () => {
      writeFileSync(at("theme.ts"), theme("11px", '\n  colorz: {},'));
      const r = await run("npx", ["--no-install", ...app.bundlerBuild], dir);
      if (r.code === 0) throw new Error("the build passed");
      const line = r.out.split("\n").find((l) => l.includes("shape.unknown-key") && l.includes("colorz"));
      if (line === undefined) throw new Error(`the build failed without the theme's message:\n${tail(r.out)}`);
      return `exit ${r.code}, ${line.trim()}`;
    });
  } catch (e) {
    ok = false;
    if (!lines.some((l) => l.includes("FAIL"))) lines.push(`  FAIL  ${e.message}`);
  }
  console.log(`${name}: ${ok ? "passed" : "FAILED"} (app and installs ${times.setup.toFixed(0)}s, checks ${times.checks.toFixed(0)}s)\n${lines.join("\n")}`);
  return ok;
}

const t0 = performance.now();
let passed = false;
try {
  const folders = { "@refractkit/core": "refract", "@refractkit/css": "refract-css", "@refractkit/vite": "vite", "@refractkit/next": "next" };
  const needed = [...new Set(apps.flatMap((a) => APPS[a].packs))];
  const tgz = makePacks({ root, work, packages: needed.map((n) => folders[n]) });
  passed = (await Promise.all(apps.map((a) => smoke(a, tgz)))).every(Boolean);
} finally {
  for (const c of children) signalGroup(c, "SIGKILL");
  if (passed && !keep) rmSync(work, { recursive: true, force: true });
  else console.log(`temp folder kept: ${work}`);
}
console.log(`bundler smoke: ${passed ? "passed" : "FAILED"} in ${((performance.now() - t0) / 1000).toFixed(0)}s`);
process.exitCode = passed ? 0 : 1;
