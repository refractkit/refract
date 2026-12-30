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
  const { TEXT, PAGES, PACKAGE_AREAS, PACKAGE_TEXT, CORE_EXTRA, CORE_ALSO_LEVELS, NOT_CODES, TEMPLATES } = await import(pathToFileURL(join(REPO, "scripts/messages-text.mjs")).href);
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
    (rows[info.area] ??= []).push({ code: c, level: [info.level, ...(CORE_ALSO_LEVELS[c] ?? [])].join(" or "), fixable: info.fixable, when, fix, link: `[${file.replace(/\.md$/, "").split("/").pop().replace(/-/g, " ")}](../${target})` });
  }
  // the codes the tools print: read from the sources
  const walk = (d, acc = []) => {
    if (!existsSync(d)) return acc;
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p, acc);
      else if (p.endsWith(".ts") && !p.endsWith(".d.ts") && !p.endsWith("codes.ts")) acc.push(p);
    }
    return acc;
  };
  const textsOf = (dirs) => dirs.flatMap((d) => walk(join(REPO, d))).map((f) => [f, readFileSync(f, "utf8")]);
  const LEVEL = { warn: "warning", note: "note", bad: "error" };
  /** The levels a source gives a code: a `level:` of the object it is in, or the helper it is passed to (warn, note, bad). Empty when the source states none. */
  const levelsIn = (texts, code) => {
    const out = new Set();
    const lit = new RegExp(`["'\\x60]${code.replace(/\./g, "\\.")}["'\\x60]`, "g");
    for (const [, t] of texts)
      for (const m of t.matchAll(lit)) {
        const i = m.index;
        // a comment or a comparison (`m.code === "…"`) names a code and reports none
        const line = t.slice(t.lastIndexOf("\n", i) + 1, i);
        if (/^\s*(?:\/\*|\*|\/\/)/.test(line) || /[!=]==\s*$/.test(line)) continue;
        const h = t.slice(Math.max(0, i - 14), i).match(/\b(warn|note|bad)\(\s*$/);
        if (h) { out.add(LEVEL[h[1]]); continue; }
        const l = t.slice(i, i + 700).match(/level\s*:\s*([^,}]*?(?:\?[^,}]*)?)\s*[,}]/);
        if (l) for (const w of l[1].matchAll(/"(error|warning|note)"/g)) out.add(w[1]);
      }
    return out;
  };
  const same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  const coreTexts = textsOf(["packages/refract/src"]);
  const AREA_RE = [...Object.keys(AREA_TEXT), "import"].join("|");
  // codes in the core sources that are not in the registry
  const known = (c) => CODES[c] || PACKAGE_TEXT[c] || CORE_EXTRA[c] || NOT_CODES.includes(c);
  const stray = new Set();
  const coreFound = new Set();
  for (const [, t] of coreTexts) for (const m of t.matchAll(new RegExp(`["'\\x60]((?:${AREA_RE})\\.[a-z0-9]+(?:-[a-z0-9]+)*)["'\\x60]`, "g"))) { coreFound.add(m[1]); if (!known(m[1])) stray.add(m[1]); }
  for (const c of [...stray].sort()) problems.push(`the core prints ${c}, which is neither in the registry nor in CORE_EXTRA of scripts/messages-text.mjs (add a row; a code outside the registry is a library fault)`);
  const checkRow = (c, t, texts, extra) => {
    const [level, when, fix, key] = t;
    if (!level || !when || !fix) problems.push(`the row of ${c} has no text`);
    const want = new Set(level.split(" or "));
    for (const w of want) if (!["error", "warning", "note"].includes(w)) problems.push(`the row of ${c} has the level "${w}"`);
    const read = levelsIn(texts, c);
    if (read.size > 0 && !same(read, want)) problems.push(`the row of ${c} says ${[...want].join(" or ")}, and the source says ${[...read].join(" or ")}`);
    const target = PAGES[key];
    if (!target) { problems.push(`the row of ${c} names the page key "${key}", which is not in PAGES`); return undefined; }
    const [file, hash] = target.split("#");
    const a = anchors(file);
    if (a === null) problems.push(`the page of ${c} (docs/${file}) does not exist`);
    else if (hash && !a.has(hash)) problems.push(`the page of ${c} names #${hash}, which docs/${file} does not have`);
    return { code: c, level, when, fix, outside: extra, link: `[${file.replace(/\.md$/, "").split("/").pop().replace(/-/g, " ")}](../${target})` };
  };
  const pkgRows = {};
  for (const [prefix, area] of Object.entries(PACKAGE_AREAS)) {
    const texts = textsOf([area.dir, ...(area.also ?? [])]);
    const found = new Set();
    for (const [, t] of texts) for (const m of t.matchAll(new RegExp(`["'\\x60](${prefix}\\.[a-z0-9]+(?:-[a-z0-9]+)*)["'\\x60]`, "g"))) found.add(m[1]);
    for (const c of area.internal ?? []) found.delete(c);
    const templated = (c) => Object.keys(TEMPLATES).some((p) => c.startsWith(p));
    for (const c of [...found].sort()) if (!PACKAGE_TEXT[c] && !CORE_EXTRA[c] && !CODES[c]) problems.push(`the code ${c} of ${area.package} has no row in scripts/messages-text.mjs`);
    for (const c of Object.keys(PACKAGE_TEXT)) if (c.startsWith(prefix + ".") && !found.has(c) && !templated(c)) problems.push(`scripts/messages-text.mjs has a row for ${c}, which ${area.dir} does not emit`);
    for (const c of [...new Set([...Object.keys(PACKAGE_TEXT).filter((x) => x.startsWith(prefix + ".")), ...Object.keys(CORE_EXTRA).filter((x) => x.startsWith(prefix + "."))])].sort()) {
      const r = checkRow(c, PACKAGE_TEXT[c] ?? CORE_EXTRA[c], [...texts, ...(CORE_EXTRA[c] ? coreTexts : [])], Boolean(CORE_EXTRA[c]));
      if (r) (pkgRows[prefix] ??= []).push(r);
    }
  }
  // a package that builds codes from a template: each row has a call, each call has a row
  for (const [prefix, tp] of Object.entries(TEMPLATES)) {
    const src = readFileSync(join(REPO, tp.file), "utf8");
    if (!src.includes(tp.needle)) problems.push(`${tp.file} no longer builds codes with ${tp.needle}…: update TEMPLATES in scripts/messages-text.mjs`);
    const calls = new Set([...src.matchAll(tp.call)].map((m) => prefix + m[1]));
    for (const c of calls) if (!PACKAGE_TEXT[c]) problems.push(`${tp.file} emits ${c}, which has no row in scripts/messages-text.mjs`);
    for (const c of Object.keys(PACKAGE_TEXT)) if (c.startsWith(prefix) && !calls.has(c)) problems.push(`scripts/messages-text.mjs has a row for ${c}, which ${tp.file} does not emit`);
  }
  // the core's codes outside the registry: the cli ones go to the cli section
  for (const c of Object.keys(CORE_EXTRA)) {
    if (!coreFound.has(c)) problems.push(`scripts/messages-text.mjs has a row for ${c} in CORE_EXTRA, which packages/refract/src does not emit`);
    if (c.startsWith("cli.")) {
      const r = checkRow(c, CORE_EXTRA[c], coreTexts, true);
      if (r) (rows.cli ??= []).push(r);
    }
  }
  if (problems.length) return { problems };
  const esc = (s) => s.replace(/\|/g, "\\|");
  const count = Object.keys(CODES).length;
  const out = [];
  out.push("# Messages", "<!-- template: reference -->", "<!-- docs-check: values-ok the fix texts name values of keys that their own pages list -->", "");
  out.push("Every code the build, the checks and the command line print, when it appears, how to fix it, and the page that teaches the feature.", "");
  const pkgTotal = Object.values(pkgRows).flat().length;
  // a registry code whose area is a package's (`import.…`, printed by the core's command) is listed with that package's codes
  for (const area of Object.keys(rows)) {
    if (AREA_TEXT[area]) continue;
    if (!PACKAGE_AREAS[area]) return { problems: [`the area ${area} of the registry has no title in scripts/messages-text.mjs`] };
    pkgRows[area] = [...(pkgRows[area] ?? []), ...rows[area]].sort((x, y) => (x.code < y.code ? -1 : 1));
  }
  const cliOutside = (rows.cli ?? []).filter((r) => r.outside).length;
  out.push(`A message prints as \`theme.ts: error[shape.unknown-key] colour: …\`: the file, the level, the code in brackets, the place, the problem, and a fix after a semicolon. This page lists all ${count + cliOutside + pkgTotal} codes: ${count} of the core${cliOutside ? `, ${cliOutside} more the command line prints,` : ""} and ${pkgTotal} of the adapter and importer packages.`, "");
  out.push("A code is stable: write it in a test or a search. The `messages` key of the config changes the level of the codes of the core, and of the codes an installed adapter or importer declares: an error stays an error (a message an adapter reports as one too, whatever level it declared), a misspelling gets the nearest code, and the codes marked † are refused. A package's code is settable once that package is installed and declares it ([Write an adapter](../adapters/custom/write-an-adapter.md#declare-your-message-codes)); until then a line for it is `config.message-package`, and it prints at its own level. Of the packages below, `css`, `dtcg` and `import` declare theirs; `migrate` does not.", "");
  out.push("```ts theme fails", "export default {", '  colour: { brand: "#6d28d9" },', "};", "```", "");
  out.push("```txt", 'theme.ts: error[shape.unknown-key] colour: unknown key in the top level; did you mean "colors"?', "```", "");
  out.push("Generated from the library's code registry and the tools' sources. A `+fix` mark means the command can write the fix itself.", "");
  out.push("## Find it by task", "", "| You want to | Go to |", "| --- | --- |");
  out.push("| Find the code of a message you saw | [The areas](#the-areas) and the code in brackets |");
  out.push("| Change how serious a code is | [Key](#key), then [Config](config.md#change-a-messages-level) |");
  out.push("| Have the command fix it | [the `+fix` mark in the Level column](#key) |");
  out.push("");
  out.push("## Key", "", "| Column | Meaning |", "| --- | --- |", "| Code | the area, a dot and the name; the area says which part of the build found it |", "| Level | `error` stops the build, `warning` and `note` do not; a `+fix` mark means `refract check --fix` writes the fix; two levels (`warning or note`) mean the code is printed at both, by the case the next column names; † means the `messages` key cannot set the level of the code |", "| When it appears | the case that prints it |", "| The fix | what to write instead |", "| Learn it | the page that teaches the feature |", "");
  out.push("## The areas", "");
  out.push("| Area | What it covers | Codes |", "| --- | --- | --- |");
  for (const area of Object.keys(AREA_TEXT)) if (rows[area]) out.push(`| [${area}](#${area}-${slug(AREA_TEXT[area])}) | ${AREA_TEXT[area]} | ${rows[area].length} |`);
  for (const [prefix, area] of Object.entries(PACKAGE_AREAS)) if (pkgRows[prefix]) out.push(`| [${prefix}](#${prefix}-${slug(area.title)}) | ${area.title} (\`${area.package}\`) | ${pkgRows[prefix].length} |`);
  out.push("");
  for (const area of Object.keys(AREA_TEXT)) {
    if (!rows[area]) continue;
    out.push(`## ${area}: ${AREA_TEXT[area]}`, "", "| Code | Level | When it appears | The fix | Learn it |", "| --- | --- | --- | --- | --- |");
    for (const r of rows[area]) out.push(`| <a id="${r.code}"></a>\`${r.code}\` | ${r.level}${r.fixable ? " +fix" : ""}${r.outside ? " †" : ""} | ${esc(r.when)} | ${esc(r.fix)} | ${r.link} |`);
    out.push("");
  }
  for (const [prefix, area] of Object.entries(PACKAGE_AREAS)) {
    out.push(`## ${prefix}: ${area.title}`, "", `Printed by \`${area.package}\`${prefix === "import" ? " and by the command `refract import`" : ""}. ${prefix === "migrate" ? "\`messages\` in the config can set these codes once the package declares them; it does not yet, so a line for one is \`config.message-package\`." : `The package declares them, so \`messages\` in the config can set them while it is installed${prefix === "import" ? "" : " and listed in \`adapters\`"}.`}`, "", "| Code | Level | When it appears | The fix | Learn it |", "| --- | --- | --- | --- | --- |");
    for (const r of pkgRows[prefix]) out.push(`| <a id="${r.code}"></a>\`${r.code}\` | ${r.level}${r.outside ? " †" : ""} | ${esc(r.when)} | ${esc(r.fix)} | ${r.link} |`);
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
