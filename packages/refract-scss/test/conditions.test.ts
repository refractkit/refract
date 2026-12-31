// `_media.scss` and `_conditions.scss` through real Sass compilers: every condition against what the CSS printer writes for the same one, the specificity of `mode()`, nesting, and the text of each error.
// Which elements `mode()` matches, against the tokens in a browser: `packages/browser-tests/test/scss-mode.test.ts`.
import { beforeAll, describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { containerDeclaration, printPartRule, printUtilityRule, selectorItems, specificityOf } from "@refractkit/css-print";
import type { PrintedSelector } from "@refractkit/css-print";
import { built, compileAll, message, VERSIONS } from "./built.js";
import type { Built, R, Result } from "./built.js";

const ALL = await fixtures();

const ink = (modes: R) => ({ base: "#111111", modes });
const EVERY: R = {
  format: 2,
  breakpoints: { xs: 0, sm: "640px", md: "48rem", lg: "1024px", "2xl": "1536px" },
  containers: { card: { sizes: { md: "440px", sm: "280px", none: "0px" } } },
  modes: {
    theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } },
    dense: { values: [true], bind: { true: "(prefers-contrast: more)" } },
    tone: { values: ["neutral", "danger", "red"], bind: { danger: "(prefers-reduced-motion: reduce)", red: "(prefers-contrast: more)" } },
    size: ["md", "lg"],
  },
  states: { hover: [{ data: "hovered" }], engaged: [{ state: "hover" }, { state: "focusVisible" }], busy: [{ aria: "busy" }] },
  colors: { a: ink({ theme: { dark: "#eeeeee" } }), b: ink({ dense: { true: "#222222" } }), c: ink({ tone: { danger: "#ff0000", red: "#aa0000" } }), d: ink({ size: { lg: "#000000" } }) },
  components: {
    menu: { parts: { root: { css: { margin: 0 }, sets: { tone: "red" } } } },
    box: { axes: { kind: ["plain", "soft"] }, parts: { root: { css: { margin: 0 }, sets: { tone: "red" }, when: [{ if: { axis: { kind: "soft" } }, sets: { tone: "danger" } }] } } },
  },
};

const THEMES: (readonly [string, R, unknown])[] = [["every condition", EVERY, undefined], ...ALL.map((f) => [f.name, f.theme as R, f.themes] as const)];

/** One rule of compiled CSS: its at-rules outermost first, its selector list and its declarations. */
interface Parsed {
  at: string[];
  selectors: string[];
  body: string;
}
/** Sass drops the quotes of an attribute value that is an identifier: compare without them. */
const plain = (s: string): string => s.replace(/="([^"]*)"/g, "=$1").replace(/\s+/g, " ").trim();
function parse(css: string): Parsed[] {
  const out: Parsed[] = [];
  const at: string[] = [];
  let rest = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (let m = /^\s*([^{}]*?)\s*(\{|\})/.exec(rest); m !== null; m = /^\s*([^{}]*?)\s*(\{|\})/.exec(rest)) {
    rest = rest.slice(m[0].length);
    if (m[2] === "}") at.pop();
    else if (m[1]!.startsWith("@")) at.push(plain(m[1]!));
    else {
      const end = rest.indexOf("}");
      out.push({ at: [...at], selectors: selectorItems(plain(m[1]!)).map((s) => s.trim()), body: plain(rest.slice(0, end)) });
      rest = rest.slice(end + 1);
    }
  }
  return out;
}
const rules = (r: Result): Parsed[] => {
  expect(r.ok ? "" : r.error).toBe("");
  return parse((r as { css: string }).css);
};

interface Want {
  body: string;
  check: (got: Parsed[]) => void;
}

const probe = (condition: R): never => ({ owner: { kind: "part", path: "components.x" }, part: "root", condition, declarations: [], source: "scss" }) as never;
/** `.df-x:where(S)` of the printer as the app's `.a:where(S)`, with its at-rules. */
const asA = (p: PrintedSelector) => ({ at: p.wrappers.map(plain), selectors: [plain(p.selector).replace(/^\.df-x/, ".a")] });
const same = (b: Built, include: string, condition: R, more: R = {}): Want => ({
  body: `.a { @include df.${include} { k: v; } }`,
  check: (got) => expect(got.map(({ at, selectors }) => ({ at, selectors })), include).toEqual(printPartRule({ ...(probe(condition) as object), ...more } as never, b.model.context, "df")!.map(asA)),
});

/** The include of every breakpoint, container size, mode value and state of a theme, and what each must print. */
function wants(b: Built): Want[] {
  const { context } = b.model;
  const out: Want[] = [];
  const names = [...context.breakpoints].sort((x, y) => x.px - y.px).map((x) => x.name);
  for (const bp of names) {
    out.push(same(b, `media-up("${bp}")`, { at: { min: bp } }), same(b, `media-down("${bp}")`, { at: { max: bp } }), same(b, `media-only("${bp}")`, { at: { only: bp } }));
    for (const to of names.slice(names.indexOf(bp) + 1)) out.push(same(b, `media-between("${bp}", "${to}")`, { at: { min: bp, max: to } }));
  }
  for (const c of context.containers) {
    for (const size of Object.keys(c.sizes))
      out.push(same(b, `container-up("${c.name}", "${size}")`, { container: { [c.name]: { min: size } } }), same(b, `container-down("${c.name}", "${size}")`, { container: { [c.name]: { max: size } } }));
    out.push({ body: `.a { @include df.establish("${c.name}"); }`, check: (got) => expect(got).toEqual([{ at: [], selectors: [".a"], body: `${containerDeclaration(c, "df")};` }]) });
  }
  for (const s of context.vocabulary.states) {
    const pointer = s.name === "hover" || s.name === "active";
    out.push(same(b, `state("${b.core.kebab(s.name)}")`, { state: { all: [s.name], ...(pointer && { not: ["disabled"] }) } }, pointer ? {} : { negatesDisabled: true }));
  }
  for (const [mode, info] of Object.entries(context.modes) as [string, R][]) {
    if (info.generated === true) continue;
    for (const value of info.kind === "values" ? info.values : [false, true]) {
      const rule = { owner: { kind: "utility", path: "utilities.x", selector: ".x" }, condition: { mode: { [mode]: value } }, declarations: [], source: "scss" };
      const printed = printUtilityRule(rule as never, { ...b.model, rules: b.model.rules }, "df");
      // every selector a carrier of the utility: the mode's attribute, the parts that set the value
      const carriers = [...printed[0]!.selector.matchAll(/\[data-df-[a-z-]+(?:="[^"]*")?\]|\.df-[a-z-]+/g)].map((m) => plain(m[0])).filter((c) => c !== ".x");
      const bound = printed.flatMap((p) => p.wrappers).map(plain);
      const key = typeof value === "string" ? b.core.kebab(value) : String(value);
      out.push({
        body: `.a { @include df.mode("${mode}", "${key}") { k: v; } }`,
        check: (got) => {
          const text = got.flatMap((g) => g.selectors).join(", ");
          for (const c of carriers) expect(text, `${mode} ${key}`).toContain(c);
          const at = got.flatMap((g) => g.at);
          for (const q of bound) expect(at).toContain(q);
          for (const g of got) for (const s of g.selectors) expect(specificityOf(s), s).toEqual([0, 1, 0]);
        },
      });
      out.push({
        body: `@include df.mode("${mode}", "${key}") { k: v; }`,
        check: (got) => {
          for (const g of got) for (const s of g.selectors) expect(specificityOf(s), s).toEqual([0, 1, 0]);
          for (const g of got) for (const s of g.selectors) expect(s.startsWith(":where")).toBe(false);
          const at = got.flatMap((g) => g.at);
          for (const q of bound) expect(at).toContain(q);
          expect(got[0]!.at).toEqual([]);
        },
      });
    }
  }
  return out;
}

const BUILT: Built[] = [];
const WANTS: Want[][] = [];
const GOT: Result[][][] = [];
beforeAll(async () => {
  for (const [, theme, themes] of THEMES) {
    const b = await built(theme, themes as never);
    BUILT.push(b);
    WANTS.push(wants(b));
  }
  const flat = await Promise.all(VERSIONS.map((v) => compileAll(WANTS.flatMap((w, i) => w.map(({ body }) => ({ files: BUILT[i]!.files, body }))), v)));
  let from = 0;
  for (const w of WANTS) {
    GOT.push(flat.map((results) => results.slice(from, from + w.length)));
    from += w.length;
  }
}, 60_000);

/** What `mode()` prints on `.a`, spelled out per kind of mode: the query of each block and its selectors. */
const [T, D, L] = ["[data-df-theme]", "[data-df-theme=dark]", "[data-df-theme=light]"];
const [S, MD, LG] = ["", "[data-df-size=md]", "[data-df-size=lg]"];
const nearest = (v: string, o: string): string[] => [`.a:where(${v}, ${v} *):not(:where(${v} ${o}, ${v} ${o} *))`, `.a:where(${v} ${o} ${v}, ${v} ${o} ${v} *)`];
const unlessOther = (v: string, o: string): string[] => [`.a:not(:where(${o}, ${o} *):not(:where(${o} ${v}, ${o} ${v} *))):not(:where(${o} ${v} ${o}, ${o} ${v} ${o} *))`];
const SPELLED: [include: string, blocks: [at: string, selectors: string[]][]][] = [
  ["mode(theme, dark)", [[S, nearest(D, L)], ["@media (prefers-color-scheme: dark)", [`.a:not(:where(${T}, ${T} *))`]]]],
  ["mode(theme, light)", [[S, nearest(L, D)], ["@media not all and (prefers-color-scheme: dark)", [`.a:not(:where(${T}, ${T} *))`]]]],
  ["mode(size, lg)", [[S, nearest(LG, MD)]]],
  ["mode(size, md)", [[S, unlessOther(MD, LG)]]],
];
it("prints a mode's nearest value, and where nothing sets it", async () => {
  const [results] = await Promise.all([compileAll(SPELLED.map(([include]) => ({ files: BUILT[0]!.files, body: `.a { @include df.${include} { k: v; } }` })), "2.x")]);
  SPELLED.forEach(([include, want], i) => expect(rules(results[i]!).map((r) => [r.at.join(" "), r.selectors]), include).toEqual(want));
});
it("lists the parts that fix a mode wherever it asks whether something sets it", async () => {
  const [r] = await compileAll([{ files: BUILT[0]!.files, body: ".a { @include df.mode(tone, red) { k: v; } }" }], "2.x");
  const unset = rules(r!).at(-1)!;
  expect(unset.at).toEqual(["@media (prefers-contrast: more)"]);
  for (const c of ["[data-df-tone]", ".df-menu", ".df-box", "[data-df-box-kind=soft]"]) expect(unset.selectors[0]).toContain(c);
});

describe.each(THEMES.map(([name], i) => [name, i] as const))("%s", (_, i) => {
  it("prints each condition as the CSS output does, the same on every Sass", () => {
    WANTS[i]!.forEach((w, j) => {
      w.check(rules(GOT[i]![0]![j]!));
      expect(GOT[i]![1]![j], w.body).toEqual(GOT[i]![0]![j]);
      expect(GOT[i]![2]![j], w.body).toEqual(GOT[i]![0]![j]);
    });
  });
});

const NESTED = [
  `.a { @include df.media-up(md) { @include df.state(hover) { @include df.mode(theme, dark) { k: v; } } } }`,
  `.a { @include df.mode(theme, light) { @include df.state(busy) { @include df.media-down(md) { k: v; } } } }`,
  `.a { @include df.mode(theme, light) { @include df.mode(tone, red) { k: v; } } }`,
  `.a, .b:focus { @include df.mode(size, lg) { k: v; } }`,
  `.a { @include df.mode(theme, dark) { &::before { k: v; } } }`,
  `@include df.media-up(md) { @include df.mode(theme, dark) { k: v; } }`,
  `@include df.media-up(md) { .a { @include df.media-only(lg) { k: v; } } }`,
  `@media screen { .a { @include df.mode(tone, neutral) { @include df.mode(theme, light) { k: v; } } } }`,
];

const ERRORS: [string, string][] = [
  [`.a { @include df.media-up(xl) { k: v; } }`, `media-up(): unknown breakpoint "xl": this theme has "xs", "sm", "md", "lg", "2xl".`],
  [`.a { @include df.media-down(xl) { k: v; } }`, `media-down(): unknown breakpoint "xl": this theme has "xs", "sm", "md", "lg", "2xl".`],
  [`.a { @include df.media-only(xl) { k: v; } }`, `media-only(): unknown breakpoint "xl": this theme has "xs", "sm", "md", "lg", "2xl".`],
  [`.a { @include df.media-between(sm, xl) { k: v; } }`, `media-between(): unknown breakpoint "xl": this theme has "xs", "sm", "md", "lg", "2xl".`],
  [`.a { @include df.media-between(lg, md) { k: v; } }`, `media-between(): "lg" (1024px) is not below "md" (768px); write the lower breakpoint first.`],
  [`.a { @include df.media-between(md, md) { k: v; } }`, `media-between(): "md" (768px) is not below "md" (768px); write the lower breakpoint first.`],
  [`.a { @include df.establish(panel); }`, `establish(): unknown container "panel": this theme has "card".`],
  [`.a { @include df.container-up(panel, sm) { k: v; } }`, `container-up(): unknown container "panel": this theme has "card".`],
  [`.a { @include df.container-down(card, xl) { k: v; } }`, `container-down(): unknown size "xl": "card" has "none", "sm", "md".`],
  [`.a { @include df.mode(brand, x) { k: v; } }`, `mode(): unknown mode "brand": this theme has "theme", "dense", "tone", "size".`],
  [`.a { @include df.mode(theme, dim) { k: v; } }`, `mode(): unknown value "dim": "theme" has "light", "dark".`],
  [`.a { @include df.state(open-ish) { k: v; } }`, `state(): unknown state "open-ish": this theme has `],
  [`@include df.state(hover) { .a { k: v; } }`, `state(): there is no element to be in a state at the top level; include it inside a rule: .a { @include df.state(hover) { … } }`],
  [`.a::before { @include df.state(hover) { k: v; } }`, `state(): ".a::before" ends in a pseudo-element, and no condition can follow one. Include state() on the element and write the pseudo-element inside it: &::before { … }`],
  [`.a, .b:after { @include df.mode(theme, dark) { k: v; } }`, `mode(): ".a, .b:after" ends in a pseudo-element, and no condition can follow one. Include mode() on the element and write the pseudo-element inside it: &:after { … }`],
];

describe("nesting, selector lists and errors", () => {
  let nested: Result[][];
  let errors: Result[][];
  beforeAll(async () => {
    const files = BUILT[0]!.files;
    const cases = [...NESTED, ...ERRORS.map(([body]) => body)].map((body) => ({ files, body }));
    const all = await Promise.all(VERSIONS.map((v) => compileAll(cases, v)));
    nested = all.map((r) => r.slice(0, NESTED.length));
    errors = all.map((r) => r.slice(NESTED.length));
  });

  it("nests every way, keeps (0,1,0) and drops nothing", () => {
    for (const results of nested) {
      const got = results.map(rules);
      expect(got).toEqual(nested[0]!.map(rules));
      for (const g of got) {
        expect(g.length).toBeGreaterThan(0);
        for (const r of g) for (const s of r.selectors) expect(specificityOf(s.replace(/::before$/, "")).slice(0, 2)).toEqual([0, s.startsWith(".b") ? 2 : 1]);
      }
      // media, state and mode together: the hover media, the width and the bound query of the mode
      // Sass merges queries it can, and keeps `not all and (…)` nested
      expect(got[0]!.map((r) => r.at)).toContainEqual(["@media (width >= 768px) and (hover: hover) and (prefers-color-scheme: dark)"]);
      expect(got[1]!.map((r) => r.at.join(" ")).filter((a) => a.includes("not all and (prefers-color-scheme: dark)") && a.includes("(width < 768px)"))).not.toEqual([]);
      expect(got[3]![0]!.selectors.filter((s) => s.startsWith(".a"))).toHaveLength(got[3]![0]!.selectors.filter((s) => s.startsWith(".b")).length);
      expect(got[4]!.flatMap((r) => r.selectors).every((s) => s.endsWith("::before"))).toBe(true);
      // at the top level inside a query: the same blocks, inside it
      expect(got[5]!.every((r) => r.at[0]!.startsWith("@media (width >= 768px)"))).toBe(true);
    }
  });

  it.each(ERRORS.map(([body, text], i) => [body, text, i] as const))("%s", (_, text, i) => {
    for (const results of errors) expect(message(results[i]!)).toContain(text);
  });
});

describe("the files", () => {
  it("are the golden files for the worked example", async () => {
    const b = BUILT[1]!;
    await expect(b.files["scss/_media.scss"]).toMatchFileSnapshot("golden/worked-example/_media.scss");
    await expect(b.files["scss/_conditions.scss"]).toMatchFileSnapshot("golden/worked-example/_conditions.scss");
  });
});
