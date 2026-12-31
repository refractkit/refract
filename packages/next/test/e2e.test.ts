// The e2e: a scratch Next 16 app in a folder under `.e2e/` (inside this package, so `next`, `react` and the built core resolve from this package's node_modules, with no symlink Turbopack would refuse), the built
// plugin imported by its file. Next runs as a child process on a free port the test picks (never a fixed one); it is its own process group, killed and awaited in `finally`, so none is left behind.
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";

const PKG = fileURLToPath(new URL("..", import.meta.url));
const NEXT_BIN = join(PKG, "node_modules", "next", "dist", "bin", "next");
const ROOT = join(PKG, ".e2e");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
  // the link back to this package goes first (the link only), then the folder
  if (existsSync(join(ROOT, "node_modules", "@refractkit", "next"))) unlinkSync(join(ROOT, "node_modules", "@refractkit", "next"));
  rmSync(ROOT, { recursive: true, force: true });
});

// the theme differs by its spacing (colours print as oklch, so a hex is not in the CSS)
const THEME = (spacing: number): string => JSON.stringify({ format: 2, colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" }, typography: { fontFamily: "system-ui", fontSize: 16 }, layout: { spacing } });
const HAS = (spacing: number): string => `--scratch-spacing: ${spacing}px`;
const INVALID = `{ "format": 2, "colors": { "brand": `;

const app = (theme: string, at?: string): string => {
  mkdirSync(join(ROOT, "node_modules", "@refractkit"), { recursive: true });
  // the app imports the plugin by its name, as an installed package would (a `file:` import would be a webpack-cache warning)
  if (!existsSync(join(ROOT, "node_modules", "@refractkit", "next"))) symlinkSync(PKG, join(ROOT, "node_modules", "@refractkit", "next"), "dir");
  const dir = at ?? realpathSync(mkdtempSync(join(ROOT, "app-")));
  if (at === undefined) made.push(dir);
  mkdirSync(join(dir, "app"), { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "scratch-app", private: true, type: "module" }));
  writeFileSync(join(dir, "theme.json"), theme);
  writeFileSync(join(dir, "app", "layout.js"), `import "../refract/theme.css";\nexport default function Layout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`);
  writeFileSync(join(dir, "app", "page.js"), `export default function Page() {\n  return <p>scratch</p>;\n}\n`);
  writeFileSync(join(dir, "next.config.mjs"), `import { withRefract } from "@refractkit/next";\nexport default withRefract({ reactStrictMode: true });\n`);
  return dir;
};
const css = (dir: string): string => readFileSync(join(dir, "refract", "theme.css"), "utf8");
const count = (text: string, what: string): number => text.split(what).length - 1;
const WATCHING = "[refract] watching the theme";
const INVALID_LINE = "[refract] the theme is invalid; the last output is kept";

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

const STYLED_THEME = JSON.stringify({ format: 2, colors: { text: "#1f2937" }, components: { button: { element: "button", css: { color: { ref: "colors.text" }, textTransform: "uppercase" } } } });

/**
 * The app and, beside it, `theme/`: the real `@refractkit/styled-components` output (`theme/refract`) and a second real copy of styled-components and of React in the theme's own `node_modules`. The app renders
 * `Button` from a server component and an app `styled(Button)` from a client one, with Next's usual style registry. The app's own copies are this package's.
 */
const styledApp = (): string => {
  mkdirSync(ROOT, { recursive: true });
  const ws = realpathSync(mkdtempSync(join(ROOT, "ws-")));
  made.push(ws);
  const dir = app(STYLED_THEME, join(ws, "app"));
  const theme = join(ws, "theme");
  mkdirSync(join(theme, "node_modules"), { recursive: true });
  writeFileSync(join(theme, "package.json"), JSON.stringify({ name: "scratch-theme", private: true, type: "module" }));
  for (const name of ["react", "styled-components"]) copy(join(PKG, "node_modules", name), name, join(theme, "node_modules"));
  // the theme's styled-components says whose it is, however it is bundled: compiled from its own source map, its modules are only `../src/…`
  const dist = join(theme, "node_modules", "styled-components", "dist");
  for (const f of readdirSync(dist)) if (f.endsWith(".js")) appendFileSync(join(dist, f), `\nglobalThis.${MARK} = 1;\n`);
  writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ themes: ["./theme.json"], adapters: [{ use: "styled-components" }], out: "../theme/refract" }));
  writeFileSync(
    join(dir, "app", "registry.js"),
    `"use client";
import { useState } from "react";
import { useServerInsertedHTML } from "next/navigation";
import { ServerStyleSheet, StyleSheetManager } from "styled-components";
export default function Registry({ children }) {
  const [sheet] = useState(() => new ServerStyleSheet());
  useServerInsertedHTML(() => {
    const styles = sheet.getStyleElement();
    sheet.instance.clearTag();
    return <>{styles}</>;
  });
  if (typeof window !== "undefined") return <>{children}</>;
  return <StyleSheetManager sheet={sheet.instance}>{children}</StyleSheetManager>;
}
`,
  );
  writeFileSync(join(dir, "app", "layout.js"), `import Registry from "./registry.js";\nexport default function Layout({ children }) {\n  return (\n    <html lang="en">\n      <head>\n        <link rel="icon" href="data:," />\n      </head>\n      <body>\n        <Registry>{children}</Registry>\n      </body>\n    </html>\n  );\n}\n`);
  writeFileSync(join(dir, "app", "styled.js"), `"use client";\nimport styled from "styled-components";\nimport { Button } from "../../theme/refract/styled/index.js";\nconst Wide = styled(Button)\`letter-spacing: 3px;\`;\nexport default function Styled() {\n  return <Wide>styled-e2e-wide</Wide>;\n}\n`);
  writeFileSync(join(dir, "app", "page.js"), `import { Button } from "../../theme/refract/styled/index.js";\nimport Styled from "./styled.js";\nexport default function Page() {\n  return (\n    <>\n      <Button>styled-e2e-plain</Button>\n      <Styled />\n    </>\n  );\n}\n`);
  // source maps name every module of a bundle; the resolved Turbopack keys are written for the test to read
  const options = `{ reactStrictMode: true, compiler: { styledComponents: true }, productionBrowserSourceMaps: true, experimental: { serverSourceMaps: true } }`;
  writeFileSync(join(dir, "next.config.mjs"), `import { writeFileSync } from "node:fs";\nimport { withRefract } from "@refractkit/next";\nconst wrapped = withRefract(${options});\nexport default async (phase, context) => {\n  const config = await wrapped(phase, context);\n  writeFileSync("aliases.json", JSON.stringify(config.turbopack?.resolveAlias ?? null));\n  return config;\n};\n`);
  writeFileSync(join(dir, "next.config.bare.mjs"), `export default ${options};\n`);
  return dir;
};
/** The same app on the pages router, with the usual `_document` that collects the styles. */
const onPages = (dir: string): string => {
  rmSync(join(dir, "app"), { recursive: true });
  mkdirSync(join(dir, "pages"));
  // no `type`, as create-next-app writes it: webpack gives an ES module app no `next/document` class
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "scratch-app", private: true }));
  writeFileSync(join(dir, "pages", "index.js"), `import styled from "styled-components";\nimport { Button } from "../../theme/refract/styled/index.js";\nconst Wide = styled(Button)\`letter-spacing: 3px;\`;\nexport default function Page() {\n  return (\n    <>\n      <Button>styled-e2e-plain</Button>\n      <Wide>styled-e2e-wide</Wide>\n    </>\n  );\n}\n`);
  writeFileSync(
    join(dir, "pages", "_document.js"),
    `import Document, { Head, Html, Main, NextScript } from "next/document";
import { ServerStyleSheet } from "styled-components";
export default class Doc extends Document {
  static async getInitialProps(ctx) {
    const sheet = new ServerStyleSheet();
    const renderPage = ctx.renderPage;
    try {
      ctx.renderPage = () => renderPage({ enhanceApp: (App) => (props) => sheet.collectStyles(<App {...props} />) });
      const initial = await Document.getInitialProps(ctx);
      return { ...initial, styles: [initial.styles, sheet.getStyleElement()] };
    } finally {
      sheet.seal();
    }
  }
  render() {
    return (
      <Html lang="en">
        <Head>
          <link rel="icon" href="data:," />
        </Head>
        <body>
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}
`,
  );
  return dir;
};
/** The same app without the plugin: the output is the one the plugin's build left, and nothing of `.next` is reused. */
const withoutPlugin = (dir: string): void => {
  writeFileSync(join(dir, "next.config.mjs"), readFileSync(join(dir, "next.config.bare.mjs"), "utf8"));
  rmSync(join(dir, ".next"), { recursive: true, force: true });
};

const MARK = "__refract_theme_copy__";
/** Which copies of a package are in what Next wrote (the bundles and their source maps): the app's, the theme's. */
const copiesIn = (dir: string, name: string): string[] => {
  const found = new Set<string>();
  let compiled = false;
  const walk = (folder: string): void => {
    for (const e of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, e.name);
      if (e.isSymbolicLink()) {
        // a package left outside the bundle is a link, `<name>-<hash>`, to the copy its importer resolves
        if (e.name.startsWith(`${name}-`)) found.add(realpathSync(path).startsWith(join(dirname(dir), "theme") + sep) ? "theme" : "app");
      } else if (e.isDirectory()) {
        if (e.name !== "cache") walk(path);
      } else if (/\.(js|map)$/.test(e.name)) {
        // the folder before each hit says whose copy it is; no pattern over the path before it, which would be quadratic on a bundle's long lines
        const text = readFileSync(path, "utf8");
        if (name === "styled-components" && text.includes(MARK)) found.add("theme");
        if (name === "styled-components" && text.includes("../src/models/StyledComponent.ts")) compiled = true;
        const parts = text.split(`node_modules/${name}/`);
        for (const before of parts.slice(0, -1)) found.add(before.endsWith("theme/") ? "theme" : "app");
      }
    }
  };
  walk(join(dir, ".next"));
  // compiled by Next, and not the theme's: the app's
  if (compiled && found.size === 0) found.add("app");
  return [...found].sort();
};

/** What the browser says about the page, and the buttons as computed. */
const visit = async (port: number) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const said: string[] = [];
    page.on("console", (m) => void said.push(`${m.type()} ${m.text()}`));
    page.on("pageerror", (e) => void said.push(`pageerror ${e.message}`));
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
    // hydrated: React has put its keys on the element
    await page.waitForFunction(() => Object.keys(document.querySelector("button") ?? {}).some((k) => k.startsWith("__react")));
    await page.waitForTimeout(500);
    const buttons = await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => [getComputedStyle(b).textTransform, getComputedStyle(b).letterSpacing]));
    return { said: said.join("\n"), buttons };
  } finally {
    await browser.close();
  }
};
const BROWSER = existsSync(chromium.executablePath());
const PROBLEM = /hydrat|hook call|several instances|did not match|pageerror|^error /im;

/** Runs `next dev` or `next start` for one request (and one visit of the browser, where there is one). */
const serveOnce = async (dir: string, args: string[]) => {
  const port = await freePort();
  const r = next(dir, [...args, "-p", String(port), "-H", "127.0.0.1"]);
  try {
    await waitFor("ready", () => /Ready in/.test(r.output()) || r.child.exitCode !== null);
    // Next prints "Ready" before it has loaded the config: the first build comes with the load
    await waitFor("first build", () => existsSync(join(dir, "..", "theme", "refract", "manifest.json")) || r.child.exitCode !== null);
    const res = await fetch(`http://127.0.0.1:${port}/`);
    const html = await res.text();
    const seen = BROWSER ? await visit(port) : undefined;
    return { status: res.status, html, seen, log: r.output() };
  } finally {
    await stop(r);
  }
};

/** A port nothing listens on now, picked by the OS (never a fixed one: 4173 is somebody's own server). */
const freePort = (): Promise<number> =>
  new Promise((done, fail) => {
    const s = createServer();
    s.once("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });

/** Resolves when the condition holds; rejects after `ms`. Checked on a short interval, never a fixed wait. */
async function waitFor(what: string, cond: () => boolean, ms = 60000): Promise<void> {
  const until = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > until) throw new Error(`${what}: did not hold in ${ms / 1000} s`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

interface Run {
  /** Everything the process printed so far. */
  output: () => string;
  exited: Promise<number | null>;
  child: ChildProcess;
}
/** Runs `next <args>` in `dir` as its own process group; `stop` kills the group and awaits it. */
function next(dir: string, args: string[], extraEnv: Record<string, string> = {}): Run {
  const env: Record<string, string | undefined> = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...extraEnv };
  // the plugin acts as under Vitest while these are set; this is a real Next process
  for (const k of Object.keys(env)) if (k === "VITEST" || k.startsWith("VITEST_") || k === "TURBOPACK" || k.startsWith("REFRACT_NEXT_OWNER")) delete env[k];
  const child = spawn(process.execPath, [NEXT_BIN, ...args], { cwd: dir, env: env as NodeJS.ProcessEnv, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  child.stdout?.on("data", (d: Buffer) => void (text += d.toString()));
  child.stderr?.on("data", (d: Buffer) => void (text += d.toString()));
  const exited = new Promise<number | null>((done) => child.once("exit", (code) => done(code)));
  return { output: () => text, exited, child };
}
const stop = async (r: Run): Promise<void> => {
  if (r.child.exitCode === null && r.child.signalCode === null && r.child.pid !== undefined) {
    try {
      process.kill(-r.child.pid, "SIGTERM");
    } catch {
      // already gone
    }
  }
  const t = setTimeout(() => {
    try {
      if (r.child.pid !== undefined) process.kill(-r.child.pid, "SIGKILL");
    } catch {
      // already gone
    }
  }, 10000);
  await r.exited;
  clearTimeout(t);
};

/** What the webpack HMR socket said: Next's overlay is drawn from the `errors` of these. */
interface Hmr {
  messages: { type?: string; errors?: unknown[] }[];
  close: () => void;
}
function hmr(port: number): Hmr {
  const messages: Hmr["messages"] = [];
  const ws = new WebSocket(`ws://127.0.0.1:${port}/_next/hmr`);
  ws.addEventListener("message", (e) => {
    try {
      messages.push(JSON.parse(String(e.data)) as Hmr["messages"][number]);
    } catch {
      // not a JSON frame
    }
  });
  return { messages, close: () => ws.close() };
}
const errorsOf = (h: Hmr, from: number): string => JSON.stringify(h.messages.slice(from).flatMap((m) => m.errors ?? []));

for (const bundler of ["webpack", "turbopack"] as const) {
  describe(`@refractkit/next e2e: next dev (${bundler})`, () => {
    it("starts, rebuilds on save, shows an invalid theme, and clears it on the next valid save", async () => {
      const dir = app(THEME(4));
      const port = await freePort();
      const r = next(dir, ["dev", bundler === "webpack" ? "--webpack" : "--turbopack", "-p", String(port), "-H", "127.0.0.1"]);
      let socket: Hmr | undefined;
      try {
        await waitFor("ready", () => /Ready in/.test(r.output()) || r.child.exitCode !== null);
        expect(r.child.exitCode, r.output()).toBeNull();
        // Next prints "Ready" before it has loaded the config: the first build comes with the load
        await waitFor("first build", () => existsSync(join(dir, "refract", "theme.css")) || r.child.exitCode !== null);
        const res = await fetch(`http://127.0.0.1:${port}/`);
        expect(res.status, r.output()).toBe(200);
        expect(css(dir)).toContain(HAS(4));
        if (bundler === "webpack") socket = hmr(port);

        // a valid save rebuilds
        writeFileSync(join(dir, "theme.json"), THEME(5));
        await waitFor("rebuild", () => css(dir).includes(HAS(5)));

        // an invalid save: the messages shown, the last output kept
        const before = css(dir);
        const mark = socket?.messages.length ?? 0;
        writeFileSync(join(dir, "theme.json"), INVALID);
        if (socket !== undefined) {
          // the overlay: webpack's compilation error, sent over the HMR socket
          const h = socket;
          await waitFor("overlay error", () => errorsOf(h, mark).includes("shape.json-syntax"));
          expect(errorsOf(h, mark)).toContain("[refract] the theme is invalid");
        } else {
          // Turbopack has no build hook: the terminal says it
          await waitFor("terminal error", () => r.output().includes(INVALID_LINE) && r.output().includes("shape.json-syntax"));
        }
        expect(css(dir)).toBe(before);
        expect(r.child.exitCode).toBeNull();

        // the next valid save clears it
        const mark2 = socket?.messages.length ?? 0;
        writeFileSync(join(dir, "theme.json"), THEME(6));
        await waitFor("recovery", () => css(dir).includes(HAS(6)));
        if (socket !== undefined) {
          const h = socket;
          // the last compilation reported after the valid save holds no error
          const built = (): Hmr["messages"] => h.messages.slice(mark2).filter((m) => m.type === "built" || m.type === "sync");
          await waitFor("overlay cleared", () => built().length > 0 && (built().at(-1)!.errors ?? []).length === 0);
          expect(built().at(-1)!.errors ?? []).toEqual([]);
        } else await waitFor("terminal recovery", () => r.output().includes("[refract] the theme is valid again: rebuilt"));
        const again = await fetch(`http://127.0.0.1:${port}/`);
        expect(again.status, r.output()).toBe(200);
        // webpack prints its own compilation error, once: the plugin does not print the same messages a second time
        if (socket !== undefined) expect(count(r.output(), INVALID_LINE), r.output()).toBe(1);
        // one watch for the whole dev start, whatever processes Next runs
        expect(count(r.output(), WATCHING), r.output()).toBe(1);
      } finally {
        socket?.close();
        await stop(r);
      }
    });
  });
}

describe("@refractkit/next e2e: next dev and the first override", () => {
  it("a page that writes its first override is served with the class: the helper has got the code for it", async () => {
    const theme = { ...(JSON.parse(THEME(4)) as object), layout: { spacing: { sm: 8, lg: 24 } }, utilities: { spacing: true }, components: { button: { css: { display: "flex" } } } };
    const dir = app(JSON.stringify(theme));
    const page = (call: string): string => `import button from "../refract/components/button.js";\nexport default function Page() {\n  return <button {...${call}}>scratch</button>;\n}\n`;
    // `.e2e/` is git-ignored, so the scan of the whole project would skip the app: `content` names its files
    writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], content: ["./app/**/*.js"] }));
    writeFileSync(join(dir, "app", "page.js"), page("button({})"));
    const port = await freePort();
    const r = next(dir, ["dev", "--turbopack", "-p", String(port), "-H", "127.0.0.1"]);
    const html = async (): Promise<string> => (await fetch(`http://127.0.0.1:${port}/`)).text();
    const helper = (): string => readFileSync(join(dir, "refract", "components", "button.js"), "utf8");
    try {
      await waitFor("first build", () => (/Ready in/.test(r.output()) && existsSync(join(dir, "refract", "theme.css"))) || r.child.exitCode !== null);
      expect(await html(), r.output()).toContain('class="scratch-button"');
      expect(helper()).not.toContain("utilities/spacing");
      writeFileSync(join(dir, "app", "page.js"), page('button({}, { padding: "lg" })'));
      await waitFor("the helper's code", () => helper().includes("utilities/spacing"));
      // Turbopack sees the new helper a moment after it is written
      let got = await html();
      for (const until = Date.now() + 20000; !got.includes("scratch-p-lg") && Date.now() < until; got = await html()) await new Promise((done) => setTimeout(done, 100));
      expect(got, r.output()).toContain('class="scratch-button scratch-p-lg"');
    } finally {
      await stop(r);
    }
  });
});

describe("@refractkit/next e2e: next build", () => {
  it("passes on a valid theme and fails on an invalid one with the messages", async () => {
    const ok = app(THEME(4));
    const good = next(ok, ["build", "--webpack"]);
    try {
      expect(await good.exited, good.output()).toBe(0);
    } finally {
      await stop(good);
    }
    expect(existsSync(join(ok, ".next", "BUILD_ID"))).toBe(true);

    const bad = app(INVALID);
    const failed = next(bad, ["build", "--webpack"]);
    try {
      expect(await failed.exited).not.toBe(0);
    } finally {
      await stop(failed);
    }
    expect(failed.output()).toMatch(/\[refract\] the theme is invalid[\s\S]*shape\.json-syntax/);
    expect(existsSync(join(bad, ".next", "BUILD_ID"))).toBe(false);
  });

  it("the Turbopack build too, with only the utility classes the app writes", async () => {
    const bad = app(INVALID);
    const failed = next(bad, ["build", "--turbopack"]);
    try {
      expect(await failed.exited).not.toBe(0);
    } finally {
      await stop(failed);
    }
    expect(failed.output()).toMatch(/\[refract\] the theme is invalid[\s\S]*shape\.json-syntax/);
    const ok = app(JSON.stringify({ ...(JSON.parse(THEME(4)) as object), layout: { spacing: { sm: 8, lg: 24 } }, utilities: { spacing: true } }));
    // `.e2e/` is git-ignored, so the scan of the whole project would skip the app: `content` names its files
    writeFileSync(join(ok, "refract.config.json"), JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], content: ["./app/**/*.js"] }));
    writeFileSync(join(ok, "app", "page.js"), `export default function Page() {\n  return <p className="scratch-p-lg">scratch</p>;\n}\n`);
    const good = next(ok, ["build", "--turbopack"]);
    try {
      expect(await good.exited, good.output()).toBe(0);
    } finally {
      await stop(good);
    }
    // only the utility classes the app writes
    expect(css(ok)).toContain(".scratch-p-lg");
    expect(css(ok)).not.toContain(".scratch-m-sm");
  });
});

// The theme's output outside the app, with a styled-components and a React of its own beside it: the plugin gives the app one of each. `react` and `react-dom` are never aliased, Next resolves them itself.
describe("@refractkit/next e2e: one styled-components and one React for output outside the app", () => {
  /** One render: the server's HTML holds both buttons and the theme's CSS (the app's registry collects it, so the theme's components use the app's styled-components), and nothing complains. */
  const clean = (got: Awaited<ReturnType<typeof serveOnce>>): void => {
    expect(got.status, got.log).toBe(200);
    expect(got.html).toContain("styled-e2e-plain");
    expect(got.html).toContain("styled-e2e-wide");
    expect(got.html).toMatch(/<style data-styled[\s\S]*@layer/);
    expect(got.log).not.toMatch(/Module not found|⨯|hydrat|hook call|several instances/i);
    if (got.seen === undefined) return;
    expect(got.seen.said).not.toMatch(PROBLEM);
    // the theme's rules on both, the app's on the wrapped one
    expect(got.seen.buttons).toEqual([["uppercase", "normal"], ["uppercase", "3px"]]);
  };
  // shown as skipped, so a run without a browser says what it left out
  if (!BROWSER) it.skip("the page in a browser (hydration, computed styles): Chromium is not downloaded", () => {});
  const aliases = (dir: string): string[] => Object.keys(JSON.parse(readFileSync(join(dir, "aliases.json"), "utf8")) as object);
  const one = (dir: string): void => {
    expect(aliases(dir)).toEqual(["styled-components"]);
    expect(copiesIn(dir, "styled-components")).toEqual(["app"]);
    expect(copiesIn(dir, "react")).not.toContain("theme");
  };
  const two = (dir: string): void => {
    expect(copiesIn(dir, "styled-components")).toEqual(["app", "theme"]);
  };

  for (const bundler of ["webpack", "turbopack"] as const) {
    it(`next dev (${bundler}): one copy, two without the plugin`, async () => {
      const dir = styledApp();
      const got = await serveOnce(dir, ["dev", `--${bundler}`]);
      clean(got);
      expect(count(got.log, WATCHING), got.log).toBe(1);
      one(dir);

      withoutPlugin(dir);
      await serveOnce(dir, ["dev", `--${bundler}`]);
      two(dir);
    });

    it(`next build (${bundler}) and next start: one copy, two without the plugin`, async () => {
      const dir = styledApp();
      const build = async (): Promise<void> => {
        const r = next(dir, ["build", `--${bundler}`]);
        try {
          expect(await r.exited, r.output()).toBe(0);
        } finally {
          await stop(r);
        }
      };
      await build();
      one(dir);
      clean(await serveOnce(dir, ["start"]));

      withoutPlugin(dir);
      await build();
      two(dir);
    });

    it(`the pages router (${bundler}), dev, build and start: one copy`, async () => {
      const dir = onPages(styledApp());
      clean(await serveOnce(dir, ["dev", `--${bundler}`]));
      one(dir);
      rmSync(join(dir, ".next"), { recursive: true, force: true });
      const r = next(dir, ["build", `--${bundler}`]);
      try {
        expect(await r.exited, r.output()).toBe(0);
      } finally {
        await stop(r);
      }
      one(dir);
      clean(await serveOnce(dir, ["start"]));
    });
  }
});
