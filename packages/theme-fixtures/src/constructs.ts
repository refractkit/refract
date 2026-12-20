// Step 178 (M1.T6.S18, ADR 0010 decision 10, Q260 B): byte-equal goldens per shared construct. The cutter reads a printed CSS file as text (never through a parser: formatting is the point) and returns each
// construct as exact text. It cuts the hand-traced `expected/` files into `golden/constructs/` and the same way what a CSS-family printer prints, so the SCSS and styled-components adapters (M2.2, M2.3) compare
// their compiled CSS construct by construct with the same list.
//
// The input contract: the pretty form the CSS printer writes (every block starts on its own line, one declaration to a line, strings and comments never hold a block). The cutter throws on anything else
// (minified or compiled CSS, an unknown top-level rule, unbalanced braces). The normal form of compiled SCSS and stylis CSS is defined at M2.2 (Q1005).

/** What a construct is. The block kinds partition a file; the line kinds are cut again out of the blocks that hold them. */
export type ConstructKind =
  | "layer-statement" // the `@layer a, b, c;` order statement
  | "font-face" // an `@font-face` rule of fonts.css
  | "token-block" // a block of `refract.tokens`: `:root`, the mode value blocks, the binding `@media` block, `@keyframes`
  | "reset" // a block of `refract.reset`
  | "globals" // a block of `refract.globals.*`, `refract.env.floor`, `refract.env.globals`
  | "composed-part-rule" // a block of a `refract.<band>.parts|instances` layer or `refract.env.parts`: the composed strategy's rules
  | "nests-chain" // a part rule of a `nests: true` component: the child chain `:where(.P[C]) > .X, :where(.P[C]) > :where(:not(.P)) > .X`
  | "island-block" // a block of a scope layer (`refract.scopes.dN`, `refract.<band>.scopes.dN`) on the island's scope element
  | "scope-mode-block" // a block of a scope layer whose selector reaches a mode inside the scope (`[scope] :where([mode])`)
  | "toggle-switch" // a declaration of a mode or switch variable: `--df-theme-dark: initial;`, `--df-size-sm: var(--_,);`
  | "toggle-read" // a declaration that reads a switch: `--x: var(--df-theme-light, a) var(--df-theme-dark, b);`
  | "pad-variable" // a generated `--<prefix>-_pad-…` variable
  | "generated-variable"; // a part rule's generated `--_<part>-<prop>` variable and the declarations that read it (Q1004)

export interface Construct {
  /** Unique within one file: `<key> #<occurrence>`. */
  name: string;
  /** The identity without the occurrence: `<layer> <header>` for a block, `<layer> <header> :: <switches|reads|pads|variables>` for a line construct, `layer statement`, `@font-face`. */
  key: string;
  /** 1-based, among the constructs of the same key in the file. */
  occurrence: number;
  kind: ConstructKind;
  /** The layer a block sits in; `null` for the statement and a font face. */
  layer: string | null;
  /** The exact text: a block from the first character of its first line (indent included) to its closing brace, a line construct as its lines joined by `\n`, the statement without the trailing newline. */
  text: string;
}

export interface CutOptions {
  /** The names of the switch variables (`--df-theme-light`, …) that the file reads, or `"own"`: those the file defines itself. Required: an island file reads the theme file's. */
  switches: readonly string[] | "own";
}

/** Every construct kind, in the order a file prints them. */
export const CONSTRUCT_KINDS: readonly ConstructKind[] = ["layer-statement", "font-face", "token-block", "toggle-switch", "toggle-read", "pad-variable", "reset", "globals", "composed-part-rule", "nests-chain", "generated-variable", "island-block", "scope-mode-block"];

const SWITCH_VALUE = /^(initial|var\(--_,\))$/;

/** The index just after the comment or string starting at `at`, or `at` itself when none starts there. */
function skipLiteral(css: string, at: number): number {
  const ch = css[at];
  if (ch === "/" && css[at + 1] === "*") {
    const end = css.indexOf("*/", at + 2);
    if (end < 0) throw new Error(`cutConstructs: an unterminated comment at offset ${at}`);
    return end + 2;
  }
  if (ch === '"' || ch === "'") {
    let j = at + 1;
    while (j < css.length && css[j] !== ch) j += css[j] === "\\" ? 2 : 1;
    if (j >= css.length) throw new Error(`cutConstructs: an unterminated string at offset ${at}`);
    return j + 1;
  }
  return at;
}

/** Splits `css[from, to)` into its chunks: a statement (to its `;`) or a block (to its closing brace). A comment belongs to the chunk that follows it. Each chunk must start on its own line. */
function chunks(css: string, from: number, to: number): [number, number][] {
  const out: [number, number][] = [];
  let i = from;
  while (i < to) {
    while (i < to && /\s/.test(css[i]!)) i++;
    if (i >= to) break;
    let start = i;
    while (start > from && css[start - 1] !== "\n") start--;
    if (css.slice(start, i).trim() !== "" || (start === from && from > 0)) throw new Error(`cutConstructs: a block does not start on its own line at offset ${i} (minified or compiled CSS is not cut here)`);
    let depth = 0;
    let j = i;
    let end = -1;
    while (j < to) {
      const skipped = skipLiteral(css, j);
      if (skipped !== j) {
        j = skipped;
        continue;
      }
      const ch = css[j]!;
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth < 0) throw new Error(`cutConstructs: unbalanced "}" at offset ${j}`);
        if (depth === 0) {
          end = j + 1;
          break;
        }
      } else if (ch === ";" && depth === 0) {
        end = j + 1;
        break;
      }
      j++;
    }
    if (end < 0) throw new Error(`cutConstructs: unbalanced braces, the block at offset ${i} never closes`);
    out.push([start, end]);
    i = end;
  }
  return out;
}

/** The header of a block: its first line that is not a comment, up to the `{`. */
function headerOf(text: string): string {
  let t = text.trim();
  while (t.startsWith("/*")) t = t.slice(skipLiteral(t, 0)).trim();
  const brace = t.indexOf("{");
  return (brace < 0 ? t : t.slice(0, brace)).replace(/\s+/g, " ").trim();
}

const blockKind = (layer: string, text: string): ConstructKind => {
  if (layer === "refract.tokens") return "token-block";
  if (layer === "refract.reset") return "reset";
  if (/^refract\.(globals|env\.floor|env\.globals)(\.|$)/.test(layer)) return "globals";
  if (/(^|\.)scopes(\.|$)/.test(layer)) return / :where\(/.test(headerOf(text)) ? "scope-mode-block" : "island-block";
  return /> :where\(:not\(/.test(text) ? "nests-chain" : "composed-part-rule";
};

/** The declaration lines of a block, as written (indent included): a line `--x: value;` with a custom property. */
const declarationLines = (text: string): { line: string; prop: string; value: string }[] =>
  text.split("\n").flatMap((line) => {
    const m = /^\s*(--[\w-]+):\s*(.*?);\s*$/.exec(line);
    return m === null ? [] : [{ line, prop: m[1]!, value: m[2]! }];
  });

/** The names of the switch variables a stylesheet defines: a custom property whose value is `initial` or `var(--_,)`. */
export function switchNames(css: string): string[] {
  const names = new Set<string>();
  for (const l of declarationLines(css)) if (SWITCH_VALUE.test(l.value)) names.add(l.prop);
  return [...names];
}

/** Cuts a printed stylesheet into its constructs, in document order (a block, then the line constructs it holds). Throws on input it cannot cut and on a duplicate name. */
export function cutConstructs(css: string, options: CutOptions): Construct[] {
  if (options === undefined || options.switches === undefined) throw new Error('cutConstructs: `switches` is required: the names an island file reads, or "own"');
  const switches = new Set(options.switches === "own" ? switchNames(css) : options.switches);
  const counts = new Map<string, number>();
  const out: Construct[] = [];
  const push = (key: string, kind: ConstructKind, layer: string | null, text: string): void => {
    const occurrence = (counts.get(key) ?? 0) + 1;
    counts.set(key, occurrence);
    const name = `${key} #${occurrence}`;
    if (out.some((c) => c.name === name)) throw new Error(`cutConstructs: the name ${name} occurs twice`);
    out.push({ name, key, occurrence, kind, layer, text });
  };
  for (const [start, end] of chunks(css, 0, css.length)) {
    const text = css.slice(start, end);
    const head = headerOf(text);
    if (/^@layer [^{]*;$/.test(head)) {
      push("layer statement", "layer-statement", null, text);
      continue;
    }
    if (head === "@font-face") {
      push("@font-face", "font-face", null, text);
      continue;
    }
    const layerHead = /^@layer ([^{;]+)$/.exec(head);
    if (layerHead === null) throw new Error(`cutConstructs: an unknown top-level rule: ${head.slice(0, 60)}`);
    const layer = layerHead[1]!.trim();
    const open = text.indexOf("{", text.indexOf("@layer"));
    const kids = chunks(css, start + open + 1, end - 1);
    for (const [s, e] of kids) {
      const child = css.slice(s, e);
      const key = `${layer} ${headerOf(child)}`;
      const kind = blockKind(layer, child);
      push(key, kind, layer, child);
      const lines = declarationLines(child);
      const lineConstruct = (suffix: string, k: ConstructKind, pick: (l: (typeof lines)[number]) => boolean): void => {
        const hit = lines.filter(pick);
        if (hit.length > 0) push(`${key} :: ${suffix}`, k, layer, hit.map((l) => l.line).join("\n"));
      };
      if (kind === "token-block" || kind === "island-block" || kind === "scope-mode-block") {
        lineConstruct("switches", "toggle-switch", (l) => SWITCH_VALUE.test(l.value));
        lineConstruct("reads", "toggle-read", (l) => [...switches].some((sw) => l.value.includes(`var(${sw}, `)));
        lineConstruct("pads", "pad-variable", (l) => /^--[\w-]*?-_[\w-]+$/.test(l.prop));
      } else if (kind === "composed-part-rule" || kind === "nests-chain") {
        lineConstruct("variables", "generated-variable", (l) => /^--_[\w-]+$/.test(l.prop) || /var\(--_[\w-]/.test(l.value));
      }
    }
  }
  return out;
}

export interface ConstructDiff {
  name: string;
  kind: ConstructKind;
  /** `changed`: same name, other bytes; `missing`: in the golden, not printed; `extra`: printed, not in the golden; `order`: the same constructs in another order. */
  how: "changed" | "missing" | "extra" | "order";
  expected?: string;
  actual?: string;
  /** For `changed`: the first differing offset and the text around it, both sides. */
  at?: { offset: number; expected: string; actual: string };
}

export interface CompareOptions {
  /** Constructs whose order does not matter: compared as a multiset per key (the part layers, whose order is by layer and cascade key across parts, Q940). The order of every other construct is checked. */
  unordered?: (c: Construct) => boolean;
}

/** The part layers of a theme whose order across parts is the strategy's (Q940): the bands' `parts` and `instances` layers. The env layers and everything else keep their order. */
export const partLayersUnordered = (c: Construct): boolean => c.layer !== null && /\.(parts|instances)$/.test(c.layer) && !c.layer.startsWith("refract.env");

const around = (s: string, i: number): string => JSON.stringify(s.slice(Math.max(0, i - 30), i + 30));
const changed = (name: string, kind: ConstructKind, a: string, e: string): ConstructDiff => {
  let i = 0;
  while (i < a.length && i < e.length && a[i] === e[i]) i++;
  return { name, kind, how: "changed", expected: e, actual: a, at: { offset: i, expected: around(e, i), actual: around(a, i) } };
};

/** Compares two cuts construct by construct, byte-equal: no normalising of any kind. Returns the differences (empty: equal). */
export function compareConstructs(actual: readonly Construct[], expected: readonly Construct[], options: CompareOptions = {}): ConstructDiff[] {
  const unordered = options.unordered ?? (() => false);
  const diffs: ConstructDiff[] = [];
  const ordered = (list: readonly Construct[]): Construct[] => list.filter((c) => !unordered(c));
  const mine = new Map(ordered(actual).map((c) => [c.name, c]));
  const theirs = new Map(ordered(expected).map((c) => [c.name, c]));
  for (const e of ordered(expected)) {
    const a = mine.get(e.name);
    if (a === undefined) diffs.push({ name: e.name, kind: e.kind, how: "missing", expected: e.text });
    else if (a.text !== e.text) diffs.push(changed(e.name, e.kind, a.text, e.text));
  }
  for (const a of ordered(actual)) if (!theirs.has(a.name)) diffs.push({ name: a.name, kind: a.kind, how: "extra", actual: a.text });
  // the unordered constructs: per key, the texts as a multiset
  const keys = [...new Set([...expected, ...actual].filter(unordered).map((c) => c.key))];
  for (const key of keys) {
    const e = expected.filter((c) => c.key === key && unordered(c));
    const a = actual.filter((c) => c.key === key && unordered(c));
    const left = [...a];
    const gone: Construct[] = [];
    for (const x of e) {
      const at = left.findIndex((y) => y.text === x.text);
      if (at >= 0) left.splice(at, 1);
      else gone.push(x);
    }
    const kind = (e[0] ?? a[0])!.kind;
    gone.forEach((x, i) => {
      const y = left[i];
      if (y === undefined) diffs.push({ name: x.name, kind, how: "missing", expected: x.text });
      else diffs.push(changed(x.name, kind, y.text, x.text));
    });
    for (const y of left.slice(gone.length)) diffs.push({ name: y.name, kind, how: "extra", actual: y.text });
  }
  if (diffs.length === 0) {
    const want = ordered(expected).map((c) => c.name);
    const got = ordered(actual).map((c) => c.name);
    if (want.join("\n") !== got.join("\n")) diffs.push({ name: "(the constructs' order)", kind: "layer-statement", how: "order", expected: want.join("\n"), actual: got.join("\n") });
  }
  return diffs;
}

/** The message of a failed comparison: each difference with its first differing place. */
export function describeDiffs(diffs: readonly ConstructDiff[]): string {
  return diffs
    .slice(0, 12)
    .map((d) => `${d.how} [${d.kind}] ${d.name}${d.at === undefined ? "" : `\n    expected ${d.at.expected}\n    actual   ${d.at.actual}`}`)
    .join("\n");
}

/** The first line at which two texts differ, as `line N: expected …, actual …` (`""` when equal). */
export function firstDifferingLine(actual: string, expected: string): string {
  if (actual === expected) return "";
  const a = actual.split("\n");
  const e = expected.split("\n");
  let i = 0;
  while (i < a.length && i < e.length && a[i] === e[i]) i++;
  return `line ${i + 1}: expected ${JSON.stringify(e[i] ?? "(end of file)")}, actual ${JSON.stringify(a[i] ?? "(end of file)")}`;
}

/** The printed files whose constructs are golden. */
export interface ConstructSource {
  /** Names the cut folder under `golden/constructs/` and the source in tests. */
  id: string;
  /** The hand-traced file, under `golden/`. */
  from: string[];
  /** Which build prints it and the file's path in the adapter's output. `css-only` and `css-components` are the worked example's two layouts. */
  build: { config: "css-only" | "css-components" | "extras" | "structures"; file: string };
  /** Kinds the printer does not print yet, left out of the comparison on both sides with the reason (a finding of step 178, carried until it is built). */
  owed?: { kinds: readonly ConstructKind[]; why: string };
  /** The source whose switches this file reads, when it does not define them (an island file). */
  switchesFrom?: string;
  /** The part layers compare as a set per key (Q940): the extras and structures goldens write one component's rules together, the strategy orders them by layer and cascade key. */
  unorderedParts?: true;
}

/** The constructs of the goldens (CSS): the worked example in both file layouts, the extras and the structures goldens. SCSS and styled-components compile to the same text (M2.2, M2.3). Atomic-strategy construct goldens are owed at M4.1. */
export const CONSTRUCT_SOURCES: readonly ConstructSource[] = [
  { id: "css-only/theme.css", from: ["expected", "css-only", "theme.css"], build: { config: "css-only", file: "theme.css" } },
  { id: "css-only/scopes/blue.css", from: ["expected", "css-only", "scopes", "blue.css"], build: { config: "css-only", file: "scopes/blue.css" }, switchesFrom: "css-only/theme.css" },
  { id: "css-components/theme.css", from: ["expected", "css-components", "theme.css"], build: { config: "css-components", file: "theme.css" } },
  { id: "css-components/components/button.css", from: ["expected", "css-components", "components", "button.css"], build: { config: "css-components", file: "components/button.css" } },
  { id: "extras/theme.css", from: ["extras", "expected", "theme.css"], build: { config: "extras", file: "theme.css" }, unorderedParts: true },
  { id: "extras/fonts.css", from: ["extras", "expected", "fonts.css"], build: { config: "extras", file: "fonts.css" }, owed: { kinds: ["font-face"], why: "the css adapter prints no fonts.css yet (the manifest's `./fonts.css` subpath joins with the font faces)" } },
  { id: "structures/theme.css", from: ["structures", "expected", "theme.css"], build: { config: "structures", file: "theme.css" }, unorderedParts: true, owed: { kinds: ["composed-part-rule", "generated-variable"], why: "structural rules (the layout structures: row, column, stack, grid) do not print yet (rules.ts L7)" } },
];

/** The file name of a cut construct: its index in the file, its kind and a slug of its name. */
export function constructFile(index: number, c: Construct): string {
  const slug = c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
  return `${String(index).padStart(3, "0")}-${c.kind}-${slug}.css`;
}
