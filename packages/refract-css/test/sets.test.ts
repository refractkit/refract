// Step 147 (M1.T5.S7): `sets` on parts: one rule per mode value on the selector list of every part that sets it, in the tokens layer (ADR 0003 decisions 4 and 6).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { selectorItems, specificityOf } from "../src/specificity.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => {
  const r = await build(theme, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } });
  return { r, file: (r.outputs["css"]?.["theme.css"] ?? "") as string, errors: r.messages.filter((m) => m.level === "error") };
};
/** The tokens layer's rules as `selector{decls}`, the selector text as printed. */
const tokensRules = (file: string): { selector: string; body: string }[] => {
  const layer = file.slice(file.indexOf("@layer refract.tokens {"));
  return [...layer.matchAll(/\n {2}([^\n{@/][^{]*?) \{\n([\s\S]*?)\n {2}\}/g)].map((m) => ({ selector: m[1]!.replace(/,\n\s+/g, ", "), body: m[2]! }));
};
const base = (extra: R, components: R): R => ({
  format: 2,
  modes: { theme: { values: ["light", "dark"], scheme: { light: "light", dark: "dark" } }, tone: { values: ["plain", "loud"] } },
  colors: { ink: { base: "#111111", modes: { tone: { loud: "#ff0000" } } }, page: { base: "#ffffff", modes: { theme: { dark: "#000000" } } } },
  components,
  ...extra,
});

describe("the extras golden (acceptance 1)", () => {
  it("its tokens layer, the .ex-toolbar rule included, equals expected/theme.css's", async () => {
    const theme = (await import(pathToFileURL(golden("extras", "theme", "extras.ts")).href)).default as R;
    const r = await build(theme, { prefix: "ex", adapters: [{ use: "css", skip: ["keyframes", "animation", "transition"] }] } as never, { adapters: { css } });
    // the css adapter does not print animation tokens yet (keyframes, animations, transitions: `adapter.capability`), so the golden's layer is compared without the lines of those tokens
    expect(r.messages.filter((m) => m.level === "error" && m.code !== "adapter.capability")).toEqual([]);
    const file = r.outputs["css"]!["theme.css"] as string;
    const unprinted = (l: string): boolean => /animation-(animations|transitions|keyframes)|@keyframes/.test(l);
    const want = canonCss(readFileSync(golden("extras", "expected", "theme.css"), "utf8"), { layer: "refract.tokens", statement: false }).filter((l) => !unprinted(l));
    const got = canonCss(file, { layer: "refract.tokens", statement: false }).filter((l) => !unprinted(l));
    expect(want.some((l) => l.includes(".ex-toolbar") && l.includes("--ex-_pad-density-1"))).toBe(true);
    expect(got).toEqual(want);
    const rules = tokensRules(file).map((x) => x.selector);
    expect(rules.indexOf(".ex-toolbar")).toBe(1);
    expect(rules.indexOf(".ex-toolbar")).toBeLessThan(rules.indexOf('[data-ex-density="comfortable"]'));
  });
});

describe("sets rules (acceptance 2)", () => {
  const two = base({}, {
    a: { parts: { root: { sets: { tone: "loud" } }, body: { sets: { tone: "loud" } } } },
    b: { parts: { root: { sets: { tone: "plain", theme: "dark" } } } },
  });
  it("two parts that set one value share one rule (a selector list); two values are two rules; the rule holds the block's declarations", async () => {
    const { file, errors } = await run(two);
    expect(errors).toEqual([]);
    const rules = tokensRules(file);
    const loud = rules.filter((x) => x.selector === ".df-a, .df-a-body");
    expect(loud).toHaveLength(1);
    expect(loud[0]!.body).toContain("--df-colors-ink: ");
    expect(loud[0]!.body).toContain("--df-tone-loud: initial;");
    expect(rules.filter((x) => x.selector.includes(".df-a"))).toHaveLength(1);
    const plain = rules.find((x) => x.selector === ".df-b" && x.body.includes("--df-tone-plain: initial;"));
    expect(plain).toBeDefined();
    expect(rules.filter((x) => x.selector === ".df-b")).toHaveLength(2);
  });
  it("a theme-mode sets carries color-scheme, and sits before its mode's blocks", async () => {
    const { file } = await run(two);
    const rules = tokensRules(file);
    const dark = rules.find((x) => x.selector === ".df-b" && x.body.includes("color-scheme: dark;"));
    expect(dark).toBeDefined();
    expect(dark!.body).toContain("--df-theme-dark: initial;");
    const at = (s: string, i = 0) => rules.map((x) => x.selector).indexOf(s, i);
    expect(rules.indexOf(dark!)).toBeLessThan(at('[data-df-theme="light"]'));
    for (const x of rules.filter((y) => y.selector === ".df-a, .df-a-body" || y.selector === ".df-b")) expect(rules.indexOf(x)).toBeLessThan(at('[data-df-tone="plain"]'));
  });
  it("a conditioned sets (axis value, within) prints .part:where(...) at (0,1,0) per item", async () => {
    const theme = base({}, {
      c: {
        axes: { kind: ["solid", "soft"] },
        parts: { root: { when: [{ if: { axis: { kind: "soft" } }, sets: { tone: "loud" } }] }, icon: { when: [{ if: { within: { part: "root", axis: { kind: "soft" } } }, sets: { tone: "loud" } }] } },
      },
    });
    const { file, errors } = await run(theme);
    expect(errors).toEqual([]);
    const rule = tokensRules(file).find((x) => x.body.includes("--df-tone-loud: initial;") && x.selector.includes("kind"));
    expect(rule).toBeDefined();
    const items = selectorItems(rule!.selector);
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items[0]).toMatch(/^\.df-c:where\(\[data-df-c-kind="soft"\]\)$/);
    for (const i of items) expect(specificityOf(i)).toEqual([0, 1, 0]);
  });
});

describe("a state on a sets is an error (acceptance 3)", () => {
  const state = (sets: R): R => base({}, { d: { parts: { root: { when: [sets] } } } });
  it("direct", async () => {
    const { errors } = await run(state({ if: { state: "hover" }, sets: { tone: "loud" } }));
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.map((e) => e.problem).join(" ")).toMatch(/sets/);
  });
  it("through within", async () => {
    const { errors } = await run(state({ if: { within: { part: "root", state: "hover" } }, sets: { tone: "loud" } }));
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.map((e) => e.problem).join(" ")).toMatch(/sets/);
  });
});

describe("the derivations data lists the sets selectors (acceptance 4)", () => {
  it("modes.<mode>.sets holds [value, selectors]", async () => {
    const theme = base({ colors: { neutral: { ladder: "#64748b" }, ink: { base: "#111111", modes: { tone: { loud: "#ff0000" } } }, page: { base: "#ffffff", modes: { theme: { dark: "#000000" } } } } }, {
      a: { parts: { root: { sets: { tone: "loud" } }, body: { sets: { tone: "loud" } } } },
    });
    const { r } = await run(theme);
    const js = r.outputs["css"]?.["derivations.js"] as string | undefined;
    expect(js).toBeDefined();
    expect(js).toContain('"sets":[["loud",[".df-a",".df-a-body"]]]');
  });
});

describe("the review's cases (step 147 fix round)", () => {
  it("a sets in an axis's default value, a within read of it and a nests chain print (a comma inside :where() is one item)", async () => {
    const a = await run(base({}, { c: { axes: { kind: { solid: { sets: { tone: "loud" } }, soft: {} } }, parts: { root: {} } } }));
    expect(a.errors).toEqual([]);
    expect(tokensRules(a.file).map((x) => x.selector)).toContain('.df-c:where(:not([data-df-c-kind]), [data-df-c-kind="solid"])');
    const b = await run(base({}, { c: { axes: { kind: ["solid", "soft"] }, parts: { root: {}, icon: { when: [{ if: { within: { part: "root", axis: { kind: "solid" } } }, sets: { tone: "loud" } }] } } } }));
    expect(b.errors).toEqual([]);
    expect(b.file).toContain(':where(.df-c:is(:not([data-df-c-kind]), [data-df-c-kind="solid"])) .df-c-icon');
    const c = await run(base({}, { c: { nests: true, axes: { kind: ["solid", "soft"] }, parts: { root: {}, icon: { when: [{ if: { within: { part: "root", axis: { kind: "soft" } } }, sets: { tone: "loud" } }] } } } }));
    expect(c.errors).toEqual([]);
    expect(c.file).toContain('.df-c-icon:where(:not(.df-c > .df-c-icon, .df-c > :where(:not(.df-c)) > .df-c-icon))');
  });
  it("Q889: a conditioned sets prints after the base sets of the same mode, whatever the value order", async () => {
    const r = await run(base({}, { c: { axes: { kind: { solid: {}, soft: { sets: { tone: "plain" } } } }, parts: { root: { sets: { tone: "loud" } } } } }));
    expect(r.errors).toEqual([]);
    const sel = tokensRules(r.file).map((x) => x.selector);
    expect(sel.indexOf('.df-c:where([data-df-c-kind="soft"])')).toBeGreaterThan(sel.indexOf(".df-c"));
    expect(sel.indexOf('[data-df-tone="plain"]')).toBeGreaterThan(sel.indexOf('.df-c:where([data-df-c-kind="soft"])'));
  });
  it("Q889: two conditioned sets of one part that can both hold, fixing one mode to two values, are an error; two values of one axis are not", async () => {
    const bad = await run(base({}, { c: { axes: { kind: { a: {}, b: { sets: { tone: "loud" } } }, look: { x: {}, y: { sets: { tone: "plain" } } } }, parts: { root: {} } } }));
    expect(bad.errors.map((m) => m.code)).toContain("cascade.sets-conflict");
    const ok = await run(base({}, { c: { axes: { kind: { a: { sets: { tone: "plain" } }, b: { sets: { tone: "loud" } } } }, parts: { root: {} } } }));
    expect(ok.errors).toEqual([]);
  });
  it("a state inside within.has on a sets is an error", async () => {
    const r = await run(base({}, { c: { parts: { root: {}, icon: { when: [{ if: { within: { part: "root", has: { state: "hover" } } }, sets: { tone: "loud" } }] } } } }));
    expect(r.errors.length).toBeGreaterThan(0);
  });
  it("a sets rule comes after the binding @media block of its mode", async () => {
    const r = await run(base({ modes: { theme: { values: ["light", "dark"], scheme: { light: "light", dark: "dark" }, bind: { dark: "(prefers-color-scheme: dark)" } }, tone: ["plain", "loud"] } }, { c: { parts: { root: { sets: { theme: "dark" } } } } }));
    expect(r.errors).toEqual([]);
    const layer = r.file.slice(r.file.indexOf("@layer refract.tokens {"));
    expect(layer.indexOf("@media (prefers-color-scheme: dark)")).toBeGreaterThan(0);
    expect(layer.indexOf("\n  .df-c {")).toBeGreaterThan(layer.indexOf("@media (prefers-color-scheme: dark)"));
  });
});
