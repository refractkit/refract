// M2.3.T6.S1 (step 205): `refract init --adapter styled-components`: `<GlobalStyle />` at a Vite app's root, the style registry and `compiler.styledComponents` in a Next app. The install is a stub; the packages are linked.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, lstatSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const FIXTURES = join(PKG, "test", "cli", "fixtures", "init");
const LINKS: Record<string, string> = {
  core: PKG,
  css: join(PKG, "..", "refract-css"),
  scss: join(PKG, "..", "refract-scss"),
  "styled-components": join(PKG, "..", "refract-styled-components"),
  vite: join(PKG, "..", "vite"),
  next: join(PKG, "..", "next"),
};
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Files = Record<string, string>;
const project = (fixture: string | undefined, files: Files = {}, dir = mkdtempSync(join(tmpdir(), "refract-styled-"))): string => {
  made.push(dir);
  if (fixture !== undefined) cpSync(join(FIXTURES, fixture), dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  for (const [n, target] of Object.entries(LINKS)) if (!existsSync(join(dir, "node_modules", "@refractkit", n))) symlinkSync(target, join(dir, "node_modules", "@refractkit", n), "dir");
  return dir;
};
const run = async (cwd: string, argv: string[], hooks: { noTypescript?: boolean } = {}) => {
  let out = "";
  let err = "";
  const calls: string[][] = [];
  const code = await main(argv, {
    cwd,
    stdout: { write: (t) => (out += t) },
    stderr: { write: (t) => (err += t) },
    init: {
      run: (cmd, args) => {
        calls.push([cmd, ...args]);
        return 0;
      },
      userAgent: "",
      ...(hooks.noTypescript === true && { noTypescript: true }),
    },
  });
  return { code, out, err, calls };
};
const init = async (dir: string, adapters: string | undefined = "styled-components", hooks: Parameters<typeof run>[2] = {}) => {
  const r = await run(dir, ["init", ...(adapters === undefined ? [] : ["--adapter", adapters])], hooks);
  expect(r.code, r.out + r.err).toBe(0);
  return r;
};
const rd = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const listing = (dir: string, base = dir): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" ? [] : e.isDirectory() ? listing(join(dir, e.name), base) : [`${join(dir, e.name).slice(base.length)}:${lstatSync(join(dir, e.name)).size}`]));
/** What a real install would have recorded, then a second run: nothing to do, and no file but package.json differs. */
const rerun = async (dir: string, adapters = "styled-components"): Promise<void> => {
  const pkg = JSON.parse(rd(dir, "package.json")) as R;
  pkg["devDependencies"] = { ...pkg["devDependencies"], "@refractkit/core": "^0.2.0", "@refractkit/css": "^0.2.0", "@refractkit/styled-components": "^0.2.0", "@refractkit/vite": "^0.2.0", "@refractkit/next": "^0.2.0" };
  pkg["dependencies"] = { ...pkg["dependencies"], "styled-components": "^6.4.0" };
  writeFileSync(join(dir, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
  const before = listing(dir);
  for (const argv of [["init", "--adapter", adapters], ["init"]]) {
    const again = await run(dir, argv);
    expect(again.out, argv.join(" ")).toContain("nothing to do");
    expect(again.calls).toEqual([]);
  }
  expect(listing(dir)).toEqual(before);
};

const STYLED = "@refract-theme/styled";
const reactPkg = (name: string, deps: R = {}, dev: R = {}): string => JSON.stringify({ name, scripts: { dev: "vite", build: "vite build" }, dependencies: { react: "^19.0.0", "react-dom": "^19.0.0", ...deps }, devDependencies: { vite: "^8.0.0", ...dev } }, null, 2);
const VITE_CONFIG = 'import { defineConfig } from "vite";\n\nexport default defineConfig({\n  plugins: [],\n});\n';
const HEAD = "import { StrictMode } from 'react'\nimport { createRoot } from 'react-dom/client'\nimport './index.css'\nimport App from './App.tsx'\n\n";
const STRICT = `${HEAD}createRoot(document.getElementById('root')!).render(\n  <StrictMode>\n    <App />\n  </StrictMode>,\n)\n`;
const vite = (main: string, ext = "tsx", more: Files = {}): string =>
  project(undefined, {
    "package.json": reactPkg("acme-web"),
    "vite.config.ts": VITE_CONFIG,
    "index.html": "<html><head></head><body></body></html>\n",
    [`src/main.${ext}`]: main,
    "src/index.css": ".app { margin: 0 }\n",
    ...(ext.startsWith("ts") && { "tsconfig.json": '{ "compilerOptions": { "moduleResolution": "bundler" }, "include": ["src"] }\n' }),
    ...more,
  });

describe("init --adapter styled-components: Vite", () => {
  it("StrictMode: GlobalStyle is the first child, imported after the imports; styled-components is a dependency, no theme.css; a second run is nothing to do", async () => {
    const dir = vite(STRICT);
    const r = await init(dir);
    expect(rd(dir, "refract.config.ts")).toContain('adapters: ["styled-components"]');
    expect(r.calls.map((c) => c.join(" "))).toEqual(["npm install -D @refractkit/core@^0.2.0 @refractkit/styled-components@^0.2.0 @refractkit/vite@^0.2.0", "npm install styled-components@^6.4.0"]);
    expect(rd(dir, "src/main.tsx")).toBe(STRICT.replace("import App from './App.tsx'\n", `import App from './App.tsx'\nimport { GlobalStyle } from '${STYLED}'\n`).replace("<StrictMode>\n", "<StrictMode>\n    <GlobalStyle />\n"));
    expect(rd(dir, "tsconfig.json")).toContain('"@refract-theme/*"');
    expect(rd(dir, "vite.config.ts")).toContain('"@refract-theme"');
    expect(existsSync(join(dir, "refract", "styled", "index.js"))).toBe(true);
    expect(r.out).toContain(`import components from \`${STYLED}\``);
    expect(r.out).not.toContain("no css adapter");
    expect(r.out).not.toContain("var(--acme-");
    await rerun(dir);
  });
  it("JavaScript without TypeScript and no StrictMode: a fragment around the app", async () => {
    const main = 'import { createRoot } from "react-dom/client";\nimport App from "./App.jsx";\n\ncreateRoot(document.getElementById("root")).render(<App />);\n';
    const dir = vite(main, "jsx");
    await init(dir, "styled-components", { noTypescript: true });
    expect(rd(dir, "src/main.jsx")).toBe('import { createRoot } from "react-dom/client";\nimport App from "./App.jsx";\nimport { GlobalStyle } from "@refract-theme/styled";\n\ncreateRoot(document.getElementById("root")).render(<><GlobalStyle /><App /></>);\n');
  });
  it("a provider around the app: a sibling before the provider, inside StrictMode when there is one", async () => {
    const tree = "<Provider store={store} label={`a ) b`}>\n    <App />\n  </Provider>";
    const main = `import { createRoot } from 'react-dom/client'\nimport App from './App'\nimport { Provider, store } from './store'\n\ncreateRoot(document.getElementById('root')!).render(\n  ${tree},\n)\n`;
    const dir = vite(main);
    await init(dir);
    expect(rd(dir, "src/main.tsx")).toContain("render(\n  <>\n    <GlobalStyle />\n    <Provider store={store} label={`a ) b`}>\n      <App />\n    </Provider>\n  </>,\n)\n");
    const strict = vite(`${HEAD}const root = createRoot(document.getElementById('root')!)\nroot.render(\n  <React.StrictMode>\n    <Provider>\n      <p>it's (here</p>\n    </Provider>\n  </React.StrictMode>\n)\n`);
    await init(strict);
    expect(rd(strict, "src/main.tsx")).toContain("<React.StrictMode>\n    <GlobalStyle />\n    <Provider>\n      <p>it's (here</p>\n");
  });
  it("hydrateRoot: the second argument is the one that gets it", async () => {
    const dir = vite("import { hydrateRoot } from 'react-dom/client'\nimport App from './App'\n\nhydrateRoot(document.getElementById('root', ...[1, 2])!, <App />)\n");
    await init(dir);
    expect(rd(dir, "src/main.tsx")).toContain("])!, <><GlobalStyle /><App /></>)");
  });
  it("an app with a GlobalStyle of its own keeps the name: the theme's is imported under another", async () => {
    const dir = vite("import { createRoot } from 'react-dom/client'\nimport { GlobalStyle } from './global'\nimport App from './App'\n\ncreateRoot(document.body).render(<><GlobalStyle /><App /></>)\n");
    await init(dir);
    expect(rd(dir, "src/main.tsx")).toContain(`import { GlobalStyle as ThemeGlobalStyle } from '${STYLED}'`);
    expect(rd(dir, "src/main.tsx")).toContain("render(<><ThemeGlobalStyle /><GlobalStyle /><App /></>)");
    await rerun(dir);
  });
  it("GlobalStyle already rendered elsewhere: kept, not rendered twice", async () => {
    const dir = vite(STRICT, "tsx", { "src/App.tsx": `import { GlobalStyle } from "${STYLED}";\nexport default () => <GlobalStyle />;\n` });
    const r = await init(dir);
    expect(rd(dir, "src/main.tsx")).toBe(STRICT);
    expect(r.out).toMatch(/keep +src\/App\.tsx +\(.*GlobalStyle/);
  });
  it("with css listed too: theme.css is imported, GlobalStyle is not rendered, one line says so", async () => {
    const dir = vite(STRICT);
    const r = await init(dir, "css,styled-components");
    expect(rd(dir, "src/main.tsx")).toContain("theme.css");
    expect(rd(dir, "src/main.tsx")).not.toContain("GlobalStyle");
    expect(r.out.split("\n").filter((l) => l.includes("GlobalStyle"))).toHaveLength(1);
    expect(r.out).toContain("load once, from theme.css");
    await rerun(dir, "css,styled-components");
  });
  it("css added to the config after GlobalStyle was rendered: a warning that the theme loads twice", async () => {
    const dir = vite(STRICT);
    await init(dir);
    writeFileSync(join(dir, "refract.config.ts"), 'export default { adapters: ["css", "styled-components"] };\n');
    const r = await init(dir, undefined);
    expect(r.out).toContain("remove one");
    expect(rd(dir, "src/main.tsx")).toContain("theme.css");
  });
  it("another shape of root file is left alone and the lines are printed", async () => {
    for (const main of [
      "import { createElement } from 'react'\nimport { createRoot } from 'react-dom/client'\ncreateRoot(document.body).render(createElement(App))\n",
      "import { createRoot } from 'react-dom/client'\nconst tree = <App />\ncreateRoot(document.body).render(tree)\n",
      "import { createRoot } from 'react-dom/client'\ncreateRoot(a).render(<A />)\ncreateRoot(b).render(<B />)\n",
      "import { mount } from './mount'\nmount(<App />)\n",
      "import ReactDOM from 'somewhere'\nReactDOM.render(<App />)\n",
    ]) {
      const dir = vite(main);
      const r = await init(dir);
      expect(rd(dir, "src/main.tsx"), main).toBe(main);
      expect(r.out, main).toContain(`import { GlobalStyle } from "${STYLED}";`);
      expect(r.out, main).toContain("<GlobalStyle />");
    }
  });
  it("a tsconfig init can't wire: the import is the relative path, so the type check still passes", async () => {
    const dir = vite(STRICT, "tsx", { "tsconfig.json": '{ "extends": "./base/tsconfig.json", "include": ["../src"] }\n', "base/tsconfig.json": '{ "compilerOptions": { "paths": { "x/*": ["types/*"] } } }\n' });
    await init(dir);
    expect(rd(dir, "src/main.tsx")).toContain("import { GlobalStyle } from '../refract/styled'");
  });
  it("font faces: fonts.css is imported once, with styled-components alone", async () => {
    const dir = vite(STRICT, "tsx", { "theme.ts": 'export default { typography: { fontFaces: { Inter: { src: "/fonts/inter.woff2" } } } };\n' });
    await init(dir);
    await init(dir);
    expect(rd(dir, "src/main.tsx").match(/@refract-theme\/styled\/fonts\.css/g)).toHaveLength(1);
  });
  it("no React: the reason is printed and no file of the app is edited", async () => {
    const main = "console.log(1)\n";
    const dir = project(undefined, { "package.json": '{"name":"acme-web","devDependencies":{"vite":"^8.0.0"}}', "vite.config.ts": VITE_CONFIG, "index.html": "<html></html>", "src/main.ts": main });
    const r = await init(dir);
    expect(rd(dir, "src/main.ts")).toBe(main);
    expect(r.out).toContain("React is not a dependency");
    expect(r.calls.flat().filter((a) => /^react(-dom)?(@|$)/.test(a))).toEqual([]);
  });
  it("styled-components below 6.4.0: left alone, a warning, and GlobalStyle is not wired (the printed module would stop on load)", async () => {
    for (const range of ["^5.3.0", "~6.3.0"]) {
      const dir = vite(STRICT, "tsx", { "package.json": reactPkg("acme-web", { "styled-components": range }) });
      const r = await init(dir);
      expect(rd(dir, "src/main.tsx"), range).toBe(STRICT);
      expect(r.out, range).toContain("6.4.0");
      expect(r.calls.flat().filter((a) => a.startsWith("styled-components")), range).toEqual([]);
      expect((JSON.parse(rd(dir, "package.json")) as R)["dependencies"]["styled-components"]).toBe(range);
    }
    const installed = vite(STRICT, "tsx", { "package.json": reactPkg("acme-web", { "styled-components": "^6.0.0" }), "node_modules/styled-components/package.json": '{"name":"styled-components","version":"6.3.9"}' });
    expect((await init(installed)).out).toContain("6.3.9");
  });
  it("--dry-run writes nothing and lists the root file's lines", async () => {
    const dir = vite(STRICT);
    const before = listing(dir);
    const r = await run(dir, ["init", "--adapter", "styled-components", "--dry-run"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("+ <GlobalStyle />");
    expect(r.out).toContain("install   npm install styled-components@^6.4.0");
    expect(r.calls).toEqual([]);
    expect(listing(dir)).toEqual(before);
  });
  it("a kept config that lists it is wired without the flag; one that doesn't is warned about", async () => {
    const kept = vite(STRICT, "tsx", { "refract.config.ts": 'export default { adapters: ["styled-components"] };\n' });
    await init(kept, undefined);
    expect(rd(kept, "src/main.tsx")).toContain("<GlobalStyle />");
    expect(rd(kept, "src/main.tsx")).not.toContain("theme.css");
    const not = vite(STRICT, "tsx", { "refract.config.ts": 'export default { adapters: ["css"] };\n' });
    const r = await init(not);
    expect(rd(not, "src/main.tsx")).not.toContain("GlobalStyle");
    expect(r.out).toContain('add "styled-components" to its `adapters`');
  });
});

const LAYOUT = 'import type { Metadata } from "next";\nimport "./globals.css";\n\nexport const metadata: Metadata = { title: "x" };\n\nexport default function RootLayout({\n  children,\n}: Readonly<{\n  children: React.ReactNode;\n}>) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n';
const NEXT_TS = 'import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n  /* config options here */\n};\n\nexport default nextConfig;\n';
const nextPkg = (deps: R = {}): string => JSON.stringify({ name: "acme-web", scripts: { dev: "next dev", build: "next build" }, dependencies: { next: "16.0.0", react: "^19.0.0", "react-dom": "^19.0.0", ...deps } }, null, 2);
const TSCONFIG = '{ "compilerOptions": { "moduleResolution": "bundler", "paths": { "@/*": ["./*"] } }, "include": ["**/*.ts", "**/*.tsx"] }\n';
const appRouter = (more: Files = {}, root = "app"): string => project(undefined, { "package.json": nextPkg(), "next.config.ts": NEXT_TS, "tsconfig.json": TSCONFIG, [`${root}/layout.tsx`]: LAYOUT, [`${root}/globals.css`]: ".a { margin: 0 }\n", ...more });

describe("init --adapter styled-components: Next app router", () => {
  it("a registry of its own around children, GlobalStyle in it, the compiler option; the layout imports nothing from the styled index; a second run is nothing to do", async () => {
    const dir = appRouter();
    await init(dir);
    const reg = rd(dir, "app/refract-registry.tsx");
    expect(reg.startsWith('"use client";\n')).toBe(true);
    expect(reg).toContain(`import { GlobalStyle } from "${STYLED}";`);
    expect(reg).toContain("useServerInsertedHTML");
    expect(reg).toContain("<GlobalStyle />");
    const layout = rd(dir, "app/layout.tsx");
    expect(layout).toContain('import RefractRegistry from "./refract-registry";');
    expect(layout).toContain("<body><RefractRegistry>{children}</RefractRegistry></body>");
    expect(layout).not.toContain("styled");
    expect(layout).not.toContain("theme.css");
    expect(rd(dir, "next.config.ts")).toContain("compiler: {\n    styledComponents: true,\n  }\n};");
    expect(rd(dir, "next.config.ts")).toContain("export default withRefract(nextConfig)");
    await rerun(dir);
  });
  it("src/app, JavaScript, no config file: registry.js without types, relative import, the config is created with the option", async () => {
    const dir = project(undefined, { "package.json": nextPkg(), "src/app/layout.js": 'export default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>\n        {children}\n      </body>\n    </html>\n  );\n}\n' });
    await init(dir, "styled-components", { noTypescript: true });
    const reg = rd(dir, "src/app/refract-registry.js");
    expect(reg).toContain('import { GlobalStyle } from "../../refract/styled";');
    expect(reg).not.toContain("ReactNode");
    expect(rd(dir, "src/app/layout.js")).toContain("<RefractRegistry>{children}</RefractRegistry>");
    expect(rd(dir, "next.config.mjs")).toContain("styledComponents: true");
  });
  it("an existing compiler object is extended; one that has the option is kept; a spread is left and printed", async () => {
    const extend = appRouter({ "next.config.ts": "const nextConfig = { compiler: { removeConsole: true } };\nexport default nextConfig;\n" });
    await init(extend);
    expect(rd(extend, "next.config.ts")).toContain("compiler: { removeConsole: true, styledComponents: true }");
    const has = appRouter({ "next.config.ts": "export default { compiler: { styledComponents: { ssr: true } } };\n" });
    await init(has);
    expect(rd(has, "next.config.ts").match(/styledComponents/g)).toHaveLength(1);
    const spread = appRouter({ "next.config.ts": "const base = {};\nexport default { ...base };\n" });
    const r = await init(spread);
    expect(rd(spread, "next.config.ts")).not.toContain("styledComponents");
    expect(r.out).toContain("compiler: { styledComponents: true }");
  });
  it("an app with a registry keeps it: only GlobalStyle is added, inside it", async () => {
    const registry = '"use client";\nimport { useState } from "react";\nimport { useServerInsertedHTML } from "next/navigation";\nimport { ServerStyleSheet, StyleSheetManager } from "styled-components";\nexport default function Registry({ children }) { return children; }\n';
    const layout = LAYOUT.replace('import "./globals.css";\n', 'import "./globals.css";\nimport StyledRegistry from "@/lib/registry";\n').replace("<body>{children}</body>", "<body>\n        <StyledRegistry>\n          {children}\n        </StyledRegistry>\n      </body>");
    const dir = appRouter({ "lib/registry.tsx": registry, "app/layout.tsx": layout });
    await init(dir);
    expect(rd(dir, "lib/registry.tsx")).toBe(registry);
    expect(existsSync(join(dir, "app", "refract-registry.tsx"))).toBe(false);
    expect(rd(dir, "app/refract-global-style.tsx")).toContain("<GlobalStyle />");
    expect(rd(dir, "app/layout.tsx")).toContain("<StyledRegistry>\n          <RefractGlobalStyle />\n          {children}\n        </StyledRegistry>");
    await rerun(dir);
    // the registry is behind a providers file
    const providers = 'import Registry from "../lib/registry";\nexport default function Providers({ children }) { return <Registry>{children}</Registry>; }\n';
    const behind = appRouter({ "lib/registry.tsx": registry, "app/providers.tsx": providers, "app/layout.tsx": LAYOUT.replace('import "./globals.css";\n', 'import Providers from "./providers";\n').replace("{children}</body>", "<Providers>{children}</Providers></body>") });
    await init(behind);
    expect(rd(behind, "app/layout.tsx")).toContain("<Providers><RefractGlobalStyle />{children}</Providers>");
    // a registry the root layout does not use around children: printed
    const elsewhere = appRouter({ "lib/registry.tsx": registry });
    const r = await init(elsewhere);
    expect(rd(elsewhere, "app/layout.tsx")).toBe(LAYOUT);
    expect(r.out).toContain("<RefractGlobalStyle />");
  });
  it("with css listed too: theme.css in the layout, the registry without GlobalStyle, one line", async () => {
    const dir = appRouter();
    const r = await init(dir, "css,styled-components");
    expect(rd(dir, "app/layout.tsx")).toContain("theme.css");
    expect(rd(dir, "app/layout.tsx")).toContain("<RefractRegistry>{children}</RefractRegistry>");
    expect(rd(dir, "app/refract-registry.tsx")).not.toContain("GlobalStyle");
    expect(r.out.split("\n").filter((l) => l.includes("<GlobalStyle />"))).toHaveLength(1);
    await rerun(dir, "css,styled-components");
    // css dropped later: GlobalStyle is added inside the registry
    writeFileSync(join(dir, "refract.config.ts"), 'export default { adapters: ["styled-components"] };\n');
    const again = await init(dir, undefined);
    expect(rd(dir, "app/layout.tsx")).toContain("<RefractRegistry><RefractGlobalStyle />{children}</RefractRegistry>");
    expect(again.out).toContain("remove");
  });
  it("a layout init can't edit: the lines are printed and the layout untouched; the next run says the same", async () => {
    const layout = 'export default function RootLayout({ children }) {\n  return children;\n}\n';
    const dir = appRouter({ "app/layout.tsx": layout });
    for (const run_ of [1, 2]) {
      const r = await init(dir);
      expect(rd(dir, "app/layout.tsx"), String(run_)).toBe(layout);
      expect(r.out, String(run_)).toContain("<RefractRegistry>{children}</RefractRegistry>");
    }
  });
});

const APP = 'import type { AppProps } from "next/app";\nimport "../styles.css";\n\nexport default function App({ Component, pageProps }: AppProps) {\n  return <Component {...pageProps} />;\n}\n';
const pages = (more: Files = {}): string => project(undefined, { "package.json": nextPkg(), "next.config.ts": NEXT_TS, "tsconfig.json": TSCONFIG, "pages/_app.tsx": APP, "styles.css": ".a { margin: 0 }\n", "pages/index.tsx": "export default () => null;\n", ...more });

describe("init --adapter styled-components: Next pages router", () => {
  it("_app renders GlobalStyle, a missing _document is written with ServerStyleSheet, the compiler option; nothing to do after", async () => {
    const dir = pages();
    await init(dir);
    expect(rd(dir, "pages/_app.tsx")).toContain("return <><GlobalStyle /><Component {...pageProps} /></>;");
    expect(rd(dir, "pages/_app.tsx")).toContain(`import { GlobalStyle } from "${STYLED}";`);
    expect(rd(dir, "pages/_document.tsx")).toContain("ServerStyleSheet");
    expect(rd(dir, "next.config.ts")).toContain("styledComponents: true");
    await rerun(dir);
  });
  it("a provider around Component; an arrow body", async () => {
    const dir = pages({ "pages/_app.tsx": 'import { Provider } from "../p";\n\nconst App = ({ Component, pageProps }) => (\n  <Provider>\n    <Component {...pageProps} />\n  </Provider>\n);\nexport default App;\n' });
    await init(dir);
    expect(rd(dir, "pages/_app.tsx")).toContain("=> (\n  <>\n    <GlobalStyle />\n    <Provider>\n      <Component {...pageProps} />\n    </Provider>\n  </>\n);");
  });
  it("a class _app is left, with the lines to add", async () => {
    const app = 'import App from "next/app";\nexport default class MyApp extends App {\n  render() {\n    const { Component, pageProps } = this.props;\n    return <Component {...pageProps} />;\n  }\n}\n';
    const dir = pages({ "pages/_app.tsx": app });
    const r = await init(dir);
    expect(rd(dir, "pages/_app.tsx")).toBe(app);
    expect(r.out).toContain("<GlobalStyle />");
  });
  it("no _app: one is written", async () => {
    const dir = pages();
    rmSync(join(dir, "pages", "_app.tsx"));
    await init(dir);
    expect(rd(dir, "pages/_app.tsx")).toContain("<GlobalStyle />");
  });
});

describe("init --adapter styled-components: monorepo and other frameworks", () => {
  const app = (config: string): string => {
    const root = project(undefined, { "package.json": '{"name":"acme","private":true,"workspaces":["apps/*","packages/*"]}', "packages/ui/package.json": '{"name":"@acme/ui","version":"1.0.0"}' });
    project(undefined, { "package.json": reactPkg("web"), "vite.config.ts": VITE_CONFIG, "index.html": "<html></html>", "src/main.tsx": STRICT, "tsconfig.json": '{ "include": ["src"] }\n', ...(config !== "" && { "refract.config.ts": config }) }, join(root, "apps", "web"));
    return root;
  };
  it("init run in an app folder of a workspace wires the app", async () => {
    const root = app("");
    const dir = join(root, "apps", "web");
    await init(dir);
    expect(rd(dir, "src/main.tsx")).toContain("<GlobalStyle />");
  });
  it("--app with a config that lists it: the app's own dependencies are installed and its root is wired", async () => {
    const root = app('export default { themes: [{ theme: "../../packages/ui/theme.ts" }], adapters: ["styled-components"] };\n');
    const r = await run(root, ["init", "--theme", "packages/ui", "--app", "apps/web"]);
    expect(r.code, r.out + r.err).toBe(0);
    const dir = join(root, "apps", "web");
    expect(rd(dir, "src/main.tsx")).toContain("<GlobalStyle />");
    expect(rd(dir, "src/main.tsx")).not.toContain("theme.css");
    expect(r.calls.map((c) => c.join(" ")).filter((c) => c.includes("styled-components"))).toEqual(["npm install -D -w apps/web @refractkit/core@^0.2.0 @refractkit/css@^0.2.0 @refractkit/styled-components@^0.2.0 @refractkit/vite@^0.2.0", "npm install -w apps/web styled-components@^6.4.0"]);
  });
  it("a library or a plain page: the lines are printed, with no word about a missing css adapter", async () => {
    const dir = project(undefined, { "package.json": '{"name":"acme-kit","exports":"./x.js","peerDependencies":{"react":"^19.0.0"}}' });
    const r = await init(dir);
    expect(r.out).toContain("<GlobalStyle />");
    expect(r.out).not.toContain("no css adapter");
  });
  it("the usage names it", async () => {
    const r = await run(project(undefined, { "package.json": '{"name":"a-b"}' }), ["init", "--adapter", "swift"]);
    expect(r.err).toContain("styled-components");
    expect(r.code).toBe(2);
  });
});

describe("init --adapter styled-components: a theme that wraps a library", () => {
  it("the library the app lacks is named after the first build", async () => {
    const theme = 'export default { colors: { ink: "#111111" }, components: { sheet: { parts: { root: { element: { import: "@radix-ui/react-dialog", export: "Content", component: "Dialog" }, css: { color: "#111111" } } } } } };\n';
    const r = await init(vite(STRICT, "tsx", { "theme.ts": theme }));
    expect(r.out).toContain("your theme's parts wrap @radix-ui/react-dialog");
  });
});

// ---- step 205b: the fixes of the blind review ----

/** A strict type check of `files`, with the real types of next, react and styled-components (borrowed from the packages of this repository that have them). */
const typeErrors = (dir: string, files: string[]): string[] => {
  const from: Record<string, string> = { next: "next", react: "next", "@types/react": "next", "styled-components": "next", "@types/node": "refract" };
  for (const [name, pkg] of Object.entries(from)) {
    const to = join(dir, "node_modules", name);
    mkdirSync(dirname(to), { recursive: true });
    if (!existsSync(to)) symlinkSync(join(PKG, "..", pkg, "node_modules", name), to, "dir");
  }
  const program = ts.createProgram(
    files.map((f) => join(dir, f)),
    { strict: true, noEmit: true, skipLibCheck: true, esModuleInterop: true, jsx: ts.JsxEmit.Preserve, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, types: [] },
  );
  return ts.getPreEmitDiagnostics(program).map((d) => `${d.file?.fileName.split("/").pop() ?? ""}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
};
const HTML = "    <Html>\n      <Head />\n      <body>\n        <Main />\n        <NextScript />\n      </body>\n    </Html>\n";
const DOC_IMPORT = 'import { Html, Head, Main, NextScript } from "next/document";\n';
const FN_DOC = `${DOC_IMPORT}\nexport default function Document() {\n  return (\n${HTML}  );\n}\n`;
const CLASS_DOC = `import Document, { Html, Head, Main, NextScript } from "next/document";\n\nexport default class MyDocument extends Document {\n  render() {\n    return (\n${HTML}    );\n  }\n}\n`;

describe("205b: an existing _document with no getInitialProps is edited", () => {
  it("a function: the imports and `getInitialProps` after it, typed; it type-checks and a second run is nothing to do", async () => {
    const dir = pages({ "pages/_document.tsx": FN_DOC });
    await init(dir);
    const doc = rd(dir, "pages/_document.tsx");
    expect(doc).toContain('import { ServerStyleSheet } from "styled-components";');
    expect(doc).toContain('import NextDocument, { type DocumentContext } from "next/document";');
    expect(doc.indexOf("Document.getInitialProps = async (ctx: DocumentContext) => {")).toBeGreaterThan(doc.indexOf("<NextScript />"));
    expect(doc).toContain("await NextDocument.getInitialProps(ctx)");
    expect(typeErrors(dir, ["pages/_document.tsx"])).toEqual([]);
    await rerun(dir);
  });
  it("a class: the static method is its first member, typed", async () => {
    const dir = pages({ "pages/_document.tsx": CLASS_DOC });
    await init(dir);
    const doc = rd(dir, "pages/_document.tsx");
    expect(doc).toContain("extends Document {\n  static async getInitialProps(ctx: DocumentContext) {");
    expect(doc).toContain('import type { DocumentContext } from "next/document";');
    expect(typeErrors(dir, ["pages/_document.tsx"])).toEqual([]);
    await rerun(dir);
  });
  it("JavaScript, a named function exported below: no types; a .ts document holds no JSX", async () => {
    const js = pages({ "pages/_document.js": `${DOC_IMPORT}\nfunction Doc() {\n  return (\n${HTML}  );\n}\n\nexport default Doc;\n` });
    rmSync(join(js, "tsconfig.json"));
    await init(js);
    expect(rd(js, "pages/_document.js")).toContain("Doc.getInitialProps = async (ctx) => {");
    expect(rd(js, "pages/_document.js")).not.toContain("DocumentContext");
    const plain = 'import { createElement } from "react";\nimport { Html, Head, Main, NextScript } from "next/document";\n\nexport default function Document() {\n  return createElement(Html, null, createElement(Head), createElement("body", null, createElement(Main), createElement(NextScript)));\n}\n';
    const dir = pages({ "pages/_document.ts": plain });
    await init(dir);
    expect(rd(dir, "pages/_document.ts")).toContain("sheet.collectStyles(createElement(App, props))");
    expect(typeErrors(dir, ["pages/_document.ts"])).toEqual([]);
  });
  it("another shape is left, the lines are a warning that --json counts, and pasted they type-check: both forms", async () => {
    const fnDoc = `${DOC_IMPORT}\nfunction Document() {\n  return (\n${HTML}  );\n}\n\nconst wrap = <T,>(x: T): T => x;\nexport default wrap(Document);\n`;
    const classDoc = `import Base, { Html, Head, Main, NextScript } from "next/document";\n\nclass Mine extends Base {\n  render() {\n    return (\n${HTML}    );\n  }\n}\n\nexport default Object.assign(Mine, {});\n`;
    for (const [before, form] of [[fnDoc, "fn"], [classDoc, "class"]] as const) {
      const dir = pages({ "pages/_document.tsx": before });
      const r = await run(dir, ["init", "--adapter", "styled-components", "--json"]);
      expect(rd(dir, "pages/_document.tsx"), form).toBe(before);
      const json = (JSON.parse(r.out) as R)["result"] as R;
      expect(json["warnings"], form).toBe(1);
      const what = (json["changes"] as R[]).find((c) => c["kind"] === "warn" && String(c["what"]).includes("_document"))!["what"] as string;
      expect(what, form).toContain("no styles until");
      const block = what.split("\n").slice(1).map((l) => l.slice(6));
      const gap = block.indexOf("");
      const [head, method] = [block.slice(0, gap).join("\n"), block.slice(gap + 1).join("\n")];
      const pasted = `${head}\n${form === "fn" ? `${before}\n${method}\n` : before.replace("extends Base {\n", `extends Base {\n${method}\n`)}`;
      writeFileSync(join(dir, "pages", "_document.tsx"), pasted);
      expect(typeErrors(dir, ["pages/_document.tsx"]), `${form}\n${pasted}`).toEqual([]);
    }
  });
  it("a _document with a getInitialProps of its own is left and warned about; one with ServerStyleSheet is kept, not told to add it again", async () => {
    const own = CLASS_DOC.replace("  render() {", "  static async getInitialProps(ctx: any) {\n    return Document.getInitialProps(ctx);\n  }\n  render() {");
    const dir = pages({ "pages/_document.tsx": own });
    const r = await init(dir);
    expect(rd(dir, "pages/_document.tsx")).toBe(own);
    expect(r.out).toContain("warning   pages/_document.tsx");
    const has = `import { ServerStyleSheet } from "styled-components";\n${FN_DOC}`;
    const kept = pages({ "pages/_document.tsx": has });
    const k = await init(kept);
    expect(rd(kept, "pages/_document.tsx")).toBe(has);
    expect(k.out).toMatch(/keep +pages\/_document\.tsx +\(ServerStyleSheet present\)/);
    expect(k.out).not.toContain("warning   ");
  });
});

const body = (inner: string, top = ""): string => LAYOUT.replace("export default function", `${top}export default function`).replace("<body>{children}</body>", `<body>${inner}</body>`);

describe("205b: the registry goes around everything in <body>", () => {
  it("a header beside <main>{children}</main>", async () => {
    const dir = appRouter({ "app/layout.tsx": body("\n        {/* top */}\n        <Header />\n\n        <main>{children}</main>\n      ") });
    const r = await init(dir);
    expect(rd(dir, "app/layout.tsx")).toContain("<body>\n        <RefractRegistry>\n          {/* top */}\n          <Header />\n\n          <main>{children}</main>\n        </RefractRegistry>\n      </body>");
    expect(r.out).toContain("around everything in <body>");
    await rerun(dir);
  });
  it("providers around both; one line; two {children} in one body; a template literal is not indented", async () => {
    const providers = appRouter({ "app/layout.tsx": body("\n        <Providers>\n          <Header />\n          <main>{children}</main>\n        </Providers>\n      ") });
    await init(providers);
    expect(rd(providers, "app/layout.tsx")).toContain("<body>\n        <RefractRegistry>\n          <Providers>\n            <Header />");
    const line = appRouter({ "app/layout.tsx": body("<Header /> <main>{children}</main>") });
    await init(line);
    expect(rd(line, "app/layout.tsx")).toContain("<body><RefractRegistry><Header /> <main>{children}</main></RefractRegistry></body>");
    const two = appRouter({ "app/layout.tsx": body("{children}<footer>{children}</footer>") });
    await init(two);
    expect(rd(two, "app/layout.tsx")).toContain("<body><RefractRegistry>{children}<footer>{children}</footer></RefractRegistry></body>");
    const literal = appRouter({ "app/layout.tsx": body("\n        <pre>{`a\nb`}</pre>\n        <main>{children}</main>\n      ") });
    await init(literal);
    expect(rd(literal, "app/layout.tsx")).toContain("{`a\nb`}");
  });
  it("comments beside {children} alone: the result stays as small as before", async () => {
    const dir = appRouter({ "app/layout.tsx": body("\n        {/* app */}\n        {children}\n      ") });
    await init(dir);
    expect(rd(dir, "app/layout.tsx")).toContain("<body>\n        {/* app */}\n        <RefractRegistry>{children}</RefractRegistry>\n      </body>");
  });
  it("two returns with their own <body>, or none: the line is printed and says what goes unstyled", async () => {
    for (const layout of [
      "export default function RootLayout({ children, x }) {\n  if (x) return (\n    <html><body>{children}</body></html>\n  );\n  return (\n    <html><body><b />{children}</body></html>\n  );\n}\n",
      "export default function RootLayout({ children }) {\n  return (\n    <html><Body>{children}</Body></html>\n  );\n}\n",
    ]) {
      const dir = appRouter({ "app/layout.tsx": layout });
      const r = await init(dir);
      expect(rd(dir, "app/layout.tsx")).toBe(layout);
      expect(r.out).toContain("components outside it get no server styles");
    }
  });
  it("a tag written in a string is not the layout's", async () => {
    const note = 'const note = "<html><body>{children}</body></html> <RefractRegistry>";\n\n';
    const dir = appRouter({ "app/layout.tsx": body("{children}", note) });
    await init(dir);
    const layout = rd(dir, "app/layout.tsx");
    expect(layout).toContain(note);
    expect(layout).toContain('<html lang="en">\n      <body><RefractRegistry>{children}</RefractRegistry></body>');
    const vit = vite(`${STRICT}console.log("calling .render( now <GlobalStyle />")\n`);
    await init(vit);
    expect(rd(vit, "src/main.tsx")).toContain("<GlobalStyle />\n    <App />");
  });
});

describe("205b: compiler.styledComponents goes into the config itself", () => {
  const config = async (text: string): Promise<{ text: string; out: string }> => {
    const dir = appRouter({ "next.config.ts": text });
    const r = await init(dir);
    return { text: rd(dir, "next.config.ts"), out: r.out };
  };
  it("never into a plugin's own options, never into an object inside a function", async () => {
    const inline = await config("const config = {};\nexport default a(b({ x: 1 })(config));\n");
    expect(inline.text).not.toContain("styledComponents");
    expect(inline.out).toContain("compiler: { styledComponents: true }");
    const inner = await config("function f() {\n  const nextConfig = { a: 1 };\n  return nextConfig;\n}\nconst nextConfig = { b: 2 };\nexport default nextConfig;\n");
    expect(inner.text).toContain("const nextConfig = { a: 1 };");
    expect(inner.text).toContain("const nextConfig = { b: 2, compiler: { styledComponents: true } };");
  });
  it("wrapped inline, `satisfies`, no semicolon: still edited", async () => {
    for (const t of ["export default withA(withB({ a: 1 }));\n", "export default { a: 1 } satisfies Record<string, unknown>;\n", "const nextConfig = { a: 1 }\n\nexport default nextConfig\n", "export default withA(\n  { a: 1 },\n);\n"]) expect((await config(t)).text, t).toContain("styledComponents: true");
  });
  it("styledComponents: false is reported as switched off", async () => {
    const r = await config("export default { compiler: { styledComponents: false } };\n");
    expect(r.out).toContain("switched off");
    expect(r.out).not.toContain("compiler.styledComponents present");
  });
});

describe("205b: the low findings and the mutations that passed", () => {
  it("a comment holding .render( is not a second call", async () => {
    const dir = vite(`${HEAD}// was: ReactDOM.render(<App />)\n/* root.render(x) */\ncreateRoot(document.body).render(<App />)\n`);
    await init(dir);
    expect(rd(dir, "src/main.tsx")).toContain("render(<><GlobalStyle /><App /></>)");
  });
  it("an edit that would not parse is not written (JSX in a .ts entry)", async () => {
    const dir = vite(STRICT, "ts");
    const r = await init(dir);
    expect(rd(dir, "src/main.ts")).toBe(STRICT);
    expect(r.out).toContain("would not parse");
  });
  it("CRLF with semicolons: the added import ends with both", async () => {
    const dir = vite("import { createRoot } from 'react-dom/client';\r\nimport App from './App';\r\n\r\ncreateRoot(document.body).render(<App />);\r\n");
    await init(dir);
    const main = rd(dir, "src/main.tsx");
    expect(main).toContain("import { GlobalStyle } from '@refract-theme/styled';\r\n");
    expect(main.replace(/\r\n/g, "")).not.toContain("\n");
  });
  it("the printed line of a file with its own GlobalStyle imports the theme's under another name", async () => {
    const dir = vite("import { createRoot } from 'react-dom/client'\nimport { GlobalStyle } from './global'\ncreateRoot(a).render(<A />)\ncreateRoot(b).render(<B />)\n");
    const r = await init(dir);
    expect(r.out).toContain(`import { GlobalStyle as ThemeGlobalStyle } from "${STYLED}";`);
    expect(r.out).toContain("<ThemeGlobalStyle />");
  });
  it("a kept config that lists only css: css is wired, no styled-components install, no wrong sentence", async () => {
    const dir = vite(STRICT, "tsx", { "refract.config.ts": 'export default { adapters: ["css"] };\n' });
    const r = await init(dir);
    expect(r.out).not.toContain("no css adapter");
    expect(r.out).not.toContain("refract/styled-components/");
    expect(rd(dir, "src/main.tsx")).toContain("theme.css");
    expect(r.calls.flat().filter((a) => a.startsWith("styled-components"))).toEqual([]);
    const json = vite(STRICT, "tsx", { "refract.config.ts": 'export default { adapters: ["json"] };\n' });
    expect((await run(json, ["init", "--adapter", "styled-components", "--dry-run"])).out).toContain("the build writes refract/theme.json");
  });
  it("no React, or React 17: no styled-components install either", async () => {
    const none = project(undefined, { "package.json": '{"name":"acme-web","devDependencies":{"vite":"^8.0.0"}}', "vite.config.ts": VITE_CONFIG, "index.html": "<html></html>", "src/main.ts": "console.log(1)\n" });
    const old = vite(STRICT, "tsx", { "node_modules/react/package.json": '{"name":"react","version":"17.0.2"}' });
    for (const dir of [none, old]) expect((await init(dir)).calls.flat().filter((a) => a.startsWith("styled-components"))).toEqual([]);
  });
  it("the messages: the entry files that were looked for, the css adapter listed too", async () => {
    const dir = vite(STRICT);
    rmSync(join(dir, "src", "main.tsx"));
    expect((await init(dir)).out).toContain("src/main.tsx, .ts, .jsx or .js");
    expect((await init(vite(STRICT), "css,styled-components")).out).toContain("the css adapter is listed too");
  });
  it("the plugin's import stays above the config's JSDoc type", async () => {
    const config = "// @ts-check\n/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\nexport default nextConfig;\n";
    const dir = appRouter({ "next.config.ts": NEXT_TS });
    rmSync(join(dir, "next.config.ts"));
    writeFileSync(join(dir, "next.config.mjs"), config);
    await init(dir);
    expect(rd(dir, "next.config.mjs")).toContain("/** @type {import('next').NextConfig} */\nconst nextConfig");
    expect(rd(dir, "next.config.mjs")).toContain('import { withRefract } from "@refractkit/next";\n\n/** @type');
  });
});
