#!/usr/bin/env node
// Writes docs/reference/messages.md from the library's message registry (packages/refract/src/core/messages/codes.ts) and the text table of scripts/messages-text.mjs.
//   node scripts/messages-docs.mjs            writes the page
//   node scripts/messages-docs.mjs --check    exits 1 when the page is not what the registry and the table give (docs-check runs this)
// It fails (exit 1, nothing written) when a registry code has no row, a row names no code, a row has no text or no page, or a page or anchor is not in docs/.
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const ts = require("typescript");
export const MESSAGES_PAGE = "reference/messages.md";

const AREA_TEXT = {
  shape: "The form of a key or a value",
  ref: "References between tokens",
  name: "Names",
  condition: "Conditions",
  cascade: "Which rule wins",
  value: "Values and functions",
  merge: "Child themes",
  build: "The build of a whole theme",
  adapter: "Adapters",
  config: "The config file and the theme list",
  project: "The committed output",
  check: "The check command",
  lint: "Lint",
  cli: "The command line",
};

const slug = (h) => h.toLowerCase().replace(/`/g, "").replace(/[^a-z0-9 _-]/g, "").trim().replace(/ /g, "-");
const anchorsOf = (text) => {
  const set = new Set();
  for (const m of text.matchAll(/^#{1,6} (.+)$/gm)) set.add(slug(m[1]));
  for (const m of text.matchAll(/<a id="([^"]+)"/g)) set.add(m[1]);
  return set;
};

async function loadCodes() {
  const out = mkdtempSync(join(tmpdir(), "messages-docs-"));
  try {
    writeFileSync(join(out, "package.json"), '{"type":"module"}');
    const src = readFileSync(join(REPO, "packages/refract/src/core/messages/codes.ts"), "utf8");
    writeFileSync(join(out, "codes.js"), ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^import .*$/m, ""));
    return (await import(pathToFileURL(join(out, "codes.js")).href)).CODES;
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** The page text, or { problems }. */
export async function buildPage(root = REPO) {
  const CODES = await loadCodes();
  const { TEXT, PAGES, PACKAGE_AREAS, PACKAGE_TEXT } = await import(pathToFileURL(join(REPO, "scripts/messages-text.mjs")).href);
  const problems = [];
  const cache = new Map();
  const anchors = (file) => {
    if (!cache.has(file)) cache.set(file, existsSync(join(root, "docs", file)) ? anchorsOf(readFileSync(join(root, "docs", file), "utf8")) : null);
    return cache.get(file);
  };
  for (const c of Object.keys(CODES)) if (!TEXT[c]) problems.push(`the code ${c} has no row in scripts/messages-text.mjs`);
  for (const c of Object.keys(TEXT)) if (!CODES[c]) problems.push(`scripts/messages-text.mjs has a row for ${c}, which is not in the registry`);
  const rows = {};
  for (const [c, info] of Object.entries(CODES)) {
    const t = TEXT[c];
    if (!t) continue;
    const [when, fix, key] = t;
    if (!when || !fix) problems.push(`the row of ${c} has no text`);
    const target = PAGES[key];
    if (!target) {
      problems.push(`the row of ${c} names the page key "${key}", which is not in PAGES`);
      continue;
    }
    const [file, hash] = target.split("#");
    const a = anchors(file);
    if (a === null) problems.push(`the page of ${c} (docs/${file}) does not exist`);
    else if (hash && !a.has(hash)) problems.push(`the page of ${c} names #${hash}, which docs/${file} does not have`);
    (rows[info.area] ??= []).push({ code: c, level: info.level, fixable: info.fixable, when, fix, link: `[${file.replace(/\.md$/, "").split("/").pop().replace(/-/g, " ")}](../${target})` });
  }
  // the adapter packages' own codes: read from each package's source
  const pkgRows = {};
  const walk = (d, acc = []) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p, acc);
      else if (p.endsWith(".ts") && !p.endsWith(".d.ts")) acc.push(p);
    }
    return acc;
  };
  for (const [prefix, area] of Object.entries(PACKAGE_AREAS)) {
    const dir = join(REPO, area.dir);
    const found = new Set();
    for (const f of walk(dir)) for (const m of readFileSync(f, "utf8").matchAll(new RegExp(`["'\\x60](${prefix}\\.[a-z0-9]+(?:-[a-z0-9]+)*)["'\\x60]`, "g"))) found.add(m[1]);
    for (const c of area.internal ?? []) found.delete(c);
    for (const c of [...found].sort()) if (!PACKAGE_TEXT[c]) problems.push(`the code ${c} of ${area.package} has no row in scripts/messages-text.mjs`);
    for (const c of Object.keys(PACKAGE_TEXT)) if (c.startsWith(prefix + ".") && !found.has(c)) problems.push(`scripts/messages-text.mjs has a row for ${c}, which ${area.dir} does not emit`);
    for (const c of [...found].sort()) {
      const t = PACKAGE_TEXT[c];
      if (!t) continue;
      const [level, when, fix, key] = t;
      if (!level || !when || !fix) problems.push(`the row of ${c} has no text`);
      const target = PAGES[key];
      if (!target) { problems.push(`the row of ${c} names the page key "${key}", which is not in PAGES`); continue; }
      const [file, hash] = target.split("#");
      const a = anchors(file);
      if (a === null) problems.push(`the page of ${c} (docs/${file}) does not exist`);
      else if (hash && !a.has(hash)) problems.push(`the page of ${c} names #${hash}, which docs/${file} does not have`);
      (pkgRows[prefix] ??= []).push({ code: c, level, when, fix, link: `[${file.replace(/\.md$/, "").split("/").pop().replace(/-/g, " ")}](../${target})` });
    }
  }
  if (problems.length) return { problems };
  const esc = (s) => s.replace(/\|/g, "\\|");
  const count = Object.keys(CODES).length;
  const out = [];
  out.push("# Messages", "<!-- template: reference -->", "<!-- docs-check: values-ok the fix texts name values of keys that their own pages list -->", "");
  out.push("Every code the build, the checks and the command line print, when it appears, how to fix it, and the page that teaches the feature.", "");
  out.push(`A message prints as \`theme.ts: error[shape.unknown-key] components.card: …\`: the file, the level, the code in brackets, the place, the problem, and a fix on the same line after a semicolon. This page lists all ${count + Object.values(PACKAGE_TEXT).length} codes: the ${count} of the core and the ${Object.values(PACKAGE_TEXT).length} the adapter packages print. A code is stable: you can write it in \`messages\` of the config to change its level, in a \`theme fails\` test, or in a search.`, "");
  out.push("```ts theme", 'import type { RawThemeInput } from "@refractkit/core";', "", "export default {", '  colors: { brand: "#6d28d9" },', "} satisfies RawThemeInput;", "```", "");
  out.push("The page is written from the library's registry, so a code that exists is on it. `--fix` marks the codes whose fix the command can write itself.", "");
  out.push("## Find it by task", "", "| You want to | Go to |", "| --- | --- |");
  out.push("| Find the code of a message you saw | [The areas](#the-areas) and the code in brackets |");
  out.push("| Change how serious a code is | [Key](#key), then [Config](config.md#change-a-messages-level) |");
  out.push("| Have the command fix it | [the `+fix` mark in the Level column](#key) |");
  out.push("");
  out.push("## Key", "", "| Column | Meaning |", "| --- | --- |", "| Code | the area, a dot and the name; the area says which part of the build found it |", "| Level | `error` stops the build, `warning` and `note` do not; a `+fix` mark means `refract check --fix` writes the fix |", "| When it appears | the case that prints it |", "| The fix | what to write instead |", "| Learn it | the page that teaches the feature |", "");
  out.push("## The areas", "");
  out.push("| Area | What it covers | Codes |", "| --- | --- | --- |");
  for (const area of Object.keys(AREA_TEXT)) if (rows[area]) out.push(`| [${area}](#${area}-${slug(AREA_TEXT[area])}) | ${AREA_TEXT[area]} | ${rows[area].length} |`);
  for (const [prefix, area] of Object.entries(PACKAGE_AREAS)) if (pkgRows[prefix]) out.push(`| [${prefix}](#${prefix}-${slug(area.title)}) | ${area.title} (\`${area.package}\`) | ${pkgRows[prefix].length} |`);
  out.push("");
  for (const area of Object.keys(AREA_TEXT)) {
    if (!rows[area]) continue;
    out.push(`## ${area}: ${AREA_TEXT[area]}`, "", "| Code | Level | When it appears | The fix | Learn it |", "| --- | --- | --- | --- | --- |");
    for (const r of rows[area]) out.push(`| <a id="${r.code}"></a>\`${r.code}\` | ${r.level}${r.fixable ? " +fix" : ""} | ${esc(r.when)} | ${esc(r.fix)} | ${r.link} |`);
    out.push("");
  }
  for (const [prefix, area] of Object.entries(PACKAGE_AREAS)) {
    out.push(`## ${prefix}: ${area.title}`, "", `Printed by \`${area.package}\`.`, "", "| Code | Level | When it appears | The fix | Learn it |", "| --- | --- | --- | --- | --- |");
    for (const r of pkgRows[prefix]) out.push(`| <a id="${r.code}"></a>\`${r.code}\` | ${r.level} | ${esc(r.when)} | ${esc(r.fix)} | ${r.link} |`);
    out.push("");
  }
  out.push("## Next steps", "", "- [Config](config.md): Change the level of a code in `messages`.", "- [Command line](cli.md): Read the messages as lines or as JSON.", "- [Anatomy](../theme/anatomy.md): The shape every theme has.", "");
  return { page: out.join("\n") };
}

/** docs-check: the page must be what the generator writes. */
export async function syncMessages(root, { write }) {
  const file = join(root, "docs", MESSAGES_PAGE);
  const problems = [];
  if (!existsSync(join(root, "docs", "reference/values.md"))) return problems;
  const r = await buildPage(root);
  if (r.problems) return r.problems.map((message) => ({ file: `docs/${MESSAGES_PAGE}`, line: 1, message }));
  const now = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (now !== r.page) {
    if (write) writeFileSync(file, r.page);
    else problems.push({ file: `docs/${MESSAGES_PAGE}`, line: 1, message: "the page is not what the registry and scripts/messages-text.mjs say: run pnpm docs:messages" });
  }
  return problems;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--root");
  const root = resolve(at >= 0 ? args[at + 1] : REPO);
  const check = args.includes("--check");
  const problems = await syncMessages(root, { write: !check });
  for (const p of problems) console.log(`${p.file}:${p.line}  messages  ${p.message}`);
  if (problems.length) process.exit(1);
  console.log(check ? "messages-docs: page is current" : "messages-docs: page written");
}
