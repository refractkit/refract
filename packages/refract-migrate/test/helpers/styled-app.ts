// The made-up apps on 0.1's styled-components output (steps 206, 206b): a copy of a fixture with the packages linked, the migrate run, the report's lines pasted in, a type check and a server render.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterAll, expect } from "vitest";
import type { ReportItem } from "../../src/index.ts";

const TEST = join(__dirname, "..");
const PKG = join(TEST, "..");
const PACKAGES = join(PKG, "..");
const SC = join(PACKAGES, "refract-styled-components/node_modules");
const ts = createRequire(join(SC, "typescript/package.json"))("typescript") as typeof import("typescript");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

export const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
export const node = (dir: string, bin: string, ...args: string[]) => spawnSync(process.execPath, [join(PACKAGES, bin), ...args], { cwd: dir, encoding: "utf8" });

export function project(o: { fixture?: string; edit?: (dir: string) => void; range?: string | null } = {}): string {
  const { fixture = "app-styled", edit, range = "^6.1.0" } = o;
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-styled-"));
  made.push(dir);
  cpSync(join(TEST, "fixtures", fixture), dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module", ...(range !== null && { dependencies: { "styled-components": range } }) }));
  for (const d of ["@theme-registry", "@refractkit", "@types"]) mkdirSync(join(dir, "node_modules", d), { recursive: true });
  for (const n of ["refract", "refract-css", "refract-styled-components"]) symlinkSync(join(PACKAGES, n), join(dir, "node_modules/@theme-registry", n), "dir");
  for (const [n, folder] of [["core", "refract"], ["css", "refract-css"], ["styled-components", "refract-styled-components"]] as const) symlinkSync(join(PACKAGES, folder), join(dir, "node_modules/@refractkit", n), "dir");
  for (const n of ["styled-components", "react", "react-dom", "@types/react", "@types/node"]) symlinkSync(join(SC, n), join(dir, "node_modules", n), "dir");
  edit?.(dir);
  return dir;
}

export interface Run {
  dir: string;
  items: ReportItem[];
  report: string;
  status: number | null;
  output: string;
}
export function migrate(dir: string, scan: readonly string[] = ["--scan", "src/**/*"]): Run {
  const r = node(dir, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts", "--json", ...scan);
  expect(r.status, r.stderr + r.stdout).toBe(0);
  const items = (JSON.parse(r.stdout) as { result: { items: ReportItem[] } }).result.items;
  const b = node(dir, "refract/dist/cli/bin.cjs", "build");
  return { dir, items, report: read(dir, "migrate-report.md"), status: b.status, output: b.stderr + b.stdout };
}

export const places = (items: readonly ReportItem[]) => items.filter((i) => i.kind === "call-site" && i.source.line !== undefined).map((i) => ({ file: i.source.file!, line: i.source.line!, path: i.path, said: i.what.slice(i.what.indexOf("In 0.2: ") + 8) }));
export const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The app's files with each line the report proposes put where it says, as a reader of the report would. */
export function paste(run: Run, files: readonly string[]): void {
  const all = places(run.items).filter((p) => files.includes(p.file) && !/^(?:no 0\.2 line|read here|read through)/.test(p.said) && (p.path !== "calls.global-style" || p.said.startsWith("delete `")));
  for (const file of new Set(all.map((p) => p.file))) {
    const lines: string[] = read(run.dir, file).split("\n");
    const added: string[] = [];
    for (const p of all.filter((x) => x.file === file)) {
      const k = p.line - 1;
      const addLine = /^add `([\s\S]*)` to the file's imports$/.exec(p.said);
      const swapped = /^write `([\s\S]*)` in place of this (?:import|re-export)(?: \(.*\))?$/.exec(p.said);
      const written = /^write `([^`]*)` in place of `([^`]*)`/.exec(p.said);
      if (addLine !== null) added.push(addLine[1]!);
      else if (swapped !== null) lines[k] = swapped[1]!;
      else if (/^delete this (?:import|re-export)/.test(p.said)) lines[k] = "";
      else if (p.said.startsWith("delete `")) lines[k] = lines[k]!.replace("<GlobalStyle />", "");
      else if (written !== null) {
        const at = new RegExp(`(?<![\\w$.])${escape(written[2]!)}(?![\\w$])`);
        expect(lines[k], `${file}:${p.line} ${p.said}`).toMatch(at);
        lines[k] = lines[k]!.replace(at, () => written[1]!);
      } else expect.fail(`${file}:${p.line} has no line to paste: ${p.said}`);
    }
    writeFileSync(join(run.dir, file), (added.length > 0 ? `${added.join(" ")} ` : "") + lines.join("\n"));
  }
}

/** Type errors of `files` against the written output, with the alias the report names. */
export function types(dir: string, out: string, files: readonly string[]): string[] {
  const program = ts.createProgram(files.map((f) => join(dir, f)), {
    strict: true,
    allowJs: true,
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
export function render(dir: string, out: string, files: readonly string[], entry: string): { html: string; css: string } {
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
        const found = ["", ".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.js"].map((e) => base.replace(/\.js$/, "") + e).find((f) => /\.[tj]sx?$/.test(f) && existsSync(f));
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

