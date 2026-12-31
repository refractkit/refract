// The e2e of the peers: the theme's output outside the app, in a folder whose own `node_modules` has a second real copy of styled-components and of React, printed by the real `@refractkit/styled-components`.
// The plugin's `resolve.dedupe` must give the page one of each, in dev (the module URLs the browser asks for) and in `vite build` (the modules of the bundle). The same page without the plugin has two, so the proof
// can fail. The browser is playwright-core's Chromium; where it is not downloaded, the tests that need it are skipped and the bundle is still counted.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer as netServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import type { Browser } from "playwright-core";
import { build, createServer, preview } from "vite";
import type { Plugin } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PKG = fileURLToPath(new URL("..", import.meta.url));
const PKGS = fileURLToPath(new URL("../..", import.meta.url));
const BROWSER = existsSync(chromium.executablePath());
const made: string[] = [];
const env: Record<string, string | undefined> = {};
let browser: Browser | undefined;
beforeAll(async () => {
  // the plugin behaves as under Vitest while VITEST is set; these are the dev server and the build
  // (and Vitest's NODE_ENV=test would bundle React's development build)
  for (const k of ["VITEST", "NODE_ENV"]) {
    env[k] = process.env[k];
    delete process.env[k];
  }
  if (BROWSER) browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

/** A real copy (no link) of an installed package and of what it depends on, into `modules`. */
const copy = (from: string, name: string, modules: string): void => {
  const to = join(modules, name);
  // a dependency pnpm did not install (an optional one) is not there to copy
  if (existsSync(to) || !existsSync(from)) return;
  const real = realpathSync(from);
  cpSync(real, to, { recursive: true });
  // pnpm keeps a package's dependencies beside it
  const beside = name.startsWith("@") ? dirname(dirname(real)) : dirname(real);
  const { dependencies = {} } = JSON.parse(readFileSync(join(real, "package.json"), "utf8")) as { dependencies?: Record<string, string> };
  for (const dep of Object.keys(dependencies)) copy(join(beside, dep), dep, modules);
};

const THEME = { format: 2, colors: { text: "#1f2937" }, components: { button: { element: "button", css: { color: { ref: "colors.text" }, textTransform: "uppercase" } } } };

/** A workspace: `app/` and, beside it, `theme/` with the output (`theme/refract`) and its own copies of styled-components and React. */
const workspace = (): string => {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), "refract-vite-peers-")));
  made.push(ws);
  const app = join(ws, "app");
  for (const dir of [app, join(ws, "theme")]) {
    const modules = join(dir, "node_modules");
    mkdirSync(modules, { recursive: true });
    for (const name of ["react", "styled-components"]) copy(join(PKG, "node_modules", name), name, modules);
  }
  copy(join(PKG, "node_modules", "react-dom"), "react-dom", join(app, "node_modules"));
  mkdirSync(join(app, "node_modules", "@refractkit"));
  for (const [name, folder] of [["core", "refract"], ["styled-components", "refract-styled-components"], ["vite", "vite"]] as const) symlinkSync(join(PKGS, folder), join(app, "node_modules", "@refractkit", name), "dir");
  writeFileSync(join(ws, "package.json"), JSON.stringify({ name: "ws", private: true, workspaces: ["app", "theme"] }));
  writeFileSync(join(ws, "theme", "package.json"), JSON.stringify({ name: "scratch-theme", private: true, type: "module" }));
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "scratch-app", private: true, type: "module" }));
  writeFileSync(join(app, "theme.json"), JSON.stringify(THEME));
  writeFileSync(join(app, "refract.config.json"), JSON.stringify({ themes: ["./theme.json"], adapters: [{ use: "styled-components" }], out: "../theme/refract" }));
  writeFileSync(join(app, "index.html"), `<!doctype html><html><head><link rel="icon" href="data:,"></head><body><div id="root"></div><script type="module" src="/main.js"></script></body></html>\n`);
  writeFileSync(
    join(app, "main.js"),
    `import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import styled from "styled-components";
import { Button } from "../theme/refract/styled/index.js";

const Wide = styled(Button)\`letter-spacing: 3px;\`;
createRoot(document.getElementById("root")).render(h("div", null, h(Button, { id: "plain" }, "plain"), h(Wide, { id: "wide" }, "wide")));
`,
  );
  writeFileSync(join(app, "vite.config.mjs"), `import { refract } from "@refractkit/vite";\nexport default { plugins: [refract()], logLevel: "silent" };\n`);
  // the same app without the plugin: the output is the one the plugin's build left
  writeFileSync(join(app, "vite.bare.mjs"), `export default { logLevel: "silent" };\n`);
  return ws;
};

/** The folders of styled-components and React that module ids or URLs come from, relative to the workspace. */
const copiesOf = (ws: string, ids: readonly string[], name: string): string[] => {
  const at = new RegExp(`^(.*/node_modules/${name})/`);
  return [...new Set(ids.flatMap((id) => at.exec(id.replace(/^\0/, "").split("?")[0]!)?.[1] ?? []).map((dir) => relative(ws, dir)))].sort();
};

/** `vite build`, and the ids of the modules in its bundle. */
const bundle = async (ws: string, config: string): Promise<string[]> => {
  const ids: string[] = [];
  const record: Plugin = { name: "test-record", generateBundle: (_o, out) => void Object.values(out).forEach((c) => c.type === "chunk" && ids.push(...Object.keys(c.modules))) };
  await build({ root: join(ws, "app"), configFile: join(ws, "app", config), logLevel: "silent", plugins: [record] });
  return ids;
};

/** A port nothing listens on now, picked by the OS (Vite reads `port: 0` as its default port). */
const freePort = (): Promise<number> =>
  new Promise((done, fail) => {
    const s = netServer();
    s.once("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });

/** Loads the page: what it asked for, what the console said, and the buttons as computed. */
const visit = async (url: string, awaits: readonly RegExp[] = []) => {
  const page = await browser!.newPage();
  const said: string[] = [];
  const asked: string[] = [];
  page.on("console", (m) => void said.push(`${m.type()} ${m.text()}`));
  page.on("pageerror", (e) => void said.push(`pageerror ${e.message}`));
  page.on("request", (r) => void asked.push(new URL(r.url()).pathname));

  try {
    // the requests a test counts are waited for by name: `networkidle` alone can come before a slow server's
    await Promise.all([...awaits.map((a) => page.waitForRequest((r) => a.test(new URL(r.url()).pathname))), page.goto(url, { waitUntil: "networkidle" })]);
    const styles = await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => [getComputedStyle(b).textTransform, getComputedStyle(b).letterSpacing]));
    return { said: said.join("\n"), asked, styles };
  } finally {
    await page.close();
  }
};

/** The dev server for one visit, and the files of the modules the browser asked it for. */
const dev = async (ws: string, config: string, awaits: readonly RegExp[] = []) => {
  const app = join(ws, "app");
  // no watcher: macOS can report the config written just before as changed, and the restart drops the page's requests midway
  const server = await createServer({ root: app, configFile: join(app, config), logLevel: "silent", server: { port: await freePort(), host: "127.0.0.1", watch: null } });
  try {
    await server.listen();
    const seen = await visit(server.resolvedUrls!.local[0]!, awaits);
    // `/@fs/…` is a file served where it lies and `/node_modules/…` one under the app; a pre-bundled dependency's source is what the optimizer recorded
    const optimized = Object.values(server.environments.client.depsOptimizer?.metadata.optimized ?? {}).map((d) => d.src!);
    const served = seen.asked.flatMap((u) => (u.startsWith("/@fs/") ? [u.slice("/@fs".length)] : u.startsWith("/node_modules/") && !u.startsWith("/node_modules/.vite") ? [join(app, u)] : []));
    return { ...seen, files: [...served, ...optimized] };
  } finally {
    await server.close();
  }
};

/** A config that leaves styled-components out of the pre-bundle, as an app does for a package it is working on. React is named and nothing is discovered late, and each config keeps a cache of its own: without
 * these a cold dev server without `dedupe` sometimes never answers for the pre-bundled files. */
const unbundled = (ws: string, config: string): string => {
  const file = `unbundled.${config}`;
  const text = readFileSync(join(ws, "app", config), "utf8");
  writeFileSync(join(ws, "app", file), text.replace("export default {", `export default { cacheDir: "node_modules/.vite-${file}", optimizeDeps: { exclude: ["styled-components"], include: ["react", "react-dom/client"], noDiscovery: true },`));
  return file;
};

/** The theme's rules on both buttons, the app's on the wrapped one. */
const BOTH = [["uppercase", "normal"], ["uppercase", "3px"]];
const ONE = (name: string): string[] => [join("app", "node_modules", name)];
const TWO = (name: string): string[] => [join("app", "node_modules", name), join("theme", "node_modules", name)];

describe("@refractkit/vite e2e: one styled-components and one React for output outside the app", () => {
  it("vite build bundles one of each, and two of each without the plugin", async () => {
    const ws = workspace();
    const with_ = await bundle(ws, "vite.config.mjs");
    expect((JSON.parse(readFileSync(join(ws, "theme", "refract", "manifest.json"), "utf8")) as { peers: object }).peers).toEqual({ react: ">=18.0.0", "styled-components": "^6.4.0" });
    expect(with_.some((id) => id.includes("/theme/refract/styled/components.js"))).toBe(true);
    for (const name of ["react", "styled-components"]) expect(copiesOf(ws, with_, name)).toEqual(ONE(name));

    const without = await bundle(ws, "vite.bare.mjs");
    for (const name of ["react", "styled-components"]) expect(copiesOf(ws, without, name)).toEqual(TWO(name));
  });

  it.skipIf(!BROWSER)("the built page renders Button and styled(Button), with nothing in the console", async () => {
    const ws = workspace();
    await bundle(ws, "vite.config.mjs");
    const server = await preview({ root: join(ws, "app"), configFile: join(ws, "app", "vite.bare.mjs"), logLevel: "silent", preview: { port: await freePort(), host: "127.0.0.1" } });
    try {
      const seen = await visit(server.resolvedUrls!.local[0]!);
      expect(seen.said).toBe("");
      expect(seen.styles).toEqual(BOTH);
    } finally {
      await server.close();
    }
  });

  it.skipIf(!BROWSER)("the dev server serves one of each, and the page renders with no invalid hook call", async () => {
    const ws = workspace();
    const seen = await dev(ws, "vite.config.mjs");
    for (const name of ["react", "styled-components"]) expect(copiesOf(ws, seen.files, name)).toEqual(ONE(name));
    expect(seen.asked.some((u) => u.endsWith("/theme/refract/styled/components.js"))).toBe(true);
    expect(seen.said).not.toMatch(/hook call|several instances|pageerror|^error /im);
    expect(seen.styles).toEqual(BOTH);
  });

  // Vite's pre-bundle is keyed by the package's name, so the run above has one copy without the plugin too. A package left out of it is served from where each importer finds it: there `dedupe` is what gives one.
  // (React is CommonJS, so it is always pre-bundled: the dev proof that can fail is styled-components'.)
  it.skipIf(!BROWSER)("with styled-components left out of the pre-bundle: one copy served, and two without the plugin", async () => {
    const ws = workspace();
    const seen = await dev(ws, unbundled(ws, "vite.config.mjs"));
    expect(copiesOf(ws, seen.files, "styled-components")).toEqual(ONE("styled-components"));
    expect(seen.said).not.toMatch(/hook call|several instances|pageerror|^error /im);
    expect(seen.styles).toEqual(BOTH);

    const bare = await dev(ws, unbundled(ws, "vite.bare.mjs"), [/^\/node_modules\/styled-components\//, /\/theme\/node_modules\/styled-components\//]);
    expect(copiesOf(ws, bare.files, "styled-components")).toEqual(TWO("styled-components"));
  });

  it("the server renders both buttons and collects the theme's CSS, and can't without the plugin", async () => {
    const ws = workspace();
    const app = join(ws, "app");
    writeFileSync(
      join(app, "server.js"),
      `import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { ServerStyleSheet } from "styled-components";
import { Button } from "../theme/refract/styled/index.js";
export const page = () => {
  const sheet = new ServerStyleSheet();
  const html = renderToString(sheet.collectStyles(h(Button, null, "plain")));
  return { html, css: sheet.getStyleTags() };
};
`,
    );
    const page = async (config: string): Promise<{ html: string; css: string }> => {
      const server = await createServer({ root: app, configFile: join(app, config), logLevel: "silent", server: { middlewareMode: true, ws: false } });
      try {
        return ((await server.ssrLoadModule("/server.js")) as { page: () => { html: string; css: string } }).page();
      } finally {
        await server.close();
      }
    };
    const got = await page("vite.config.mjs");
    expect(got.html).toMatch(/^<button class="[^"]+">plain<\/button>$/);
    expect(got.css).toMatch(/text-transform:\s*uppercase/);
    await expect(page("vite.bare.mjs")).rejects.toThrow(/useContext/);
  });
});
