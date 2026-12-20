// Step 178 (M1.T6.S18): the construct cutter and the cut goldens. A construct is exact text; one character of drift in any of them is a difference.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONSTRUCT_KINDS, CONSTRUCT_SOURCES, compareConstructs, cutConstructs, describeDiffs, firstDifferingLine, golden, partLayersUnordered, switchNames } from "../src/index.ts";
import { compareOptionsOf, cutFiles, cutFolder, cutSource, readCutGolden, switchesOf } from "../src/constructs-files.ts";

type Source = (typeof CONSTRUCT_SOURCES)[number];
const text = (s: Source): string => readFileSync(golden(...s.from), "utf8");
const cut = (s: Source, css: string) => cutConstructs(css, { switches: switchesOf(s) });
const byId = (id: string): Source => CONSTRUCT_SOURCES.find((s) => s.id === id)!;
const own = { switches: "own" } as const;

describe("the cut goldens under golden/constructs/", () => {
  for (const s of CONSTRUCT_SOURCES) {
    it(`${s.id}: stored files equal a fresh cut of the hand-traced file (run \`pnpm --filter @theme-registry/theme-fixtures constructs\` after a golden change)`, () => {
      const dir = golden("constructs", cutFolder(s));
      expect(existsSync(dir)).toBe(true);
      const want = cutFiles(cutSource(s));
      expect(readdirSync(dir).sort()).toEqual(want.map(([f]) => f).sort());
      for (const [file, contents] of want) expect(readFileSync(`${dir}/${file}`, "utf8"), file).toBe(contents);
      expect(compareConstructs(readCutGolden(s), cutSource(s))).toEqual([]);
    });
  }
  it("every construct kind is cut from some golden", () => {
    const kinds = new Set(CONSTRUCT_SOURCES.flatMap((s) => cutSource(s).map((c) => c.kind)));
    expect([...CONSTRUCT_KINDS].filter((k) => !kinds.has(k))).toEqual([]);
  });
  it("names are `<key> #<occurrence>`, unique, and every block's text is in the hand-traced file", () => {
    for (const s of CONSTRUCT_SOURCES) {
      const cs = cutSource(s);
      expect(new Set(cs.map((c) => c.name)).size).toBe(cs.length);
      for (const c of cs.filter((x) => !x.key.includes(" :: "))) {
        expect(c.name).toBe(`${c.key} #${c.occurrence}`);
        expect(text(s).includes(c.text), c.name).toBe(true);
      }
    }
  });
  it("the island file's mode blocks, the theme file's pad variables and switches, the extras' nests chain and generated variables are cut", () => {
    const kinds = (id: string) => cutSource(byId(id)).map((c) => c.kind);
    expect(kinds("css-only/scopes/blue.css").filter((k) => k === "scope-mode-block").length).toBe(2);
    expect(kinds("css-only/theme.css").filter((k) => k === "pad-variable").length).toBe(2);
    expect(kinds("css-only/theme.css").filter((k) => k === "toggle-switch").length).toBeGreaterThan(5);
    expect(kinds("extras/theme.css").filter((k) => k === "nests-chain").length).toBeGreaterThan(0);
    expect(cutSource(byId("extras/theme.css")).filter((c) => c.kind === "generated-variable").map((c) => c.text).join("\n")).toContain("--_ex-card-header-padding-block");
    expect(kinds("extras/fonts.css").filter((k) => k === "font-face").length).toBe(2);
    expect(switchNames(text(byId("css-only/theme.css")))).toContain("--df-theme-dark");
  });
  it("full/ prints the same CSS as css-only/ (byte for byte), so one cut serves both", () => {
    for (const f of [["theme.css"], ["scopes", "blue.css"]]) expect(firstDifferingLine(readFileSync(golden("expected", "full", ...f), "utf8"), readFileSync(golden("expected", "css-only", ...f), "utf8"))).toBe("");
  });
});

describe("a one-character drift in any construct is a difference", () => {
  for (const s of CONSTRUCT_SOURCES) {
    it(`${s.id}: for every block, a space after the first ':' or ',' below its first line changes it`, () => {
      const css = text(s);
      const blocks = cutSource(s).filter((c) => !c.key.includes(" :: "));
      let tested = 0;
      for (const c of blocks) {
        const body = c.text.indexOf("\n");
        const at = body < 0 ? -1 : c.text.slice(body).search(/[:,]/) + body;
        if (body < 0 || at < body) continue;
        const drift = `${c.text.slice(0, at + 1)} ${c.text.slice(at + 1)}`;
        const where = css.indexOf(c.text);
        // the occurrence-th place the text stands at (equal blocks stand more than once)
        const i = [...css.matchAll(new RegExp(c.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"))][c.occurrence - 1]?.index ?? where;
        const diffs = compareConstructs(cut(s, css.slice(0, i) + drift + css.slice(i + c.text.length)), readCutGolden(s), compareOptionsOf(s));
        expect(diffs.length, c.name).toBeGreaterThan(0);
        expect(describeDiffs(diffs)).toContain(c.key);
        tested++;
      }
      expect(tested).toBeGreaterThan(blocks.length - 6);
    });
  }
  it("a formatting-only change fails: the reset selector list wrapped, the reduced-motion blocks split", () => {
    const s = CONSTRUCT_SOURCES[0]!;
    const css = text(s);
    const want = readCutGolden(s);
    const wrapped = css.replace("  *, ::before, ::after {", "  *,\n  ::before,\n  ::after {");
    expect(wrapped).not.toBe(css);
    expect(compareConstructs(cut(s, wrapped), want).length).toBeGreaterThan(0);
    const split = css.replace("    }\n\n    .df-button-icon {\n      transition-duration: 0ms;", "    }\n  }\n\n  @media (prefers-reduced-motion: reduce) {\n    .df-button-icon {\n      transition-duration: 0ms;");
    expect(split).not.toBe(css);
    expect(compareConstructs(cut(s, split), want).length).toBeGreaterThan(0);
  });
  it("a dropped, an added and a reordered construct are told apart; a blank line is the file's, caught by the whole-file line report", () => {
    const s = CONSTRUCT_SOURCES[0]!;
    const want = readCutGolden(s);
    expect(compareConstructs(want.slice(1), want).map((d) => d.how)).toEqual(["missing"]);
    expect(compareConstructs([...want, { ...want[1]!, name: "x #1", key: "x" }], want).map((d) => d.how)).toEqual(["extra"]);
    expect(compareConstructs([want[1]!, want[0]!, ...want.slice(2)], want).map((d) => d.how)).toEqual(["order"]);
    const css = text(s);
    const dry = css.replace("  }\n\n  :where(*)", "  }\n  :where(*)");
    expect(dry).not.toBe(css);
    expect(compareConstructs(cut(s, dry), want)).toEqual([]);
    expect(firstDifferingLine(dry, css)).toMatch(/^line \d+: expected "", actual " {2}:where\(\*\) \{"$/);
  });
  it("the part layers compare as a set per key, everything else in order (Q940)", () => {
    const s = byId("extras/theme.css");
    const want = readCutGolden(s);
    const parts = want.filter(partLayersUnordered);
    expect(parts.length).toBeGreaterThan(20);
    const shuffled = [...want.filter((c) => !partLayersUnordered(c)), ...[...parts].reverse()];
    // the unordered layers' blocks may move; the ordered ones keep their order
    expect(compareConstructs(shuffled, want, { unordered: partLayersUnordered })).toEqual([]);
    const tokens = want.filter((c) => c.layer === "refract.tokens");
    const swapped = want.map((c) => (c === tokens[0] ? tokens[1]! : c === tokens[1] ? tokens[0]! : c));
    expect(compareConstructs(swapped, want, { unordered: partLayersUnordered }).length).toBeGreaterThan(0);
  });
});

describe("the cutter refuses what it cannot cut", () => {
  it("minified input, a block that does not start on its own line, unbalanced braces and an unknown top-level rule throw", () => {
    expect(() => cutConstructs("@layer a{.x{color:red}}", own)).toThrow(/own line/);
    expect(() => cutConstructs(".x{color:red}\n.y{color:blue}", own)).toThrow(/unknown top-level|own line/);
    expect(() => cutConstructs("@layer a {\n  .x {\n    color: red;\n  }\n", own)).toThrow(/unbalanced/);
    expect(() => cutConstructs("@layer a {\n  .x {\n    color: red;\n  }\n}\n}\n", own)).toThrow(/unbalanced/);
    expect(() => cutConstructs("@media print {\n  .x {\n    color: red;\n  }\n}\n", own)).toThrow(/unknown top-level/);
    expect(() => cutConstructs(text(CONSTRUCT_SOURCES[0]!).replace(/\n\s*/g, ""), own)).toThrow();
  });
  it("a string or a comment holding a brace or a semicolon does not end a block; @font-face is a construct", () => {
    const css = '@layer a;\n\n@layer a {\n  .x::after {\n    content: "}";\n    /* } ; { */\n    color: red;\n  }\n\n  .y {\n    content: \'{\';\n  }\n}\n\n@font-face {\n  font-family: "A;B";\n  src: url("a.woff2");\n}\n';
    const cs = cutConstructs(css, own);
    expect(cs.map((c) => `${c.kind} ${c.key}`)).toEqual(["layer-statement layer statement", "composed-part-rule a .x::after", "composed-part-rule a .y", "font-face @font-face"]);
    expect(cs[1]!.text).toContain('content: "}";');
    expect(() => cutConstructs('@layer a {\n  .x {\n    content: "}\n  }\n}\n', own)).toThrow(/unterminated string/);
  });
  it("`switches` is required: an island file reads switches its own text does not define", () => {
    expect(() => cutConstructs("@layer a;\n", {} as never)).toThrow(/switches/);
    const island = cutSource(byId("css-only/scopes/blue.css"));
    expect(island.some((c) => c.kind === "toggle-read")).toBe(true);
    expect(cutConstructs(text(byId("css-only/scopes/blue.css")), own).some((c) => c.kind === "toggle-read")).toBe(false);
  });
  it("equal headers get an occurrence number; no two names are equal", () => {
    const css = "@layer a {\n  @media (hover: hover) {\n    .x {\n      color: red;\n    }\n  }\n\n  @media (hover: hover) {\n    .y {\n      color: red;\n    }\n  }\n}\n";
    expect(cutConstructs(css, own).map((c) => c.name)).toEqual(["a @media (hover: hover) #1", "a @media (hover: hover) #2"]);
  });
});
