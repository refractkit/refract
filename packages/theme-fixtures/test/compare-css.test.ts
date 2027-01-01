import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonCss, expectCssEqual, golden } from "../src/index.ts";

const read = (...p: string[]) => readFileSync(golden(...p), "utf8");
const full = read("expected", "full", "theme.css");
const canonFull = canonCss(full);

/** Replaces `from` (which must occur exactly once) with `to`. */
function mutate(css: string, from: string, to: string): string {
  expect(css.split(from).length - 1, `anchor occurs once: ${from}`).toBe(1);
  return css.replace(from, to);
}
/** Lines only in `a` and lines only in `b` (as sets). */
function delta(a: string[], b: string[]) {
  return { only: a.filter((l) => !b.includes(l)), added: b.filter((l) => !a.includes(l)) };
}

const BOX = "*, ::before, ::after {\n    box-sizing: border-box;";

describe("canonCss on the goldens", () => {
  it("full/theme.css and scopes/blue.css equal themselves", () => {
    expectCssEqual(full, full);
    const blue = read("expected", "full", "scopes", "blue.css");
    expectCssEqual(blue, blue);
  });
  it("full/theme.css equals css-only/theme.css", () => {
    expectCssEqual(full, read("expected", "css-only", "theme.css"));
  });
  it("the first line is the layer statement", () => {
    expect(canonFull[0]).toMatch(/^@layer! refract\.tokens, refract\.reset, .*refract\.scopes\.d1, refract\.env\.floor, refract\.env\.globals, refract\.env\.parts, refract\.env\.instances, refract\.env\.utilities$/);
  });
});

describe("canonCss mutations of full/theme.css", () => {
  it("(a) a value changed shows as one line replaced", () => {
    const bad = canonCss(mutate(full, BOX, BOX.replace("border-box", "content-box")));
    expect(delta(canonFull, bad)).toEqual({
      only: ["@layer refract.reset | *, ::before, ::after | box-sizing: border-box"],
      added: ["@layer refract.reset | *, ::before, ::after | box-sizing: content-box"],
    });
  });

  it("(b) a declaration removed shows as one line gone", () => {
    const bad = canonCss(mutate(full, "    padding: 0;\n    border: 0;\n", "    padding: 0;\n"));
    expect(delta(canonFull, bad)).toEqual({ only: ["@layer refract.reset | :where(*) | border: 0"], added: [] });
    expect(bad).toHaveLength(canonFull.length - 1);
  });

  it("(c) two rules swapped inside one layer: same lines, different order", () => {
    const ruleA = ":where(*) {\n    margin: 0;\n    padding: 0;\n    border: 0;\n    font: inherit;\n    vertical-align: baseline;\n  }";
    const ruleB = ":where(h1, h2, h3, h4, h5, h6) {\n    font-size: inherit;\n    font-weight: 700;\n  }";
    const bad = canonCss(mutate(mutate(full, ruleA, "@@A@@"), ruleB, ruleA).replace("@@A@@", ruleB));
    expect(delta(canonFull, bad)).toEqual({ only: [], added: [] });
    expect([...bad].sort()).toEqual([...canonFull].sort());
    expect(bad).not.toEqual(canonFull);
    const i = canonFull.indexOf("@layer refract.reset | :where(*) | margin: 0");
    expect(bad.indexOf("@layer refract.reset | :where(*) | margin: 0")).toBeGreaterThan(i);
  });

  it("(d) the statement's last two names swapped changes only the statement line", () => {
    const bad = canonCss(mutate(full, "refract.env.instances,\n       refract.env.utilities;", "refract.env.utilities,\n       refract.env.instances;"));
    const d = delta(canonFull, bad);
    expect(d.only).toHaveLength(1);
    expect(d.only[0]).toMatch(/^@layer! .*refract\.scopes\.d1, refract\.env\.floor, refract\.env\.globals, refract\.env\.parts, refract\.env\.instances, refract\.env\.utilities$/);
    expect(d.added).toHaveLength(1);
    expect(d.added[0]).toMatch(/^@layer! .*refract\.env\.utilities, refract\.env\.instances$/);
  });

  it("(e) !important added shows (F1)", () => {
    const bad = canonCss(mutate(full, BOX, BOX.replace("border-box;", "border-box !important;")));
    expect(delta(canonFull, bad)).toEqual({
      only: ["@layer refract.reset | *, ::before, ::after | box-sizing: border-box"],
      added: ["@layer refract.reset | *, ::before, ::after | box-sizing: border-box !important"],
    });
  });

  it("(f) the statement moved after the first rule is MISPLACED; an added @import shows (F3)", () => {
    const end = full.indexOf(";") + 1;
    const statement = full.slice(0, end);
    const rest = full.slice(end);
    const moved = canonCss(rest + "\n" + statement);
    expect(moved.filter((l) => l.startsWith("@layer!"))).toEqual([
      expect.stringMatching(/^@layer! MISPLACED refract\.tokens, /),
    ]);
    const nested = canonCss(mutate(full, "@layer refract.globals.rules {\n", "@layer refract.globals.rules {\n  @layer x, y;\n"));
    expect(nested.filter((l) => l.startsWith("@layer!"))).toEqual([
      canonFull[0],
      "@layer! MISPLACED x, y",
    ]);
    const imp = canonCss(`@import url(x.css);\n${full}`);
    expect(imp.filter((l) => l.startsWith("@import"))).toEqual(["@import url(x.css)"]);
    expect(imp[0]).toBe("@import url(x.css)");
    expect(imp).not.toEqual(canonFull);
    // two statements: a diff line, no throw
    expect(canonCss(full + "\n@layer a, b;").at(-1)).toBe("@layer! MISPLACED a, b");
  });

  it("(g) nested rules keep every ancestor selector (F2)", () => {
    expect(canonCss(".a{.b{color:red}}")).toEqual([" | .a >> .b | color: red"]);
    expect(canonCss(".a{.b{color:red}}")).not.toEqual(canonCss(".c{.b{color:red}}"));
  });

  it("an emptied block shows as {}", () => {
    expect(canonCss("@layer x { .a { } }")).toEqual(["@layer x | .a | {}"]);
    expect(canonCss("@layer x { }")).toEqual(["@layer x |  | {}"]);
  });

  it("equal after whitespace reflow, a comment, and attribute quotes changed", () => {
    let alt = mutate(full, '[data-df-tone="neutral"]', "[data-df-tone='neutral']");
    alt = alt.replace('[data-df-tone="accent"]', "[data-df-tone=accent]");
    alt = "/* a comment */\n" + alt.replace(/\s+/g, " ").replace(/\{/g, "{\n/* c */");
    expect(canonCss(alt)).toEqual(canonFull);
    expect(canonCss('[x=""]{a:b}')).not.toEqual(canonCss("[x=]{a:b}"));
  });

  it("values and at-rule params compare as strings", () => {
    expect(canonCss("a{color:#FFF}")).not.toEqual(canonCss("a{color:#fff}"));
    expect(canonCss("@media (min-width:600px){a{color:red}}")).not.toEqual(canonCss("@media (min-width: 600px){a{color:red}}"));
  });

  it("stylis: true folds combinators, commas and chained :not()", () => {
    const s = { stylis: true };
    expect(canonCss("a > b{color:red}")).not.toEqual(canonCss("a>b{color:red}"));
    expect(canonCss("a > b{color:red}", s)).toEqual(canonCss("a>b{color:red}", s));
    expect(canonCss("a, b{color:red}", s)).toEqual(canonCss("a,b{color:red}", s));
    expect(canonCss(":where(:not(A)):where(:not(B)){color:red}", s)).toEqual(canonCss(":where(:not(A, B)){color:red}", s));
  });
});

describe("canonCss layer option", () => {
  it("keeps the statement plus only lines inside @layer refract.tokens", () => {
    const lines = canonCss(full, { layer: "refract.tokens" });
    expect(lines[0]).toBe(canonFull[0]);
    expect(lines.length).toBeGreaterThan(50);
    for (const l of lines.slice(1)) expect(l.startsWith("@layer refract.tokens")).toBe(true);
    expect(lines.length).toBeLessThan(canonFull.length);
  });
  it("a sheet holding only that layer's block equals it (statement: false)", () => {
    const start = full.indexOf("@layer refract.tokens {");
    const end = full.indexOf("@layer refract.reset {");
    const only = full.slice(start, end);
    expectCssEqual(only, full, { layer: "refract.tokens", statement: false });
    expect(canonCss(only, { layer: "refract.tokens" })).toEqual(canonCss(full, { layer: "refract.tokens", statement: false }));
  });
  it("a layer name matches its sub-layers with a dot, not a prefix of a word", () => {
    const css = "@layer a.b{x{c:d}} @layer ab{y{c:d}} @layer a{z{c:d}}";
    expect(canonCss(css, { layer: "a", statement: false })).toEqual(["@layer a.b |  x | c: d".replace("|  x", "| x"), "@layer a | z | c: d"]);
  });
});

describe("expectCssEqual", () => {
  it("throws an assertion error whose message contains the changed line", () => {
    const bad = mutate(full, BOX, BOX.replace("border-box", "content-box"));
    expect(() => expectCssEqual(bad, full)).toThrow(/box-sizing: content-box/);
    expect(() => expectCssEqual(bad, full)).toThrow(/box-sizing: border-box/);
  });
});
