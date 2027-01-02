// The size report (ADR 0007 decision 9, ADR 0003 decisions 4 and 7, plan M1.T6.S15): what each printed CSS file costs, by file, by layer and by component file, the tokens layer's blocks (declarations per block, alternatives per
// declaration), the budget, and goal 6's three standing facts in one place. Read from the printed text, so it holds for an adapter that prints CSS the way the CSS adapter does (top-level `@layer name { … }` blocks, a leading
// `@layer a, b;` statement); nothing here reads application files. What `diagnostics.json` holds is rules and raw bytes only: deterministic, so a committed `./refract` does not churn. The compressed sizes (gzip, brotli) are
// worked out for each instance's main sheet from the counters the caller passes (core takes no node built-in; the CLI pins gzip level 9, and brotli quality 11 under `--brotli`) and go to `summary.css`, never to the file.
import type { Context, Rule, ThemeModel } from "../model/types.js";
import type { BuildSummary } from "./padding.js";
import { MAX_ALTERNATIVES, worstAlternatives } from "./values.js";

/** How the caller counts compressed bytes; each figure is absent without its counter. */
export interface Counters {
  gzip?: (bytes: Uint8Array) => number;
  brotli?: (bytes: Uint8Array) => number;
}
/** One measured text: its raw bytes and the number of CSS rules in it. */
export interface Measure {
  rules: number;
  raw: number;
}
/** What the build summary says of an instance's main sheet (`theme.css` and the component files): the rules and raw bytes the report holds, and the compressed sizes when counted. */
export interface CssSummary {
  instance: string;
  rules: number;
  raw: number;
  gzip?: number;
  brotli?: number;
  /** When the instance prints utility classes: the report's `utilities` for it, and the gzip bytes of the utility layers when counted. */
  utilities?: UtilityReport & { gzip?: number };
  /** What the theme's class strings cost under `strategy: "atomic"`; on one instance, the one that writes them (else the first). */
  classStrings?: ClassStrings;
}
/** One part's class string: its atoms (the classes after the first) and its UTF-8 bytes. */
export interface PartClasses {
  part: string;
  atoms: number;
  bytes: number;
}
/** What the class strings of `strategy: "atomic"` cost. */
export interface ClassStrings {
  /** The distinct atoms. */
  atoms: number;
  /** The atoms two or more parts carry. */
  shared: number;
  /** The parts with a class string. */
  parts: number;
  bytes: { total: number; max: number };
  /** Atoms per part. */
  perPart: { median: number; max: number };
  /** The 20 parts with the most atoms, most first. */
  most: PartClasses[];
}
/** Utility classes and the raw bytes of their rules. */
export interface UtilityCount {
  classes: number;
  raw: number;
}
/** Plain classes (`p-md`) and prefixed ones (`hover:bg-ink`, `lg:p-md`) apart. */
export interface UtilitySplit {
  plain: UtilityCount;
  prefixed: UtilityCount;
}
/** What the utility layers hold: `raw` is their bytes, which the families' rows and `shared` (the layer and at-rule blocks around the rules) add up to. */
export interface UtilityReport extends UtilitySplit, UtilityCount {
  shared: { raw: number };
  families: Record<string, UtilitySplit>;
}
export interface TokenBlock {
  file: string;
  /** The wrapping at-rules and the selector list, on one line. */
  selector: string;
  declarations: number;
  raw: number;
}
export interface InstanceSize {
  /** Every printed `.css` file, by path. */
  files: Record<string, Measure>;
  /** By layer name over all the instance's files: `(unlayered)` for what sits outside an `@layer`, `(statement)` for everything outside the blocks (the `@layer` order statement, a banner, the gaps), so the rows add up to the files' bytes. */
  layers: Record<string, Measure>;
  /** By component, from `components/<name>.css`: present only when the instance prints a file per component. */
  components: Record<string, Measure>;
  /** `theme.css` plus every `components/*.css`: what `budget.css` counts, each copy of the order statement included. */
  total: Measure;
  /** The blocks of the `refract.tokens` layer and of the islands' `refract.scopes.dN` layers, in print order, in every file. */
  tokens: TokenBlock[];
  /** Present only when the instance prints utility classes. */
  utilities?: UtilityReport;
}
export interface SizeReport {
  instances: Record<string, InstanceSize>;
  /** The tokens layer's alternatives per declaration: the worst block of each token that has more than one, most first, at most 20 listed. */
  alternatives: { limit: number; count: number; max: number; tokens: { token: string; mode: string; alternatives: number }[] };
  /** Goal 6's three exceptions, in one place. They are standing facts about this theme (data, true on every build that has the feature), not events of this build. */
  rebuildCosts: { brandRebuildsMain?: { brands: number }; deepestDepth?: { depth: number; islands: string[] }; paddingRenumbers?: { mode: string; padLines: number; values: number }[] };
  /** Present only under `strategy: "atomic"`. */
  classStrings?: ClassStrings;
}

interface Block {
  head: string;
  start: number;
  end: number;
  children: Block[];
}

const RUN = /.[^"'/{};]*/sy;

/** The blocks of a CSS text: each with its head (the text before `{`, comments left out), its place, and the blocks inside it. A string and a comment are skipped whole. */
function parse(text: string): Block[] {
  let i = 0;
  const level = (): Block[] => {
    const out: Block[] = [];
    let head = "";
    let from = i;
    while (i < text.length) {
      const c = text[i]!;
      if (c === '"' || c === "'") {
        const q = c;
        head += c;
        i++;
        while (i < text.length && text[i] !== q) {
          if (text[i] === "\\") head += text[i++]!;
          head += text[i++] ?? "";
        }
        head += text[i++] ?? "";
      } else if (c === "/" && text[i + 1] === "*") {
        const j = text.indexOf("*/", i + 2);
        i = j < 0 ? text.length : j + 2;
        if (head.trim() === "") from = i;
      } else if (c === "{") {
        const start = from;
        const name = head.trim().replace(/\s+/g, " ");
        i++;
        const children = level();
        out.push({ head: name, start, end: i, children });
        head = "";
        from = i;
      } else if (c === "}") {
        i++;
        return out;
      } else if (c === ";") {
        head = "";
        i++;
        from = i;
      } else {
        // this character and the run up to the next one that means something, taken in one piece
        RUN.lastIndex = i;
        let run = RUN.exec(text)![0];
        i += run.length;
        if (head === "") {
          run = run.trimStart();
          from = i - run.length;
        }
        head += run;
      }
    }
    return out;
  };
  return level();
}

/** An at-rule that holds rules (`@layer`, `@media`, `@container`, `@supports`, `@scope`); any other at-rule is one rule of its own. */
const GROUPING = /^@(layer|media|container|supports|scope)\b/;
const OPAQUE = (b: Block): boolean => b.head.startsWith("@") && !GROUPING.test(b.head);
/** The rules in a block: a plain leaf is one, an at-rule that holds no rules (a keyframes or face block) is one, a grouping at-rule is the rules inside it. */
const rulesIn = (b: Block): number => (OPAQUE(b) ? 1 : b.children.length === 0 ? (b.head.startsWith("@") ? 0 : 1) : b.children.reduce((n, c) => n + rulesIn(c), 0));

/** The declarations of a leaf rule's body: the `;`-separated items with a colon, outside strings and brackets. */
function declarations(body: string): number {
  let n = 0;
  let depth = 0;
  let item = "";
  const flush = (): void => {
    if (item.includes(":")) n++;
    item = "";
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c === '"' || c === "'") {
      const j = body.indexOf(c, i + 1);
      item += body.slice(i, j < 0 ? body.length : j + 1);
      i = j < 0 ? body.length : j;
    } else if (c === "(") {
      depth++;
      item += c;
    }
    else if (c === ")") {
      depth--;
      item += c;
    }
    else if (c === ";" && depth === 0) flush();
    else item += c;
  }
  flush();
  return n;
}

const bytes = (t: string): Uint8Array => new TextEncoder().encode(t);
const sum = (a: Measure, b: Measure): Measure => ({ rules: a.rules + b.rules, raw: a.raw + b.raw });
const measure = (text: string, rules: number): Measure => ({ rules, raw: bytes(text).length });
/** The compressed size of a text, or undefined without a counter or when it fails (a counter that throws leaves the figure out). */
function counted(f: ((x: Uint8Array) => number) | undefined, text: string): number | undefined {
  if (f === undefined) return undefined;
  try {
    const n = f(bytes(text));
    return typeof n === "number" && Number.isFinite(n) ? n : undefined;
  } catch {
    return undefined;
  }
}

const isMain = (path: string): boolean => path === "theme.css" || (path.startsWith("components/") && path.endsWith(".css"));

/** Walks the tokens layer for its blocks: one per leaf rule, a wrapper (`@media …`) in front of its selector. */
function tokenBlocks(file: string, text: string, blocks: readonly Block[], wrap: string[], out: TokenBlock[]): void {
  for (const b of blocks) {
    if (b.children.length > 0 && !OPAQUE(b)) tokenBlocks(file, text, b.children, [...wrap, b.head], out);
    else if (!b.head.startsWith("@"))
      out.push({ file, selector: [...wrap, b.head].join(" > ").replace(/\s*,\s*/g, ", ").slice(0, 120), declarations: declarations(text.slice(text.indexOf("{", b.start) + 1, b.end - 1)), raw: bytes(text.slice(b.start, b.end)).length });
  }
}

/** One entry of the budget's ranking: a layer of `theme.css` or a component file, with what dominates it (`tokens`, `parts`, or `other`). */
export interface Cost {
  name: string;
  kind: "tokens" | "parts" | "other";
  raw: number;
}
const split = (): UtilitySplit => ({ plain: { classes: 0, raw: 0 }, prefixed: { classes: 0, raw: 0 } });
/** A class in a selector, escapes kept: how a utility's `owner.selector` is written. */
const CLASS = /\.(\\.|[^\s.,:()[\\])+/g;

/** Adds the utility layers' blocks to `u`: each rule goes to the family its class belongs to (`of`, by selector), a class counted the first time it is seen. */
function utilityRows(text: string, b: Block, of: ReadonlyMap<string, Rule>, u: UtilityReport, seen: Set<Rule>): void {
  if (b.children.length > 0) {
    for (const c of b.children) utilityRows(text, c, of, u, seen);
    return;
  }
  const name = b.head.match(CLASS)?.find((x) => of.has(x));
  if (name === undefined) return;
  const rule = of.get(name)!;
  const kind = Object.keys(rule.condition)[0] === undefined || rule.owner.path === "utilities.mixins" ? "plain" : "prefixed";
  // one character is one byte in an ASCII sheet: a theme has thousands of these rules
  const row = (u.families[rule.owner.path.slice("utilities.".length)] ??= split())[kind];
  const raw = bytes(text.slice(b.start, b.end)).length;
  row.raw += raw;
  u[kind].raw += raw;
  if (!seen.has(rule)) {
    seen.add(rule);
    row.classes++;
    u[kind].classes++;
    u.classes++;
  }
}

interface Sized {
  utilityText: string;
  size: InstanceSize;
  rank: Cost[];
  gzip?: number;
  brotli?: number;
}

/** The sized files of one instance: its `.css` texts, measured. */
function instanceSize(files: Readonly<Record<string, string | Uint8Array>>, counters: Counters, of: ReadonlyMap<string, Rule>): Sized | undefined {
  const u: UtilityReport = { classes: 0, raw: 0, ...split(), shared: { raw: 0 }, families: {} };
  const seen = new Set<Rule>();
  let utilityText = "";
  const out: InstanceSize = { files: {}, layers: {}, components: {}, total: { rules: 0, raw: 0 }, tokens: [] };
  const layerText = new Map<string, { raw: number; rules: number }>();
  const rank: Cost[] = [];
  let main: Measure | undefined;
  let gzip: number | undefined;
  let brotli: number | undefined;
  const add = (map: Map<string, { raw: number; rules: number }>, k: string, raw: number, rules: number): void => {
    const m = map.get(k) ?? { raw: 0, rules: 0 };
    map.set(k, { raw: m.raw + raw, rules: m.rules + rules });
  };
  for (const [path, contents] of Object.entries(files)) {
    if (!path.endsWith(".css") || typeof contents !== "string") continue;
    const blocks = parse(contents);
    const rules = blocks.reduce((n, b) => n + rulesIn(b), 0);
    const m = measure(contents, rules);
    out.files[path] = m;
    const isComponent = path.startsWith("components/");
    if (isComponent) out.components[path.slice("components/".length, -".css".length)] = m;
    if (isMain(path)) {
      main = main === undefined ? m : sum(main, m);
      const g = counted(counters.gzip, contents);
      const b = counted(counters.brotli, contents);
      gzip = g === undefined ? gzip : (gzip ?? 0) + g;
      brotli = b === undefined ? brotli : (brotli ?? 0) + b;
      if (isComponent) rank.push({ name: `component ${path.slice("components/".length, -".css".length)}`, kind: "parts", raw: m.raw });
    }
    let inBlocks = 0;
    for (const b of blocks) {
      const layer = b.head.startsWith("@layer ") ? b.head.slice(7).trim() : "(unlayered)";
      const raw = bytes(contents.slice(b.start, b.end)).length;
      inBlocks += raw;
      add(layerText, layer, raw, rulesIn(b));
      // utility classes are only in theme.css (a brand prints no file, an island's file holds no rules), so these figures cover the files of the main sheet's line
      if (layer.endsWith(".utilities")) {
        u.raw += raw;
        utilityText += contents.slice(b.start, b.end);
        utilityRows(contents, b, of, u, seen);
      }
      if (layer === "refract.tokens" || layer.startsWith("refract.scopes")) tokenBlocks(path, contents, b.children, [], out.tokens);
      // a component file's blocks are ranked as one component; the main sheet's layers one by one
      if (path === "theme.css") rank.push({ name: `layer ${layer}`, kind: layer === "refract.tokens" ? "tokens" : layer.includes(".parts") ? "parts" : "other", raw });
    }
    add(layerText, "(statement)", m.raw - inBlocks, 0);
  }
  if (Object.keys(out.files).length === 0) return undefined;
  for (const [layer, v] of layerText) out.layers[layer] = { rules: v.rules, raw: v.raw };
  if (main !== undefined) out.total = main;
  if (u.classes) {
    u.shared.raw = u.raw - u.plain.raw - u.prefixed.raw;
    out.utilities = u;
  }
  return { size: out, rank, utilityText, ...(gzip !== undefined && { gzip }), ...(brotli !== undefined && { brotli }) };
}

/** The size report of a build: the instances' CSS, the tokens layer's alternatives exceptions. `undefined` when no instance printed a CSS file. */
export function sizeReport(outputs: Readonly<Record<string, Readonly<Record<string, string | Uint8Array>>>>, model: ThemeModel, summary: BuildSummary | undefined, counters: Counters): { report: SizeReport; css: CssSummary[]; rank: Record<string, Cost[]> } | undefined {
  const instances: Record<string, InstanceSize> = {};
  const css: CssSummary[] = [];
  const rank: Record<string, Cost[]> = {};
  const of = new Map<string, Rule>();
  for (const r of model.rules) if (r.owner.kind === "utility") of.set(r.owner.selector!, r);
  for (const [name, files] of Object.entries(outputs)) {
    const s = instanceSize(files, counters, of);
    if (s === undefined) continue;
    instances[name] = s.size;
    rank[name] = s.rank;
    if (s.size.total.raw > 0) css.push({ instance: name, rules: s.size.total.rules, raw: s.size.total.raw, ...(s.gzip !== undefined && { gzip: s.gzip }), ...(s.brotli !== undefined && { brotli: s.brotli }), ...(s.size.utilities && { utilities: { ...s.size.utilities, gzip: counted(counters.gzip, s.utilityText)! } }) });
  }
  if (css.length === 0) return undefined;
  const count = (c: Context) => (m: string): number => {
    const info = c.modes[m];
    return info === undefined ? 0 : info.kind === "values" ? info.values.length : 2;
  };
  const per = model.tokens.flatMap((t) => {
    const w = worstAlternatives(t.dep ?? [], t.vary ?? [], count(model.context));
    return w.n > 1 ? [{ token: t.path, mode: w.mode, alternatives: w.n }] : [];
  });
  per.sort((a, b) => b.alternatives - a.alternatives || (a.token < b.token ? -1 : 1));
  const islands = summary?.scopes ?? [];
  const padded = Object.entries(summary?.modes ?? {}).filter(([, r]) => r.padded);
  const rebuildCosts: SizeReport["rebuildCosts"] = {
    ...(summary?.brandRebuildsMain === true && { brandRebuildsMain: { brands: summary.brands.length } }),
    ...(islands.length > 0 && { deepestDepth: { depth: Math.max(...islands.map((x) => x.depth)), islands: islands.map((x) => x.name) } }),
    ...(padded.length > 0 && { paddingRenumbers: padded.map(([mode, r]) => ({ mode, padLines: r.padLines, values: count(model.context)(mode) })) }),
  };
  return { report: { instances, alternatives: { limit: MAX_ALTERNATIVES, count: per.length, max: per[0]?.alternatives ?? 0, tokens: per.slice(0, 20) }, rebuildCosts }, css, rank };
}

const bytesText = (n: number): string => `${n.toLocaleString("en-US")} B`;

/** The class strings of every part (`button.root` → `"button t_p_md"`), measured; `over` lists every part with more atoms than `limit`. Parts go by atoms, most first, then by name. */
export function classStringsOf(classes: Readonly<Record<string, string>>, limit = Infinity): { report: ClassStrings; over: PartClasses[] } {
  const carriers = new Map<string, number>();
  const parts = Object.entries(classes).map(([part, text]): PartClasses => {
    const atoms = text.split(" ").filter(Boolean).slice(1);
    for (const a of new Set(atoms)) carriers.set(a, (carriers.get(a) ?? 0) + 1);
    return { part, atoms: atoms.length, bytes: bytes(text).length };
  });
  parts.sort((a, b) => b.atoms - a.atoms || (a.part < b.part ? -1 : 1));
  const n = parts.length;
  // `parts` is sorted by atoms, so the median is its middle (the mean of the two middle ones when the count is even)
  const median = n === 0 ? 0 : (parts[(n - 1) >> 1]!.atoms + parts[n >> 1]!.atoms) / 2;
  const report: ClassStrings = {
    atoms: carriers.size,
    shared: [...carriers.values()].filter((c) => c > 1).length,
    parts: n,
    bytes: { total: parts.reduce((t, p) => t + p.bytes, 0), max: parts.reduce((m, p) => Math.max(m, p.bytes), 0) },
    perPart: { median, max: parts[0]?.atoms ?? 0 },
    most: parts.slice(0, 20),
  };
  return { report, over: parts.filter((p) => p.atoms > limit) };
}

/** The `budget.classAtoms` message for the parts over it: their count and the 3 with the most atoms, all of them with `all` (strict). */
export function classAtomsOver(over: readonly PartClasses[], limit: number, all: boolean): { problem: string; fix: string } {
  const shown = (all ? over : over.slice(0, 3)).map((p) => `${p.part} (${p.atoms})`).join(", ");
  return {
    problem: `${over.length} ${over.length === 1 ? "part carries" : "parts carry"} more than ${limit} shared ${limit === 1 ? "class" : "classes"} (budget.classAtoms); the costliest ${over.length === 1 ? "is" : "are"} ${shown}`,
    fix: 'split the part, or use strategy: "composed"',
  };
}

/** The `budget.css` check: per instance, the main sheet against the budget (kB = 1000 B). The message ranks `theme.css`'s layers and the component files together and picks the fix by what dominates; `all` lists the whole ranking (strict), else the top 3. */
export function budgetOver(r: SizeReport, rank: Readonly<Record<string, readonly Cost[]>>, budget: string, all: boolean): { problem: string; fix: string }[] {
  const limit = Number.parseFloat(budget) * 1000;
  return Object.entries(r.instances).flatMap(([instance, s]) => {
    if (s.total.raw <= limit) return [];
    const ranked = [...(rank[instance] ?? [])].sort((a, b) => b.raw - a.raw || (a.name < b.name ? -1 : 1));
    const shown = (all ? ranked : ranked.slice(0, 3)).map((c) => `${c.name} (${bytesText(c.raw)})`).join(", ");
    const by = (k: Cost["kind"]): number => ranked.filter((c) => c.kind === k).reduce((n, c) => n + c.raw, 0);
    const fix =
      by("tokens") > by("parts")
        ? "the tokens dominate: print fewer tokens, or put their mode tables on fewer modes"
        : by("parts") > 0
          ? "the parts dominate: split the costly parts, drop their rarely used variants, or change the theme's strategy"
          : "reduce what the theme prints, or raise the budget if the size is wanted";
    return [{ problem: `${instance} prints ${bytesText(s.total.raw)} of CSS in theme.css and the component files, ${bytesText(s.total.raw - limit)} over ${budget}; the costliest are ${shown}`, fix }];
  });
}
