// The printed module as an app gets it: the build's files written by the package writer into a temp folder's `node_modules` (name `theme-out`, with the `exports` the build gives), styled-components and React linked
// beside it, loaded by plain Node ESM and rendered with `react-dom/server` and `ServerStyleSheet`. The CSS stylis injected comes back read as rules (`sheetOf`).
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { packageFiles } from "@refractkit/core/build";
import { sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import type { Sheet } from "@theme-registry/theme-fixtures/rules-of";
import type { R } from "./built.js";

export const PACKAGE = "theme-out";
const require = createRequire(import.meta.url);

export interface App {
  root: string;
  /** The printed package's folder. */
  folder: string;
  /** Writes a file of the app and runs it with Node. */
  node(file: string, source: string): { status: number | null; stdout: string; stderr: string };
  remove(): void;
}

/** An app with the build's package installed. `instances` are the config's, in order; `styledComponents` puts another copy (a stub) where the real one is linked. */
export function appOf(result: R, instances: readonly R[], styledComponents: Record<string, string> | string = "styled-components"): App {
  // a theme the build refused prints no package: said here, not as a missing module later
  const refused = (result["messages"] as R[]).filter((m) => m["level"] === "error");
  if (refused.length > 0) throw new Error(refused.map((m) => `${m["path"]}: ${m["problem"]} (${m["fix"]})`).join("\n"));
  const root = mkdtempSync(join(tmpdir(), "refract-styled-"));
  const modules = join(root, "node_modules");
  const folder = join(modules, PACKAGE);
  const write = (path: string, contents: string | Uint8Array): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  };
  const config = { themes: [], adapters: instances.map((a, i) => ({ name: a["name"] ?? (a["use"] === "styled-components" ? "styled" : a["use"]), use: a["use"], subpath: a["out"] ?? (instances.findIndex((b) => b["use"] === a["use"]) === i ? "" : a["name"]) })) };
  const theme = { name: "theme", packageDir: PACKAGE, linked: true, alias: PACKAGE };
  const written = packageFiles(result as never, config as never, theme as never);
  if (written.messages.length > 0) throw new Error(JSON.stringify(written.messages));
  for (const [path, contents] of Object.entries(written.files)) write(join(folder, path), contents);
  mkdirSync(join(modules, "@types"), { recursive: true });
  for (const name of ["react", "react-dom", "@types/react"]) symlinkSync(dirname(require.resolve(`${name}/package.json`)), join(modules, name), "junction");
  // an installed copy by its name (`styled-components-floor` is the lowest version the adapter takes), or the files of a stand-in
  if (typeof styledComponents === "string") symlinkSync(dirname(require.resolve(`${styledComponents}/package.json`)), join(modules, "styled-components"), "junction");
  else for (const [path, contents] of Object.entries(styledComponents)) write(join(modules, "styled-components", path), contents);
  write(join(root, "package.json"), '{ "name": "app", "private": true, "type": "module" }');
  return {
    root,
    folder,
    node(file, source) {
      write(join(root, file), source);
      return spawnSync(process.execPath, [file], { cwd: root, encoding: "utf8" });
    },
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}

/**
 * Renders a page on the server. `page` is the source of an expression over `styled` (the printed module), `sc` (styled-components' namespace), `component` (its `styled` function) and `h` (`createElement`).
 */
export function render(app: App, page: string): { html: string; css: Sheet; text: string; stderr: string } {
  const run = app.node(
    "page.mjs",
    `import * as styled from "${PACKAGE}/styled";
import * as sc from "styled-components";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
const component = sc.default.default ?? sc.default;
const sheet = new sc.ServerStyleSheet();
const html = renderToString(sheet.collectStyles(${page}));
process.stdout.write(JSON.stringify({ html, tags: sheet.getStyleTags() }));
`,
  );
  if (run.status !== 0) throw new Error(run.stderr);
  const { html, tags } = JSON.parse(run.stdout) as { html: string; tags: string };
  const text = tags.replace(/<\/?style[^>]*>/g, "");
  const css = sheetOf(text);
  // styled-components keeps its own registry in the sheet as `data-styled` blocks: they are no rules
  return { html, text, stderr: run.stderr, css: { ...css, rules: css.rules.filter((r) => !r.selector.startsWith("data-styled")) } };
}
