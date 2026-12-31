// `pnpm docs:values` (step 282): writes the Values page (docs/reference/values.md): every key of a theme, the config or the command line that takes a fixed set of values, with what each value does.
// `--check` (run by `pnpm docs:check`) fails when the page differs from what this writes.
//
// Sources (read as TypeScript, never copied): the ONE theme schema (`RawTheme`, walked node by node: `oneOf`, a literal, a TypeScript union of names), the texts in
// `core/schema/values-docs.ts` (one entry per set of values; read by nothing in the runtime), the named scale ratios (`core/generators/scale.ts`), the state names with their selectors
// (`core/model/state-members.ts`), the `bind` features (`core/grammar/conditions.ts`), the not-built rows (`core/messages/not-yet.ts`), the config's JSON Schema and the sections of `check --list`.
//
// The script fails (and says what to write) when
//   - a set of values in the schema has no entry in values-docs.ts, or an entry lists a value the schema does not have or leaves one out;
//   - a value has no text, or an entry names a key path the schema does not have with those values.
//
// A page holds two generated blocks between markers, each rewritten whole:
//   <!-- values-docs: index -->    ... <!-- /values-docs -->    one row per key set: the key, its values, a link to its entry
//   <!-- values-docs: entries -->  ... <!-- /values-docs -->    a `##` per group, a `###` per set (anchors `values-<key path with - for .>`)
//   <!-- values-docs: pseudo -->   ... <!-- /values-docs -->    the names a `pseudo` block may take
//   <!-- values-docs: apply -->    ... <!-- /values-docs -->    the `apply` words: every short of the library's catalogue with what it reads, and the words that are one keyword
// and docs/theme/states.md holds `<!-- values-docs: states -->`: the table of the core states with what each matches.
// docs/reference/utility-names.md holds two more:
//   <!-- values-docs: families -->  ... <!-- /values-docs -->    the utility families: what each holds, which the starter set has, how many classes each prints with the starter's tokens
//   <!-- values-docs: catalogue --> ... <!-- /values-docs -->    one row per CSS property and short of `schema/catalogue.v1.json`, with an example class
// The class counts need a build of the library (`pnpm -r build`): they are read from a build of the starter theme.
//
//   node scripts/values-docs.mjs [--root <dir>]          rewrite the blocks
//   node scripts/values-docs.mjs --check [--root <dir>]  list what differs (`file:line  values  message`); exit 1 on any
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import ts from "typescript";
import { documentedNotYet } from "./config-docs.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const NAMES_PAGE = "reference/utility-names.md";
// VALUES_DOCS_CORE points the generator at another copy of the library's `packages/refract` folder (the tests change a value or a text there)
const PKG = process.env.VALUES_DOCS_CORE ? resolve(process.env.VALUES_DOCS_CORE) : join(REPO, "packages", "refract");
export const VALUES_PAGE = "reference/values.md";

// ---------------------------------------------------------------------------------------------------- the sources

/** Transpiles the library's TypeScript into a temp folder and imports what is read: no build needed, nothing copied by hand. */
async function loadSources() {
  const out = mkdtempSync(join(tmpdir(), "values-docs-"));
  try {
    writeFileSync(join(out, "package.json"), '{"type":"module"}');
    const src = join(PKG, "src");
    const walk = (rel) => {
      for (const f of readdirSync(join(src, rel))) {
        const p = join(rel, f);
        if (statSync(join(src, p)).isDirectory()) walk(p);
        else if (f.endsWith(".ts") && !f.endsWith(".d.ts")) {
          mkdirSync(dirname(join(out, p)), { recursive: true });
          writeFileSync(join(out, p.replace(/\.ts$/, ".js")), ts.transpileModule(readFileSync(join(src, p), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
        }
      }
    };
    walk("");
    const load = (p) => import(pathToFileURL(join(out, p)).href);
    const [subsystems, docs, scale, members, conditions, notYet, adapterMod, conditionMod, registry, componentGrammar, utilityMod] = await Promise.all([
      load("subsystems/index.js"),
      load("core/schema/values-docs.js"),
      load("core/generators/scale.js"),
      load("core/model/state-members.js"),
      load("core/grammar/conditions.js"),
      load("core/messages/not-yet.js"),
      load("core/output/adapter.js"),
      load("core/model/condition.js"),
      load("core/registry.js"),
      load("core/grammar/component.js"),
      load("core/names/utility.js"),
    ]);
    const text = (rel) => readFileSync(join(src, rel), "utf8");
    return {
      RawTheme: subsystems.RawTheme,
      // the keywords each token slot's CSS property cannot take (`refuses` on the slot), by `<subsystem>.<slot>`: the page says it under the set's table
      REFUSES: Object.fromEntries(subsystems.SUBSYSTEMS.flatMap((sub) => Object.entries(sub.schema).filter(([, sp]) => sp.tag === "token" && sp.refuses).map(([k, sp]) => [`${sub.key}.${k}`, sp.refuses]))),
      CATALOGUE: registry.catalogueOf(subsystems.SUBSYSTEMS),
      PSEUDOS: [...componentGrammar.PSEUDOS],
      utilityName: utilityMod.utilityName,
      STARTER_SET: utilityMod.STARTER_SET,
      UTILITY_CATALOGUE: JSON.parse(readFileSync(join(PKG, "schema", "catalogue.v1.json"), "utf8")),
      VALUE_DOCS: docs.VALUE_DOCS,
      SCALE_RATIOS: scale.SCALE_RATIOS,
      STATES: members.CORE_STATE_MEMBERS,
      BIND: conditions.BIND_FEATURES,
      NOT_YET_KEYS: notYet.NOT_YET_KEYS,
      NOT_YET_BAKED: notYet.NOT_YET_BAKED,
      NOT_YET_ADAPTERS: documentedNotYet(notYet.NOT_YET_ADAPTERS),
      KINDS: [...adapterMod.FIRST_PARTY_KINDS],
      CONDITIONS: conditionMod.MODEL_CONDITION_KEYS.filter((k) => k !== "pseudo"),
      SKIP_FEATURES: (/"pseudoElements", "utilities", "instanceParts", "rules"/.test(text("core/build/build.ts")) ? ["pseudoElements", "utilities", "instanceParts", "rules"] : []),
      initAdapters: [...(/const ADAPTERS[^=]*= \{([^}]*)\}/.exec(text("cli/init.ts"))?.[1].matchAll(/^\s*"?([a-z-]+)"?:/gm) ?? [])].map((m) => m[1]),
      importHelp: text("cli/import.ts"),
      whenOf: notYet.whenOf,
      configSchema: JSON.parse(readFileSync(join(PKG, "schema", "refract-config.schema.json"), "utf8")),
      listSections: /export const SECTIONS = \[([^\]]*)\]/.exec(text("cli/list.ts"))?.[1].match(/"([^"]+)"/g)?.map((s) => s.slice(1, -1)) ?? [],
      cliText: { import: text("cli/import.ts"), init: text("cli/init.ts") },
    };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------------------------- the walk

/** A path as the docs write a key: a name of your own (`<*>`), a list item, a form of a value (`|…`), `modes` and `brands` are dropped. */
const clean = (segments) => segments.filter((s) => !s.startsWith("|") && s !== "<*>" && s !== "<key>" && s !== "[]" && s !== "modes" && s !== "brands").join(".");
/** The same for a key written in values-docs.ts (`<name>` stands for a name of your own). */
const cleanKey = (key) => clean(key.split(".").map((s) => (/^<.*>$/.test(s) ? "<*>" : s)));
/** A schema path without the wrappers a value may sit in (`base`, a literal form, `at`, `when.value`): the key as the docs write it. */
const norm = (p) => p.replace(/(^|\.)when\.value(?=\.|$)/g, "$1").split(".").filter((x) => x !== "" && !["base", "literal", "at"].includes(x)).join(".");
const sig = (values) => [...values].map(String).sort().join("\u0000");

/** Every set of named values of the schema: `{ sig, values, paths: Set }`. A literal union of names is `oneOf` or a `str` with a `tsType` of quoted names; a literal string or number is a one-value set. */
function walkSchema(RawTheme) {
  const found = new Map(); // path → Set of values
  const objKeys = new Map(); // path → the names an object form takes
  const put = (path, values) => {
    const p = clean(path);
    if (!found.has(p)) found.set(p, []);
    found.get(p).push(values.map(String));
  };
  const visit = (n, path, stack) => {
    switch (n.tag) {
      case "oneof":
        return put(path, [...n.values]);
      case "lit":
        if (typeof n.value === "string" || typeof n.value === "number") put(path, [n.value]);
        return;
      case "str": {
        const t = n.opts.tsType;
        if (t && t.startsWith('"')) put(path, [...t.matchAll(/"([^"]+)"/g)].map((m) => m[1]));
        return;
      }
      case "def":
        if (stack.includes(n.name)) return;
        return visit(n.get(), path, [...stack, n.name]);
      case "obj":
        {
          const c = clean(path);
          if (!objKeys.has(c)) objKeys.set(c, new Set());
          for (const k of Object.keys(n.props)) objKeys.get(c).add(k);
        }
        for (const [k, p] of Object.entries(n.props)) visit(p.node, [...path, k], stack);
        if (n.opts.rest) {
          visit(n.opts.rest.key, [...path, "<key>"], stack);
          visit(n.opts.rest.value, [...path, "<*>"], stack);
        }
        return;
      case "arr":
        return visit(n.item, [...path, "[]"], stack);
      case "choice":
        for (const [, c] of n.cases) visit(c, [...path, "|"], stack);
    }
  };
  visit(RawTheme, [], []);
  // a path with two literal one-value sets (a union of literals) is one set
  const sets = new Map(); // path → signature → values
  for (const [p, lists] of found) {
    const m = new Map();
    const singles = lists.filter((l) => l.length === 1);
    for (const l of lists.filter((x) => x.length > 1)) m.set(sig(l), l);
    if (singles.length > 0) {
      const all = [...new Set(singles.map((l) => l[0]))];
      m.set(sig(all), all);
    }
    sets.set(p, m);
  }
  sets.objKeys = objKeys;
  return sets;
}

/** The enums and constants of the config's JSON Schema: path → [values]. */
function walkConfig(schema) {
  const found = new Map();
  const put = (path, values) => {
    const p = path.filter((s) => s !== "[]" && s !== "<*>").join(".");
    if (!found.has(p)) found.set(p, new Map());
    found.get(p).set(sig(values), values.map(String));
  };
  const visit = (n, path, stack) => {
    if (!n || typeof n !== "object") return;
    if (n.$ref) {
      const r = n.$ref.split("/").pop();
      if (stack.includes(r)) return;
      return visit(schema.$defs[r], path, [...stack, r]);
    }
    if (n.enum) put(path, n.enum);
    // a closed list written as a pattern: `^(?:css|scss|…|(?:…))$` (the leading plain names)
    if (typeof n.pattern === "string") {
      const m = /^\^\(\?:((?:[a-z][a-z-]*\|)+)/.exec(n.pattern);
      if (m) put(path, m[1].split("|").filter(Boolean));
    }
    if (n.const !== undefined) put(path, [n.const]);
    for (const [k, v] of Object.entries(n.properties ?? {})) visit(v, [...path, k], stack);
    for (const k of ["anyOf", "oneOf", "allOf"]) for (const x of n[k] ?? []) visit(x, path, stack);
    if (n.items) visit(n.items, [...path, "[]"], stack);
    if (typeof n.additionalProperties === "object") visit(n.additionalProperties, [...path, "<*>"], stack);
    if (n.if) {
      visit(n.then, path, stack);
      visit(n.else, path, stack);
    }
  };
  visit(schema, [], []);
  return found;
}

// ---------------------------------------------------------------------------------------------------- the model of the page

/** The anchor of a key path: `values-typography-fontSize-scale`. */
export const anchorOf = (key) => `values-${key.replace(/\.?<[^>]*>/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

/**
 * The sets of the page, from the sources: entries of values-docs.ts with their values resolved (the named ratios, the state names, the bind features) and the problems found
 * (each a sentence that says what to write). `problems` is empty when the schema and the texts agree.
 */
export async function buildModel() {
  const S = await loadSources();
  const problems = [];
  const theme = walkSchema(S.RawTheme);
  const config = walkConfig(S.configSchema);

  const entries = S.VALUE_DOCS.map((e) => {
    let values;
    let columns;
    if (e.source === "scale-ratios") {
      values = Object.keys(S.SCALE_RATIOS);
      columns = { ratio: S.SCALE_RATIOS };
    } else if (e.source === "states") {
      values = Object.keys(S.STATES);
      columns = { selectors: S.STATES };
    } else if (e.source === "bind") {
      values = Object.keys(S.BIND);
      columns = { queries: S.BIND };
    } else if (e.source === "use") {
      values = Object.keys(e.values);
      columns = { notYet: Object.fromEntries(Object.entries(S.NOT_YET_ADAPTERS).map(([k, row]) => [k, S.whenOf(row)])) };
    } else if (e.source === "skip") {
      values = [...S.KINDS, ...S.CONDITIONS, ...S.SKIP_FEATURES];
      columns = { kinds: S.KINDS, conditions: S.CONDITIONS, features: S.SKIP_FEATURES };
    } else values = Object.keys(e.values);
    // the keys of the set that refuse some of its values, from the slots: `borders.radius.<name>` is the slot `borders.radius`
    const refused = {};
    for (const key of e.keys) for (const v of S.REFUSES[key.replace(/\.<[^>]*>$/, "")] ?? []) if (values.includes(v)) (refused[v] ??= []).push(key);
    return { ...e, valueList: values, columns, ...(Object.keys(refused).length > 0 && { refused }), anchors: [...new Set([...e.keys.map(anchorOf), anchorOf(e.id)])] };
  });

  // every value has a text (a sourced set: the set's text where the table gives the rest)
  for (const e of entries) {
    if (e.source === "states" || e.source === "scale-ratios" || e.source === "skip") continue;
    for (const v of e.valueList) if (!e.values[v] || e.values[v].trim() === "") problems.push(`values-docs.ts: "${e.name}" (${e.keys[0]}): the value ${JSON.stringify(v)} has no text`);
    for (const v of Object.keys(e.values)) if (!e.valueList.includes(v)) problems.push(`values-docs.ts: "${e.name}" (${e.keys[0]}): the text for ${JSON.stringify(v)} is for a value the source does not have`);
  }
  // an anchor is used once
  const seenAnchor = new Map();
  for (const e of entries)
    for (const a of e.anchors) {
      if (seenAnchor.has(a) && seenAnchor.get(a) !== e) problems.push(`values-docs.ts: the anchor ${a} belongs to "${seenAnchor.get(a).name}" and to "${e.name}": give one of them another id`);
      seenAnchor.set(a, e);
    }
  // the not-built rows
  for (const e of entries) {
    if (!e.notYet) continue;
    const row = e.notYet === "baked" ? S.NOT_YET_BAKED : S.NOT_YET_KEYS[e.notYet];
    if (!row) problems.push(`values-docs.ts: "${e.name}" says it is not built (${e.notYet}), and not-yet.ts has no such row: the feature is built, remove notYet`);
    else e.when = S.whenOf(row);
  }
  for (const [name, row] of Object.entries(S.NOT_YET_KEYS)) {
    if (!["fluid", "utilities", "stateGuard", "shadow"].includes(name)) continue;
    if (!entries.some((e) => e.notYet === name) && row) problems.push(`not-yet.ts: the row ${name} is not marked on any entry of values-docs.ts (add notYet: "${name}" to the entry of the key it stands for)`);
  }

  // the theme: each entry's keys are paths of the schema with these values; each set of the schema has an entry
  const covered = new Set();
  const coveredPaths = new Set();
  // a key with no named values (a number, a text of a pattern): its path is a token group of the schema, and the entry has no set to cover
  for (const e of entries.filter((x) => x.free !== undefined))
    for (const key of e.keys) if (!theme.objKeys.has(cleanKey(key).replace(/\.?<\*>$/, ""))) problems.push(`values-docs.ts: "${e.name}": the key ${key} is not a token group of the schema`);
  for (const e of entries.filter((x) => !x.elsewhere && x.source !== "bind" && x.source !== "states" && x.free === undefined)) {
    for (const key of e.keys) {
      // a key is a path of the schema, or the end of one (`contrast.method`: the option of a function, found under every token)
      const ck = cleanKey(key);
      // `<name>` also stands for one named child of the schema (`states.<name>.native` is `states.first.native`)
      const named = new RegExp(`^${key.split(".").map((x) => (/^<.*>$/.test(x) ? "[^.]+" : x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("\\.")}$`);
      const hits = [...theme.keys()].filter((p) => [p, norm(p)].some((q) => q === ck || named.test(q) || q.endsWith(`.${ck}`)));
      const at = theme.get(ck) ?? theme.get(hits[0] ?? "");
      const want = sig(e.valueList);
      for (const h of hits) if (theme.get(h)?.has(want)) coveredPaths.add(`${h}\u0001${want}`);
      if (!at || !at.has(want)) problems.push(`values-docs.ts: "${e.name}": the key ${key} is not in the schema with the values ${e.valueList.join(", ")}${at ? ` (it has ${[...at.values()].map((v) => v.join("|")).join(" and ")})` : ""}`);
    }
    covered.add(sig(e.valueList));
  }
  for (const e of entries.filter((x) => x.source === "states")) {
    covered.add(sig(e.valueList));
    for (const key of e.keys) {
      const ck = cleanKey(key);
      if (![...theme.keys()].some((p) => [p, norm(p)].some((q) => q === ck || q.endsWith(`.${ck}`)))) problems.push(`values-docs.ts: "${e.name}": the key ${key} is not in the schema`);
    }
  }
  const bind = entries.find((x) => x.source === "bind");
  if (bind) for (const f of Object.keys(S.BIND)) if (!bind.values[f]) problems.push(`values-docs.ts: the bind feature ${f} has no text`);
  // the object form of a set: its keys are the schema's
  for (const e of entries.filter((x) => x.fields)) {
    const props = theme.objKeys.get(cleanKey(e.keys[0]));
    const mine = e.fields.map((f) => f.key);
    if (!props) problems.push(`values-docs.ts: "${e.name}": the schema has no object form at ${e.keys[0]}`);
    else if (sig(props) !== sig(mine)) problems.push(`values-docs.ts: "${e.name}": fields lists ${mine.join(", ")} and the schema's object form at ${e.keys[0]} takes ${[...props].join(", ")}`);
  }
  const missing = new Map();
  const unlisted = new Map();
  for (const [path, m] of theme)
    for (const [s, values] of m) {
      if (covered.has(s) && !coveredPaths.has(`${path}\u0001${s}`) && !(values.length === 1 && typeof values[0] === "boolean")) {
        const owner = entries.find((x) => !x.elsewhere && x.source !== "bind" && x.source !== "states" && sig(x.valueList) === s);
        if (owner) {
          if (!unlisted.has(owner.name)) unlisted.set(owner.name, []);
          unlisted.get(owner.name).push(path);
        }
      }
      if (covered.has(s)) continue;
      if (values.length === 1 && typeof values[0] === "boolean") continue;
      const k = values.join(" | ");
      if (!missing.has(k)) missing.set(k, []);
      missing.get(k).push(path);
    }
  for (const [name, paths] of unlisted) problems.push(`values-docs.ts: "${name}" does not list the key${paths.length > 1 ? "s" : ""} ${paths.slice(0, 6).join(", ")}${paths.length > 6 ? `, and ${paths.length - 6} more` : ""}, which take its values: add ${paths.length > 1 ? "them" : "it"} to keys`);
  for (const [values, paths] of missing) problems.push(`the schema has a key with the fixed values ${values} (${paths.slice(0, 3).join(", ")}${paths.length > 3 ? `, and ${paths.length - 3} more` : ""}) and values-docs.ts has no entry for it: add one`);

  // the config
  const configEntries = entries.filter((x) => x.elsewhere === "config");
  const coveredConfig = new Set();
  for (const e of configEntries) {
    if (e.source === "skip") {
      if (S.SKIP_FEATURES.length !== 4) problems.push("values-docs.ts: skip: build.ts no longer names the four features (pseudoElements, utilities, instanceParts, rules) in one list");
      continue;
    }
    for (const key of e.keys) {
      const at = config.get(key.replace(/\.<[^>]*>/g, ""));
      if (!at || !at.has(sig(e.valueList))) problems.push(`values-docs.ts: "${e.name}": the config has no key ${key} with the values ${e.valueList.join(", ")}${at ? ` (it has ${[...at.values()].map((v) => v.join("|")).join(" and ")})` : ""}`);
      else coveredConfig.add(`${key.replace(/\.<[^>]*>/g, "")}\u0001${sig(e.valueList)}`);
    }
  }
  for (const [path, m] of config)
    for (const [s, values] of m) if (!coveredConfig.has(`${path}\u0001${s}`)) problems.push(`the config's JSON Schema has ${path || "(root)"} with the values ${values.join(" | ")} and values-docs.ts has no entry for it: add one (elsewhere: "config")`);

  // the command line
  for (const e of entries.filter((x) => x.elsewhere === "cli")) {
    if (e.keys[0] === "refract check --list" && sig(e.valueList) !== sig(S.listSections)) problems.push(`values-docs.ts: "--list" lists ${e.valueList.join(", ")} and the command takes ${S.listSections.join(", ")}`);
    if (e.name === "--format" && !/--format json\|ts/.test(S.cliText.import)) problems.push("values-docs.ts: --format: the import command's help no longer says json|ts");
    if (e.name === "--adapter") {
      if (!/--adapter/.test(S.cliText.init)) problems.push("values-docs.ts: --adapter: the init command has no --adapter");
      if (sig(e.valueList) !== sig(S.initAdapters)) problems.push(`values-docs.ts: --adapter lists ${e.valueList.join(", ")} and refract init has ${S.initAdapters.join(", ")}`);
    }
    if (e.name === "--with" && !/--with <kind>/.test(S.cliText.import)) problems.push("values-docs.ts: --with: the import command no longer takes --with <kind>");
  }
  return { entries, problems, states: S.STATES, ratios: S.SCALE_RATIOS, bind: S.BIND, when: e0(entries), catalogue: S.CATALOGUE, pseudos: S.PSEUDOS };
}

// ---------------------------------------------------------------------------------------------------- text

/** Markdown-safe text outside code spans: `<` `>` as entities, `|` and `*` escaped. */
const safe = (text) =>
  text
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 === 1 ? part.replace(/\|/g, "\\|") : part.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\*/g, "\\*").replace(/\|/g, "\\|").replace(/_/g, "\\_")))
    .join("");
const code = (v) => `\`${String(v)}\``;
const cell = (v) => (/^\d+(\.\d+)?$/.test(String(v)) ? `\`${v}\`` : `\`"${v}"\``);

const GROUPS = ["Typography", "Colors", "Layout", "Borders", "Effects", "Animation", "Breakpoints and containers", "Modes", "States", "Globals", "Utilities", "Brands", "Mixins and conditions", "The theme file"];
const GROUP_TITLE = { "The theme file": "The config, the theme file and the command line" };
const GROUP_PAGE = {
  Typography: "typography.md",
  Colors: "colors.md",
  Layout: "layout.md",
  Borders: "borders.md",
  Effects: "effects.md",
  Animation: "animation.md",
  "Breakpoints and containers": "breakpoints.md",
  Modes: "modes.md",
  States: "states.md",
  Globals: "globals.md",
  Utilities: "utility-classes.md",
  Brands: "brands.md",
  "Mixins and conditions": "components.md",
  "The theme file": "build-config.md",
};

/** The values of an entry as the docs write them: a string value in quotes, a number bare. */
const shown = (v) => (/^\d+(\.\d+)?$/.test(v) ? v : v === "true" ? "true" : `"${v}"`);

function entryText(e, model) {
  const lines = [];
  lines.push(e.anchors.map((a) => `<a id="${a}"></a>`).join(""), "", `### ${code(e.name)}`, "");
  const keys = e.keys.map(code).join(", ");
  lines.push(`Keys: ${keys}.${e.when || e.notYet ? ` **Not built yet:** the feature this key belongs to arrives in ${e.when}; ${e.notYet === "baked" ? "the instance that sets it fails with `adapter.not-yet` and the build exits 1" : "the build warns and skips it"}.` : ""}`, "");
  if (e.source === "states") {
    lines.push("| Value | What it matches |", "| --- | --- |");
    for (const [name, sel] of Object.entries(model.states)) lines.push(`| ${code(`"${name}"`)} | ${sel.map(code).join(" or ")} |`);
  } else if (e.source === "bind") {
    lines.push("| Feature | What it follows | Values |", "| --- | --- | --- |");
    for (const f of Object.keys(model.bind)) lines.push(`| ${code(f)} | ${safe(e.values[f])} | ${model.bind[f].map((v) => code(v)).join(", ")} |`);
  } else if (e.source === "use") {
    lines.push("| Value | Built | What it does |", "| --- | --- | --- |");
    for (const v of e.valueList) lines.push(`| ${code(`"${v}"`)} | ${model.when?.[v] ? `not yet (${safe(model.when[v])})` : "yes"} | ${safe(e.values[v])} |`);
  } else if (e.source === "skip") {
    lines.push("| Name | What it leaves out |", "| --- | --- |");
    const group = (v) => (e.columns.kinds.includes(v) ? "a token kind" : e.columns.conditions.includes(v) ? "a condition kind" : "a feature");
    const leaves = { "a token kind": "the tokens of this kind", "a condition kind": "the rules under this condition", "a feature": "" };
    const feat = { pseudoElements: "the rules on pseudo-elements", utilities: "the utility classes", instanceParts: "the files of a component's parts", rules: "every rule: only the tokens print" };
    for (const v of e.valueList) lines.push(`| ${code(`"${v}"`)} | ${group(v)}: ${feat[v] ?? leaves[group(v)]} |`);
  } else if (e.source === "scale-ratios") {
    lines.push("| Value | Ratio |", "| --- | --- |");
    for (const v of e.valueList) lines.push(`| ${cell(v)} | \`${model.ratios[v]}\` |`);
  } else if (e.free !== undefined) {
    lines.push(`Takes ${e.free}.`);
  } else {
    lines.push("| Value | What it does |", "| --- | --- |");
    for (const v of e.valueList) lines.push(`| ${code(shown(v))} | ${safe(e.values[v])} |`);
    // one sentence per group of values that the same keys refuse
    const groups = new Map();
    for (const [v, ks] of Object.entries(e.refused ?? {})) groups.set(ks.join("\0"), [...(groups.get(ks.join("\0")) ?? []), v]);
    for (const [ks, vs] of groups) lines.push("", `${vs.map((v) => code(shown(v))).join(", ")} ${vs.length === 1 ? "is" : "are"} not taken on ${ks.split("\0").map(code).join(", ")}: the property takes a length.`);
  }
  lines.push("");
  if (e.defaults) lines.push(`**Default:** ${safe(e.defaults)}.`, "");
  if (e.other) lines.push(safe(e.other), "");
  if (e.fields) {
    lines.push("| Key | Takes | What it does |", "| --- | --- | --- |");
    for (const f of e.fields) lines.push(`| ${code(f.key)} | ${safe(f.takes)} | ${safe(f.text)} |`);
    lines.push("");
  }
  return lines.join("\n");
}

/** What a bare number after the short means, with the range the catalogue gives (a percentage without one is 0 to 100). */
function bareText({ bare, bareRange }) {
  const { min, max, int } = { ...(bare === "percent" && { min: 0, max: 100 }), ...bareRange };
  const range = min === undefined ? (max === undefined ? "" : `at most ${max}`) : max === undefined ? `${min} or more` : `${min} to ${max}`;
  return `a bare number (${[bare === "px" ? "px" : bare === "percent" ? "a percentage" : "as it is", int ? "whole" : "", range].filter(Boolean).join(", ")})`;
}

/**
 * The `apply` words, from the library's catalogue (one entry per CSS property: its shorts, the token domains it reads, the keywords it takes), as two tables: the words that read a token
 * (`p-sm`, `rounded-md`) and the words that are one keyword (`grid`, `items-center`). Nothing is copied by hand: a short added to a subsystem is a row at the next `pnpm docs:values`.
 */
function applyBlock(catalogue) {
  const names = (o) => Object.entries(o ?? {}).map(([k, v]) => (k === v ? k : `${k}=${v}`));
  const reads = [];
  const words = [];
  for (const e of Object.values(catalogue.entries)) {
    for (const sh of e.shorts) {
      const kw = Object.keys(sh.keywords ?? {});
      const extra = [...(e.negative ? ["a leading `-`"] : []), ...(e.bare ? [bareText(e)] : []), ...kw.map(code)].join(", ");
      reads.push({ owner: e.owner, short: sh.short, props: sh.properties.map((p) => code(p)).join(" and "), reads: sh.domains.length > 0 ? sh.domains.map(code).join(" or ") : e.bare ? "no token: a number or a keyword" : "no token: keywords only", extra });
    }
    if (e.shorts.length === 0 && e.keywords && Object.keys(e.keywords).length > 0) for (const k of names(e.keywords)) words.push({ owner: e.owner, word: k.split("=")[0], prints: `${code(e.property)}: ${code(k.includes("=") ? k.slice(k.indexOf("=") + 1) : k)}` });
  }
  const order = ["core", "layout", "typography", "colors", "borders", "effects", "animation"];
  const byOwner = (a, b) => order.indexOf(a.owner) - order.indexOf(b.owner);
  const lines = ["### Words that read a token", "", "A word is the short, a `-`, then the name of a token (`p-sm` reads `layout.spacing.sm`), a keyword in the last column, or a value in brackets (`p-[10px]`, `bg-[var(--x)]`). After a short that reads a length, a bare `0` is a zero length (`p-0`, `inset-0`).", "", "| Short | CSS property | Reads | Also takes |", "| --- | --- | --- | --- |"];
  for (const r of reads.sort(byOwner)) lines.push(`| ${code(`${r.short}-…`)} | ${r.props} | ${r.reads} | ${safe(r.extra)} |`);
  lines.push("", "### Words that are one keyword", "", "These words take nothing after them: the word is the whole declaration.", "", "| Word | Prints |", "| --- | --- |");
  for (const w of words.sort(byOwner)) lines.push(`| ${code(w.word)} | ${w.prints} |`);
  return lines.join("\n");
}

/** What each pseudo-element a `pseudo` block may name styles; a name the library adds has no text here, and the generator says so. */
const PSEUDO_TEXT = {
  before: "a box before the part's content; it needs `content`",
  after: "a box after the part's content; it needs `content`",
  placeholder: "the hint text of an empty input",
  selection: "the text a visitor has selected",
  marker: "the bullet or number of a list item",
  backdrop: "the layer behind a dialog or a full-screen element",
  "file-selector-button": "the button of a file input",
  "first-line": "the first line of a block of text",
  "first-letter": "the first letter of a block of text",
};

/** The pseudo-element names of the `pseudo` key, from the library's closed list. */
function pseudoBlock(names, problems) {
  for (const n of names) if (!PSEUDO_TEXT[n]) problems.push(`values-docs.mjs: the pseudo-element "${n}" is in the library's list and has no text in PSEUDO_TEXT: add one`);
  for (const n of Object.keys(PSEUDO_TEXT)) if (!names.includes(n)) problems.push(`values-docs.mjs: PSEUDO_TEXT has "${n}", which the library's list no longer has: remove it`);
  return ["| Name | What it styles |", "| --- | --- |", ...names.map((n) => `| ${code(n)} | ${safe(PSEUDO_TEXT[n] ?? "")} |`)].join("\n");
}

/** The generated blocks of the page. */
export async function buildBlocks() {
  const model = await buildModel();
  const { entries } = model;
  // with a text or a key missing there is nothing true to write: the problems are the output
  if (model.problems.length > 0) return { index: "", entries: "", states: "", apply: "", pseudo: "", problems: model.problems, entryList: entries };
  const pseudoProblems = [];
  const pseudo = pseudoBlock(model.pseudos, pseudoProblems);
  if (pseudoProblems.length > 0) return { index: "", entries: "", states: "", apply: "", pseudo: "", problems: pseudoProblems, entryList: entries };
  // a list, not a table: the keys are long, and a table of them scrolls sideways on a phone
  const index = [];
  const body = [];
  for (const g of GROUPS) {
    const list = entries.filter((e) => e.group === g);
    if (list.length === 0) continue;
    body.push(`## ${GROUP_TITLE[g] ?? g}`, "");
    const page = GROUP_PAGE[g];
    if (g === "The theme file") body.push("The config keys are written in `refract.config.ts`, [`format`](#values-format) in the theme file, and the flags on the command line.", "");
    else body.push(`Taught on [${g === "Mixins and conditions" ? "Components" : g === "Utilities" ? "Utility classes" : g}](../theme/${page}).`, "");
    for (const e of list) {
      body.push(entryText(e, model));
      const vals = e.free !== undefined ? e.free : e.source === "states" ? `${e.valueList.length} state names` : e.valueList.length > 6 ? `${e.valueList.slice(0, 4).map((v) => code(shown(v))).join(", ")} and ${e.valueList.length - 4} more` : e.valueList.map((v) => code(shown(v))).join(", ");
      index.push(`- [${code(e.name)}](#${e.anchors[0]}): ${vals}. Key: ${code(e.keys[0])}${e.keys.length > 1 ? ` and ${e.keys.length - 1} more` : ""}.`);
    }
  }
  const states = ["| State | Matches |", "| --- | --- |", ...Object.entries(model.states).map(([name, sel]) => `| ${code(name)} | ${sel.map(code).join(" or ")} |`)].join("\n");
  return { index: index.join("\n"), entries: body.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd(), states, apply: applyBlock(model.catalogue), pseudo, problems: model.problems, entryList: entries };
}

// ---------------------------------------------------------------------------------------------------- the utility classes

/** One line per utility family; a family of the catalogue with no text here fails, and so does a text for a family that is gone. */
const FAMILY_TEXT = {
  spacing: "padding, margin and gap",
  colors: "text, background, border, outline and other colours",
  radii: "corner radius",
  typography: "font family, size and weight, line height and other text settings",
  borders: "width and style of borders and outlines",
  shadows: "box, text and drop shadows",
  filters: "blur and backdrop blur",
  opacity: "opacity",
  motion: "transitions, animations, time and easing",
  sizing: "width, height and their limits",
  layout: "display, flex, alignment, position, overflow and stacking",
  interaction: "cursor, text selection and pointer events",
  scroll: "scroll margin and scroll padding",
  borderColors: "border colour of one side or a pair of sides",
};

/** The token an example class reads, by domain. */
const SAMPLE = { "layout.spacing": "md", colors: "brand.600", "layout.sizes": "page", "layout.aspectRatio": "video", "effects.zIndex": "raised", "effects.blur": "md", "effects.shadow": "md", "effects.opacity": "muted", "borders.width": "thick", "borders.radius": "md", "borders.style": "rule", "borders.offset": "lg", "typography.fontFamily": "body", "typography.fontSize": "lg", "typography.fontWeight": "bold", "typography.letterSpacing": "wide", "typography.lineHeight": "snug", "typography.textTransform": "heading", "animation.animations": "spin", "animation.transitions": "fade", "animation.delay": "short", "animation.duration": "fast", "animation.easing": "standard" };

const cssName = (p) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function catalogueBlock(S, problems) {
  const cat = S.UTILITY_CATALOGUE;
  const rows = [];
  for (const [property, entry] of Object.entries(cat.properties)) {
    for (const short of entry.shorts.length ? entry.shorts : [undefined]) {
      const family = short === undefined ? entry.family : short.family;
      if (!family) continue;
      const domains = short?.domains ?? entry.domains;
      const keywords = Object.keys(short?.keywords ?? entry.keywords);
      const examples = [];
      if (domains.length > 0) {
        const token = `${domains[0]}.${SAMPLE[domains[0]] ?? "md"}`;
        const made = S.utilityName({ property, ...(short && { short: short.short }), token }, cat, [token]);
        if (made.error) problems.push(`values-docs.mjs: no example class for ${property}: ${made.error.problem}`);
        else examples.push(made.name);
      }
      if (keywords.length > 0) examples.push(short ? `${short.short}-${keywords[0]}` : keywords[0]);
      const set = (short?.properties ?? [property]).map((p) => (cssName(p) === p ? code(p) : `${code(cssName(p))} (${code(p)})`)).join(" and ");
      rows.push({ family, set, short: short ? code(short.short) : "none", reads: domains.length ? domains.map(code).join(" or ") : "keywords only", examples: examples.map(code).join(", ") });
    }
  }
  rows.sort((a, b) => cat.families.indexOf(a.family) - cat.families.indexOf(b.family));
  return ["| CSS property | Short | Family | Reads | Example classes |", "| --- | --- | --- | --- | --- |", ...rows.map((r) => `| ${r.set} | ${r.short} | ${code(r.family)} | ${r.reads} | ${r.examples} |`)].join("\n");
}

/** How many classes each family prints over the starter, with no prefix (every family `true`), and what `utilities: true` prints. Read from a build. */
async function starterCounts(families, problems) {
  const paths = [join(PKG, "dist", "build.cjs"), join(REPO, "packages", "refract-css", "dist", "index.cjs"), join(REPO, "packages", "refract-starter", "dist", "index.cjs")];
  if (paths.some((p) => !existsSync(p))) {
    problems.push("values-docs.mjs: the class counts need the built packages: run `pnpm -r build` first");
    return;
  }
  const require = createRequire(join(REPO, "packages", "refract-starter", "package.json"));
  const [{ build }, { css }, { starter }] = paths.map((p) => require(p));
  const count = async (utilities) => {
    const out = await build({ format: 2, extends: starter, utilities }, { prefix: "acme", adapters: [{ use: "css", tokens: "all" }] }, { adapters: { css } });
    const size = JSON.parse(out.files["diagnostics.json"]).size.instances.css.utilities;
    return Object.fromEntries(Object.entries(size.families).map(([k, v]) => [k, v.plain.classes + v.prefixed.classes]));
  };
  return { each: await count(Object.fromEntries(families.map((f) => [f, true]))), set: await count(true) };
}

function familiesBlock(S, counts, problems) {
  const cat = S.UTILITY_CATALOGUE;
  for (const f of cat.families) if (!FAMILY_TEXT[f]) problems.push(`values-docs.mjs: the utility family "${f}" has no text in FAMILY_TEXT: add one`);
  for (const f of Object.keys(FAMILY_TEXT)) if (!cat.families.includes(f)) problems.push(`values-docs.mjs: FAMILY_TEXT has "${f}", which the catalogue no longer has: remove it`);
  const inSet = (f) => {
    const v = S.STARTER_SET[f];
    if (!v) return "no";
    if (v === true) return "yes";
    const shorts = v.include.properties.map((p) => code(`${p}-`)).join(", ");
    return `${shorts} only, also with ${v.states.map((s) => code(`${cssName(s)}:`)).join(" and ")}`;
  };
  const total = Object.values(counts.set).reduce((a, b) => a + b, 0);
  return [
    "| Family | What it holds | In `utilities: true` | Classes with the starter's tokens |",
    "| --- | --- | --- | --- |",
    ...cat.families.map((f) => `| ${code(f)} | ${FAMILY_TEXT[f] ?? ""} | ${inSet(f)} | ${counts.each[f] ?? 0} |`),
    "",
    `The count is for a family set to \`true\`, with no prefixes. \`utilities: true\` prints ${total} classes over the starter: ${Object.entries(counts.set).map(([f, n]) => `${n} of ${code(f)}`).join(" and ")}, with the prefixes.`,
  ].join("\n");
}

/** The two blocks of the utility names page. */
export async function buildNameBlocks() {
  const S = await loadSources();
  const problems = [];
  const counts = await starterCounts(S.UTILITY_CATALOGUE.families, problems);
  const catalogue = catalogueBlock(S, problems);
  const families = counts ? familiesBlock(S, counts, problems) : "";
  return { families, catalogue, problems };
}

// ---------------------------------------------------------------------------------------------------- the page

/** The pages that hold generated blocks, and the blocks each must hold: the Values page its four (the `apply` words and the pseudo-element names last), the States page the table of core states. */
const PAGES = { [VALUES_PAGE]: ["index", "entries", "apply", "pseudo"], "theme/states.md": ["states"], [NAMES_PAGE]: ["families", "catalogue"] };
const MARKER = /(<!-- values-docs: ([a-z]+) -->)\n([\s\S]*?)\n?(<!-- \/values-docs -->)/g;
const lineOf = (text, chunk) => text.slice(0, text.indexOf(chunk)).split("\n").length;

/** Rewrites (write) or lists (check) the blocks of the pages under `<root>/docs`. A root with no Values page is not checked (the check runs on page sets of any size). */
export async function syncValues(root, { write }) {
  const problems = [];
  if (!existsSync(join(root, "docs", VALUES_PAGE))) return problems;
  const blocks = await buildBlocks();
  for (const p of blocks.problems) problems.push({ file: `docs/${VALUES_PAGE}`, line: 1, message: p });
  if (blocks.problems.length > 0) return problems;
  if (existsSync(join(root, "docs", NAMES_PAGE))) {
    const names = await buildNameBlocks();
    Object.assign(blocks, names, { problems: blocks.problems });
    for (const p of names.problems) problems.push({ file: `docs/${NAMES_PAGE}`, line: 1, message: p });
    if (names.problems.length > 0) return problems;
  }
  for (const [page, names] of Object.entries(PAGES)) {
    const file = join(root, "docs", page);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    const seen = new Set();
    const next = text.replace(MARKER, (all, open, name, body, close) => {
      seen.add(name);
      if (!names.includes(name)) {
        problems.push({ file: `docs/${page}`, line: lineOf(text, all), message: `<!-- values-docs: ${name} --> names no block of this page (${names.join(", ")})` });
        return all;
      }
      const want = blocks[name];
      if (body !== want) problems.push({ file: `docs/${page}`, line: lineOf(text, all), message: `the "${name}" block is not what the schema and values-docs.ts say: run pnpm docs:values` });
      return `${open}\n${want}\n${close}`;
    });
    for (const n of names) if (!seen.has(n)) problems.push({ file: `docs/${page}`, line: 1, message: `no <!-- values-docs: ${n} --> block` });
    if (write && next !== text && blocks.problems.length === 0) writeFileSync(file, next);
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------------- the command

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--root");
  const root = resolve(at >= 0 ? args[at + 1] : REPO);
  const check = args.includes("--check");
  const problems = await syncValues(root, { write: !check });
  if (check) {
    for (const p of problems) console.log(`${p.file}:${p.line}  values  ${p.message}`);
    process.exit(problems.length ? 1 : 0);
  }
  for (const p of problems.filter((x) => !/is not what the schema/.test(x.message))) console.log(`${p.file}:${p.line}  ${p.message}`);
  if (problems.some((x) => !/is not what the schema/.test(x.message))) process.exit(1);
  console.log("values-docs: blocks written");
}

function e0(entries) {
  return entries.find((x) => x.source === "use")?.columns.notYet;
}
