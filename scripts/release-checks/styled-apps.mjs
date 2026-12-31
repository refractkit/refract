// The `styled-apps` cell of the release checks (run.mjs): what a new user gets from the styled-components output, from packed packages.
//
// Two apps are written from the templates below (no `create-*` download): Vite with React and TypeScript, and Next's app router. In each:
// npm installs the pinned libraries and the packs, `refract init --adapter styled-components` wires the app, the start page's button theme
// (read from docs/adapters/styled-components/start.md) replaces `theme.ts`, and a page that uses the output is type-checked and built.
// The server HTML (Next: `next start` on a free port, stopped by its process; Vite: `renderToString` of what `src/main.tsx` renders, through
// `ServerStyleSheet`) must have the parts' classes and attributes, the theme's variables, and each rule once.
//
// `--break workspace` leaves a `workspace:` range in the adapter's pack, `--break global` takes `<GlobalStyle />` out after `init`: each
// must fail the cell. (A file missing from the package's `files` needs no switch: edit the package.json and run the cell.)
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, relative, sep } from "node:path";
import { makePacks } from "../first-hour/packs.mjs";

/** The one place the apps' versions are pinned. TypeScript differs as `create-vite` (7) and `create-next-app` (^5) do. */
export const VERSIONS = {
  react: "19.3.1",
  "react-dom": "19.3.1",
  "@types/react": "19.3.4",
  "@types/react-dom": "19.3.0",
  "@types/node": "24.19.5",
  "styled-components": "6.7.0",
  vite: "8.4.6",
  "@vitejs/plugin-react": "6.4.0",
  next: "16.5.3",
  typescript: { vite: "7.1.2", next: "5.9.3" },
};
export const BREAKS = ["workspace", "global"];
const ADAPTER = "@refractkit/styled-components";
const PREFIX = "acme";

// ---- the templates ---------------------------------------------------------------------------------------------------------------------
const json = (o) => `${JSON.stringify(o, null, 2)}\n`;
const pin = (...names) => Object.fromEntries(names.map((n) => [n, VERSIONS[n]]));
const TS_OPTIONS = { target: "es2023", lib: ["ES2023", "DOM", "DOM.Iterable"], skipLibCheck: true, module: "esnext", moduleResolution: "bundler", jsx: "react-jsx", noEmit: true, strict: true, moduleDetection: "force" };

/** What both pages draw: parts with an axis, a fragment, `media.up`, `mode`, `vars`, and the layout components. */
const DEMO_IMPORTS = `import { styled } from "styled-components";
import { Button, ButtonIcon, buttonStyles, Col, media, mode, Row, vars } from "@refract-theme/styled";

const Card = styled.article\`
  padding: \${vars.layout.spacing.sm};
  color: \${vars.colors.text};
  \${media.up("md")\`padding: \${vars.layout.spacing.md};\`}
  \${mode.theme.dark\`letter-spacing: 0.01em;\`}
\`;

const LinkButton = styled.a\`
  \${buttonStyles.root({ kind: "soft" })}
\`;
`;
const DEMO_BODY = `    <Card>
      <Row>
        <Col span={12} md={{ span: 4 }}>
          <Button>
            Save <ButtonIcon>→</ButtonIcon>
          </Button>
          <Button kind="soft">Cancel</Button>
          <LinkButton href="/docs">Docs</LinkButton>
        </Col>
      </Row>
    </Card>
`;

const APPS = {
  vite: {
    name: "acme-web",
    plugin: "@refractkit/vite",
    pkg: (packs) => ({
      name: "acme-web",
      private: true,
      version: "0.0.0",
      type: "module",
      scripts: { dev: "vite", build: "tsc -b && vite build" },
      dependencies: pin("react", "react-dom", "styled-components"),
      devDependencies: { ...pin("@types/node", "@types/react", "@types/react-dom", "@vitejs/plugin-react", "vite"), typescript: VERSIONS.typescript.vite, ...packs },
    }),
    files: {
      "index.html": `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>acme-web</title>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n`,
      "vite.config.ts": `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({\n  plugins: [react()],\n});\n`,
      "tsconfig.json": json({ files: [], references: [{ path: "./tsconfig.app.json" }] }),
      "tsconfig.app.json": json({ compilerOptions: { ...TS_OPTIONS, types: ["vite/client"], verbatimModuleSyntax: true, allowImportingTsExtensions: true }, include: ["src"] }),
      "src/main.tsx": `import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport App from "./App.tsx";\n\ncreateRoot(document.getElementById("root")!).render(\n  <StrictMode>\n    <App />\n  </StrictMode>,\n);\n`,
      "src/App.tsx": `export default function App() {\n  return <h1>acme-web</h1>;\n}\n`,
    },
    page: {
      "src/App.tsx": `${DEMO_IMPORTS}
export default function App() {
  return (
${DEMO_BODY}  );
}
`,
    },
    /** The file `init` renders `<GlobalStyle />` in. */
    globalFile: "src/main.tsx",
    typecheck: ["typescript/bin/tsc", ["-b"]],
  },
  next: {
    name: "acme-web",
    plugin: "@refractkit/next",
    pkg: (packs) => ({
      name: "acme-web",
      private: true,
      version: "0.0.0",
      scripts: { dev: "next dev", build: "next build", start: "next start" },
      dependencies: pin("next", "react", "react-dom", "styled-components"),
      devDependencies: { ...pin("@types/node", "@types/react", "@types/react-dom"), typescript: VERSIONS.typescript.next, ...packs },
    }),
    files: {
      "next.config.ts": `import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n  /* config options here */\n};\n\nexport default nextConfig;\n`,
      "tsconfig.json": json({
        compilerOptions: { ...TS_OPTIONS, allowJs: true, esModuleInterop: true, resolveJsonModule: true, isolatedModules: true, incremental: true, plugins: [{ name: "next" }], paths: { "@/*": ["./*"] } },
        include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
        exclude: ["node_modules"],
      }),
      "app/layout.tsx": `import type { ReactNode } from "react";\n\nexport const metadata = { title: "acme-web" };\n\nexport default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
      "app/page.tsx": `export default function Home() {\n  return <h1>acme-web</h1>;\n}\n`,
    },
    // the page is a server component, the counter a client one
    page: {
      "app/page.tsx": `${DEMO_IMPORTS}import { Counter } from "./counter";

export default function Home() {
  return (
    <>
${DEMO_BODY}      <Counter />
    </>
  );
}
`,
      "app/counter.tsx": `"use client";

import { useState } from "react";
import { styled } from "styled-components";
import { Button, vars } from "@refract-theme/styled";

const Wide = styled(Button)\`
  inline-size: 100%;
  margin-block-start: \${vars.layout.spacing.md};
\`;

export function Counter() {
  const [count, setCount] = useState(0);
  return (
    <Wide kind="soft" id="counter" onClick={() => setCount(count + 1)}>
      Saved {count}
    </Wide>
  );
}
`,
    },
    globalFile: "app/refract-registry.tsx",
    typecheck: ["typescript/bin/tsc", ["--noEmit"]],
  },
};

/** For the Vite app's server HTML: what `src/main.tsx` hands to `createRoot(…).render` is rendered to a string, so `init`'s edit is what is tested. */
const SSR_FILES = {
  "vite.ssr.config.ts": `import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vite";
import app from "./vite.config";

export default mergeConfig(app, defineConfig({ resolve: { alias: { "react-dom/client": fileURLToPath(new URL("./ssr/client.ts", import.meta.url)) } } }));
`,
  "ssr/client.ts": `import type { ReactNode } from "react";

export const mounted: ReactNode[] = [];
export const createRoot = () => ({ render: (node: ReactNode) => void mounted.push(node) });
export const hydrateRoot = (_: unknown, node: ReactNode) => void mounted.push(node);
`,
  "ssr/render.ts": `import { createElement, Fragment } from "react";
import { renderToString } from "react-dom/server";
import { ServerStyleSheet } from "styled-components";
import { mounted } from "./client";

Object.assign(globalThis, { document: { getElementById: () => ({}) } });
await import("../src/main.tsx");
delete (globalThis as { document?: unknown }).document;
if (mounted.length !== 1) throw new Error("src/main.tsx rendered " + mounted.length + " roots");
const sheet = new ServerStyleSheet();
const body = renderToString(sheet.collectStyles(createElement(Fragment, null, mounted[0])));
process.stdout.write(sheet.getStyleTags() + body);
sheet.seal();
`,
};

/** The first \`\`\`ts theme block of the start page. */
function startTheme(root) {
  const md = readFileSync(join(root, "docs", "adapters", "styled-components", "start.md"), "utf8").replaceAll("\r\n", "\n");
  const block = /^```ts theme\n([\s\S]*?)^```$/m.exec(md)?.[1];
  if (block === undefined) throw new Error("the start page has no ```ts theme block");
  return block;
}

// ---- the packs -------------------------------------------------------------------------------------------------------------------------
const listFiles = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join("/"));
const leaves = (v) => (typeof v === "string" ? [v] : v !== null && typeof v === "object" ? Object.values(v).flatMap(leaves) : []);
/** Every `@refractkit/…` package a module imports or requires. */
const refractImports = (text) => [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)["'](@refractkit\/[\w.-]+)/g)].map((m) => m[1]);
const tar = (cwd, a) => {
  const r = spawnSync("tar", a, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`tar ${a.join(" ")}: ${String(r.stderr || r.error || "").trim().slice(0, 300)}`);
};

/** The adapter as packed: no `workspace:` range, no import of the private css-print, and README, licence, types and every entry point there. */
function checkAdapterPack(tmp, tgzFile, broken) {
  const un = mkdtempSync(join(tmp, "unpack-"));
  // relative paths: GNU tar (Git for Windows) reads "C:/…" as a remote host
  const rel = relative(un, tgzFile).split(sep).join("/");
  tar(un, ["xzf", rel]);
  const dir = join(un, "package");
  if (broken === "workspace") {
    const j = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    j.peerDependencies["@refractkit/core"] = "workspace:^";
    writeFileSync(join(dir, "package.json"), json(j));
    tar(un, ["czf", rel, "package"]);
  }
  const bad = [];
  const manifest = readFileSync(join(dir, "package.json"), "utf8");
  const pkg = JSON.parse(manifest);
  if (/"workspace:/.test(manifest)) bad.push("package.json has a workspace: range");
  const files = listFiles(dir);
  for (const f of ["README.md", "LICENSE"]) if (!files.includes(f) || readFileSync(join(dir, f), "utf8").trim() === "") bad.push(`no ${f}`);
  if (typeof pkg.types !== "string") bad.push("package.json names no types");
  for (const target of new Set([pkg.main, pkg.module, pkg.types, ...leaves(pkg.exports)].filter(Boolean)))
    if (!existsSync(join(dir, target))) bad.push(`${target} is named in package.json and is not in the pack`);
  const declared = new Set(Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies }));
  for (const f of files.filter((x) => /\.(c|m)?[jt]s$/.test(x)))
    for (const name of refractImports(readFileSync(join(dir, f), "utf8"))) if (!declared.has(name)) bad.push(`${f} imports ${name}, which the package does not declare`);
  if (bad.length > 0) throw new Error(`the pack of ${ADAPTER}: ${[...new Set(bad)].join("; ")}`);
  return { files: files.length };
}

/** Every `@refractkit/*` in the app's node_modules is one its package.json declares, from a pack; and the printed modules import no other. */
function checkResolved(dir) {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const declared = new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((n) => n.startsWith("@refractkit/")));
  const lock = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8"));
  const found = [];
  for (const [path, entry] of Object.entries(lock.packages)) {
    const name = /(?:^|\/)node_modules\/(@refractkit\/[^/]+)$/.exec(path)?.[1];
    if (name === undefined) continue;
    if (!declared.has(name)) throw new Error(`${name} is installed (${path}) and the app does not declare it`);
    if (!String(entry.resolved).startsWith("file:")) throw new Error(`${name} at ${path} does not come from a pack: ${entry.resolved}`);
    found.push(name);
  }
  if (found.length !== declared.size) throw new Error(`declared ${[...declared].join(", ")}; installed ${found.join(", ") || "none"}`);
  for (const f of listFiles(join(dir, "refract")).filter((x) => /\.(c|m)?[jt]sx?$/.test(x)))
    for (const name of refractImports(readFileSync(join(dir, "refract", f), "utf8"))) if (!declared.has(name)) throw new Error(`refract/${f} imports ${name}, which the app does not declare`);
}

/** Loads the installed adapter as ESM and as CommonJS, and type-checks a file that imports it each way with its own declarations checked too. */
async function loads(at, bin, ts) {
  const use = (how) => `${how}\nif (typeof a.default !== "object" && typeof a.default !== "function") throw new Error("no default export: " + Object.keys(a).join(", "));\n`;
  writeFileSync(join(at, "load.mjs"), use(`import * as a from "${ADAPTER}";`));
  writeFileSync(join(at, "load.cjs"), use(`const a = require("${ADAPTER}");`));
  writeFileSync(join(at, "load-types.mts"), `import adapter from "${ADAPTER}";\nimport type { Adapter } from "@refractkit/core/adapter";\nexport const a: Adapter = adapter;\n`);
  writeFileSync(join(at, "load-types.cts"), `import mod = require("${ADAPTER}");\nimport type { Adapter } from "@refractkit/core/adapter";\nexport const a: Adapter = mod.default;\n`);
  for (const f of ["load.mjs", "load.cjs"]) await bin(`../${f}`, []);
  await bin("typescript/bin/tsc", ["--noEmit", "--strict", "--skipLibCheck", "false", "--target", "es2022", "--module", "nodenext", "--types", "node", ...(ts >= 6 ? ["--ignoreConfig"] : []), "load-types.mts", "load-types.cts"]);
  for (const f of ["load.mjs", "load.cjs", "load-types.mts", "load-types.cts"]) rmSync(join(at, f));
}
/** The packs are installed before `init`, so what it would fetch from npm is read from a dry run in an app that has nothing: the adapter, at a range its own version satisfies. */
async function installLine(at, tgzFile, refract) {
  const bare = mkdtempSync(join(dirname(at), "bare-"));
  for (const f of ["package.json", "vite.config.ts", "tsconfig.json", "index.html"]) if (existsSync(join(at, f))) writeFileSync(join(bare, f), readFileSync(join(at, f), "utf8"));
  const pkg = JSON.parse(readFileSync(join(bare, "package.json"), "utf8"));
  for (const k of ["dependencies", "devDependencies"]) for (const n of Object.keys(pkg[k] ?? {})) if (n.startsWith("@refractkit/")) delete pkg[k][n];
  writeFileSync(join(bare, "package.json"), json(pkg));
  const said = await refract(["init", "--adapter", "styled-components", "--yes", "--dry-run", "--json"], bare);
  const range = /@refractkit\/styled-components@\^(\d+)\.(\d+)\.(\d+)/.exec(said);
  if (range === null) throw new Error(`init installs no ${ADAPTER} at a ^ range in an app that has nothing`);
  const [major, minor, patch] = /-(\d+)\.(\d+)\.(\d+)\.tgz$/.exec(tgzFile).slice(1).map(Number);
  const want = range.slice(1).map(Number);
  if (want[0] !== major || want[1] !== minor || want[2] > patch) throw new Error(`init would install ${range[0]}, which version ${major}.${minor}.${patch} does not satisfy`);
  return range[0];
}

// ---- the server HTML -------------------------------------------------------------------------------------------------------------------
/** The style rules of a CSS text, each as "at-rules > selector {declarations}". */
function cssRules(css) {
  const rules = [];
  const stack = [];
  let buf = "";
  for (const [token] of css.matchAll(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\.|[{};]|[^{};"'/\\]+|\//g)) {
    if (token.startsWith("/*")) continue;
    if (token === "{") {
      stack.push(buf.trim());
      buf = "";
    } else if (token === "}") {
      if (buf.trim() !== "") rules.push(`${stack.join(" > ")} {${buf.trim().replace(/;$/, "")}}`);
      stack.pop();
      buf = "";
    } else if (token === ";" && stack.length === 0) buf = "";
    else buf += token;
  }
  return rules;
}

/** What the server HTML of either app must have. */
function checkHtml(html, { client }) {
  const markup = html.replace(/<script\b[\s\S]*?<\/script>/g, "").replace(/<style\b[\s\S]*?<\/style>/g, "");
  const styles = [...html.replace(/<script\b[\s\S]*?<\/script>/g, "").matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  const rules = cssRules(styles.join("\n"));
  const css = rules.join("\n");
  const tags = (name) => [...markup.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((m) => m[0]);
  const classed = (tag, cls) => new RegExp(`class="(?:[^"]* )?${cls}(?: [^"]*)?"`).test(tag);
  const soft = `data-${PREFIX}-button-kind="soft"`;
  const buttons = tags("button").filter((t) => classed(t, `${PREFIX}-button`));
  const bad = [];
  const expect = (ok, what) => ok || bad.push(what);
  /** The element's rules: those whose selector names one of its classes. */
  const rulesOf = (tag) => {
    const classes = (/class="([^"]*)"/.exec(tag)?.[1] ?? "").split(" ").filter(Boolean);
    return rules.filter((r) => classes.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(r.slice(0, r.lastIndexOf("{")))));
  };
  /** An element that is there, with a rule of its own that holds every one of `parts`. */
  const styled = (tag, what, ...wanted) => {
    if (tag === undefined) return bad.push(`no ${what}`);
    for (const w of wanted) expect(rulesOf(tag).some((r) => w.every((part) => r.includes(part))), `the ${what} has no rule with ${w.join(" and ")}`);
  };
  const v = (name) => `var(--${PREFIX}-${name})`;
  styled(buttons.find((t) => !t.includes(`data-${PREFIX}-button-kind`)), `<button class="${PREFIX}-button"> of the default kind`, ['="solid"]', `background-color:${v("color-brand")}`]);
  styled(buttons.find((t) => t.includes(soft) && !t.includes('id="counter"')), `<button class="${PREFIX}-button" ${soft}>`, ['="soft"]', `color:${v("color-brand")}`]);
  styled(tags("span").find((t) => classed(t, `${PREFIX}-button-icon`)), `<span class="${PREFIX}-button-icon">`, [`.${PREFIX}-button:hover`, "translateX(2px)"]);
  styled(tags("a").find((t) => t.includes('href="/docs"')), "fragment's <a>", [`background-color:${v("color-surface")}`], [`padding-inline:${v("spacing-md")}`]);
  styled(tags("article")[0], "page's <article>", [`padding:${v("spacing-sm")}`], ["768px", `padding:${v("spacing-md")}`], ["prefers-color-scheme: dark", "letter-spacing"], ['data-acme-theme="dark"', "letter-spacing"]);
  styled(tags("div").find((t) => classed(t, `${PREFIX}-row`)), `<div class="${PREFIX}-row">`, ["display:grid"]);
  styled(tags("div").find((t) => classed(t, `${PREFIX}-col`) && t.includes(`data-${PREFIX}-col-span="12"`) && t.includes(`data-${PREFIX}-col-span-md="4"`)), `<div class="${PREFIX}-col"> with its spans`, ["768px", `data-${PREFIX}-col-span-md="4"`]);
  if (client) styled(buttons.find((t) => t.includes('id="counter"') && t.includes(soft)), "client component's button", ['="soft"]'], ["inline-size:100%", `margin-block-start:${v("spacing-md")}`]);
  // the theme's variables: the tokens, and the dark value under the query the mode binds to
  for (const name of ["color-brand", "color-text", "color-surface", "spacing-sm", "spacing-md"]) expect(css.includes(`--${PREFIX}-${name}:`), `the variable --${PREFIX}-${name} is not set`);
  expect(rules.some((r) => r.includes("prefers-color-scheme: dark") && r.includes(`--${PREFIX}-color-surface:`)), "the dark surface is not set under prefers-color-scheme");
  const seen = new Map();
  for (const r of rules) seen.set(r, (seen.get(r) ?? 0) + 1);
  const twice = [...seen].filter(([, n]) => n > 1);
  expect(twice.length === 0, `${twice.length} rules are in the HTML more than once, such as ${twice[0]?.[1]}x ${twice[0]?.[0].slice(0, 160)}`);
  if (bad.length > 0) throw new Error(`the server HTML: ${bad.join("; ")}`);
  return { rules: rules.length, bytes: Buffer.byteLength(html), styles: styles.length };
}

// ---- next start ------------------------------------------------------------------------------------------------------------------------
const freePort = () =>
  new Promise((res, rej) => {
    const s = createServer();
    s.on("error", rej);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });
/** `next start` as one Node process of our own; reads one page once it says it is ready, then stops that process. */
async function servedHtml(dir, env) {
  const port = await freePort();
  const server = spawn(process.execPath, [join(dir, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: dir, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  const stopNow = () => {
    if (server.exitCode !== null || server.signalCode !== null) return;
    // Windows: the signal ends the process alone, so take its tree by its pid
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
    else server.kill("SIGKILL");
  };
  process.once("exit", stopNow);
  const closed = new Promise((res) => server.once("close", res));
  let out = "";
  try {
    await new Promise((res, rej) => {
      const late = setTimeout(() => rej(new Error(`next start was not ready after 60s: ${out.slice(-300)}`)), 60000);
      const read = (d) => {
        out += d;
        if (out.includes("Ready")) (clearTimeout(late), res());
      };
      server.stdout.on("data", read);
      server.stderr.on("data", read);
      server.once("exit", (code) => (clearTimeout(late), rej(new Error(`next start exited ${code}: ${out.slice(-300)}`))));
    });
    const r = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(30000) });
    const html = await r.text();
    if (r.status !== 200) throw new Error(`/ answered ${r.status}: ${out.slice(-300)}`);
    return { html, port };
  } finally {
    stopNow();
    await closed;
    process.removeListener("exit", stopNow);
  }
}

// ---- the cell --------------------------------------------------------------------------------------------------------------------------
/**
 * @param dir     an empty folder outside the workspace
 * @param tools   { root, run, sh, refractBin, initEnv, broken } of run.mjs
 * @returns notes, one per thing done, with its seconds; throws with every app's failure
 */
export async function styledApps(folder, { root, run, sh, refractBin, initEnv, broken }) {
  // the real path: a temp folder behind a link (macOS) or a short name (Windows) gives the bundlers two names for one file
  const dir = realpathSync.native(folder);
  const notes = [];
  const timed = async (what, fn) => {
    const t0 = performance.now();
    const note = await fn();
    const line = `${what}${note ? ` (${note})` : ""} ${((performance.now() - t0) / 1000).toFixed(1)}s`;
    console.error(`    styled-apps: ${line}`);
    notes.push(line);
  };
  const env = { NEXT_TELEMETRY_DISABLED: "1", FORCE_COLOR: "0", NO_COLOR: "1" };
  let tgz;
  // pnpm packs a private package as any other, and npm would refuse to publish it: a finding, known until its first release
  const findings = JSON.parse(readFileSync(join(root, "packages", "refract-styled-components", "package.json"), "utf8")).private === true ? ["styled-private"] : [];
  await timed("packs", () => {
    const releaseItems = [];
    tgz = makePacks({ root, work: dir, packages: ["refract", "refract-styled-components", "vite", "next"], releaseItems });
  });
  await timed(`the pack of ${ADAPTER}`, () => `${checkAdapterPack(dir, tgz[ADAPTER], broken).files} files`);
  const theme = startTheme(root);

  // one app's failure does not hide the other's
  const failed = [];
  const runApp = async (kind, app) => {
    const at = join(dir, kind, app.name);
    const put = (files) => {
      for (const [f, text] of Object.entries(files)) {
        mkdirSync(dirname(join(at, f)), { recursive: true });
        writeFileSync(join(at, f), text);
      }
    };
    const bin = (file, a) => sh(process.execPath, [join(at, "node_modules", file), ...a], { cwd: at, env });
    const step = (what, fn) =>
      timed(`${kind}: ${what}`, async () => {
        try {
          return await fn();
        } catch (e) {
          throw new Error(`${kind}: ${what}: ${e.message}`);
        }
      });

    await step("npm install", async () => {
      const packs = Object.fromEntries(["@refractkit/core", ADAPTER, app.plugin].map((n) => [n, `file:${relative(at, tgz[n]).split(sep).join("/")}`]));
      put({ ...app.files, "package.json": json(app.pkg(packs)) });
      await sh("npm", ["install", "--no-audit", "--no-fund"], { cwd: at, env });
    });
    await step("the adapter loads and its types hold", () => loads(at, bin, parseInt(VERSIONS.typescript[kind], 10)));
    if (kind === "vite") await step("what init would install in a bare app", () => installLine(at, tgz[ADAPTER], (a, cwd) => sh(process.execPath, [refractBin(at), ...a], { cwd, env })));
    await step("init --adapter styled-components", async () => {
      const { changes } = initEnv(await sh(process.execPath, [refractBin(at), "init", "--adapter", "styled-components", "--yes", "--json"], { cwd: at, env }));
      if (!readFileSync(join(at, app.globalFile), "utf8").includes("<GlobalStyle />")) throw new Error(`${app.globalFile} renders no <GlobalStyle />`);
      return `${changes.filter((c) => c.kind !== "keep").length} changes, no install`;
    });
    if (broken === "global") {
      const f = join(at, app.globalFile);
      writeFileSync(f, readFileSync(f, "utf8").replaceAll(/[ \t]*<GlobalStyle \/>\r?\n?/g, "").replace(/^import \{ GlobalStyle \}.*\n/m, ""));
      notes.push(`--break global: <GlobalStyle /> taken out of ${app.globalFile}`);
    }
    put({ "theme.ts": theme, ...app.page });
    await step("npm run build", async () => void (await sh("npm", ["run", "build"], { cwd: at, env })));
    await step("type check", async () => {
      await bin(...app.typecheck);
      return `typescript ${VERSIONS.typescript[kind]}`;
    });
    await step("the packages resolved", () => checkResolved(at));
    await step("the server HTML", async () => {
      let html;
      if (kind === "next") ({ html } = await servedHtml(at, env));
      else {
        put(SSR_FILES);
        await bin("vite/bin/vite.js", ["build", "--config", "vite.ssr.config.ts", "--ssr", "ssr/render.ts", "--outDir", "dist-ssr"]);
        const r = await run(process.execPath, [join(at, "dist-ssr", "render.js")], { cwd: at, env, ms: 60000 });
        if (r.code !== 0) throw new Error(`rendering exited ${r.code}: ${r.out.slice(-500)}`);
        html = r.out;
      }
      writeFileSync(join(at, "server.html"), html);
      const c = checkHtml(html, { client: kind === "next" });
      return `${c.rules} rules in ${c.styles} style tags, ${Math.round(c.bytes / 1000)} kB, each once`;
    });
  };
  for (const [kind, app] of Object.entries(APPS)) {
    try {
      await runApp(kind, app);
    } catch (e) {
      console.error(`    styled-apps: FAIL ${e.message}`);
      failed.push(e.message);
    }
  }
  if (failed.length > 0) throw new Error(failed.join(" || "));
  return { notes, findings };
}
