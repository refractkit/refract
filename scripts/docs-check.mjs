// `pnpm docs:check` (step 226a, Q1287 and Q1288; ADR 0011 decision 3): keeps the 0.2 docs honest.
//
// It reads `docs/{start,theme,adapters,reference,guides}/**/*.md` and `docs/README.md` under the root (the repo root, or `--root <dir>`; the workspace packages always come from this repo) and fails on:
//   links      a relative link to a file that is not there, a `#anchor` that matches no heading (GitHub's slug rules) and no `<a id="…"></a>`; `http(s)` and other schemes are not fetched
//   rules      a rule is `<a id="rule-…"></a>` right before its paragraph; ids are unique across the docs; a link to `#rule-…` must hit one
//   code       blocks by their fence info (below): type-checked, built, or `checkConfig`ed
//   skips      `<!-- docs-check: skip <reason> -->` on the line before a block skips it; no reason fails
//   level      `<!-- level: <start|generated|team|advanced> personas=<n>[,<n>…] -->` on the line before a `##` heading (the theme pages' levels): a known level, personas 1 to 6, the heading right after it, a level once per page; on a theme page (not the README) also: no look-alike comment, every Start/Generated/Team/Advanced heading marked, a `start` level, canonical order, and the levels table's `#anchor` rows equal to the marked levels (`theme/anatomy.md` is exempt from these)
//   comment-var a comment in a `ts theme` block names a printed variable (`--<prefix>-…`); the build's content scan reads it as a use of the variable
//   config     the tables between `<!-- config-docs: <name> -->` markers (reference/config.md and the adapter pages) must equal what `scripts/config-docs.mjs` writes from the config's source (`pnpm docs:config` rewrites them)
//   template   a page that declares `<!-- template: concept -->` (or `guide`, `reference`) must have the template's parts (see docs/README.md, "The page template"); every adapter page and guide declares one; a concept page is Quick start · At a glance · one `##` per feature with a level comment · Common mistakes · Next steps
//   messages   reference/messages.md must equal what `scripts/messages-docs.mjs` writes from the library's code registry and `scripts/messages-text.mjs` (`pnpm docs:messages` rewrites it); a code with no text or no page fails
//   values     the Values page's blocks must equal what `scripts/values-docs.mjs` writes (`pnpm docs:values`); and a page that writes a named value of a key (`scale: "golden"` in a theme or config block, or in inline code) must list that key's values on the page or link its entry in reference/values.md. Active when docs/reference/values.md exists. `<!-- docs-check: values-ok <reason> -->` anywhere on a page leaves it out (listed with its reason); a skipped block is not read
//   public     a page under `docs/theme/` must not carry internal references (decision and question ids, review and record words, model names, step ids): the leak patterns of the examples page
//
// Fence info: `<lang> [theme|config] [continues] [expect=<code>[,<code>…]]`
//   ```ts theme       a whole theme file: type-checked (`@refractkit/core` mapped to the workspace source), then built with the CSS adapter by the CLI's `build`; a build error, or a warning whose
//                     code is not in `expect=`, fails (notes never fail)
//   ```json theme     parsed, then built the same way
//   ```ts config      a `refract.config.ts`: type-checked, then `checkConfig`; an error, or a warning not in `expect=`, fails
//   ```ts config fails <code>  a config the check must reject with that code (not type-checked); the next block, ```txt, shows the message
//   ```ts / ```tsx    app code importing `@refract-theme/…`: type-checked against the build of the nearest preceding theme block of the page (`@refract-theme/*` is that build's `refract/` folder), or, with
//                     none before it, the worked example's build (`packages/theme-fixtures/golden`); a failure names which. A tsx block's JSX is checked for Refract's imports and calls only, not for element or prop names
//   ```html           every `<prefix>-…` class and `data-<prefix>-…` attribute (and its value, where the manifest lists values) must be known to the manifest of that same build (failure kind `markup`)
//   ```css output     must hold a contiguous run of rules of that build's `refract/theme.css`, rule by rule, same selector and declarations, same order (kind `output`)
//   ```scss           compiled with Sass 2 against the nearest preceding theme block, built with the css and scss adapters (`@use "refract/scss/…"`); a Sass error or warning fails (kind `scss`)
//   ```scss fails     a stylesheet Sass must reject; the next block, ```txt, shows the message
//   ```css compiled   must hold a contiguous run of rules of what the scss block before it compiles to (kind `output`)
//   ```ts theme fails  a theme the build must reject; the next block, ```txt, shows the message the build prints (each error's code, path, problem and fix appear in it, the theme's name left out)
//   ```html preview  as html, and the site renders it with the CSS of the theme block before it (a theme block must come first)
//   ```txt preview=wheel                  one static colour wheel per harmony scheme; the lines: the source token (colors.brand) and optionally schemes (none: the one the theme writes)
//   ```txt preview=swatches|specimen|bars  the site draws the colours, type or sizes of the built variables; the block's lines are globs on variable names (--acme-color-brand-*), none = all; each glob must match a printed variable
//   A ts/tsx block that imports `styled-components` or `@refract-theme/styled` is type-checked with React's and styled-components' own types (from `packages/refract-styled-components/node_modules`), so a wrong
//   prop, element or value fails; the theme block before it is built with the styled-components adapter too. Such a block needs a theme block before it on the page.
//   ```ts continues  (ts/tsx only) concatenated after the previous plain ts/tsx block of the page, so it may use that block's names
//   css (without output) sh bash txt dockerfile jsonc json and no info, and every other language: not compiled
// Every `@refractkit/<x>` maps to the workspace package's `src/index.ts` (core also by subpath: `@refractkit/core/config` is `src/config.ts`).
//
// Output: one line per failure (`file:line  kind  message`), the skipped blocks, a summary; exit 1 on any failure.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { syncTables } from "./config-docs.mjs";
import { syncMessages } from "./messages-docs.mjs";
import { buildModel as valuesModel, syncValues, VALUES_PAGE } from "./values-docs.mjs";
import { themeForms } from "./theme-forms.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const rootAt = args.indexOf("--root");
const ROOT = resolve(rootAt >= 0 ? args[rootAt + 1] : REPO);
// DOCS_CHECK_PACKAGES points the check at another packages folder (the test of the stale-dist guard uses it)
const PKG = process.env.DOCS_CHECK_PACKAGES ? resolve(process.env.DOCS_CHECK_PACKAGES) : join(REPO, "packages");

// ---------------------------------------------------------------------------------------------------- the pages

const FOLDERS = ["start", "theme", "adapters", "reference", "guides"];
const walk = (dir) => {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith(".md")) out.push(p);
  }
  return out;
};
const pages = [...(existsSync(join(ROOT, "docs", "README.md")) ? [join(ROOT, "docs", "README.md")] : []), ...FOLDERS.flatMap((f) => walk(join(ROOT, "docs", f)))];
const rel = (file) => relative(ROOT, file).split(sep).join("/");

/** @type {{ file: string; line: number; kind: string; message: string }[]} */
const failures = [];
const fail = (file, line, kind, message) => failures.push({ file: rel(file), line, kind, message });
/** @type {{ file: string; line: number; reason: string }[]} */
const skipped = [];
let compiled = 0;

const FENCE = /^( {0,3})(`{3,}|~{3,})[ \t]*(.*?)[ \t]*$/;
const SKIP = /^\s*<!--\s*docs-check:\s*skip(?:\s+(.*?))?\s*-->\s*$/;
const LEVEL = /^\s*<!--\s*level\s*:(.*?)-->\s*$/i;
const ANCHOR_TAG = /<a\s+(?:id|name)\s*=\s*"([^"]+)"[^>]*>/g;

/** One pass over a page: its headings' slugs, anchors, links, rule anchors and code blocks. Lines are 1-based. */
const parsePage = (file) => {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const page = { file, anchors: new Set(), links: [], rules: [], blocks: [], skips: [], levels: [], headings: [], lines };
  const seen = new Map();
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    const n = i + 1;
    if (open) {
      const m = FENCE.exec(text);
      if (m && m[2][0] === open.char && m[2].length >= open.len && m[3] === "") {
        open.end = n;
        page.blocks.push(open);
        open = null;
      } else open.lines.push(text);
      continue;
    }
    const f = FENCE.exec(text);
    if (f) {
      const info = f[3];
      const prev = i > 0 ? SKIP.exec(lines[i - 1]) : null;
      open = { line: n, char: f[2][0], len: f[2].length, info, lines: [], skip: prev ? { line: n - 1, reason: (prev[1] ?? "").trim() } : null };
      continue;
    }
    const lv = LEVEL.exec(text);
    if (lv) page.levels.push({ line: n, body: lv[1] });
    const sk = SKIP.exec(text);
    if (sk) page.skips.push({ line: n, reason: (sk[1] ?? "").trim() });
    const h = /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(text);
    if (h) {
      const base = h[1]
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/<[^>]+>/g, "")
        .replace(/[`*]/g, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, "")
        .trim()
        .replace(/\s/g, "-");
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      page.anchors.add(count === 0 ? base : `${base}-${count}`);
      page.headings.push({ depth: /^ {0,3}(#+)/.exec(text)[1].length, line: n, slug: count === 0 ? base : `${base}-${count}` });
    }
    const bare = text.replace(/`[^`]*`/g, (c) => " ".repeat(c.length));
    for (const a of bare.matchAll(ANCHOR_TAG)) {
      page.anchors.add(a[1]);
      if (a[1].startsWith("rule-")) page.rules.push({ id: a[1], line: n, next: lines[i + 1] ?? "", rest: bare.slice((a.index ?? 0) + a[0].length).replace(/<\/a>/, "").trim() });
    }
    for (const m of bare.matchAll(/!?\[(?:[^\]\\]|\\.)*\]\(\s*(<[^>]*>|[^)\s]*)(?:\s+"[^"]*")?\s*\)/g)) page.links.push({ line: n, url: m[1].replace(/^<|>$/g, "") });
    const def = /^ {0,3}\[[^\]]+\]:\s*(\S+)/.exec(bare);
    if (def) page.links.push({ line: n, url: def[1].replace(/^<|>$/g, "") });
  }
  if (open) fail(file, open.line, "fence", "this code block is never closed");
  return page;
};

const parsed = new Map();
const pageOf = (file) => {
  if (!parsed.has(file)) {
    const keep = failures.length;
    const p = parsePage(file);
    if (!pages.includes(file)) failures.length = keep; // an outside page is read for its anchors only
    parsed.set(file, p);
  }
  return parsed.get(file);
};
for (const f of pages) pageOf(f);

// ---------------------------------------------------------------------------------------------------- links and rules

const ruleOwners = new Map();
for (const f of pages) {
  const page = pageOf(f);
  for (const r of page.rules) {
    if (!/^rule-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.id)) fail(f, r.line, "rule", `"${r.id}" is not a rule id: write rule-<words-with-hyphens> in lower case`);
    if (r.rest === "" && r.next.trim() === "") fail(f, r.line, "rule", `the rule anchor "${r.id}" must come right before its paragraph`);
    const first = ruleOwners.get(r.id);
    if (first) fail(f, r.line, "rule", `the rule id "${r.id}" is already used at ${first}`);
    else ruleOwners.set(r.id, `${rel(f)}:${r.line}`);
  }
  for (const l of page.links) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(l.url) || l.url.startsWith("//")) continue;
    const hash = l.url.indexOf("#");
    const pathPart = hash >= 0 ? l.url.slice(0, hash) : l.url;
    let anchor = hash >= 0 ? l.url.slice(hash + 1) : "";
    try {
      anchor = decodeURIComponent(anchor);
    } catch {
      /* keep as written */
    }
    let target = f;
    if (pathPart !== "") {
      let p = pathPart;
      try {
        p = decodeURIComponent(pathPart);
      } catch {
        /* keep as written */
      }
      target = resolve(dirname(f), p);
      if (!existsSync(target)) {
        fail(f, l.line, "link", `${l.url} does not exist`);
        continue;
      }
      if (statSync(target).isDirectory()) {
        fail(f, l.line, "link", `${l.url} is a folder, not a file`);
        continue;
      }
    }
    if (anchor === "" || !target.endsWith(".md")) continue;
    if (!pageOf(target).anchors.has(anchor)) fail(f, l.line, anchor.startsWith("rule-") ? "rule" : "anchor", `${l.url}: ${rel(target)} has no heading or <a id> "${anchor}"`);
  }
}

// ---------------------------------------------------------------------------------------------------- level markers and public text

const LEVELS = ["start", "generated", "team", "advanced"];
for (const f of pages) {
  const page = pageOf(f);
  const seenLevels = new Set();
  // a template page is organised by feature: the level is a hint on a feature, so several features can have the same one
  const isTemplate = page.lines.some((t) => /^<!--\s*template\s*:/.test(t));
  for (const m of page.levels) {
    const level = /^\s*([a-z-]+)\s+personas=(\S*)\s*$/.exec(m.body);
    if (!level) {
      fail(f, m.line, "level", `"<!-- level:${m.body}-->" is not <!-- level: <start|generated|team|advanced> personas=<n>[,<n>…] -->`);
      continue;
    }
    if (!LEVELS.includes(level[1])) fail(f, m.line, "level", `"${level[1]}" is not a level: use ${LEVELS.join(", ")}`);
    else if (seenLevels.has(level[1]) && !isTemplate) fail(f, m.line, "level", `the level "${level[1]}" is already marked on this page`);
    else seenLevels.add(level[1]);
    const personas = level[2].split(",");
    if (!personas.every((x) => /^[1-6]$/.test(x))) fail(f, m.line, "level", `personas "${level[2]}" must be numbers from 1 to 6, comma-separated`);
    else if (new Set(personas).size !== personas.length) fail(f, m.line, "level", `personas "${level[2]}" lists a persona twice`);
    if (!/^ {0,3}##[ \t]+\S/.test(page.lines[m.line] ?? "")) fail(f, m.line, "level", "a level marker must be on the line right before a ## heading");
    if (!/^<!-- level: [a-z]+ personas=[\d,]+ -->$/.test((page.lines[m.line - 1] ?? "").trim())) fail(f, m.line, "level", "write the marker exactly as <!-- level: <level> personas=<n>[,<n>…] -->");
  }
  // a theme page (not the index): every level is marked, `start` is there, the order is canonical, the levels table matches
  if (!/^docs\/theme\/(?!README\.md$)/.test(rel(f))) continue;
  // the page about the theme file, not about one part of it, has no levels of its own
  if (/^docs\/theme\/anatomy\.md$/.test(rel(f))) continue;
  const inFence = (n) => page.blocks.some((b) => n >= b.line && n <= (b.end ?? b.line));
  const marked = page.levels.filter((m) => /^<!-- level: [a-z]+ personas=[\d,]+ -->$/.test((page.lines[m.line - 1] ?? "").trim())).map((m) => /^\s*([a-z-]+)\s/.exec(m.body)?.[1]).filter((x) => LEVELS.includes(x));
  page.lines.forEach((text, i) => {
    const n = i + 1;
    if (inFence(n)) return;
    if (/<!--[^>]*level\s*:/i.test(text) && !page.levels.some((m) => m.line === n)) fail(f, n, "level", "a comment that looks like a level marker but is not one: write <!-- level: <level> personas=<n>[,<n>…] --> on a line of its own");
    const h = /^ {0,3}##[ \t]+(Start|Generated|Team|Advanced)[ \t]*$/i.exec(text);
    if (h && !isTemplate && !page.levels.some((m) => m.line === n - 1)) fail(f, n, "level", `the "${h[1]}" heading has no level marker before it`);
  });
  if (!isTemplate && !marked.includes("start")) fail(f, 1, "level", "a theme page needs a start level");
  const sorted = [...marked].sort((a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b));
  if (!isTemplate && marked.join() !== sorted.join()) fail(f, 1, "level", `the levels are marked in the order ${marked.join(", ")}; write them as ${sorted.join(", ")}`);
  if (isTemplate) continue; // a template page has no levels table: its At a glance table has a Level column (checked with the template)
  const table = page.lines.map((text, i) => ({ i, m: /^\|\s*\[[^\]]+\]\(#([a-z-]+)\)\s*\|/.exec(text) })).filter((x) => x.m);
  const rows = table.map((x) => x.m[1]);
  if (rows.join() !== marked.join()) fail(f, table.length ? table[0].i + 1 : 1, "level", `the levels table lists [${rows.join(", ")}] but the page marks [${marked.join(", ")}]: they must be the same, in the same order`);
}

// ---------------------------------------------------------------------------------------------------- the page template

// `<!-- template: concept -->` (right after the title) or `<!-- template: reference -->`: the page must have the template's parts. Only the pages that declare it are checked.
const CALLOUT = /^>\s+\*\*(Note|Warning|Not built yet|Good to know):\*\*/;
for (const f of pages) {
  const page = pageOf(f);
  const decl = page.lines.map((t, i) => ({ i, m: /^<!--\s*template\s*:\s*([a-z-]+)\s*-->\s*$/.exec(t) })).filter((x) => x.m);
  if (!decl.length) {
    if (/^docs\/(adapters|guides)\//.test(rel(f))) fail(f, 1, "template", "an adapter page or a guide declares a template right after its title: <!-- template: guide -->");
    continue;
  }
  const kind = decl[0].m[1], at = decl[0].i + 1;
  if (decl.length > 1) fail(f, decl[1].i + 1, "template", "a page declares its template once");
  if (kind !== "concept" && kind !== "guide" && kind !== "reference") {
    fail(f, at, "template", `"${kind}" is not a template: use concept, guide or reference`);
    continue;
  }
  const inFence = (n) => page.blocks.some((b) => n >= b.line && n <= (b.end ?? b.line));
  const L = page.lines;
  const titleAt = L.findIndex((t) => /^# \S/.test(t));
  const need = (ok, message) => ok || fail(f, at, "template", message);
  need(titleAt >= 0 && at - 1 > titleAt && L.slice(titleAt + 1, at - 1).every((t) => t.trim() === ""), "the declaration goes right after the title: <!-- template: concept -->");
  // the paragraphs before the first ## heading, outside fences, tables, comments, lists
  const intro = [];
  for (let i = titleAt + 1; i < L.length && !/^ {0,3}##\s/.test(L[i]); i++) {
    const t = L[i];
    if (FENCE.test(t)) break; // the intro ends at the first code block
    if (t.trim() === "" || /^\s*(<!--|\||[-*]\s|\d+\.\s|>)/.test(t)) continue;
    if (i > 0 && L[i - 1].trim() !== "" && !/^\s*<!--/.test(L[i - 1])) continue; // a continuation line
    intro.push({ line: i + 1, text: t });
  }
  const prose = intro.filter((p) => !/^\*\*Read first:\*\*/.test(p.text));
  const guide = kind === "guide";
  if (kind === "concept" || guide) {
    need(prose.length >= 2 && prose.length <= (guide ? 4 : 3), `a ${kind} page opens with what it is (one line) and why it matters${guide ? "" : " (one or two sentences)"}: ${prose.length} paragraph(s) before the first heading, need ${guide ? "2 to 4" : "2 (or 3 with a line of what you need first)"}`);
    // a guide's opening has no length caps: it may set the scene, but it still says what the page is first and why it matters second
    if (!guide && prose[0] && prose[0].text.length > 260) fail(f, prose[0].line, "template", "the first line says what the page is in one short line (260 characters at most)");
    if (!guide && prose[1] && (prose[1].text.match(/[.!?](?:\s|$)/g) ?? []).length > 2) fail(f, prose[1].line, "template", "why it matters is one or two sentences");
    // Quick start: the first ## heading, with the smallest example (a theme block) before the second ## heading
    const h2 = L.map((t, i) => (/^ {0,3}##\s/.test(t) && !inFence(i + 1) ? i + 1 : 0)).filter(Boolean);
    // a guide's smallest example is any code block (a command, a config, a file); a concept page's is a theme block
    const cmAt = L.findIndex((t) => /^##\s+Common mistakes\s*$/.test(t));
    const firstTheme = guide ? page.blocks.find((b) => !(cmAt >= 0 && b.line > cmAt + 1 && b.line < (L.findIndex((t, i) => i > cmAt && /^##\s/.test(t)) + 1 || Infinity)) && b.info.trim() !== "txt") : page.blocks.find((b) => /^(?:ts|json) theme\b/.test(b.info));
    need(!!firstTheme, guide ? "a guide shows a smallest example: a code block in Quick start" : "a concept page shows a smallest example: a `ts theme` block");
    // a guide's smallest example is a code block before its second ##; a concept page's first ## is Quick start with a theme block
    if (!guide) need(h2.length > 0 && /^ {0,3}##\s+Quick start\s*$/.test(L[h2[0] - 1]), "a concept page's first ## heading is \"Quick start\": the smallest example, above the fold");
    if (guide) for (const n of h2.slice(1)) if (/^ {0,3}##\s+Quick start\s*$/.test(L[n - 1])) fail(f, n, "template", "a guide's Quick start is its first ## heading");
    if (firstTheme && h2.length > 1 && firstTheme.line > h2[1]) fail(f, firstTheme.line, "template", guide ? "the smallest example comes above the fold: put the first code block before the second ## heading" : "the smallest example comes above the fold: put the first theme block in Quick start, before the second ## heading");
    // features: one ## each, with a level comment right before it; no heading grouped by reader level
    const RESERVED = /^(Quick start|At a glance|Common mistakes|Next steps)$/;
    let features = 0;
    for (const n of h2) {
      const title = L[n - 1].replace(/^ {0,3}##\s+/, "").trim();
      const lvl = /^(Start|Generated|Team|Advanced)$/i.test(title);
      if (/^More$/i.test(title)) { fail(f, n, "template", `"## More" is a heap of what the page leaves out: move each item into the feature it belongs to`); continue; }
      if (lvl) fail(f, n, "template", `"## ${title}" groups a page by reader level; a page is organised by feature: name the feature (## Light and dark)${guide ? "" : ` and put <!-- level: ${title.toLowerCase()} personas=… --> before it`}`);
      if (RESERVED.test(title) || lvl) continue;
      features++;
      if (!guide && !page.levels.some((m) => m.line === n - 1)) fail(f, n, "template", `the feature section "${title}" has no level badge: write <!-- level: <start|generated|team|advanced> personas=<n>[,<n>…] --> on the line before it`);
    }
    if (!guide) need(features >= 1, "a concept page has at least one feature section (a ## heading named for the feature, with a level comment before it)");
    // by feature, not by level: with more than six features at least one has ### tasks, and every feature is in an At a glance row
    const hs = page.headings;
    const feats = hs.filter((x) => x.depth === 2 && h2.includes(x.line) && !RESERVED.test(L[x.line - 1].replace(/^ {0,3}##\s+/, "").trim()));
    const endOf = (x) => h2.find((n) => n > x.line) ?? Infinity; // a feature ends at the next ## of any kind
    const hasTasks = feats.some((x) => hs.some((y) => y.depth === 3 && y.line > x.line && y.line < endOf(x)));
    if (feats.length > 6 && !hasTasks) fail(f, feats[0].line, "template", `${feats.length} feature sections and none has ### tasks: group what belongs to one feature under one ## and name the parts as tasks (see Colors)`);
    const gl = L.findIndex((t) => /^#{2,3}\s+At a glance\s*$/.test(t));
    if (gl >= 0) {
      const linked = new Set();
      for (let i = gl + 1; i < L.length && !/^#{1,3}\s/.test(L[i]); i++) for (const m of L[i].matchAll(/\]\(#([^)\s]+)\)/g)) linked.add(m[1]);
      feats.forEach((x) => {
        const end = endOf(x);
        const mine = [x, ...hs.filter((y) => y.depth === 3 && y.line > x.line && y.line < end)];
        if (!mine.some((y) => linked.has(y.slug))) fail(f, x.line, "template", `the feature "${L[x.line - 1].replace(/^ {0,3}##\s+/, "").trim()}" is in no At a glance row: link its section, or one of its ### tasks, from the table`);
      });
    }
    if (!guide) need(page.blocks.some((b) => /\bpreview\b/.test(b.info)), "a concept page shows a rendered preview: a `html preview` block or a `txt preview=…` block");
    // at a glance
    const glance = L.findIndex((t) => /^#{2,3}\s+At a glance\s*$/.test(t));
    if (!guide) need(glance >= 0, "a concept page has an \"At a glance\" section with a table of every key or form on the page");
    if (glance >= 0 && !guide) {
      const rows = [];
      for (let i = glance + 1; i < L.length && !/^#{1,3}\s/.test(L[i]); i++) if (/^\|/.test(L[i])) rows.push(L[i]);
      need(rows.length >= 3 && rows.some((r) => /\]\(#[^)]+\)/.test(r)), "the At a glance table lists each key or form with a link to its section (a #anchor of this page)");
      const cells = (r) => r.replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim());
      const col = rows.length ? cells(rows[0]).findIndex((c) => c.toLowerCase() === "level") : -1;
      need(col >= 0, "the At a glance table has a Level column (Start, Generated, Team, Advanced)");
      if (col >= 0) {
        const marked = page.levels.map((m) => /^\s*([a-z-]+)\s/.exec(m.body)?.[1]).filter(Boolean);
        const shown = new Set(rows.slice(2).map((r) => (cells(r)[col] ?? "").toLowerCase()));
        for (const v of shown) if (!LEVELS.includes(v)) fail(f, glance + 1, "template", `"${v}" in the Level column is not a level: use ${LEVELS.join(", ")}`);
        for (const m of marked) if (!shown.has(m)) fail(f, glance + 1, "template", `the page marks the level "${m}" but no At a glance row has it in the Level column`);
      }
      for (const r of rows.slice(2)) for (const m of r.matchAll(/\]\(#([^)\s]+)\)/g)) if (!page.anchors.has(m[1])) fail(f, glance + 1, "template", `the At a glance table links to #${m[1]}, which this page does not have`);
    }
    const cm = L.findIndex((t) => /^##\s+Common mistakes\s*$/.test(t));
    if (!guide) need(cm >= 0, "a concept page has a \"Common mistakes\" section");
    if (cm >= 0) {
      let items = 0, msgs = 0, txts = 0, cfgFails = 0, firstItem = -1, inItem = false;
      const closeItem = () => { if (inItem && txts === 0 && guide) fail(f, firstItem + 1, "template", "each common mistake of a guide shows its message in a ```txt block"); inItem = false; };
      for (let i = cm + 1; i < L.length && !/^##\s/.test(L[i]); i++) {
        if (/^###\s/.test(L[i])) { closeItem(); items++; inItem = true; txts = 0; cfgFails = 0; firstItem = i; }
        if (/^```(?:ts (?:theme|config) fails)\b/.test(L[i])) { msgs++; if (/^```ts config fails\b/.test(L[i])) cfgFails++; }
        if (/^```txt\s*$/.test(L[i])) {
          txts++;
          // a message the config check prints from the config alone is shown by a `ts config fails` block of the item, not copied by hand
          if (guide && cfgFails === 0 && /error\[(?:name\.clash|name\.reserved|config\.adapter-option|shape\.wrong-form|shape\.pattern)\] adapters\[/.test(L.slice(i + 1, i + 8).join("\n").split("```")[0])) fail(f, i + 1, "template", "this message comes from the config check alone: show the config in a ```ts config fails <code> block before it, so the check runs it");
        }
      }
      closeItem();
      need(items >= (guide ? 1 : 2) && items <= 4, `Common mistakes has ${guide ? "1" : "2"} to 4 items (a ### heading each): ${items}`);
      if (!guide) need(msgs >= items, `each common mistake shows the message the build prints (a \`\`\`ts theme fails block and a \`\`\`txt block): ${msgs} message(s) for ${items} item(s)`);
    }
    const ns = L.findIndex((t) => /^##\s+Next steps\s*$/.test(t));
    need(ns >= 0, `a ${kind} page has a "Next steps" section (2 to 4 lines: - [Title](path.md): why you would go there)`);
    if (ns >= 0) {
      const item = /^[-*]\s+\[[^\]]+\]\([^)\s]+\):\s+\S/;
      const steps = [], refs = [];
      let inRef = false;
      for (let i = ns + 1; i < L.length && !/^##\s/.test(L[i]); i++) {
        if (/^###\s+Reference\s*$/.test(L[i])) inRef = true;
        else if (/^###\s/.test(L[i])) fail(f, i + 1, "template", "Next steps has one sub-heading, ### Reference");
        else if (/^[-*]\s/.test(L[i])) (inRef ? refs : steps).push({ line: i + 1, text: L[i] });
      }
      need(steps.length >= 2 && steps.length <= 4, `Next steps lists 2 to 4 pages: ${steps.length}`);
      for (const it of [...steps, ...refs]) if (!item.test(it.text)) fail(f, it.line, "template", "a Next steps or Reference line is - [Title](path.md): one sentence on what the page holds or why you would go there");
    }
    L.forEach((t, i) => { if (!inFence(i + 1) && /^\*\*Next:\*\*/.test(t)) fail(f, i + 1, "template", "a template page has no **Next:** line: the site's pager always points at the next page; put the pages to read in Next steps"); });
  } else {
    // reference: one-line purpose, a minimal example, a key table, anchored entries
    const para = L.findIndex((t, i) => i > titleAt && t.trim() !== "" && !/^<!--/.test(t));
    need(para > titleAt && !/^[#|`>-]/.test(L[para] ?? ""), "a reference page opens with a one-line purpose");
    need(page.blocks.length > 0, "a reference page has a minimal example");
    const task = L.findIndex((t) => /^##\s+Find (it|a [a-z ]+) by task\s*$/.test(t));
    need(task >= 0, "a reference page has a \"Find it by task\" table (## Find it by task, or Find a key by task): task, what to use, link to its entry");
    let taskEnd = task;
    if (task >= 0) {
      taskEnd = L.findIndex((t, i) => i > task && /^#{1,2}\s/.test(t));
      if (taskEnd < 0) taskEnd = L.length;
      const rows = [];
      for (let i = task + 1; i < taskEnd; i++) if (/^\|/.test(L[i])) rows.push({ i, t: L[i] });
      const body = rows.slice(2); // the header and the --- row
      need(body.length >= 1, "the task table has a row for each task");
      for (const r of body) if (!/\]\(#[^)]+\)/.test(r.t)) fail(f, r.i + 1, "template", "the task table links each task to its entry on this page: this row has no #anchor link");
    }
    need(L.some((t, i) => /^\|/.test(t) && (task < 0 || i < task || i >= taskEnd) && !inFence(i + 1)), "a reference page has a key table (a table outside the task table: the flags, keys or functions, one line each)");
    const refNs = L.findIndex((t) => /^##\s+Next steps\s*$/.test(t));
    need(refNs >= 0, "a reference page ends with \"## Next steps\" (2 to 4 lines: - [Title](path.md): why you would go there)");
    if (refNs >= 0) {
      const item = /^[-*]\s+\[[^\]]+\]\([^)\s]+\):\s+\S/;
      const lines = [];
      for (let i = refNs + 1; i < L.length && !/^##\s/.test(L[i]); i++) if (/^[-*]\s/.test(L[i])) lines.push({ line: i + 1, text: L[i] });
      need(lines.length >= 2 && lines.length <= 4, `Next steps lists 2 to 4 pages: ${lines.length}`);
      for (const it of lines) if (!item.test(it.text)) fail(f, it.line, "template", "a Next steps line is - [Title](path.md): one sentence on why you would go there");
    }
  }
  // three kinds of callout only
  L.forEach((t, i) => { if (!inFence(i + 1) && /^>\s+\*\*[^*]+:\*\*/.test(t) && !CALLOUT.test(t)) fail(f, i + 1, "template", "callouts are Note, Warning, Not built yet or Good to know: write > **Note:** …"); });
}

/** The internal references a theme page must not carry (the examples page's leak patterns, with word boundaries so plain words pass). `code: false` patterns skip inline code spans. */
const LEAKS = [
  ["ADR", /\bADRs?\b/, true],
  ["question id (Q123)", /\bQ\d{2,4}\b/, true],
  ["requirement id (R-XX-1)", /\bR-[A-Z]+-\d+/, true],
  ["question n", /\bquestions? \d+\b/i, true],
  ["review of the work", /\b(?:blind review|review finding|reviewer|(?:in|after|per|from|see) the review)\b/i, true],
  ["record", /\brecord\b/i, false],
  ["this set", /\bthis set\b/i, true],
  ["open point", /\bopen point\b/i, true],
  ["model name", /\b(?:Fable|Sonnet|Opus|Haiku)\b/, true],
  ["decision n", /\bdecisions? \d+\b/i, true],
  ["decision id (d9)", /\b(?:ADR\s*\d*|decisions?)[\s,]+d\d+\b/i, true],
  ["step id", /\bstep (?:\d{3}|\d+[a-z])\b/i, true],
  ["plan id (M1.T9.S28)", /\bM\d(?:\.T\d+\.S\d+|R)\b/, true],
  ["Diffract", /\bdiffract\b/i, true],
  ["b2bean", /b2bean/i, true],
];
for (const f of pages) {
  if (!rel(f).startsWith("docs/theme/")) continue;
  const lines = pageOf(f).lines;
  for (let i = 0; i < lines.length; i++) {
    const noSpans = lines[i].replace(/`[^`]*`/g, (c) => " ".repeat(c.length));
    for (const [name, re, inCode] of LEAKS) {
      const m = re.exec(inCode ? lines[i] : noSpans);
      if (m) fail(f, i + 1, "public", `an internal reference on a public page [${name}]: "...${lines[i].slice(Math.max(0, m.index - 20), m.index + 30).trim()}..."`);
    }
  }
}

// A "What `x` takes: [Values](…)." line on its own, after an example, is an orphan lead-in: the link belongs in the sentence that names the key.
for (const f of pages) {
  let fenced = false;
  pageOf(f).lines.forEach((t, i) => {
    if (/^\s*```/.test(t)) fenced = !fenced;
    else if (!fenced && /^What `[^`]+` takes:\s*\[/.test(t)) fail(f, i + 1, "lead-in", "a line that only says \"What `key` takes\" after an example: put the link in the sentence that names the key, or leave it out");
  });
}

// ---------------------------------------------------------------------------------------------------- code blocks

/** The fence info: `<lang> [theme|config] [continues] [expect=a,b]`. Returns the parts, or a message. */
const parseInfo = (info) => {
  if (info === "") return { lang: "" };
  const [lang, ...rest] = info.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [""]; // a value may be quoted: caption="a few words"
  const out = { lang: lang.toLowerCase(), kind: "plain", continues: false, output: false, expect: [] };
  if (["typescript", "js", "jsx", "javascript", "mjs"].includes(out.lang)) return { error: `"${lang}" blocks are not compiled: write ts or tsx (or skip the block with a reason)` };
  for (const t of rest) {
    if (t === "theme" || t === "config") {
      if (out.kind !== "plain") return { error: `"${info}": only one of theme and config` };
      out.kind = t;
    } else if (t === "continues") out.continues = true;
    else if (t === "output") out.output = true;
    else if (t === "compiled") out.compiled = true;
    else if (t === "fails") out.fails = true;
    else if (out.fails && out.kind === "config" && !out.failCode && /^[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+$/.test(t)) out.failCode = t;
    else if (/^caption="[^"]*"$/.test(t)) out.caption = t.slice(9, -1);
    else if (t === "preview") out.preview = "markup";
    else if (/^preview=(?:swatches|specimen|bars|wheel)$/.test(t)) out.preview = t.slice(8);
    else if (t.startsWith("expect=") && t.length > 7) out.expect.push(...t.slice(7).split(",").filter(Boolean));
    else return { error: `"${t}" is not part of the fence grammar (a code goes after \`ts config fails\`, as in \`ts config fails name.clash\`): <lang> [theme|config] [continues] [output] [fails] [preview|preview=swatches|specimen|bars|wheel] [caption="…"] [expect=code,code]` };
  }
  const code = out.lang === "ts" || out.lang === "tsx";
  if (out.kind === "theme" && !(out.lang === "ts" || out.lang === "json")) return { error: "theme blocks are ts or json" };
  if (out.kind === "config" && out.lang !== "ts") return { error: "config blocks are ts" };
  if (out.continues && !(code && out.kind === "plain")) return { error: "continues goes on a plain ts or tsx block" };
  if (out.output && !(out.lang === "css" && out.kind === "plain" && !out.continues && out.expect.length === 0)) return { error: "output goes on a css block alone: ```css output" };
  if (out.caption !== undefined && !out.preview) return { error: "caption= goes on a preview block" };
  if (out.compiled && !(out.lang === "css" && out.kind === "plain" && !out.output && !out.continues && out.expect.length === 0)) return { error: "compiled goes on a css block alone: ```css compiled" };
  if (out.fails && !((out.kind === "theme" || out.kind === "config") && out.lang === "ts") && !(out.lang === "scss" && out.kind === "plain")) return { error: "fails goes on a ts theme block (```ts theme fails), a ts config block (```ts config fails <code>) or a scss block (```scss fails)" };
  if (out.fails && out.kind === "config" && !out.failCode) return { error: "a ts config fails block names the code the check prints: ```ts config fails name.clash" };
  if (out.fails && out.expect.length) return { error: "a fails block has no expect=" };
  if (out.preview === "markup" && !(out.lang === "html" && out.kind === "plain")) return { error: "preview goes on an html block: ```html preview" };
  if (out.preview && out.preview !== "markup" && !(out.lang === "txt" && out.kind === "plain")) return { error: "preview=swatches|specimen|bars|wheel goes on a txt block: ```txt preview=swatches" };
  if (out.expect.length && out.kind === "plain") return { error: "expect= goes on a theme or config block" };
  return out;
};

const TMP = mkdtempSync(join(tmpdir(), "refract-docs-check-"));
process.on("exit", () => rmSync(TMP, { recursive: true, force: true }));
const WORKSPACE = {
  core: "refract",
  css: "refract-css",
  scss: "refract-scss",
  "styled-components": "refract-styled-components",
  json: "refract-json",
  starter: "refract-starter",
  tools: "refract-tools",
  migrate: "refract-migrate",
  dtcg: "refract-dtcg",
  "dtcg-import": "refract-dtcg-import",
};

/** The built files a run reads: any `src` file newer than them means the build would not show the current code (as scripts/completion.mjs does). Exit 2 before any build. */
let distChecked = false;
const ensureDist = () => {
  if (distChecked) return;
  distChecked = true;
  for (const [folder, entries] of [["refract", ["dist/cli/bin.cjs", "dist/config.cjs"]], ["refract-css", ["dist/index.cjs"]]]) {
    let built = Infinity;
    for (const e of entries) {
      const f = join(PKG, folder, e);
      if (!existsSync(f)) {
        console.error(`docs:check: packages/${folder}/${e} is missing; run \`pnpm -r build\` first`);
        process.exit(2);
      }
      built = Math.min(built, statSync(f).mtimeMs);
    }
    let newest = { t: 0, f: "" };
    const visit = (d) => {
      if (!existsSync(d)) return;
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const f = join(d, e.name);
        if (e.isDirectory()) visit(f);
        else if (statSync(f).mtimeMs > newest.t) newest = { t: statSync(f).mtimeMs, f };
      }
    };
    visit(join(PKG, folder, "src"));
    // the adapter bundles the shared printing code, so a change there makes its build stale too
    if (folder === "refract-css") visit(join(PKG, "css-print", "src"));
    if (newest.t > built) {
      console.error(`docs:check: ${relative(PKG, newest.f)} is newer than packages/${folder}/dist; run \`pnpm -r build\` first`);
      process.exit(2);
    }
  }
};

/** The scss adapter's build and the Sass that compiles the `scss` blocks: asked for by the first of them. */
let sass;
const ensureSass = () => {
  if (sass) return sass;
  const dist = join(PKG, "refract-scss", "dist", "index.cjs");
  if (!existsSync(dist)) {
    console.error("docs:check: packages/refract-scss/dist/index.cjs is missing; run `pnpm -r build` first");
    process.exit(2);
  }
  const built = statSync(dist).mtimeMs;
  for (const src of [join(PKG, "refract-scss", "src"), join(PKG, "css-print", "src")]) {
    const stale = existsSync(src) && readdirSync(src, { recursive: true }).find((e) => statSync(join(src, e)).mtimeMs > built);
    if (stale) {
      console.error(`docs:check: ${relative(PKG, join(src, stale))} is newer than packages/refract-scss/dist; run \`pnpm -r build\` first`);
      process.exit(2);
    }
  }
  sass = createRequire(join(PKG, "refract-scss", "package.json"))("sass-2");
  return sass;
};

/** The styled-components adapter's build, asked for by the first theme whose styled modules a block reads. */
let styledChecked = false;
const ensureStyled = () => {
  if (styledChecked) return;
  styledChecked = true;
  const dist = join(PKG, "refract-styled-components", "dist", "index.cjs");
  if (!existsSync(dist)) {
    console.error("docs:check: packages/refract-styled-components/dist/index.cjs is missing; run `pnpm -r build` first");
    process.exit(2);
  }
  const built = statSync(dist).mtimeMs;
  for (const src of [join(PKG, "refract-styled-components", "src"), join(PKG, "css-print", "src")]) {
    const stale = existsSync(src) && readdirSync(src, { recursive: true }).find((e) => statSync(join(src, e)).mtimeMs > built);
    if (stale) {
      console.error(`docs:check: ${relative(PKG, join(src, stale))} is newer than packages/refract-styled-components/dist; run \`pnpm -r build\` first`);
      process.exit(2);
    }
  }
};
/** Does this ts or tsx text import the styled modules or styled-components? */
const STYLED_IMPORT = /\bfrom\s+["'](?:styled-components|@refract-theme\/styled(?:\/[^"']*)?)["']|\bimport\s+(?:type\s+\{\}\s+from\s+)?["']@refract-theme\/styled\//;

/** Compiles a `scss` block with the build of `dir` on the load path: `{ css }`, or `{ error, line }` (a warning is an error here). */
const compileScss = (dir, text) => {
  const { compileString, Logger } = ensureSass();
  const url = pathToFileURL(join(dir, "block.scss"));
  const warnings = [];
  try {
    const { css } = compileString(text, { url, loadPaths: [dir], logger: { ...Logger.silent, warn: (m) => warnings.push(m) } });
    return warnings.length ? { error: warnings[0].split("\n")[0], line: 0 } : { css };
  } catch (e) {
    return { error: String(e.sassMessage ?? e.message ?? e), line: e.span?.url?.href === url.href ? e.span.start.line : -1 };
  }
};

/** A project folder the CLI and Node can run in: its own package.json (the app `acme-web`, so the prefix is `acme`) and the workspace packages linked under their names. */
const project = (name) => {
  const dir = join(TMP, name);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  writeFileSync(join(dir, "package.json"), '{"name":"acme-web"}');
  for (const [x, folder] of Object.entries(WORKSPACE)) if (existsSync(join(PKG, folder))) symlinkSync(join(PKG, folder), join(dir, "node_modules", "@refractkit", x), "dir");
  return dir;
};

const CLI = join(PKG, "refract", "dist", "cli", "bin.cjs");
const run = (cwd, argv) => spawnSync(process.execPath, [CLI, ...argv], { cwd, encoding: "utf8", maxBuffer: 1 << 28 });

/** Builds a project with the CSS adapter and returns its messages, or the reason it could not. */
const buildTheme = (dir) => {
  const r = run(dir, ["build", "--json"]);
  let env;
  try {
    env = JSON.parse(r.stdout);
  } catch {
    return { messages: [], broke: (r.stderr || r.stdout || `exit ${r.status}`).trim().split("\n").slice(0, 3).join(" | ") };
  }
  return { messages: env.messages ?? [], broke: undefined, ok: env.ok };
};

/**
 * The JS and JSON forms of a `ts theme` block (the site shows them as tabs beside TS) must build to what the TS form builds: the same
 * `theme.css` and `manifest.json`. A form that cannot be made, or builds differently, fails at the block's line (kind `forms`).
 */
const checkForms = (f, block, id, text, tsDir, tsBuild, adapters) => {
  const sig = (messages) => messages.map((m) => `${m.level} ${m.code} ${m.path ?? ""}`).sort().join("\n");
  const forms = themeForms(text, PKG);
  if (forms.json === null && !forms.exempt) return void fail(f, block.line, "forms", `the JSON form cannot be made: ${forms.why}`);
  if (forms.exempt) skipped.push({ file: rel(f), line: block.line, reason: `no JSON form: ${forms.why}` });
  const read = (d, n) => (existsSync(join(d, "refract", n)) ? readFileSync(join(d, "refract", n), "utf8") : null);
  for (const [name, file, body] of [["JS", "theme.js", forms.js], ["JSON", "theme.json", forms.json]]) {
    if (body === null) continue;
    const dir = project(`theme-${id}-${name.toLowerCase()}`);
    writeFileSync(join(dir, "package.json"), '{"name":"acme-web","type":"module"}');
    writeFileSync(join(dir, file), body);
    writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ themes: [{ name: "docs", theme: `./${file}` }], adapters }));
    const r = buildTheme(dir);
    if (r.broke) { fail(f, block.line, "forms", `the ${name} form does not build: ${r.broke}`); continue; }
    const bad = r.messages.find((m) => m.level === "error");
    if (r.ok === false || bad) { fail(f, block.line, "forms", `the ${name} form's build fails: ${bad ? `${bad.code}${bad.path ? ` at ${bad.path}` : ""}: ${bad.problem}` : "no output"}`); continue; }
    if (sig(r.messages) !== sig(tsBuild.messages)) { fail(f, block.line, "forms", `the ${name} form builds with other messages than the TS form (errors, warnings, notes: ${[...new Set([...sig(r.messages).split("\n"), ...sig(tsBuild.messages).split("\n")])].filter((x) => sig(r.messages).split("\n").includes(x) !== sig(tsBuild.messages).split("\n").includes(x)).join("; ")})`); continue; }
    for (const out of ["theme.css", "manifest.json"]) if (read(dir, out) !== read(tsDir, out)) { fail(f, block.line, "forms", `the ${name} form builds a different ${out} than the TS form`); break; }
  }
};

/** The txt block after a `ts theme fails` block must show every error the build printed: code, path, problem and fix (the theme's name is left out). */
const checkMessage = (f, block, text, errors, who = "build") => {
  const flat = (t) => t.replace(/\s+/g, " ").replace(/ in [\w-]+:/g, ":");
  const shown = flat(text);
  for (const m of errors) {
    const bits = [`error[${m.code}]`, ...(m.path ? [m.path] : []), m.problem, ...(m.fix ? [m.fix] : [])];
    const miss = bits.find((b) => !shown.includes(flat(b)));
    if (miss) fail(f, block.line, "fails", `the message block does not show what the ${who} prints: "${miss}" is missing (the ${who} says: error[${m.code}] ${m.path ?? ""}: ${m.problem}${m.fix ? "; " + m.fix : ""})`);
  }
};

const judge = (page, block, messages, expect, kind) => {
  for (const m of messages) {
    if (m.level === "error") fail(page.file, block.line, kind, `error[${m.code}] ${m.path ? m.path + ": " : ""}${m.problem}`);
    else if (m.level === "warning" && !expect.includes(m.code)) fail(page.file, block.line, kind, `warning[${m.code}] ${m.path ? m.path + ": " : ""}${m.problem} (list the code in expect= to allow it)`);
  }
};

/** The worked example's build, made once, when a block has no theme block before it. */
let golden;
const getGolden = () => {
  if (golden !== undefined) return golden;
  const src = join(PKG, "theme-fixtures", "golden");
  const dir = project("golden");
  for (const d of ["theme", "types"]) cpSync(join(src, d), join(dir, d), { recursive: true });
  cpSync(join(src, "refract.config.css-only.ts"), join(dir, "refract.config.ts"));
  const r = run(dir, ["build"]);
  if (r.status !== 0) {
    fail(join(ROOT, "docs", "README.md"), 1, "build", `the worked example did not build: ${(r.stderr || r.stdout).trim().split("\n").slice(-2).join(" | ")}`);
    golden = null;
  } else golden = { dir, label: "the worked example" };
  return golden;
};

// ---- what a build knows, for `html` and `css output` blocks
const manifests = new Map();
const manifestOf = (t) => {
  if (!manifests.has(t.dir)) manifests.set(t.dir, JSON.parse(readFileSync(join(t.dir, "refract", "manifest.json"), "utf8")));
  return manifests.get(t.dir);
};
/** The class names and the attributes (with their values, where the manifest lists them) the manifest knows under its prefix. */
const knownMarkup = (m) => {
  const prefix = m.theme?.prefix ?? "";
  const classes = new Set();
  const attrs = new Map(); // name -> Set of values, or null when any
  const note = (name, values) => {
    const had = attrs.get(name);
    if (values) attrs.set(name, new Set([...(had ?? []), ...values]));
    else if (!attrs.has(name)) attrs.set(name, null);
  };
  const visit = (v) => {
    if (typeof v === "string") {
      if (prefix && v.startsWith(`data-${prefix}-`)) note(v, null);
      else if (prefix && v.startsWith(`${prefix}-`) && /^[\w-]+$/.test(v)) classes.add(v);
    } else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === "object") {
      if (typeof v.attribute === "string" && Array.isArray(v.values)) note(v.attribute, v.values.map(String));
      if (v.attributes && typeof v.attributes === "object" && !Array.isArray(v.attributes)) for (const [k, x] of Object.entries(v.attributes)) note(k, typeof x === "string" ? [x] : null);
      for (const x of Object.values(v)) visit(x);
    }
  };
  visit(m);
  return { prefix, classes, attrs };
};
const lineAt = (text, index) => text.slice(0, index).split("\n").length;
const checkMarkup = (page, block, text, t) => {
  const known = knownMarkup(manifestOf(t));
  if (!known.prefix) return;
  const tag = ` (checked against ${t.label})`;
  for (const m of text.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    for (const c of (m[1] ?? m[2]).split(/\s+/)) if (c.startsWith(`${known.prefix}-`) && !known.classes.has(c)) fail(page.file, block.line + lineAt(text, m.index), "markup", `class "${c}" is not a class the manifest lists${tag}`);
  }
  for (const m of text.matchAll(new RegExp(`\\b(data-${known.prefix}-[a-z0-9-]*)(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+)))?`, "g"))) {
    const at = block.line + lineAt(text, m.index);
    if (!known.attrs.has(m[1])) {
      fail(page.file, at, "markup", `attribute "${m[1]}" is not one the manifest knows${tag}`);
      continue;
    }
    const value = m[2] ?? m[3] ?? m[4];
    const values = known.attrs.get(m[1]);
    if (value !== undefined && values && !values.has(value)) fail(page.file, at, "markup", `"${m[1]}" has no value "${value}"; the manifest lists ${[...values].join(", ")}${tag}`);
  }
};

const requirePostcss = () => createRequire(join(PKG, "theme-fixtures", "package.json"))("postcss");
/** The rules of a stylesheet in document order, each as `{ selector, decls }` with whitespace collapsed. */
const rulesOf = (postcss, css, atRules = false) => {
  const out = [];
  postcss.parse(css).walkRules((r) => {
    const decls = [];
    r.each((n) => {
      if (n.type === "decl") decls.push(`${n.prop.trim()}: ${n.value.replace(/\s+/g, " ").trim()}${n.important ? " !important" : ""}`);
    });
    let selector = r.selector.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").trim();
    // a compiled stylesheet is compared with its at-rules: the query or the layer is what a mixin is about
    for (let p = r.parent; atRules && p?.type === "atrule"; p = p.parent) selector = `@${p.name} ${p.params.replace(/\s+/g, " ")} { ${selector}`;
    out.push({ selector, decls });
  });
  return out;
};
/** `sheet`: the stylesheet the block is compared with; without one, the built theme.css. */
const checkOutput = (page, block, text, t, sheet, name = "theme.css", whose = "the built theme.css") => {
  let want;
  let built;
  try {
    const postcss = requirePostcss();
    want = rulesOf(postcss, text, sheet !== undefined);
    built = rulesOf(postcss, sheet ?? readFileSync(join(t.dir, "refract", "theme.css"), "utf8"), sheet !== undefined);
  } catch (e) {
    fail(page.file, block.line, "output", `the CSS does not parse: ${String(e?.message ?? e).split("\n")[0]}`);
    return;
  }
  if (want.length === 0) {
    fail(page.file, block.line, "output", "the block holds no rule");
    return;
  }
  const same = (a, b) => a.selector === b.selector && a.decls.length === b.decls.length && a.decls.every((d, i) => d === b.decls[i]);
  let best = { n: -1, at: -1 };
  for (let i = 0; i < built.length; i++) {
    if (built[i].selector !== want[0].selector) continue;
    let n = 0;
    while (n < want.length && i + n < built.length && same(want[n], built[i + n])) n++;
    if (n > best.n) best = { n, at: i };
    if (n === want.length) return;
  }
  const tag = ` (compared with ${name} of ${t.label})`;
  if (best.at < 0) return void fail(page.file, block.line, "output", `rule 1 "${want[0].selector}" is not a rule of ${whose}${tag}`);
  const w = want[best.n];
  const b = built[best.at + best.n];
  if (!b) fail(page.file, block.line, "output", `rule ${best.n + 1} "${w.selector}" has no counterpart: ${whose} ends after rule ${best.n}${tag}`);
  else if (w.selector !== b.selector) fail(page.file, block.line, "output", `rule ${best.n + 1} is "${w.selector}"; ${whose} has "${b.selector}" there${tag}`);
  else fail(page.file, block.line, "output", `rule ${best.n + 1} "${w.selector}" differs: the page has { ${w.decls.join("; ")} }, the build has { ${b.decls.join("; ")} }${tag}`);
};

let seq = 0;
/** The type-check set: temp files with how their lines map back, and the build their `@refract-theme` imports read. */
const tcFiles = [];
const addTc = (name, text, page, block, prefixLines, target) => {
  const path = join(TMP, "tc", name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${text}\nexport {};\n`);
  tcFiles.push({ path, page, block, prefixLines, target });
};

for (const f of pages) {
  const page = pageOf(f);
  let lastPlain = null; // { text, ext } of the previous plain ts/tsx block, with its own chain
  let lastTheme = null; // { dir, label } of the nearest preceding theme block that was built
  let pendingFail = null; // { line, errors } of a `ts theme fails` block whose message block is next
  let lastScss = null; // { css, label } of the nearest preceding scss block that compiled
  for (const block of page.blocks) {
    const skip = block.skip;
    if (skip) {
      if (skip.reason === "") fail(f, skip.line, "skip", "a skip marker needs a reason: <!-- docs-check: skip <reason> -->");
      else skipped.push({ file: rel(f), line: block.line, reason: skip.reason });
      page.skips = page.skips.filter((s) => s.line !== skip.line);
    }
    const info = parseInfo(block.info);
    if (info.error) {
      if (!skip) fail(f, block.line, "fence", info.error);
      continue;
    }
    const text = block.lines.join("\n");
    const code = info.lang === "ts" || info.lang === "tsx";
    if (skip) {
      if (code && info.kind === "plain") lastPlain = null;
      continue;
    }
    const id = ++seq;
    if (pendingFail) {
      const want = pendingFail;
      pendingFail = null;
      if (info.lang !== "txt" || info.kind !== "plain") fail(f, want.line, "fails", `a ${want.what} fails block is followed by a txt block with the message it prints`);
      else if (want.sass !== undefined) {
        const flat = (x) => x.replace(/\s+/g, " ").trim();
        if (flat(text) === "" || !flat(want.sass).includes(flat(text))) fail(f, block.line, "message", `Sass prints: ${flat(want.sass)}`);
      } else checkMessage(f, block, text, want.errors, want.who);
    }
    if (code && info.kind === "plain") {
      ensureDist();
      let body = text;
      let ext = info.lang;
      let prefix = 0;
      if (info.continues) {
        if (!lastPlain) {
          fail(f, block.line, "fence", "continues has no previous ts or tsx block on this page");
          continue;
        }
        prefix = lastPlain.text.split("\n").length;
        body = `${lastPlain.text}\n${text}`;
        if (lastPlain.ext === "tsx") ext = "tsx";
      }
      lastPlain = { text: body, ext };
      const target = lastTheme ?? (themeSeen(page, block) ? null : getGolden());
      if (target === null) continue; // the theme block before it did not build: that failure is reported
      compiled++;
      addTc(`${id}.${ext}`, body, page, block, prefix, target);
    } else if (info.kind === "theme") {
      ensureDist();
      const json = info.lang === "json";
      compiled++;
      // a comment that names a printed variable (`--acme-text`) is read by the build's content scan as a use of it, and trims the output
      text.split("\n").forEach((l, k) => {
        if (/(?:\/\/|\/\*|^\s*\*).*(?:^|[^\w-])--[a-z][a-z0-9]*-[a-z0-9]/.test(l)) fail(f, block.line + k + 1, "comment-var", "a comment in a theme block names a printed variable (--<prefix>-…): the content scan reads it as a use and trims the output; say it in the prose");
      });
      if (!json) {
        if (!info.fails) addTc(`${id}.ts`, text, page, block, 0, null); // a theme the build must reject is not type-checked: an editor error would hide the build message
      } else {
        try {
          JSON.parse(text);
        } catch (e) {
          fail(f, block.line, "build", `the JSON does not parse: ${e.message}`);
          lastTheme = null;
          continue;
        }
      }
      const dir = project(`theme-${id}`);
      const file = json ? "theme.json" : "theme.ts";
      writeFileSync(join(dir, file), text + "\n");
      // the pages describe a TS project, so a message that names the config file names refract.config.ts; a JSON theme block gets the JSON config
      // the scss adapter prints too when a scss block reads this theme (up to the next theme block)
      const next = page.blocks.find((b) => b.line > block.line && /^(?:ts|json) theme\b/.test(b.info));
      const scss = page.blocks.some((b) => /^scss\b/.test(b.info) && !b.skip && b.line > block.line && b.line < (next?.line ?? Infinity));
      if (scss) ensureSass();
      const styled = page.blocks.some((b) => /^tsx?\b/.test(b.info) && !b.skip && b.line > block.line && b.line < (next?.line ?? Infinity) && STYLED_IMPORT.test(b.lines.join("\n")));
      if (styled) ensureStyled();
      const config = { themes: [{ name: "docs", theme: `./${file}` }], adapters: [{ use: "css" }, ...(scss ? [{ use: "scss" }] : []), ...(styled ? [{ use: "styled-components" }] : [])] };
      if (json) writeFileSync(join(dir, "refract.config.json"), JSON.stringify(config));
      else writeFileSync(join(dir, "refract.config.ts"), `export default ${JSON.stringify(config)};\n`);
      const r = buildTheme(dir);
      if (r.broke) fail(f, block.line, "build", r.broke);
      else if (info.fails) {
        const errors = r.messages.filter((m) => m.level === "error");
        if (!errors.length) fail(f, block.line, "fails", "this theme is marked `fails` but the build accepts it");
        else pendingFail = { line: block.line, errors, what: "ts theme", who: "build" };
      } else judge(page, block, r.messages, info.expect, "build");
      lastTheme = existsSync(join(dir, "refract", "manifest.json")) ? { dir, label: `the theme at line ${block.line}` } : null;
      if (!json && !info.fails && !r.broke) checkForms(f, block, id, text, dir, r, config.adapters);
      page.themeLines = [...(page.themeLines ?? []), block.line];
    } else if (info.lang === "ts" && info.kind === "config") {
      ensureDist();
      compiled++;
      if (!info.fails) addTc(`${id}.ts`, text, page, block, 0, null); // a config the check must reject is not type-checked: an editor error would hide the message
      const dir = project(`config-${id}`);
      const file = join(dir, "refract.config.ts");
      writeFileSync(file, text + "\n");
      try {
        const mod = await import(pathToFileURL(file).href);
        const { checkConfig } = createRequire(import.meta.url)(join(PKG, "refract", "dist", "config.cjs"));
        const messages = checkConfig(mod.default, "refract.config.ts");
        if (!info.fails) judge(page, block, messages, info.expect, "config");
        else {
          const errors = messages.filter((m) => m.level === "error");
          if (!errors.length) fail(f, block.line, "fails", "this config is marked `fails` but the check accepts it");
          else if (!errors.some((m) => m.code === info.failCode)) fail(f, block.line, "fails", `this config is marked \`fails ${info.failCode}\` but the check prints ${errors.map((m) => m.code).join(", ")}`);
          else pendingFail = { line: block.line, errors, what: "ts config", who: "check" };
        }
      } catch (e) {
        fail(f, block.line, "config", `the config does not load: ${String(e?.message ?? e).split("\n")[0]}`);
      }
    } else if (info.preview && info.preview !== "markup") {
      if (!lastTheme) {
        fail(f, block.line, "preview", themeSeen(page, block) ? "the theme block before it did not build" : "a preview needs a theme block before it on the page");
        continue;
      }
      compiled++;
      const names = [...readFileSync(join(lastTheme.dir, "refract", "theme.css"), "utf8").matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
      if (info.preview === "wheel") {
        // the lines name the source token (colors.brand) and optionally schemes; the site draws one wheel per scheme
        const words = text.split(/\s+/).filter(Boolean), src = words.find((w) => /^colors\./.test(w));
        const SCHEMES = ["complement", "analogous", "split-complement", "triadic", "tetradic"];
        if (!src) fail(f, block.line, "preview", "preview=wheel needs the source token on a line, e.g. colors.brand");
        else if (!names.some((n) => new RegExp("^--[a-z0-9]+-color-" + src.slice(7).replace(/\./g, "-") + "$").test(n))) fail(f, block.line, "preview", `"${src}" has no variable in the built theme.css (${lastTheme.label})`);
        for (const w of words) if (w !== src && !SCHEMES.includes(w)) fail(f, block.line, "preview", `"${w}" is not a harmony scheme (${SCHEMES.join(", ")})`);
        continue;
      }
      for (const g of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
        const re = new RegExp("^" + g.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
        if (!names.some((n) => re.test(n))) fail(f, block.line, "preview", `"${g}" matches no variable of the built theme.css (${lastTheme.label})`);
      }
    } else if (info.lang === "html") {
      if (info.preview && !lastTheme) {
        fail(f, block.line, "preview", themeSeen(page, block) ? "the theme block before it did not build" : "a preview needs a theme block before it on the page");
        continue;
      }
      const t = lastTheme ?? (themeSeen(page, block) ? null : (ensureDist(), getGolden()));
      if (!t) continue;
      compiled++;
      checkMarkup(page, block, text, t);
    } else if (info.lang === "scss") {
      lastScss = null;
      if (!lastTheme) {
        fail(f, block.line, "scss", themeSeen(page, block) ? "the theme block before it did not build" : "a scss block needs a theme block before it on the page");
        continue;
      }
      compiled++;
      const r = compileScss(lastTheme.dir, text);
      if (info.fails) {
        if (r.error === undefined) fail(f, block.line, "fails", "this stylesheet is marked `fails` but Sass compiles it");
        else pendingFail = { line: block.line, sass: r.error, what: "scss" };
      } else if (r.error !== undefined) fail(f, block.line + 1 + Math.max(r.line, -1), "scss", `${r.error.replace(/\s+/g, " ")} (compiled against ${lastTheme.label})`);
      else lastScss = { css: r.css, label: lastTheme.label };
    } else if (info.compiled) {
      if (!lastScss) {
        fail(f, block.line, "output", "a css compiled block follows a scss block that compiles");
        continue;
      }
      compiled++;
      checkOutput(page, block, text, lastScss, lastScss.css, "what the scss block before it compiles to, with", "the compiled stylesheet");
    } else if (info.output) {
      if (!lastTheme) {
        fail(f, block.line, "output", themeSeen(page, block) ? "the theme block before it did not build" : "a css output block needs a theme block before it on the page");
        continue;
      }
      compiled++;
      checkOutput(page, block, text, lastTheme);
    }
  }
  if (pendingFail) fail(f, pendingFail.line, "fails", `a ${pendingFail.what} fails block is followed by a txt block with the message it prints: this one is the last block of the page`);
}

/** Whether a theme block (built or not) sits before `block` on the page. */
function themeSeen(page, block) {
  return (page.themeLines ?? []).some((l) => l < block.line);
}

for (const f of pages) for (const s of pageOf(f).skips) fail(f, s.line, "skip", "a skip marker must be on the line right before a code block");

// ---------------------------------------------------------------------------------------------------- the type check

if (tcFiles.length > 0) {
  const base = {};
  base["@refractkit/core"] = [join(PKG, "refract", "src", "index.ts")];
  base["@refractkit/core/*"] = [join(PKG, "refract", "src", "*.ts")];
  for (const [x, folder] of Object.entries(WORKSPACE)) {
    if (x === "core" || !existsSync(join(PKG, folder, "src", "index.ts"))) continue;
    base[`@refractkit/${x}`] = [join(PKG, folder, "src", "index.ts")];
  }
  // A tsx block needs JSX types, and React's are not installed here: a minimal `react/jsx-runtime` whose intrinsic elements take any
  // props, so a block is checked for its Refract imports and calls (a helper's props, an import path), not for element or prop names.
  // Vite is not linked here either: `defineConfig` alone, for the empty vite.config.ts a page shows.
  const shim = join(project("jsx"), "react-jsx-runtime.d.ts");
  writeFileSync(
    shim,
    'declare module "react/jsx-runtime" {\n  export const jsx: any;\n  export const jsxs: any;\n  export const Fragment: any;\n  export namespace JSX {\n    type Element = unknown;\n    interface ElementChildrenAttribute { children: {} }\n    interface IntrinsicElements { [name: string]: Record<string, unknown> }\n  }\n}\ndeclare module "vite" {\n  export function defineConfig(config: object): object;\n}\n',
  );
  // The blocks that import the styled modules or styled-components are checked against React's and styled-components' own types, as an app's are, so a wrong prop or element name fails. Next is not installed: the
  // few names of it the pages use are declared here.
  const real = (t) => STYLED_IMPORT.test(readFileSync(t.path, "utf8"));
  const realTypes = () => {
    const from = createRequire(join(PKG, "refract-styled-components", "package.json"));
    const of = (name) => dirname(from.resolve(`${name}/package.json`));
    const react = of("@types/react");
    return { react: [join(react, "index.d.ts")], "react/*": [join(react, "*")], "styled-components": [of("styled-components")] };
  };
  let nextFile;
  const nextShim = () => {
    if (nextFile) return nextFile;
    const file = join(project("next"), "next.d.ts");
    writeFileSync(
      file,
      'declare module "next/navigation" {\n  export function useServerInsertedHTML(callback: () => import("react").ReactNode): void;\n}\ndeclare module "next" {\n  export interface NextConfig {\n    compiler?: { styledComponents?: boolean };\n  }\n}\ndeclare module "react-dom/client" {\n  export function createRoot(container: Element): { render(children: import("react").ReactNode): void };\n}\ndeclare module "*.css";\n',
    );
    return (nextFile = file);
  };
  // one program per build the blocks read (`@refract-theme` is mapped to that build's refract/ folder), and per kind of types
  const groups = new Map();
  for (const t of tcFiles) {
    const key = `${real(t) ? "real" : "shim"}\0${t.target?.dir ?? ""}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  for (const [group, files] of groups) {
    const [kind, key] = group.split("\0");
    const paths = { ...base, ...(kind === "real" ? realTypes() : {}) };
    if (key) {
      paths["@refract-theme"] = [join(key, "refract", "index.d.ts")];
      paths["@refract-theme/*"] = [join(key, "refract", "*")];
    }
    const options = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      strict: true,
      noEmit: true,
      allowImportingTsExtensions: true,
      skipLibCheck: true,
      jsx: ts.JsxEmit.ReactJSX,
      paths,
      types: [],
    };
    const program = ts.createProgram([kind === "real" ? nextShim() : shim, ...files.map((t) => t.path)], options);
    for (const t of files) {
      const sf = program.getSourceFile(t.path);
      if (!sf) continue;
      for (const d of [...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf)]) {
        const line = d.start === undefined ? 1 : sf.getLineAndCharacterOfPosition(d.start).line + 1;
        if (line <= t.prefixLines) continue; // inside the block it continues: that block reports it
        const at = t.block.line + (line - t.prefixLines);
        fail(t.page.file, at, "type", `TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}${t.target ? ` (checked against ${t.target.label})` : ""}`);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------- the report

// config tables (step 267): the tables of reference/config.md and the adapter pages are written from the config's source; a page that differs fails
for (const p of await syncTables(ROOT, { write: false })) failures.push(p.line !== undefined ? { ...p, kind: "config" } : p);

// the Values page (step 282): its blocks are written from the theme's schema and the texts of values-docs.ts; a page that differs, a set of values with no text or a text for a value that is gone fails
for (const p of await syncValues(ROOT, { write: false })) failures.push({ ...p, kind: "values" });
for (const p of await syncMessages(ROOT, { write: false })) failures.push({ ...p, kind: "messages" });

// ---------------------------------------------------------------------------------------------------- values (step 282)

// A page that writes a named value of a key must, on that page, list the key's values or link its entry of reference/values.md. The sets are the Values page's own (the theme's schema and
// the texts of core/schema/values-docs.ts); a value is read in a theme or config block (the property path is known) and in inline code (`key: "value"`; the name of the key is all there is).
const VALUES_OK = /^\s*<!--\s*docs-check:\s*values-ok(?:\s+(.*?))?\s*-->\s*$/;
if (existsSync(join(ROOT, "docs", VALUES_PAGE))) {
  const model = await valuesModel();
  const sets = model.entries.filter((e) => !e.unchecked && e.elsewhere !== "cli");
  const segs = (key) => key.split(".");
  const literal = (key) => segs(key).filter((x) => !/^<.*>$/.test(x));
  // a key matches a written path whole; a set that is `anywhere` (a condition, a scale: written wherever a token or a part is) matches the end of the path
  const pathRe = (key, tail) => new RegExp(`${tail ? "(?:^|\\.)" : "^"}${segs(key).map((x) => (/^<.*>$/.test(x) ? "[^.]+" : x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("\\.")}$`);
  const matchers = sets.map((e) => ({ e, res: e.keys.map((k) => pathRe(k, e.anywhere)), lasts: e.keys.map((k) => literal(k).at(-1)) }));
  // names that are CSS properties too: a span like `display: "block"` is as likely CSS as a key, so it is not read by name (the same key in a block is)
  const CSS_NAMES = new Set(["display", "color", "direction"]);
  // the entry a (path, value) pair of a block belongs to; `css` blocks hold CSS properties, not theme keys
  const byPath = (path, value) => {
    if (path.includes("css")) return undefined;
    // a value under a brand or a mode of a token is the token's own key: `brands.<b>` and `modes.<mode>.<value>` are dropped, and a variant token's `when.value`
    const flat = [];
    for (let i = 0; i < path.length; i++) {
      if (path[i] === "brands" || (path[i] === "modes" && i + 1 < path.length)) i += path[i] === "modes" ? 2 : 1;
      else if (path[i] === "when" && path[i + 1] === "value") i += 1;
      else flat.push(path[i]);
    }
    const joined = flat.join(".");
    // a mode's bind: the value is a query, `(prefers-color-scheme: dark)`; the set's values are its features
    const feature = /^\(\s*([a-z-]+)/.exec(value)?.[1];
    if (feature && path.includes("bind")) return matchers.find(({ e }) => e.source === "bind" && e.valueList.includes(feature))?.e;
    return matchers.find(({ e, res }) => e.valueList.includes(value) && res.some((r) => r.test(joined)))?.e;
  };
  const byName = (name, value) => (CSS_NAMES.has(name) ? undefined : matchers.find(({ e, lasts }) => e.valueList.includes(value) && lasts.includes(name))?.e);
  // a value is listed when an inline-code span of the page's prose is the value, or holds it in quotes (`"golden"`, `scale: "golden"`)
  // a set of one or two words (`px` and `rem`, `light` and `dark`, `none`) is not "listed" by the words showing up somewhere on a page: only the link counts
  const listsAll = (spans, e) => e.valueList.length > 2 && e.valueList.every((v) => spans.some((sp) => sp === v || sp === `"${v}"` || sp.includes(`"${v}"`)));

  const valueOf = (node) => (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : ts.isNumericLiteral(node) ? node.text : undefined);
  const nameOf = (n) => (ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNumericLiteral(n) ? n.text : undefined);
  /** The (path, value, line offset) of every string or number a property is set to in a TypeScript block; a path goes through objects, arrays and the arguments of calls. */
  const tsWrites = (text) => {
    const sf = ts.createSourceFile("block.ts", text, ts.ScriptTarget.ES2022, true);
    const out = [];
    const visit = (n, path) => {
      if (ts.isPropertyAssignment(n)) {
        const name = nameOf(n.name);
        if (name !== undefined) {
          const v = valueOf(n.initializer);
          if (v !== undefined) out.push({ path: [...path, name], value: v, line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line });
          // a list of words (`states: ["hover", "focus"]`): each is a value of the key
          if (ts.isArrayLiteralExpression(n.initializer))
            for (const el of n.initializer.elements) {
              const x = valueOf(el);
              if (x !== undefined) out.push({ path: [...path, name], value: x, line: sf.getLineAndCharacterOfPosition(el.getStart(sf)).line });
            }
          return visit(n.initializer, [...path, name]);
        }
      }
      ts.forEachChild(n, (c) => visit(c, path));
    };
    visit(sf, []);
    return out;
  };
  const jsonWrites = (text) => {
    const out = [];
    const visit = (v, path) => {
      if (Array.isArray(v)) v.forEach((x) => visit(x, path));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (typeof x === "string" || typeof x === "number" ? out.push({ path: [...path, k], value: String(x), line: 0 }) : visit(x, [...path, k]));
    };
    try {
      visit(JSON.parse(text), []);
    } catch {
      /* a JSON block that does not parse is the build check's failure */
    }
    return out;
  };

  for (const f of pages) {
    if (rel(f) === `docs/${VALUES_PAGE}`) continue;
    const page = pageOf(f);
    const exempt = page.lines.map((l, i) => ({ m: VALUES_OK.exec(l), line: i + 1 })).find((x) => x.m);
    if (exempt) {
      if (!(exempt.m[1] ?? "").trim()) fail(f, exempt.line, "skip", "a values-ok marker needs a reason: <!-- docs-check: values-ok <reason> -->");
      else skipped.push({ file: rel(f), line: exempt.line, reason: `values-ok: ${exempt.m[1].trim()}` });
      continue;
    }
    const links = page.links.map((l) => l.url);
    const proseSpans = [];
    let inFence = false;
    for (const l of page.lines) {
      if (/^ {0,3}(`{3,}|~{3,})/.test(l)) inFence = !inFence;
      else if (!inFence) for (const m of l.matchAll(/`([^`]+)`/g)) proseSpans.push(m[1]);
    }
    const done = (e) => e.anchors.some((a) => links.some((u) => u.endsWith(`values.md#${a}`))) || listsAll(proseSpans, e);
    const reported = new Set();
    const report = (line, what, e) => {
      if (done(e) || reported.has(e)) return;
      reported.add(e);
      fail(f, line, "values", `${what} writes a value of ${e.keys[0]} (${e.valueList.slice(0, 6).join(", ")}${e.valueList.length > 6 ? ", …" : ""}); list its values on this page, or link its entry: [Values](${"../".repeat(rel(f).split("/").length - 2)}reference/values.md#${e.anchors[0]})`);
    };
    const fenced = new Set();
    for (const block of page.blocks) {
      for (let i = block.line; i <= (block.end ?? block.line); i++) fenced.add(i);
      if (block.skip) continue;
      const info = parseInfo(block.info);
      if (info.error || (info.kind !== "theme" && info.kind !== "config") || info.fails) continue;
      const writes = info.lang === "json" ? jsonWrites(block.lines.join("\n")) : tsWrites(block.lines.join("\n"));
      for (const w of writes) {
        const e = byPath(w.path, w.value);
        if (e) report(block.line + 1 + w.line, `the block writes ${w.path.at(-1)}: ${JSON.stringify(w.value)} and`, e);
      }
    }
    page.lines.forEach((l, i) => {
      if (fenced.has(i + 1)) return;
      for (const span of l.matchAll(/`([^`]+)`/g))
        for (const m of /\bcss\b/.test(span[1]) ? [] : span[1].matchAll(/(?:^|[\s{,(])["']?([A-Za-z_$][\w$]*)["']?\s*[:=]\s*["']([^"']+)["']/g)) {
          const e = byName(m[1], m[2]);
          if (e) report(i + 1, `\`${m[1]}: "${m[2]}"\``, e);
        }
    });
  }
}

failures.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
for (const x of failures) console.log(`${x.file}:${x.line}  ${x.kind}  ${x.message}`);
for (const s of skipped) console.log(`${s.file}:${s.line}  skipped  ${s.reason}`);
console.log(`docs:check: ${pages.length} pages, ${compiled} blocks compiled, ${skipped.length} skipped${skipped.length ? " (listed)" : ""}, ${failures.length} failures`);
// no process.exit(): on Linux it drops what a pipe has not taken yet, and the last lines are the ones that matter
process.exitCode = failures.length > 0 ? 1 : 0;
