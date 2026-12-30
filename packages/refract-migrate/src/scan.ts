// The scan of `--scan <glob>` (step 223b, Q1236): the files an app is made of, read as text and matched against the call-site table (`call-sites.ts`), plus the 0.1 utility classes the markup names. No file is edited: each match is a
// `call-site` item with its file and line, and the classes are also written as a map (`migrate-classes.json`) a codemod can apply.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { NO_CLASS, componentHelper, scanText } from "./call-sites.js";
import type { ScanNames } from "./call-sites.js";
import { mixinMoves } from "./passes/mixin-classes.js";
import { keepName } from "./passes/utilities.js";
import { byText } from "./path.js";
import type { AxisClass, Dict, ReportItem, UtilityNames } from "./types.js";

/** `a/{b,c}/d` as `a/b/d` and `a/c/d` (nested braces too). */
export function expandBraces(glob: string): string[] {
  const open = glob.indexOf("{");
  if (open === -1) return [glob];
  let depth = 0;
  const cuts: number[] = [];
  let close = -1;
  for (let i = open; i < glob.length; i++) {
    const c = glob[i];
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      close = i;
      break;
    } else if (c === "," && depth === 1) cuts.push(i);
  }
  if (close === -1) return [glob];
  const parts: string[] = [];
  let from = open + 1;
  for (const c of [...cuts, close]) {
    parts.push(glob.slice(from, c));
    from = c + 1;
  }
  return parts.flatMap((p) => expandBraces(`${glob.slice(0, open)}${p}${glob.slice(close + 1)}`));
}
const escape = (s: string): string => s.replace(/[.+^$()|[\]\\{}]/g, "\\$&");
/** One brace-free glob as a regex over a `/` path: `*` is within a segment, `**` is any number of segments. */
function globRegex(glob: string): RegExp {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === "*" && glob[i + 1] === "*") {
      i++;
      if (glob[i + 1] === "/") {
        i++;
        out += "(?:.*/)?";
      } else out += ".*";
    } else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else out += escape(c);
  }
  return new RegExp(`^${out}$`);
}
const hasGlob = (s: string): boolean => /[*?]/.test(s);

/** The files a list of globs (relative to `cwd`, or absolute) names, as absolute paths in code-unit order. Folders named in `skip`, and `node_modules` and `.git`, are not entered. */
export function expandGlobs(globs: readonly string[], cwd: string, skip: readonly string[]): string[] {
  const found = new Set<string>();
  const skipped = (p: string): boolean => skip.some((s) => p === s || p.startsWith(s + sep));
  for (const glob of globs.flatMap(expandBraces)) {
    const abs = (isAbsolute(glob) ? glob : resolve(cwd, glob)).split(sep).join("/");
    const parts = abs.split("/");
    const first = parts.findIndex(hasGlob);
    if (first === -1) {
      const p = abs.split("/").join(sep);
      if (existsSync(p) && statSync(p).isFile() && !skipped(p)) found.add(p);
      continue;
    }
    const base = parts.slice(0, first).join("/") || "/";
    const re = globRegex(abs);
    const walk = (dir: string): void => {
      let names: string[];
      try {
        names = readdirSync(dir).sort(byText);
      } catch {
        return;
      }
      for (const n of names) {
        if (n === "node_modules" || n === ".git") continue;
        const p = join(dir, n);
        if (skipped(p)) continue;
        let st;
        try {
          st = statSync(p);
        } catch {
          continue;
        }
        if (st.isDirectory()) walk(p);
        else if (st.isFile() && re.test(p.split(sep).join("/"))) found.add(p);
      }
    };
    if (existsSync(base)) walk(base.split("/").join(sep));
  }
  return [...found].sort(byText);
}

/** What the trial build of the written theme prints (its manifest, the trial prefix already swapped for 0.2's): the names a 0.1 variable and class become. */
export interface ManifestFacts {
  /** `colors.brand` -> `--acme-color-brand`. */
  tokens: Record<string, string>;
  /** `dropdownMenu` -> { `root` -> `acme-dropdown-menu`, ... }: the class of each part. */
  components: Record<string, Record<string, string>>;
  /** `layout` -> { `container` -> `acme-container` }: the class of each structure. */
  structures: Record<string, Record<string, string>>;
  /** `main` -> `acme-cq-main`. */
  containers: Record<string, string>;
}

export interface ScanInput {
  /** The globs, relative to `cwd`. */
  globs: readonly string[];
  cwd: string;
  /** Folders and files the scan leaves alone: the output of this run (0.2's folder, the written theme, the report). */
  skip: readonly string[];
  /** A file inside a folder 0.1 wrote to that 0.1 wrote itself (its stylesheets, modules, the stamp): not read. The rest of such a folder is the app's and is read (B1). */
  wrote?: (abs: string) => boolean;
  /** The names 0.1 gave its stylesheets and partials, the folders it wrote them to and its adapters. */
  names: ScanNames;
  /** 0.1's class prefix (`dt`), or `""`: the utility classes are `<prefix>-utilities-...`. */
  was: string;
  /** 0.2's prefix: a printed class is `<prefix>-<name>`. */
  prefix: string;
  /** A target named its classes with `naming`: the classes the markup holds are not 0.1's default names. */
  customNaming: boolean;
  utilityNames: UtilityNames;
  /** The recipe classes that are values of a grouped axis. */
  axisClasses?: readonly AxisClass[];
  /** The written theme. */
  raw: Dict;
  /** What the trial build printed, when it ran. */
  manifest?: ManifestFacts;
}

export interface ScanResult {
  items: ReportItem[];
  /** `{ "<0.1 class>": "<0.2 class>" | null }`, in code-unit order. A class built at run time is `"<its literal part>*": null`. */
  classes: Record<string, string | null>;
  /** The 0.1 classes that mark a group or a peer, which are no classes in 0.2: what to write instead. A codemod does not put these under `class`. */
  markers?: Record<string, string>;
  /** `{ "<0.1 variable>": "<0.2 variable>" | null }`: `--acme-colors-brand`, `$acme-colors-brand`. */
  variables: Record<string, string | null>;
  files: number;
  hits: number;
  /** The globs that matched no file. */
  empty: string[];
}

const shown = (cwd: string, p: string): string => relative(cwd, p).split(sep).join("/");
const CLASS_SUBS = "utilities|components|colors|typography|layout|effects|borders|animation|globals|cq";
const VAR_SUBS = "colors|typography|layout|effects|borders|animation|globals|components|units|breakpoints|containers";
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const kebab = (s: string): string => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

/** Reads the files and lists every call site, and every 0.1 class and variable (once each, with the places it stands), with its 0.2 name or why it has none. */
export function scan(i: ScanInput): ScanResult {
  const empty: string[] = [];
  const files = new Set<string>();
  for (const g of i.globs) {
    const found = expandGlobs([g], i.cwd, i.skip);
    // a glob that finds nothing is one that finds no file at all: the files 0.1 wrote are not read, and are not "no match"
    if (found.length === 0) empty.push(g);
    for (const f of found) if (i.wrote?.(f) !== true) files.add(f);
  }
  const list = [...files].sort(byText);
  const items: ReportItem[] = [];
  const lead = i.was === "" ? "" : `${i.was}-`;
  const classRe = new RegExp(String.raw`(?<![\w$-])${esc(lead)}(${CLASS_SUBS})-([A-Za-z0-9_-]*)`, "g");
  const varRe = new RegExp(String.raw`(?<![\w-])(--|\$)${esc(lead)}((?:${VAR_SUBS})-[A-Za-z0-9_-]*)`, "g");
  const anyRe = /(?<![\w$])[\w${}.-]*?(-(?:utilities|components)-)[\w-]*/g;
  // the classes that mark a group or a peer for the `group-` and `peer-` utility classes: no class in 0.2
  const marks = ["group", "peer"].filter((m) => Object.keys(i.utilityNames.states).some((s) => s.startsWith(`${m}-`)));
  const groupRe = lead !== "" && marks.length > 0 ? new RegExp(String.raw`(?<![\w$-])${esc(lead)}(?:${marks.join("|")})(?![\w$-])`, "g") : undefined;
  // a class joined from a list of parts (`["dt-utilities", state, "p"].join("-")`): the literal start is all that is known
  const joinRe = lead === "" ? undefined : /\[\s*((?:["'`][\w-]*["'`]\s*(?:,\s*)?)+)[^\]]*\]\s*\.join\(\s*(["'`])-\2\s*\)/g;
  const places = new Map<string, string[]>();
  const vplaces = new Map<string, string[]>();
  const built = new Map<string, string[]>();
  let hits = 0;
  for (const file of list) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    if (text.includes("\0")) continue;
    const name = shown(i.cwd, file);
    for (const h of scanText(text, i.names, file.split(sep).join("/"))) {
      hits++;
      const specific = h.now !== h.row.now;
      items.push({ kind: "call-site", path: `calls.${h.row.id}`, source: { file: name, line: h.line }, what: `${h.was}. In 0.2: ${h.now}`, fix: h.fix, entries: [], snippet: h.snippet, group: { was: h.row.was, now: h.row.now }, ...(specific && { detail: h.now }) });
    }
    if (!i.customNaming) {
      const lines = text.split("\n");
      lines.forEach((l, k) => {
        const matched: [number, number][] = [];
        for (const m of l.matchAll(classRe)) {
          matched.push([m.index!, m.index! + m[0].length]);
          const rest = l.slice(m.index! + m[0].length);
          const runtime = m[2]!.endsWith("-") || m[2] === "" || rest.startsWith("${");
          const map = runtime ? built : places;
          const key = runtime ? `${m[0]}*` : m[0];
          map.set(key, [...(map.get(key) ?? []), `${name}:${k + 1}`]);
        }
        // a class whose prefix is a variable or a concatenation (`${prefix}-utilities-...`, `PFX + "-components-..."`) is built at run time
        for (const m of l.matchAll(anyRe)) {
          const at = m.index! + m[0].indexOf(m[1]!);
          if (matched.some(([a, b]) => at >= a && at < b)) continue;
          if (/^--|\$/.test(l.slice(Math.max(0, at - 3), at))) continue;
          const key = `*${m[1]!}*`;
          built.set(key, [...(built.get(key) ?? []), `${name}:${k + 1}`]);
        }
        for (const m of joinRe === undefined ? [] : l.matchAll(joinRe)) {
          const literal = [...m[1]!.matchAll(/["'`]([\w-]*)["'`]/g)].map((x) => x[1]!).join("-");
          if (literal !== i.was && !literal.startsWith(lead)) continue;
          const key = `${literal}-*`;
          built.set(key, [...(built.get(key) ?? []), `${name}:${k + 1}`]);
        }
        for (const m of groupRe === undefined ? [] : l.matchAll(groupRe)) places.set(m[0], [...(places.get(m[0]) ?? []), `${name}:${k + 1}`]);
        for (const m of l.matchAll(varRe)) {
          const rest = l.slice(m.index! + m[0].length);
          const runtime = m[2]!.endsWith("-") || rest.startsWith("${");
          const key = `${m[1]!}${lead}${m[2]!}${runtime ? "*" : ""}`;
          const map = runtime ? built : vplaces;
          map.set(key, [...(map.get(key) ?? []), `${name}:${k + 1}`]);
        }
      });
    }
  }
  const classes: Record<string, string | null> = {};
  const markers: Record<string, string> = {};
  const variables: Record<string, string | null> = {};
  const full = (c: string): string => (i.prefix === "" ? c : `${i.prefix}-${c}`);
  const at0 = (at: string[]): ReportItem["source"] => {
    const [file, line] = at[0]!.split(/:(?=\d+$)/);
    return { file: file!, line: Number(line) };
  };
  const put = (cls: string, to: string | null, what: string, fix: string, at: string[], bucket: "classes" | "variables" = "classes"): void => {
    (bucket === "classes" ? classes : variables)[cls] = to;
    items.push({ kind: "call-site", path: `${bucket}.${cls}`, source: at0(at), what: `${what} (${at.length} ${at.length === 1 ? "place" : "places"})`, fix, entries: at });
  };
  const man = i.manifest;
  const componentKey = (g: string): string | undefined => Object.keys(man?.components ?? {}).find((k) => k.toLowerCase() === g.toLowerCase());
  const moves = mixinMoves(i.raw);
  for (const cls of [...places.keys()].sort(byText)) {
    const at = places.get(cls)!;
    if (cls === `${lead}group`) {
      const attr = `data-${[i.prefix, "group"].filter((x) => x !== "").join("-")}`;
      markers[cls] = `${attr} attribute: write ${attr} on the element in place of the class`;
      items.push({ kind: "call-site", path: `markers.${cls}`, source: at0(at), what: `the 0.1 class ${cls} marks a group: 0.2 reads the attribute ${attr} (${at.length} ${at.length === 1 ? "place" : "places"})`, fix: `write ${attr} on the element in place of the class`, entries: at });
      continue;
    }
    if (cls === `${lead}peer`) {
      markers[cls] = "nothing: peer variants are not in 0.2";
      items.push({ kind: "call-site", path: `markers.${cls}`, source: at0(at), what: `the 0.1 class ${cls} marks a peer: peer variants are not in 0.2 (${at.length} ${at.length === 1 ? "place" : "places"})`, fix: "take the class out, and write what its peer- classes did as css on a part", entries: at });
      continue;
    }
    const mixin = moves.get(cls.slice(lead.length).toLowerCase());
    if (mixin !== undefined) {
      put(cls, full(mixin), `the 0.1 recipe class ${cls} is ${full(mixin)} in 0.2: the mixin printed as a class (utilities.mixins)`, `write ${full(mixin)} where it stands`, at);
      continue;
    }
    const sub = new RegExp(`^${esc(lead)}(${CLASS_SUBS})-(.*)$`).exec(cls)!;
    if (sub[1] === "utilities") {
      const r = keepName(cls, i.was, i.utilityNames, i.raw);
      if ("to" in r) put(cls, full(r.to), `the 0.1 utility class ${cls} is ${full(r.to)} in 0.2`, `write ${full(r.to)} where it stands (migrate-classes.json maps every class found, for a codemod)`, at);
      else put(cls, null, `the 0.1 utility class ${cls} has no 0.2 class the written theme prints: ${r.why}`, "take the class out of the markup, or write what it did: another class, or css on a part", at);
    } else if (sub[1] === "cq") {
      const key = Object.keys(man?.containers ?? {}).find((k) => k.toLowerCase() === sub[2]!.toLowerCase());
      if (key !== undefined) put(cls, man!.containers[key]!, `the 0.1 container class ${cls} is ${man!.containers[key]!} in 0.2`, `write ${man!.containers[key]!} where it stands`, at);
      else put(cls, null, `the 0.1 container class ${cls} is the container's anchor: 0.2 prints ${full("cq")}-<name> with the name kebab-cased (see the container's Renames item)`, "write the 0.2 anchor class of the container", at);
    } else if (sub[1] === "layout") {
      const n = Object.keys(man?.structures["layout"] ?? {}).find((k) => k.toLowerCase() === sub[2]!.toLowerCase());
      if (n !== undefined) put(cls, man!.structures["layout"]![n]!, `the 0.1 layout class ${cls} is ${man!.structures["layout"]![n]!} in 0.2 (the structure's class)`, `write ${man!.structures["layout"]![n]!} where it stands`, at);
      else if (/^container(-|$)/.test(sub[2]!)) {
        const container = (i.raw["layout"] as { container?: Record<string, unknown> } | undefined)?.container ?? {};
        const variant = Object.keys(container).find((k) => typeof container[k] === "object" && k !== "inset" && `container-${kebab(k)}`.toLowerCase() === sub[2]!.toLowerCase());
        const attr = `data-${[i.prefix, "container-variant"].filter((x) => x !== "").join("-")}="${kebab(variant ?? "")}"`;
        if (variant !== undefined) put(cls, null, `the 0.1 class ${cls} is the container's variant ${variant}: 0.2 has no class of its own for it, it is the attribute ${attr} beside the class ${full("container")}`, `write class ${full("container")} with the attribute ${attr}`, at);
        else put(cls, null, `the 0.1 class ${cls} is a container class, and the written theme's build has none of that name`, "see the report's items on layout.container, and write the class manifest.json lists under structures.layout", at);
      }
      else put(cls, null, `the 0.1 class ${cls} is a layout recipe class: ${NO_CLASS}; the recipe is a mixin (layout.mixins) a part uses`, "write the css in a part that uses the mixin, or the component helper that carries it", at);
    } else if (sub[1] === "components") {
      // the component first, then the recipe: the class is `<component>-<recipe>` as 0.1 spelled them (case aside)
      const grouped = (i.axisClasses ?? []).find((g) => `${g.was?.component ?? g.component}-${g.recipe}`.toLowerCase() === sub[2]!.toLowerCase());
      if (grouped !== undefined) {
        const attr = `data-${[i.prefix, kebab(grouped.component), kebab(grouped.axis)].filter((x) => x !== "").join("-")}${grouped.value === true ? "" : `="${grouped.value}"`}`;
        put(cls, attr, `the 0.1 recipe class ${cls} is ${grouped.value === true ? `the on/off axis ${grouped.axis}` : `a value of the axis ${grouped.axis}`} in 0.2: the attribute ${attr} on the element of the part ${grouped.part}`, `write ${attr} on the element of the part ${grouped.part} (or use the component's helper) instead of the class`, at);
        continue;
      }
      const segs = sub[2]!.split("-");
      const key = componentKey(segs[0] ?? "");
      const part = key === undefined ? undefined : Object.keys(man!.components[key]!).find((p) => p.toLowerCase() === segs.slice(1).join("-").toLowerCase() || kebab(p) === segs.slice(1).join("-").toLowerCase());
      const helper = key === undefined ? (segs.length < 2 ? "the component's helper from the manifest" : componentHelper(segs[0]!, segs.slice(1).join("-"))) : componentHelper(key, part ?? segs.slice(1).join("-"));
      if (key !== undefined && part !== undefined) put(cls, man!.components[key]![part]!, `the 0.1 recipe class ${cls} is the part's class ${man!.components[key]![part]!} in 0.2: it carries the part's whole look; the helper is ${helper}`, `write ${man!.components[key]![part]!} where it stands, or use the component's helper`, at);
      else put(cls, null, `the 0.1 class ${cls} is a recipe class: ${NO_CLASS}. For a component the helper is ${helper}`, "use the component's helper from the manifest (it returns the part's class and attributes)", at);
    } else put(cls, null, `the 0.1 class ${cls} is a ${sub[1]} recipe class: ${NO_CLASS}; the recipe is a mixin (${sub[1]}.mixins) a part uses`, "write the css in a part that uses the mixin, or the component helper that carries it", at);
  }
  // variables: --<prefix>-colors-brand -> the name the written theme prints
  const byOld = new Map<string, string>();
  for (const [path, v] of Object.entries(man?.tokens ?? {})) {
    byOld.set(path.split(".").map((x) => x.toLowerCase()).join("-"), v);
    byOld.set(path.split(".").map(kebab).join("-"), v);
  }
  for (const key of [...vplaces.keys()].sort(byText)) {
    const at = vplaces.get(key)!;
    const sigil = key.startsWith("--") ? "--" : "$";
    const rest = key.slice(sigil.length + lead.length).toLowerCase();
    const now = byOld.get(rest);
    if (man === undefined) put(key, null, `the 0.1 variable ${key} is spelled another way in 0.2 (the trial build did not run, so the name is not known): 0.2 prints --<prefix>-<namespace>-<path> in kebab case (--${full("color")}-brand for colors.brand)`, "read the name from manifest.json (tokens.<path>.variable) after refract build", at, "variables");
    else if (now !== undefined) put(key, sigil === "--" ? now : `$${now.slice(2)}`, `the 0.1 variable ${key} is ${sigil === "--" ? now : `$${now.slice(2)}`} in 0.2`, "rename it where it stands (migrate-classes.json maps every variable found)", at, "variables");
    else if (/^(breakpoints|containers)-/.test(rest)) put(key, null, `the 0.1 variable ${key} has no 0.2 variable: a ${rest.startsWith("b") ? "breakpoint" : "container size"} is a condition name in 0.2, not a token`, `write the query by its name (at: "${rest.split("-").slice(1).join("-")}" in the theme, or the media mixins of refract/scss/api in SCSS)`, at, "variables");
    else put(key, null, `the 0.1 variable ${key} has no 0.2 variable the written theme prints: 0.1 printed a tone or a derived value for every token, and 0.2 prints the tokens that are written`, "use a variable the manifest lists, or write the token", at, "variables");
  }
  for (const cls of [...built.keys()].sort(byText)) {
    const what = cls.startsWith("*") ? `a class is built at run time with ${cls.slice(1, -1)} in it` : `a ${cls.startsWith("-") || cls.startsWith("$") ? "variable" : "class"} is built at run time from ${cls.slice(0, -1)}`;
    put(cls, null, `${what}: migrate cannot tell which 0.1 names it makes, and it is not listed as one`, "find the names it makes (the markup's own list, or the values the variable takes) and write their 0.2 names; a utility class built at run time also goes in utilities.keep; migrate-classes.json maps the literal start to null", built.get(cls)!, cls.startsWith("--") || cls.startsWith("$") ? "variables" : "classes");
  }
  if (i.customNaming)
    items.push({ kind: "call-site", path: "classes", source: {}, what: "the classes in the scanned files were not listed: a target names its classes with naming, so migrate cannot tell which names are 0.1's classes", fix: "read the old names from the markup or the printed CSS: 0.2's names are the catalogue's (migrate-classes.json is written empty)", entries: [] });
  return { items, classes, variables, ...(Object.keys(markers).length > 0 && { markers }), files: list.length, hits, empty };
}

/** The facts of a built manifest the scan needs, with the trial build's prefix (`df`) replaced by 0.2's. */
export function manifestFactsOf(m: Dict, prefix: string): ManifestFacts {
  const fix = (t: string): string => t.replace(/^--df-/, prefix === "" ? "--" : `--${prefix}-`).replace(/^df-/, prefix === "" ? "" : `${prefix}-`);
  const obj = (v: unknown): Dict => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Dict) : {});
  const tokens: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj(m["tokens"]))) if (typeof obj(v)["variable"] === "string") tokens[k] = fix(obj(v)["variable"] as string);
  const components: Record<string, Record<string, string>> = {};
  for (const [k, v] of Object.entries(obj(m["components"]))) {
    components[k] = {};
    for (const [part, pv] of Object.entries(obj(obj(v)["parts"]))) if (typeof obj(pv)["className"] === "string") components[k]![part] = fix(obj(pv)["className"] as string);
  }
  const structures: Record<string, Record<string, string>> = {};
  for (const [g, v] of Object.entries(obj(m["structures"]))) {
    structures[g] = {};
    for (const [n, sv] of Object.entries(obj(v))) if (typeof obj(sv)["className"] === "string") structures[g]![n] = fix(obj(sv)["className"] as string);
  }
  const containers: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj(m["containers"]))) if (typeof obj(v)["anchor"] === "string") containers[k] = fix(obj(v)["anchor"] as string);
  return { tokens, components, structures, containers };
}

/** The tokens whose variable is spelled another way in 0.2: `--acme-colors-brand` -> `--acme-color-brand` (one line each). */
export function variableRenames(man: ManifestFacts, was: string): string[] {
  const lead = was === "" ? "--" : `--${was}-`;
  const out: string[] = [];
  for (const [path, now] of Object.entries(man.tokens)) {
    const old = `${lead}${path.split(".").map((x) => x.toLowerCase()).join("-")}`;
    if (old !== now) out.push(`${old} → ${now}`);
  }
  return out.sort(byText);
}
