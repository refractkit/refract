// `pnpm docs:config` (step 267): writes the config tables of the docs from the config's own source, and `--check` (run by `pnpm docs:check`) fails when a page's table is not what the source says.
//
// Sources (read as TypeScript, never copied): `core/config/docs.ts` (a line per key), `core/config/adapters.ts` (`ADAPTER_OPTIONS`, `ADAPTER_SHORT`), `core/config/defaults.ts` (`CONFIG_DEFAULTS`),
// `core/config/config.generated.ts` (the key types) and `core/messages/not-yet.ts` (what is not built).
//
// A table sits between two markers in a page and is rewritten whole:
//   <!-- config-docs: top -->            ... <!-- /config-docs -->
// Names: top, entry, budget, shared, adapters, adapter:<use> (css, json, dtcg). Pages: reference/config.md has all of them; an adapter's page (ADAPTER_PAGES) has its adapter's (one for every built adapter that has options, so building an adapter asks for its page's table).
//
//   node scripts/config-docs.mjs [--root <dir>]          rewrite the tables
//   node scripts/config-docs.mjs --check [--root <dir>]  list the tables that differ (`file:line  config  message`); exit 1 on any
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import ts from "typescript";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// CONFIG_DOCS_CORE points the generator at another copy of core/ (the tests change a default or a not-yet row there)
const CORE = process.env.CONFIG_DOCS_CORE ? resolve(process.env.CONFIG_DOCS_CORE) : join(REPO, "packages", "refract", "src", "core");

// ---------------------------------------------------------------------------------------------------- the source

/** Transpiles the config's TypeScript sources into a temp folder and imports them: no build needed, nothing copied by hand. */
async function loadSources() {
  const dir = mkdtempSync(join(tmpdir(), "config-docs-"));
  try {
    writeFileSync(join(dir, "package.json"), '{"type":"module"}');
    const put = (name, file, tail = "") => {
      const text = readFileSync(join(CORE, file), "utf8") + tail;
      writeFileSync(join(dir, name), ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
    };
    put("docs.js", "config/docs.ts", "\nexport { TOP, ENTRY, ADAPTER, BUDGET };\n");
    put("adapters.js", "config/adapters.ts");
    put("defaults.js", "config/defaults.ts");
    put("not-yet.js", "messages/not-yet.ts");
    // the config's defaults import a message type only: nothing is left of that import after the transpile
    const [docs, adapters, defaults, notYet] = await Promise.all(["docs", "adapters", "defaults", "not-yet"].map((n) => import(pathToFileURL(join(dir, `${n}.js`)).href)));
    return { docs, adapters, defaults, notYet, types: readFileSync(join(CORE, "config", "config.generated.ts"), "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The properties of `export type <name> = { ... }` of config.generated.ts: `{ key: type text }`, in the source's order. Brace-aware, so a multi-line type is one property. */
function typeProps(source, name) {
  const start = source.indexOf(`export type ${name} = {`);
  if (start < 0) throw new Error(`config.generated.ts has no type ${name}`);
  let i = source.indexOf("{", start) + 1;
  let depth = 1;
  let body = "";
  for (; i < source.length && depth > 0; i++) {
    const c = source[i];
    if (c === "{") depth++;
    if (c === "}") depth--;
    if (depth > 0) body += c;
  }
  const props = {};
  const required = new Set();
  Object.defineProperty(props, "required", { value: required, enumerable: false });
  let cur = "";
  let d = 0;
  for (const line of body.split("\n")) {
    cur += (cur ? "\n" : "") + line;
    for (const c of line) {
      if (c === "{" || c === "(") d++;
      if (c === "}" || c === ")") d--;
    }
    if (d === 0 && /;\s*$/.test(line)) {
      const t = cur.replace(/\/\*[\s\S]*?\*\//g, "").trim();
      cur = "";
      const m = /^(readonly\s+)?(\$?[A-Za-z]\w*)(\?)?:\s*([\s\S]*);$/.exec(t);
      if (!m) continue; // an index signature or a blank
      if (m[1] && m[4].trim() === "never") continue; // a key the config does not have (a hint for a 0.1 name)
      props[m[2]] = m[4].replace(/\s+/g, " ").trim();
      if (!m[3]) required.add(m[2]);
    }
  }
  return props;
}

// ---------------------------------------------------------------------------------------------------- text

/** Markdown-safe text outside code spans: `<` and `>` as entities (a `<prefix>` is not a tag), `*` and `|` escaped. */
const safe = (text) =>
  text
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 === 1 ? part.replace(/\|/g, "\\|") : part.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\*/g, "\\*").replace(/\|/g, "\\|").replace(/_/g, "\\_")))
    .join("");

const NAMED = { ThemeEntry: "theme entry", AdapterInstance: "adapter instance", Budget: "budget", MessageLevels: "map of code to level" };

/** A key's type as the docs show it: the generated type text, shortened for a reader. */
function showType(raw) {
  let t = raw;
  if (t.includes("(string & {})")) t = t.replace(/"[^"]+" \| /g, ""); // a string covers the literals before it
  t = t
    .replace(/\(string & \{\}\)/g, "string")
    .replace(/\{ \[k: string\]: unknown; \}/g, "object")
    .replace(/\{ \[k: string\]: string; \}/g, "{ <mode>: string }")
    .replace(/\{ \[k: string\]: "off" \| "note" \| "warning" \| "error"; \}/g, "map")
    .replace(/readonly /g, "")
    .replace(/;\s*\}/g, " }")
    .replace(/\b(ThemeEntry|AdapterInstance|Budget|MessageLevels)\b/g, (n) => NAMED[n]);
  // top-level members, one code span each; a pipe inside parentheses is "or" so a table cell holds no pipe
  const members = [];
  let d = 0;
  let cur = "";
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if ("({[".includes(c)) d++;
    if (")}]".includes(c)) d--;
    if (d === 0 && t.startsWith(" | ", i)) {
      members.push(cur);
      cur = "";
      i += 2;
    } else cur += c;
  }
  members.push(cur);
  const uniq = [...new Set(members.map((m) => m.trim().replace(/ \| /g, " or ")))];
  return uniq.map((m) => `\`${m}\``).join(", ");
}

/** `Default: <text>` of a description: the default, and the description without that sentence (kept whole when the default runs on after a semicolon). */
function splitDefault(text) {
  const m = /\bDefault: (.*?)(;|\.(?=\s|$))/.exec(text);
  if (!m) return { text, def: undefined };
  const def = m[1].trim();
  if (m[2] === ";") return { text, def };
  const rest = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/\s{2,}/g, " ").trim();
  return { text: rest, def };
}

const lit = (v) =>
  typeof v === "string" ? JSON.stringify(v) : Array.isArray(v) ? `[${v.map(lit).join(", ")}]` : v && typeof v === "object" ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${lit(x)}`).join(", ")} }` : String(v);

// ---------------------------------------------------------------------------------------------------- the tables

/**
 * Adapters the docs describe as built while their row of not-yet.ts is still there: `refract migrate` reads that row to write a 0.1 `scss` target commented out. The row goes with the migrate change, and this list with it.
 * (A build with the adapter's package installed prints with it, row or not.)
 */
const DOCUMENTED_BUILT = ["scss"];
export const documentedNotYet = (rows) => Object.fromEntries(Object.entries(rows).filter(([use]) => !DOCUMENTED_BUILT.includes(use)));

/** The tables, from the sources: `{ name: markdown }`. */
export async function buildTables() {
  const { docs, adapters, defaults, notYet, types } = await loadSources();
  const { whenOf, NOT_YET_KEYS, NOT_YET_BAKED, NOT_YET_ATOMIC } = notYet;
  const NOT_YET_ADAPTERS = documentedNotYet(notYet.NOT_YET_ADAPTERS);

  const top = typeProps(types, "RefractConfig");
  const entry = typeProps(types, "ThemeEntry");
  const budget = typeProps(types, "Budget");
  const instance = typeProps(types, "AdapterInstance");
  const short = (name) => name.replace(/^(css|scss|json|dtcg|styled-components|react-native): /, "");

  /**
   * What is not built, by table and key: the row of not-yet.ts it comes from, and what exactly is not built. A key row (NOT_YET_KEYS) is skipped with a warning, an error under `--strict`; a feature row
   * of an adapter (`values: "baked"`, `strategy: "atomic"`) makes the instance print nothing (`adapter.not-yet`). A row of not-yet.ts that is gone (built) throws, and so does a row no table marks
   * (except the theme-level ones, which are theme pages' business): the page must change.
   */
  const marks = {
    top: { root: [NOT_YET_KEYS.rootHost, '`":host"`'], strategy: [NOT_YET_ATOMIC, '`"atomic"`'] },
    budget: { classAtoms: [NOT_YET_KEYS.classAtoms, "the key"] },
    adapter: { prefix: [NOT_YET_KEYS.prefix, "the option"], shadow: [NOT_YET_KEYS.shadow, "the option"], sourceMap: [NOT_YET_KEYS.sourceMap, "the option"], values: [NOT_YET_BAKED, '`"baked"` and its object form'] },
  };
  const THEME_LEVEL = ["utilities", "presets", "stateGuard", "fluid", "scopedRules"];
  for (const g of Object.values(marks)) for (const [k, [row]] of Object.entries(g)) if (!row) throw new Error(`config-docs: not-yet.ts has no row for ${k}`);
  const marked = new Set(Object.values(marks).flatMap((g) => Object.values(g).map(([r]) => r)));
  for (const [k, r] of [...Object.entries(NOT_YET_KEYS), ["NOT_YET_BAKED", NOT_YET_BAKED], ["NOT_YET_ATOMIC", NOT_YET_ATOMIC]])
    if (!marked.has(r) && !THEME_LEVEL.includes(k)) throw new Error(`config-docs: not-yet.ts row ${k} has no mark in a config table: add it to the marks of scripts/config-docs.mjs`);
  const mark = (group, key) => {
    const m = marks[group]?.[key];
    if (!m) return "";
    const what = Object.values(NOT_YET_KEYS).includes(m[0]) ? "skipped with a warning, an error with `--strict`" : "the instance prints nothing (`adapter.not-yet`)";
    return ` **Not built yet:** ${m[1]} (arrives in ${whenOf(m[0])}); ${what}.`;
  };

  const row = (group, key, props, descs) => {
    const d = descs[key];
    if (d === undefined) throw new Error(`config-docs: docs.ts has no description for ${group}.${key}`);
    if (props[key] === undefined) throw new Error(`config-docs: config.generated.ts has no type for ${group}.${key}`);
    const sp = splitDefault(d);
    const fromTable = group === "top" && defaults.CONFIG_DEFAULTS[key] !== undefined ? lit(defaults.CONFIG_DEFAULTS[key]) : undefined;
    // the config's defaults table is the truth; a "Default:" sentence of docs.ts that names another value is a drift
    if (fromTable !== undefined && sp.def !== undefined && !fromTable.includes(sp.def.replace(/^`|`$/g, "")))
      throw new Error(`config-docs: docs.ts says the default of ${key} is "${sp.def}", CONFIG_DEFAULTS says ${fromTable}`);
    const boolType = props[key] === "boolean";
    const literal = (v) => (/^(true|false)\b/.test(v) ? v.replace(/^(true|false)\b/, "`$1`") : /^[^\s]+$/.test(v) ? `\`${v}\`` : safe(v));
    const defCell = props.required.has(key)
      ? "required"
      : fromTable !== undefined
        ? `\`${fromTable}\``
        : sp.def !== undefined
          ? /^(true|false)\b/.test(sp.def) ? literal(sp.def).replace(/(\) |\()([^`]*)/, (m) => safe(m)) : /^[^\s]+$/.test(sp.def) ? `\`${sp.def}\`` : safe(sp.def)
          : boolType && !/default/i.test(d)
            ? "`false`"
            : "not set";
    const stripped = short(sp.text);
    const first = /^([a-z]+)\b/.exec(stripped)?.[1];
    const isValue = first !== undefined && props[key].includes(`"${first}"`); // the text starts with one of the key's values: it is code
    const text = isValue ? stripped.replace(/^[a-z]+/, "`$&`") : stripped !== sp.text ? stripped[0].toUpperCase() + stripped.slice(1) : stripped;
    return `| \`${key}\` | ${showType(props[key])} | ${defCell} | ${safe(text)}${mark(group, key)} |`;
  };
  const head = "| Key | Values | Default | What it does |\n| --- | --- | --- | --- |";
  const table = (group, keys, props, descs) => `${head}\n${keys.map((k) => row(group, k, props, descs)).join("\n")}`;

  const out = {};
  out.top = table("top", Object.keys(top), top, docs.TOP);
  out.entry = table("entry", Object.keys(entry), entry, docs.ENTRY);
  out.budget = table("budget", Object.keys(budget), budget, docs.BUDGET);

  const lists = adapters.ADAPTER_OPTIONS;
  const shared = Object.values(lists).reduce((a, l) => a.filter((k) => l.includes(k)), [...Object.values(lists)[0]]);
  out.shared = table("adapter", shared, instance, docs.ADAPTER);

    const builtName = (use) => (NOT_YET_ADAPTERS[use] ? `no: ${whenOf(NOT_YET_ADAPTERS[use])}` : "built");
  const use = (u) => `\`${u}\``;
  out.adapters =
    "| `use` | In 0.2 | Package | Options beyond the shared keys |\n| --- | --- | --- | --- |\n" +
    Object.entries(lists)
      .map(([u, keys]) => {
        const own = keys.filter((k) => !shared.includes(k));
        return `| ${use(u)} | ${builtName(u)} | ${NOT_YET_ADAPTERS[u] ? "not published" : `\`@refractkit/${u}\``} | ${own.length ? own.map((k) => `\`${k}\``).join(", ") : "none"} |`;
      })
      .join("\n");

  for (const [u, keys] of Object.entries(lists)) {
    const own = keys.filter((k) => !shared.includes(k));
    out[`adapter:${u}`] = own.length ? table("adapter", own, instance, docs.ADAPTER) : "";
  }
  // the adapters that are built: a page for each must hold its options table
  Object.defineProperty(out, "built", { value: Object.keys(lists).filter((u) => !NOT_YET_ADAPTERS[u] && out[`adapter:${u}`] !== "") });
  return out;
}

// ---------------------------------------------------------------------------------------------------- the pages

/** The page that holds each adapter's options table (the Options page of CSS, the JSON page, the export page of DTCG); an adapter with none listed here holds it at `adapters/<use>.md`. */
const ADAPTER_PAGES = { css: "adapters/css/options.md", scss: "adapters/scss/reference.md", json: "adapters/json.md", dtcg: "adapters/dtcg/export.md" };

/** The pages that hold tables and the tables each must hold: the config page holds all of them, an adapter's page (ADAPTER_PAGES) its own. `built` is the built adapters with options, from the source. */
const pagesFor = (built) => ({
  "reference/config.md": ["top", "entry", "budget", "shared", "adapters", ...built.map((u) => `adapter:${u}`)],
  ...Object.fromEntries(built.map((u) => [ADAPTER_PAGES[u] ?? `adapters/${u}.md`, [`adapter:${u}`]])),
});
const MARKER = /(<!-- config-docs: ([a-z:-]+) -->)\n([\s\S]*?)\n?(<!-- \/config-docs -->)/g;

/** Rewrites (write) or lists (check) the tables of the pages under `<root>/docs`. A page that is not there is not checked: the check runs on page sets of any size. */
export async function syncTables(root, { write }) {
  const tables = await buildTables();
  const problems = [];
  for (const [page, names] of Object.entries(pagesFor(tables.built))) {
    const file = join(root, "docs", page);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    const seen = new Set();
    const next = text.replace(MARKER, (all, open, name, body, close) => {
      seen.add(name);
      const want = tables[name];
      if (want === undefined || want === "") {
        problems.push({ file: `docs/${page}`, line: lineOf(text, all), message: `<!-- config-docs: ${name} --> names no table (the tables are ${Object.keys(tables).filter((k) => tables[k]).join(", ")})` });
        return all;
      }
      if (body !== want) problems.push({ file: `docs/${page}`, line: lineOf(text, all), message: `the "${name}" table is not what the config's source says: run pnpm docs:config` });
      return `${open}\n${want}\n${close}`;
    });
    for (const n of names) if (!seen.has(n)) problems.push({ file: `docs/${page}`, line: 1, message: `no <!-- config-docs: ${n} --> table (a page between the markers holds it)` });
    if (write && next !== text) writeFileSync(file, next);
  }
  return problems;
}
const lineOf = (text, chunk) => text.slice(0, text.indexOf(chunk)).split("\n").length;

// ---------------------------------------------------------------------------------------------------- the command

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--root");
  const root = resolve(at >= 0 ? args[at + 1] : REPO);
  const check = args.includes("--check");
  const problems = await syncTables(root, { write: !check });
  if (check) {
    for (const p of problems) console.log(`${p.file}:${p.line}  config  ${p.message}`);
    process.exit(problems.length ? 1 : 0);
  }
  for (const p of problems.filter((x) => /names no table|no <!--/.test(x.message))) console.log(`${p.file}:${p.line}  ${p.message}`);
  console.log("config-docs: tables written");
  process.exit(problems.some((p) => /names no table|no <!--/.test(p.message)) ? 1 : 0);
}
