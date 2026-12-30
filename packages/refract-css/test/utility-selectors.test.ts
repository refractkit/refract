// Step 116 (M2.5.T1.S4): the selectors of the utility rules, from `selector()`: every condition kind, the mode and group- prefixes as whole strings. No utility reaches theme.css yet (`utilities: false`).
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import type { Condition, Rule, ThemeModel } from "@refractkit/core/adapter";
import { css, selector } from "../src/index.ts";
import type { PrintedSelector } from "../src/index.ts";
import { selectorItems, specificityOf } from "../src/specificity.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const CORE = { surfaceSubjects: () => { throw new Error("not a global rule"); } } as never;
const run = async (extra: R, prefix = "df") => {
  const r = await build(
    { breakpoints: { md: 768 }, containers: { card: { sizes: { md: 440 } } }, colors: { ink: ["#0e1117", "#f3f4f6"], surface: ["#ffffff", "#0b1020"] }, modes: { size: ["sm", "md"], dense: [true] }, ...extra } as never,
    { prefix, adapters: ["css"] } as never,
    { adapters: { css } } as never,
  );
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.model!;
};
const rule = (model: ThemeModel, name: string): Rule => model.rules.find((x) => x.owner.kind === "utility" && x.owner.name === name) ?? (() => { throw new Error(`no ${name}`); })();
const print = (model: ThemeModel, r: Rule, prefix = "df"): PrintedSelector[] => selector(r, model, CORE, { prefix })!;
const of = (model: ThemeModel, name: string, prefix = "df"): PrintedSelector[] => print(model, rule(model, name), prefix);
/** The same class under a condition of the test's own (stacked prefixes are not in the model yet). */
const under = (model: ThemeModel, condition: Condition): PrintedSelector[] => print(model, { ...model.rules.find((x) => x.owner.name === "df-bg-ink")!, condition });

const HOVER = "@media (hover: hover)";
const DARK = "@media (prefers-color-scheme: dark)";
const ALL = { utilities: { colors: { states: ["hover", "disabled", "loading", "data-state=open", "data-pinned", "aria-sort=ascending", "group-hover", "group-loading", "group-data-state=open", "group-data-pinned", "group-aria-sort=ascending"], at: ["md"], containers: ["card/md"], env: ["print", "rtl", "reduced-motion"], modes: ["dark", "light", "size=md", "dense"] } }, states: { loading: [{ data: "loading" }, { state: "hover" }] } };

describe("mode prefixes", () => {
  it("dark: the attribute, its self-match and the guarded media copy; size=md: (unbound) has no media copy", async () => {
    const m = await run({ utilities: { colors: { modes: ["dark", "light", "size=md", "dense"] } } });
    expect(of(m, "df-dark:bg-surface")).toEqual([
      { selector: String.raw`.df-dark\:bg-surface:where([data-df-theme="dark"], [data-df-theme="dark"] *)`, wrappers: [] },
      { selector: String.raw`.df-dark\:bg-surface:where(:root:not(:where([data-df-theme])), :root:not(:where([data-df-theme])) *)`, wrappers: [DARK] },
    ]);
    expect(of(m, "df-size=md:bg-ink")).toEqual([{ selector: String.raw`.df-size\=md\:bg-ink:where([data-df-size="md"], [data-df-size="md"] *)`, wrappers: [] }]);
    // the default value has no query of its own: the attribute only
    expect(of(m, "df-light:bg-ink").map((p) => p.wrappers)).toEqual([[]]);
    expect(of(m, "df-dense:bg-ink")).toEqual([{ selector: String.raw`.df-dense\:bg-ink:where([data-df-dense]:not(:where([data-df-dense="false"])), [data-df-dense]:not(:where([data-df-dense="false"])) *)`, wrappers: [] }]);
  });

  it("a bound mode of the theme's own, on/off included, reads its query; an empty prefix has no dash", async () => {
    const m = await run({ modes: { contrast: { values: [true], bind: { true: "(prefers-contrast: more)" } } }, utilities: { colors: { modes: ["contrast", "dark"] } } }, "");
    expect(of(m, "contrast:bg-ink", "").map((p) => p.wrappers)).toEqual([[], ["@media (prefers-contrast: more)"]]);
    expect(of(m, "dark:bg-ink", "")[0]!.selector).toBe(String.raw`.dark\:bg-ink:where([data-theme="dark"], [data-theme="dark"] *)`);
  });

  it("a part whose sets fixes the value is in the list, a conditioned sets under its condition; a part that sets another value is not", async () => {
    const m = await run({
      utilities: { colors: { modes: ["dark"] } },
      components: {
        hero: { sets: { theme: "dark" } },
        note: { sets: { theme: "light" } },
        card: { parts: { root: {}, body: {} }, axes: { look: { plain: {}, night: { sets: { theme: "dark" } } } } },
      },
    });
    const [attribute, media] = of(m, "df-dark:bg-ink");
    const night = '.df-card:where([data-df-card-look="night"])';
    expect(attribute!.selector).toBe(String.raw`.df-dark\:bg-ink:where([data-df-theme="dark"], [data-df-theme="dark"] *, .df-hero, .df-hero *, ${night}, ${night} *)`);
    expect(media!.selector).not.toContain("hero");
  });
});

describe("a brand", () => {
  it("is no prefix: its value, bare or named, is an error that says what to do, a brand with a selector and an island included", async () => {
    const theme = (modes: string[]) => ({ colors: { ink: "#111111" }, brands: { acme: { colors: { ink: "#222222" } }, isle: { colors: { ink: "#333333" }, route: "island" } }, utilities: { colors: { modes } } });
    const errors = async (modes: string[]) =>
      (await build(theme(modes) as never, { prefix: "df", adapters: [] } as never, { brandSelectors: { acme: ".acme" } })).messages.filter((m) => m.level === "error").map((m) => [m.code, m.path, m.problem, m.fix]);
    const at = "utilities.colors.modes[0]";
    const fix = (b: string) => `give the value a token and change it in the brand (brands: { ${b}: { colors: { … } } })`;
    expect(await errors(["acme"])).toEqual([["build.mode-value-unknown", at, '"acme" is a brand, not a value of a mode', fix("acme")]]);
    expect(await errors(["isle"])).toEqual([["build.mode-value-unknown", at, '"isle" is a brand, not a value of a mode', fix("isle")]]);
    const named = 'a condition names "brand", the mode the build makes from the theme\'s brands: nothing in a theme reads it';
    expect(await errors(["brand=acme"])).toEqual([["build.mode-unknown", at, named, fix("acme")]]);
    expect(await errors(["brand=default"])).toEqual([["build.mode-unknown", at, named, fix("<name>")]]);
  });
});

describe("group- prefixes", () => {
  it("reads the marked ancestor only: a state in its hover media, an attribute, an alias in halves", async () => {
    const m = await run(ALL);
    expect(of(m, "df-group-hover:bg-ink")).toEqual([{ selector: String.raw`:where([data-df-group]:hover) .df-group-hover\:bg-ink`, wrappers: [HOVER] }]);
    expect(of(m, "df-group-data-state=open:bg-ink")).toEqual([{ selector: String.raw`:where([data-df-group][data-state="open"]) .df-group-data-state\=open\:bg-ink`, wrappers: [] }]);
    expect(of(m, "df-group-data-pinned:bg-ink")[0]!.selector).toBe(String.raw`:where([data-df-group][data-pinned]) .df-group-data-pinned\:bg-ink`);
    expect(of(m, "df-group-aria-sort=ascending:bg-ink")[0]!.selector).toBe(String.raw`:where([data-df-group][aria-sort="ascending"]) .df-group-aria-sort\=ascending\:bg-ink`);
    expect(of(m, "df-group-loading:bg-ink")).toEqual([
      { selector: String.raw`:where([data-df-group]:hover) .df-group-loading\:bg-ink`, wrappers: [HOVER] },
      { selector: String.raw`:where([data-df-group][data-loading]) .df-group-loading\:bg-ink`, wrappers: [] },
    ]);
  });

  it("a component's part called group is its class, never the marker", async () => {
    const m = await run({ ...ALL, components: { card: { parts: { root: {}, group: {}, icon: { when: [{ if: { within: { part: "group", state: "hover" } }, css: { opacity: 1 } }] } } } } });
    const part = m.rules.find((x) => x.part === "icon" && x.condition.within)!;
    expect(print(m, part)).toEqual([{ selector: ":where(.df-card-group:hover) .df-card-icon", wrappers: [HOVER] }]);
    expect(of(m, "df-group-hover:bg-ink")[0]!.selector).not.toContain("card");
  });
});

describe("every condition kind", () => {
  it("the rest reuse the parts' forms", async () => {
    const m = await run(ALL);
    const got = (n: string) => of(m, `df-${n}`).map((p) => [p.selector.replace(/\\(.)/g, "$1"), ...p.wrappers]);
    expect(got("bg-ink")).toEqual([[".df-bg-ink"]]);
    expect(got("hover:bg-ink")).toEqual([[".df-hover:bg-ink:where(:hover)", HOVER]]);
    expect(got("disabled:bg-ink")).toEqual([['.df-disabled:bg-ink:where(:disabled, [disabled], [aria-disabled="true"])']]);
    expect(got("data-state=open:bg-ink")).toEqual([['.df-data-state=open:bg-ink:where([data-state="open"])']]);
    expect(got("aria-sort=ascending:bg-ink")).toEqual([['.df-aria-sort=ascending:bg-ink:where([aria-sort="ascending"])']]);
    expect(got("md:bg-ink")).toEqual([[".df-md:bg-ink", "@media (width >= 768px)"]]);
    expect(got("@card/md:bg-ink")).toEqual([[".df-@card/md:bg-ink", "@container df-card (width >= 440px)"]]);
    expect(got("print:bg-ink")).toEqual([[".df-print:bg-ink", "@media print"]]);
    expect(got("rtl:bg-ink")).toEqual([[".df-rtl:bg-ink:where(:dir(rtl))"]]);
    expect(got("reduced-motion:bg-ink")).toEqual([[".df-reduced-motion:bg-ink", "@media (prefers-reduced-motion: reduce)"]]);
  });

  it("several kinds on one class: each mode is its own :where() on the class, so the elements nest in any order; hover media outermost", async () => {
    const m = await run(ALL);
    expect(under(m, { mode: { theme: "dark" }, state: { all: ["hover"] }, at: { min: "md" } })).toEqual([
      { selector: '.df-bg-ink:where([data-df-theme="dark"], [data-df-theme="dark"] *):where(:hover)', wrappers: [HOVER, "@media (width >= 768px)"] },
      { selector: ".df-bg-ink:where(:root:not(:where([data-df-theme])), :root:not(:where([data-df-theme])) *):where(:hover)", wrappers: [HOVER, DARK, "@media (width >= 768px)"] },
    ]);
    expect(under(m, { mode: { size: "md" }, within: { part: "group", state: { all: ["hover"] } } })).toEqual([{ selector: ':where([data-df-group]:hover) .df-bg-ink:where([data-df-size="md"], [data-df-size="md"] *)', wrappers: [HOVER] }]);
    expect(under(m, { mode: { size: "md", theme: "light" } })).toEqual([{ selector: '.df-bg-ink:where([data-df-size="md"], [data-df-size="md"] *):where([data-df-theme="light"], [data-df-theme="light"] *)', wrappers: [] }]);
  });

  it("every item of every utility has the specificity of its plain class", async () => {
    const m = await run({ ...ALL, components: { hero: { sets: { theme: "dark" } }, card: { parts: { root: {} }, axes: { look: { plain: {}, night: { sets: { theme: "dark" } } } } } } });
    expect(specificityOf(String.raw`.df-dark\:bg-ink`)).toEqual([0, 1, 0]); // an escape is part of the name
    expect(specificityOf(String.raw`.df-\@card\/md\:p-md:hover`)).toEqual([0, 2, 0]);
    expect(specificityOf(String.raw`.\31 x[data-a="\"b"]`)).toEqual([0, 2, 0]);
    let items = 0;
    for (const r of m.rules.filter((x) => x.owner.kind === "utility"))
      for (const p of print(m, r)) for (const i of selectorItems(p.selector)) { items++; expect(specificityOf(i), i).toEqual([0, 1, 0]); }
    expect(items).toBeGreaterThan(200);
    // the stacked forms, a mode with several carriers among them
    const stacked: Condition[] = [
      { mode: { theme: "dark" }, state: { all: ["hover"] }, at: { min: "md" } },
      { mode: { theme: "dark", size: "md", dense: true } },
      { mode: { theme: "dark" }, within: { part: "group", state: { all: ["hover"] } } },
      { mode: { size: "md" }, within: { part: "group", state: { all: ["loading"] }, data: { state: "open" } }, state: { all: ["loading"] }, data: { pinned: "" } },
      { within: { part: "group", state: { all: ["hover", "disabled"] }, aria: { sort: "ascending" } }, env: [{ dir: "rtl" }] },
    ];
    for (const c of stacked) {
      const list = under(m, c).flatMap((p) => selectorItems(p.selector));
      expect(list.length).toBeGreaterThan(0);
      for (const i of list) expect(specificityOf(i), i).toEqual([0, 1, 0]);
    }
  });
});
