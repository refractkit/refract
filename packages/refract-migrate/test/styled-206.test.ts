// Step 206: `refract migrate` of a project on 0.1's styled-components. The instance is written live, and every line the report proposes for the fixture is pasted into its files, which then type-check
// against the written output and render on the server.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { allowsLess } from "../src/config.ts";
import type { ReportItem } from "../src/index.ts";

const PKG = join(__dirname, "..");
const PACKAGES = join(PKG, "..");
const SC = join(PACKAGES, "refract-styled-components/node_modules");
const ts = createRequire(join(SC, "typescript/package.json"))("typescript") as typeof import("typescript");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const node = (dir: string, bin: string, ...args: string[]) => spawnSync(process.execPath, [join(PACKAGES, bin), ...args], { cwd: dir, encoding: "utf8" });

function project(edit?: (dir: string) => void, range = "^6.1.0"): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-styled-"));
  made.push(dir);
  cpSync(join(__dirname, "fixtures/app-styled"), dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module", dependencies: { "styled-components": range } }));
  for (const d of ["@theme-registry", "@refractkit", "@types"]) mkdirSync(join(dir, "node_modules", d), { recursive: true });
  for (const n of ["refract", "refract-css", "refract-styled-components"]) symlinkSync(join(PACKAGES, n), join(dir, "node_modules/@theme-registry", n), "dir");
  for (const [n, folder] of [["core", "refract"], ["css", "refract-css"], ["styled-components", "refract-styled-components"]] as const) symlinkSync(join(PACKAGES, folder), join(dir, "node_modules/@refractkit", n), "dir");
  for (const n of ["styled-components", "react", "react-dom", "@types/react", "@types/node"]) symlinkSync(join(SC, n), join(dir, "node_modules", n), "dir");
  edit?.(dir);
  return dir;
}

interface Run {
  dir: string;
  items: ReportItem[];
  report: string;
  status: number | null;
  output: string;
}
function migrate(dir: string): Run {
  const r = node(dir, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts", "--json", "--scan", "src/**/*");
  expect(r.status, r.stderr + r.stdout).toBe(0);
  const items = (JSON.parse(r.stdout) as { result: { items: ReportItem[] } }).result.items;
  const b = node(dir, "refract/dist/cli/bin.cjs", "build");
  return { dir, items, report: read(dir, "migrate-report.md"), status: b.status, output: b.stderr + b.stdout };
}

const places = (items: readonly ReportItem[]) => items.filter((i) => i.kind === "call-site" && i.source.line !== undefined).map((i) => ({ file: i.source.file!, line: i.source.line!, path: i.path, said: i.what.slice(i.what.indexOf("In 0.2: ") + 8) }));
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The app's files with each line the report proposes put where it says, as a reader of the report would. */
function paste(run: Run, skip: readonly string[] = []): void {
  const all = places(run.items).filter((p) => !skip.includes(p.file));
  for (const file of new Set(all.map((p) => p.file))) {
    const lines: (string | undefined)[] = read(run.dir, file).split("\n");
    const added: string[] = [];
    for (const p of all.filter((x) => x.file === file)) {
      const k = p.line - 1;
      const addLine = /^add `([\s\S]*)` to the file's imports$/.exec(p.said);
      const swapped = /^write `([\s\S]*)` in place of this import$/.exec(p.said);
      const written = /^write `([^`]*)` in place of `([^`]*)`/.exec(p.said);
      if (addLine !== null) added.push(addLine[1]!);
      else if (swapped !== null) lines[k] = swapped[1]!;
      else if (p.said.startsWith("delete this import")) lines[k] = undefined;
      else if (p.said.startsWith("delete `")) lines[k] = lines[k]!.replace("<GlobalStyle />", "");
      else if (written !== null) {
        const at = new RegExp(`(?<![\\w$.])${escape(written[2]!)}(?![\\w$])`);
        expect(lines[k], `${file}:${p.line} ${p.said}`).toMatch(at);
        lines[k] = lines[k]!.replace(at, () => written[1]!);
      } else expect(p.path, `${file}:${p.line} has no line to paste: ${p.said}`).toBe("calls.global-style");
    }
    writeFileSync(join(run.dir, file), [...added, ...lines.filter((l) => l !== undefined)].join("\n"));
  }
}

/** Type errors of `files` against the written output, with the alias the report names. */
function types(dir: string, out: string, files: readonly string[]): string[] {
  const program = ts.createProgram(files.map((f) => join(dir, f)), {
    strict: true,
    noEmit: true,
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    allowArbitraryExtensions: true,
    noUncheckedSideEffectImports: false,
    skipLibCheck: true,
    types: ["node"],
    typeRoots: [join(dir, "node_modules/@types")],
    baseUrl: dir,
    paths: { "@refract-theme": [`${out}/index`], "@refract-theme/*": [`${out}/*`] },
  });
  return ts.getPreEmitDiagnostics(program).map((d) => `${d.file === undefined ? "" : `${relative(dir, d.file.fileName)}:${d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1} `}${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
}

/** `entry`'s `App` rendered on the server: the markup and the styles styled-components collected. */
function render(dir: string, out: string, files: readonly string[], entry: string): { html: string; css: string } {
  const dist = join(dir, "dist-test");
  rmSync(dist, { recursive: true, force: true });
  const walk = (d: string): string[] => readdirSync(join(dir, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /(?<!\.d)\.[tj]sx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const file of [...walk(out), ...files]) {
    const to = join(dist, file.replace(/\.[tj]sx?$/, ".mjs"));
    mkdirSync(dirname(to), { recursive: true });
    const js = ts.transpileModule(read(dir, file), { fileName: file, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, verbatimModuleSyntax: false } }).outputText;
    writeFileSync(
      to,
      // Node reads the library's CommonJS build, whose default is the module: a bundler gives the app `styled`
      js.replace(/import styled(?:, \{([^}]*)\})? from "styled-components";/, (_, rest?: string) => `import { styled${rest === undefined ? "" : `,${rest}`} } from "styled-components";`).replace(/((?:from|import)\s*)(["'])([^"']+)\2/g, (all, lead: string, q: string, spec: string) => {
        if (spec.endsWith(".css")) return `${lead}${q}data:text/javascript,${q}`;
        const base = spec.startsWith("@refract-theme/") ? join(dir, out, spec.slice(15)) : spec.startsWith(".") ? join(dir, dirname(file), spec) : undefined;
        if (base === undefined) return all;
        const found = ["", ".ts", ".tsx", ".js", "/index.ts", "/index.js"].map((e) => base.replace(/\.js$/, "") + e).find((f) => /\.[tj]sx?$/.test(f) && existsSync(f));
        if (found === undefined) throw new Error(`${file} imports ${spec}`);
        const rel = relative(dirname(to), join(dist, relative(dir, found).replace(/\.[tj]sx?$/, ".mjs")));
        return `${lead}${q}${rel.startsWith(".") ? rel : `./${rel}`}${q}`;
      }),
    );
  }
  writeFileSync(
    join(dist, "run.mjs"),
    `import { createElement as h } from "react";\nimport { renderToString } from "react-dom/server";\nimport { ServerStyleSheet } from "styled-components";\nimport { App } from "./${entry.replace(/\.tsx?$/, ".mjs")}";\nconst sheet = new ServerStyleSheet();\nconst html = renderToString(sheet.collectStyles(h(App)));\nprocess.stdout.write(JSON.stringify({ html, css: sheet.getStyleTags() }));\n`,
  );
  const r = spawnSync(process.execPath, [join(dist, "run.mjs")], { cwd: dir, encoding: "utf8" });
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout) as { html: string; css: string };
}

/** `Gone.tsx` holds the usages that have no 0.2 line. */
const APP = ["src/App.tsx", "src/Card.tsx", "src/Tools.tsx"];
const OUT = "generated/sc";

describe("206. a project on 0.1's styled-components, the only target", () => {
  let run: Run;
  beforeAll(() => {
    run = migrate(project());
  });

  it("writes the instance live, says what to install and mount, and the config builds styled/", () => {
    const config = read(run.dir, "refract.config.ts");
    expect(config).toContain('use: "styled-components"');
    expect(config).toContain("js: false");
    expect(config).not.toContain("//     {");
    expect(run.status, run.output).toBe(0);
    for (const f of ["index.ts", "styles.ts", "default-theme.ts", "components/button.ts"]) expect(existsSync(join(run.dir, OUT, "styled", f)), f).toBe(true);
    // the adapter is linked in, so it is not named to install
    expect(run.report).not.toContain("npm install -D @refractkit/styled-components");
    expect(run.report).toContain("npm install styled-components@^6.4.0");
    expect(run.report).toContain('render <GlobalStyle /> from "@refract-theme/styled" once');
    expect(run.report).toContain('"@refract-theme/*": ["./generated/sc/*"]');
    expect(run.report).not.toContain("commented out (not built yet)");
    // the renamed files are the ones written
    expect(run.report).toContain("styled/default-theme.ts");
    expect(run.report).not.toContain("styled/index.js");
  });

  it("names the exact line of each usage", () => {
    const said = places(run.items).map((p) => `${p.file}:${p.line} ${p.said}`).join("\n");
    for (const s of [
      "write `vars.colors.brand.base` in place of `theme.colors.brand`",
      "write `Number(theme.typography.fontWeight.bold)` in place of `theme.typography.fontWeightBold`",
      "write `vars.colors.brand.text` in place of `props.theme.colors.brandText`",
      "write `buttonStyles.loud()` in place of `componentsButtonLoud`",
      'write `pillStyles.root({ kind: "soft" })` in place of `recipes.components.pill.soft`',
      'write `chipStyles.root({ size: "lg" })` in place of `R.componentsChipRootSizeLg`',
      "write `dropdownMenuStyles.root()` in place of `R.componentsDropdownMenuItem`",
      'write `mixins.typography("text.label")` in place of `typographyTextLabel`',
      'write `media.up("md")` in place of `media.md.min`',
      "write `css` in place of `media.lg.max`",
      'write `media.only("sm")` in place of `media.sm.exact`',
      'write `media.down("md")` in place of `media.max("sm")`',
      'write `media.between("sm", "lg")` in place of `theme.media.between("sm", "lg")`',
      "write `mode.theme.dark` in place of `scheme.dark`",
      'write `mix(vars.colors.ink, "white", "87%")` in place of `theme.lighten(theme.colors.ink, 10)`',
      "write `alpha(vars.colors.brand.base, 0.5)` in place of `p.theme.alpha(p.theme.colors.brand, 50)`",
      "write `theme={providerTheme}` in place of `theme={theme}`",
    ])
      expect(said).toContain(s);
    for (const s of ["`colorsSolidBrand`", "`p.theme.modes.dark.colors.brand`", "`theme.colors.brandLighter`", "`theme.colors[name]`", "`const { colors } = theme`", "`setL`", 'orientation: "portrait"', "DefaultTheme"]) expect(said).toMatch(new RegExp(`no 0\\.2 line for [^\\n]*${escape(s)}`));
  });

  it("each proposed line type-checks and renders where the report puts it", () => {
    paste(run, ["src/Gone.tsx"]);
    expect(types(run.dir, OUT, APP)).toEqual([]);
    const { html, css } = render(run.dir, OUT, APP, "src/App.tsx");
    expect(html).toContain("Menu&#x27;s title");
    expect(css).toContain("var(--dt-color-brand)");
    expect(css).toContain("color-mix(in oklch");
    expect(css).toContain("(width >= 768px)");
    expect(css).not.toMatch(/undefined|\[object|NaN|=>/);
  });

  it("the component it offers in place of a styled() that held one recipe, and every fragment of the table, type-check and render", () => {
    const offered = run.items.flatMap((i) => /render (<[^>]+>) where it stands, with import \{ ([^}]+) \}/.exec(i.what)?.slice(1).join("|") ?? []);
    expect(offered.length).toBeGreaterThan(2);
    const table = run.items.find((i) => i.path === "styled.usages")!;
    const recipes = table.entries.flatMap((e) => /^components\S+ → \$\{(.+?)\}(?:, or (<.+>))?$/.exec(e)?.slice(1).join("|") ?? []);
    const names = new Set(["GlobalStyle"]);
    const styled: string[] = [];
    const jsx: string[] = [];
    for (const o of offered) {
      const [tag, imported] = o.split("|") as [string, string];
      names.add(imported.trim());
      jsx.push(tag.replace(/>$/, " />"));
    }
    for (const [k, r] of recipes.entries()) {
      const [fragment, component] = r.split("|") as [string, string | undefined];
      names.add(/^\w+/.exec(fragment)![0]);
      styled.push(`const F${k} = styled.div\`\${${fragment}}\`;`);
      jsx.push(`<F${k} />`);
      if (component !== undefined && component !== "") {
        names.add(/^<(\w+)/.exec(component)![1]!);
        jsx.push(component.replace(/>$/, " />"));
      }
    }
    writeFileSync(join(run.dir, "src/Offered.tsx"), `import styled from "styled-components";\nimport { ${[...names].join(", ")} } from "@refract-theme/styled";\n${styled.join("\n")}\nexport const App = () => (\n  <>\n    <GlobalStyle />\n    ${jsx.join("\n    ")}\n  </>\n);\n`);
    expect(types(run.dir, OUT, ["src/Offered.tsx"])).toEqual([]);
    expect(render(run.dir, OUT, ["src/Offered.tsx"], "src/Offered.tsx").css).toContain("inline-flex");
  });
});

describe("206. with the css adapter listed too", () => {
  let run: Run;
  beforeAll(() => {
    run = migrate(
      project((dir) => {
        const file = join(dir, "theme.config.ts");
        const config = readFileSync(file, "utf8")
          .replace("import ", 'import { createCssAdapter } from "@theme-registry/refract-css";\nimport ')
          .replace('{ name: "sc",', '{ name: "css", adapter: createCssAdapter(), outDir: "generated/css" },\n    { name: "sc",');
        writeFileSync(file, config);
      }),
    );
  });

  it("says to link theme.css and render no GlobalStyle, and that builds and renders", () => {
    expect(run.status, run.output).toBe(0);
    const config = read(run.dir, "refract.config.ts");
    const css = /import "(@refract-theme[^"]*theme\.css)"; once at the app's root and render no <GlobalStyle \/>/.exec(run.report)?.[1];
    expect(css, run.report).toBeDefined();
    expect(run.report).not.toContain("render <GlobalStyle />");
    const [, out] = /"paths": \{ "@refract-theme": \["\.\/([^"]+)\/index"\]/.exec(run.report)!;
    expect(existsSync(join(run.dir, out!, css!.slice("@refract-theme/".length))), `${css} under ${out}\n${config}`).toBe(true);
    paste(run, ["src/Gone.tsx"]);
    const app = read(run.dir, "src/App.tsx");
    expect(app).not.toContain("<GlobalStyle />");
    expect(app).toContain(`import "${css}";`);
    expect(types(run.dir, out!, APP)).toEqual([]);
    expect(render(run.dir, out!, APP, "src/App.tsx").html).toContain("one");
  });
});

describe("206. the styled-components range", () => {
  it("is raised when it allows less than 6.4.0", () => {
    for (const r of ["^6.1.0", "^6", "~6.3.9", ">=5", "*", "5.x || ^6.4.0", "6.0.0 - 6.9.0"]) expect(allowsLess(r, [6, 4, 0]), r).toBe(true);
    for (const r of ["^6.4.0", "~6.4.2", "6.4.0", ">=6.4.0 <7", "^7.0.0", "^6.4.0 || ^7"]) expect(allowsLess(r, [6, 4, 0]), r).toBe(false);
    for (const r of ["workspace:*", "catalog:", "latest"]) expect(allowsLess(r, [6, 4, 0]), r).toBeUndefined();
  });
  it("names the 0.2 adapter to install where it is not installed", () => {
    const dir = project((d) => rmSync(join(d, "node_modules/@refractkit/styled-components")));
    const r = node(dir, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(read(dir, "migrate-report.md")).toContain("npm install -D @refractkit/styled-components");
  });
  it("is left alone when it does not", () => {
    const run = migrate(project(undefined, "^6.4.0"));
    expect(run.report).not.toContain("npm install styled-components@");
  });
});
