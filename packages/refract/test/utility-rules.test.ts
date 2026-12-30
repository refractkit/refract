// M2.5.T1.S3 (step 113): utilities as rules (ADR 0007 decisions 1, 4, 6; ADR 0002 decision 13; ADR 0004 decision 7). Each class a family prints, plain and under each prefix it
// lists, is one `Rule` owned by `{ kind: "utility" }`, in its band (the env layer for an accessibility env), ranked among the utilities: key tuple, refinements, shorthand first, name.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { defineAdapter, FIRST_PARTY_KINDS, isA11yEnv } from "../src/adapter";
import type { Rule, ThemeModel } from "../src/adapter";
import { build } from "../src/build";
import { canonicalize, conditionKey, parseIf } from "../src/core/model/condition";
import { canBothMatch } from "../src/core/model/overlap";
import { mergeBuckets } from "../src/core/model/utilities";
import type { Bucket } from "../src/core/model/utilities";
import { ref } from "../src/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] as never[], prefix: "df" } as never;
const COLORS = { ink: "#0e1117", muted: "#9ca3af", white: "#ffffff", surface: "#ffffff", brand: { ladder: "#6d28d9" } };
const SPACING = { xs: 4, sm: 8, md: 16, lg: 24 };
/** utilities step 04 (the reference corpus), as written there */
const STEP_04: R = {
  colors: COLORS,
  layout: { spacing: SPACING },
  components: {
    button: {
      element: "button",
      css: { padding: ref("layout.spacing.md"), background: ref("colors.brand.600"), color: ref("colors.white") },
      states: { hover: { css: { background: ref("colors.brand.700") } }, disabled: { css: { background: ref("colors.muted") } } },
    },
  },
  utilities: true,
};
const utilityRules = (m: ThemeModel | undefined): Rule[] => (m?.rules ?? []).filter((r) => r.owner.kind === "utility");
const byName = (m: ThemeModel | undefined) => {
  const all = utilityRules(m);
  return (n: string): Rule => {
    const r = all.find((x) => x.owner.name === `df-${n}`);
    if (r === undefined) throw new Error(`no utility ${n}`);
    return r;
  };
};
const errors = (r: { messages: { level: string; code: string; path: string }[] }) => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
const notYet = (r: { messages: { code: string; path: string }[] }) => r.messages.filter((m) => m.code === "build.not-yet").map((m) => m.path);

describe("1. a class is a rule: owner, condition, band, layer", () => {
  it("step 04: bg-ink in the base band, hover:bg-ink in the interactive band with the hover condition; the owner carries the plain name and the escaped selector", async () => {
    const r = await build(STEP_04, NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const bg = u("bg-ink");
    expect(bg.owner).toEqual({ kind: "utility", path: "utilities.colors", name: "df-bg-ink", selector: ".df-bg-ink" });
    expect([bg.condition, bg.band, bg.source]).toEqual([{}, "base", "utilities"]);
    expect(bg.declarations).toEqual([{ property: "backgroundColor", value: { kind: "ref", path: "colors.ink" }, source: "utilities" }]);
    const hover = u("hover:bg-ink");
    expect(hover.owner).toEqual({ kind: "utility", path: "utilities.colors", name: "df-hover:bg-ink", selector: ".df-hover\\:bg-ink" });
    expect([hover.condition, hover.band]).toEqual([{ state: { all: ["hover"] } }, "interactive"]);
    expect(hover.order).toBeGreaterThan(bg.order);
    expect(hover.tier).toBeGreaterThan(bg.tier);
    // the starter's focusVisible on the colours, and spacing with no prefix
    expect(u("focus-visible:text-ink").condition).toEqual({ state: { all: ["focusVisible"] } });
    expect(utilityRules(r.model).some((x) => x.owner.name === "df-hover:p-md")).toBe(false);
    // the part's own rules keep their kind and come first; every utility rule after them, in order
    const rules = r.model!.rules;
    const first = rules.findIndex((x) => x.owner.kind === "utility");
    expect(rules.slice(0, first).some((x) => x.owner.kind === "part")).toBe(true);
    expect(rules.slice(first).every((x) => x.owner.kind === "utility")).toBe(true);
    expect(rules.slice(first).map((x) => x.order)).toEqual(rules.slice(first).map((_, i) => i));
  });

  it("step 06: a setting env (reduced-motion, forced-colors) is the env layer, after every band; print and rtl are ordinary conditions in the base band", async () => {
    const r = await build(
      {
        colors: COLORS,
        layout: { spacing: SPACING },
        effects: { opacity: { strong: 0.8, faint: 0.4 } },
        utilities: { opacity: { env: ["reduced-motion"] }, colors: { states: ["hover", "disabled"], env: ["forced-colors", "print"] }, spacing: { env: ["rtl"] } },
      },
      NONE,
    );
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const rm = u("reduced-motion:opacity-faint");
    expect([rm.condition, rm.band, rm.source]).toEqual([{ env: ["reduced-motion"] }, "base", "utilities.opacity.env[0]"]);
    const fc = u("forced-colors:bg-ink");
    expect(fc.condition).toEqual({ env: ["forced-colors"] });
    // the env layer beats every band: the last band's utility (disabled:) sorts before it
    const disabled = u("disabled:bg-ink");
    expect(disabled.band).toBe("invalid-disabled");
    expect(rm.order).toBeGreaterThan(disabled.order);
    expect(fc.order).toBeGreaterThan(disabled.order);
    expect([u("print:text-ink").condition, u("print:text-ink").band]).toEqual([{ env: ["print"] }, "base"]);
    expect(u("print:text-ink").order).toBeLessThan(u("hover:text-ink").order);
    expect(u("rtl:px-lg").condition).toEqual({ env: [{ dir: "rtl" }] });
    // `band` does not say the env layer: `isA11yEnv` does, and it agrees with the rank (its rules are the last ones)
    const all = utilityRules(r.model);
    const env = all.filter((x) => isA11yEnv(x.condition));
    expect(new Set(env.map((x) => conditionKey(x.condition)))).toEqual(new Set([rm, fc].map((x) => conditionKey(x.condition))));
    expect(all.slice(-env.length)).toEqual(env);
    expect([{}, { env: ["print"] }, { env: [{ dir: "rtl" as const }] }, { env: ["motion-safe"] }, { env: ["print", "more-contrast"] }].map((c) => isA11yEnv(c as never))).toEqual([false, false, false, true, true]);
  });

  it("step 08 and 09: md:p-md is a base rule with at: md, after p-md, before lg:p-lg; @card/md:p-md has the container condition", async () => {
    const r = await build({ breakpoints: { md: 768, lg: 1024 }, containers: { card: { sizes: { sm: 280, md: 440 } } }, layout: { spacing: SPACING }, colors: COLORS, utilities: { spacing: { at: true, containers: ["card/md"] }, colors: { at: ["md"], states: ["hover"] } } }, NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const md = u("md:p-md");
    expect([md.condition, md.band, md.source]).toEqual([{ at: { min: "md" } }, "base", "utilities.spacing.at"]);
    expect(md.order).toBeGreaterThan(u("p-md").order);
    // the narrower range last, whatever the names say (lg sorts before md by name)
    expect(u("lg:p-lg").order).toBeGreaterThan(md.order);
    expect(u("lg:p-xs").order).toBeGreaterThan(u("md:px-lg").order);
    // state before breakpoint (ADR 0007 decision 6): hover: beats md:
    expect(u("hover:bg-ink").order).toBeGreaterThan(u("md:bg-ink").order);
    expect([u("@card/md:p-md").condition, u("@card/md:p-md").owner.selector]).toEqual([{ container: { card: { min: "md" } } }, ".df-\\@card\\/md\\:p-md"]);
  });

  it("the worked example with utilities: true builds, its utilities after its parts, in the base and interactive bands", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const r = await build({ ...structuredClone(worked), utilities: true }, NONE);
    expect(errors(r)).toEqual([]);
    expect(notYet(r)).not.toContain("utilities");
    const u = utilityRules(r.model);
    // the starter colours are bg-, text- and border-, each plain, on hover and on focus-visible (ADR 0002 decision 13); every other colour short comes by listing the family
    const heads = (m: ThemeModel | undefined): string[] => [...new Set(utilityRules(m).filter((x) => x.owner.path === "utilities.colors").map((x) => x.declarations[0]!.property))].sort();
    expect(heads(r.model)).toEqual(["backgroundColor", "borderColor", "color"]);
    const colours = u.filter((x) => x.owner.path === "utilities.colors");
    const tokens = r.model!.tokens.filter((x) => x.path.startsWith("colors.")).length;
    // per property and prefix: each colour token, and the keywords current, inherit and transparent
    expect(colours).toHaveLength((tokens + 3) * 3 * 3);
    expect(u.length).toBe(colours.length + u.filter((x) => x.owner.path === "utilities.spacing").length);
    const listed = await build({ ...structuredClone(worked), utilities: { spacing: true, colors: { states: ["hover", "focusVisible"] } } }, NONE);
    expect(errors(listed)).toEqual([]);
    expect(heads(listed.model)).toEqual(["accentColor", "backgroundColor", "borderColor", "caretColor", "color", "fill", "outlineColor", "stroke", "textDecorationColor"]);
    expect(utilityRules(listed.model).filter((x) => x.owner.path === "utilities.colors")).toHaveLength((tokens + 3) * 9 * 3);
    expect(new Set(u.map((x) => x.band))).toEqual(new Set(["base", "interactive"]));
    expect(u.find((x) => x.owner.name === "df-p-md")!.condition).toEqual({});
    expect(u.find((x) => x.owner.name === "df-hover:bg-accent")!.condition).toEqual({ state: { all: ["hover"] } });
  });

  it("a keyword's value is the literal a part's css value gives", async () => {
    const values = { width: "100%", height: "100vh", flexGrow: "1", alignItems: "center" };
    const r = await build({ layout: { spacing: SPACING }, components: { box: { css: values } }, utilities: { sizing: true, layout: true } }, NONE);
    expect(errors(r)).toEqual([]);
    const part = r.model!.rules.find((x) => x.owner.path === "components.box")!;
    for (const [property, css] of Object.entries(values)) {
      const own = part.declarations.find((d) => d.property === property)!.value;
      const same = utilityRules(r.model).filter((x) => x.condition.at === undefined && x.declarations.length === 1 && x.declarations[0]!.property === property && JSON.stringify(x.declarations[0]!.value) === JSON.stringify(own));
      expect(same.length, `${property}: ${css}`).toBeGreaterThan(0);
    }
  });

  it("at: true with no breakpoints written reads the standard set, and the build notes it once", async () => {
    const t = { colors: COLORS, layout: { spacing: SPACING }, utilities: { spacing: { at: true }, colors: { at: true } } };
    const r = await build(t, NONE);
    expect(errors(r)).toEqual([]);
    expect([...new Set(utilityRules(r.model).map((x) => x.condition.at?.min))].sort()).toEqual(["2xl", "lg", "md", "sm", "xl", undefined]);
    const implied = r.messages.filter((m) => m.code === "build.implied");
    expect(implied.map((m) => [m.level, m.problem])).toEqual([["note", "implied: breakpoints: standard set (sm 640, md 768, lg 1024, xl 1280, 2xl 1536)"]]);
    const written = await build({ ...t, breakpoints: { md: 768 } }, NONE);
    expect(written.messages.filter((m) => m.code === "build.implied")).toEqual([]);
    expect([...new Set(utilityRules(written.model).map((x) => x.condition.at?.min))]).toEqual([undefined, "md"]);
  });

  it("declarations: a keyword's value, a negative as calc(-1 * …), a CSS function around the token, a compound short's two properties, implied declarations", async () => {
    const r = await build({ layout: { spacing: SPACING, sizes: { page: 1152 } }, borders: { width: { thick: 2 } }, effects: { blur: { sm: 4 } }, utilities: { spacing: true, sizing: true, borders: true, filters: true } }, NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const lit = (value: string) => ({ kind: "literal", value: { kind: "string", value } });
    const css = (text: string) => ({ kind: "literal", value: { kind: "css", text } });
    expect(u("w-full").declarations.map((d) => [d.property, d.value])).toEqual([["width", { kind: "literal", value: { kind: "length", value: 100, unit: "%", from: "string" } }]]);
    expect(u("-m-md").declarations[0]!.value).toEqual({ kind: "derive", fn: "join", args: [css("calc(-1 * "), { kind: "ref", path: "layout.spacing.md" }, css(")")] });
    expect(u("blur-sm").declarations[0]).toEqual({ property: "filter", value: { kind: "derive", fn: "join", args: [css("blur("), { kind: "ref", path: "effects.blur.sm" }, css(")")] }, source: "utilities.filters" });
    expect(u("size-page").declarations.map((d) => d.property)).toEqual(["width", "height"]);
    expect(u("outline-thick").declarations.map((d) => [d.property, d.value])).toEqual([["outlineWidth", { kind: "ref", path: "borders.width.thick" }], ["outlineStyle", lit("solid")]]);
  });
});

describe("2. the tie order: shorthand before longhand, then by name", () => {
  it("p-md before px-lg before pl-sm; then by name; one tier for the plain classes", async () => {
    const r = await build({ layout: { spacing: SPACING }, utilities: { spacing: true } }, NONE);
    const u = byName(r.model);
    expect(u("p-md").order).toBeLessThan(u("px-lg").order); // padding (4 longhands) before padding-inline (2)
    expect(u("px-lg").order).toBeLessThan(u("pl-sm").order); // padding-inline before padding-left
    expect(u("p-lg").order).toBeLessThan(u("p-md").order); // tied: by name
    expect(u("px-lg").order).toBeLessThan(u("py-md").order);
    expect(new Set(utilityRules(r.model).map((x) => x.tier))).toEqual(new Set([0]));
    // a shorthand under one prefix keeps the rule: md:p-md before md:px-lg
    const at = byName((await build({ breakpoints: { md: 768 }, layout: { spacing: SPACING }, utilities: { spacing: { at: ["md"] } } }, NONE)).model);
    expect(at("md:p-md").order).toBeLessThan(at("md:px-lg").order);
    expect(at("md:p-md").tier).toBe(at("md:px-lg").tier);
  });
});

describe("2b. ties of the other shorthands, and the merge of the conditions", () => {
  it("inset, gap, border, rounded, size and the negatives: each shorthand before its longhands, in one tier", async () => {
    const r = await build({ layout: { spacing: SPACING, sizes: { page: 1152 } }, borders: { width: { thick: 2 }, radius: { md: 8 } }, utilities: { spacing: true, sizing: true, borders: true, radii: true, layout: true } }, NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    for (const chain of [
      ["inset-md", "inset-x-md", "left-md"],
      ["-inset-md", "-inset-x-md", "-left-md"],
      ["gap-md", "gap-x-md"],
      ["border-thick", "border-x-thick", "border-l-thick"],
      ["rounded-md", "rounded-t-md", "rounded-tl-md"],
      ["size-page", "h-page"],
      ["size-page", "w-page"],
      ["-m-md", "-mx-md", "-ml-md"],
      ["m-md", "-mx-md"], // a negative ranks as its property, whatever its name
      ["-m-md", "mx-md"],
    ]) {
      const orders = chain.map((n) => u(n).order);
      expect(orders, chain.join(" < ")).toEqual([...orders].sort((a, b) => a - b));
      expect(new Set(chain.map((n) => u(n).tier)).size).toBe(1);
    }
  });

  it("the classes of one condition stay together: shorthand before longhand inside it, conditions never interleave", async () => {
    const r = await build({ layout: { spacing: SPACING }, utilities: { spacing: { states: ["data-b", "data-a"] } } }, NONE);
    const u = byName(r.model);
    expect(u("data-b:p-md").tier).toBe(u("data-a:pl-sm").tier);
    expect(u("data-a:pl-sm").order).toBeLessThan(u("data-b:p-md").order); // by key text: data-a, then data-b
    expect(u("data-a:p-md").order).toBeLessThan(u("data-a:px-sm").order);
  });

  const WIDE: R = { breakpoints: { sm: 480, md: 768, lg: 1024 }, containers: { card: { sizes: { md: 440 } } }, modes: { size: ["sm2", "md2"] }, layout: { spacing: SPACING }, colors: COLORS };
  const spacing = { at: ["lg", "md"], containers: ["card/md"], modes: ["md2"], env: ["rtl", "print"] };
  const colors = { at: ["md"], env: ["rtl", "print", "more-contrast", "forced-colors", "reduced-motion"] };
  it("rtl: beats md: and lg: for p- and px-, print: beats a width, rtl: beats print:; containers and modes stay later tiers, as for parts", async () => {
    const r = await build({ ...WIDE, utilities: { spacing, colors } }, NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const chain = ["md", "lg", "print", "rtl", "@card/md", "md2"];
    for (const short of ["p", "px"]) {
      const orders = chain.map((c) => u(`${c}:${short}-md`).order);
      expect(orders, short).toEqual([...orders].sort((a, b) => a - b));
    }
    expect(new Set(chain.slice(0, 4).map((c) => u(`${c}:p-md`).tier)).size).toBe(1);
    expect(u("@card/md:p-md").tier).toBeGreaterThan(u("rtl:p-md").tier);
    // every class of one condition before any of the next, whatever the breadth
    for (let i = 1; i < chain.length; i++) expect(u(`${chain[i - 1]}:px-lg`).order).toBeLessThan(u(`${chain[i]}:p-xs`).order);
    expect(u("print:bg-ink").order).toBeGreaterThan(u("md:bg-ink").order);
    expect(u("rtl:bg-ink").order).toBeGreaterThan(u("print:bg-ink").order);
    // the visitor's settings in their own order, not by name
    expect(u("forced-colors:bg-ink").order).toBeGreaterThan(u("reduced-motion:bg-ink").order);
    expect(u("more-contrast:bg-ink").order).toBeGreaterThan(u("forced-colors:bg-ink").order);
  });

  it("two ranges neither of which holds the other (two containers) go by their order in the theme, then by size", async () => {
    const r = await build({ containers: { zed: { sizes: { b: 300, a: 600 } }, abc: { sizes: { b: 200 } } }, layout: { spacing: SPACING }, utilities: { spacing: { containers: ["abc/b", "zed/a", "zed/b"] } } }, NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const orders = ["@zed/b", "@zed/a", "@abc/b"].map((c) => u(`${c}:p-md`).order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it("the order does not depend on the order of the families or of a family's lists", async () => {
    const names = async (utilities: R) => utilityRules((await build({ ...WIDE, utilities }, NONE)).model).map((x) => x.owner.name);
    const forward = await names({ spacing, colors });
    expect(await names({ colors: { env: ["reduced-motion", "forced-colors", "more-contrast", "print", "rtl"], at: ["md"] }, spacing: { env: ["print", "rtl"], modes: ["md2"], containers: ["card/md"], at: ["md", "lg"] } })).toEqual(forward);
  });

  it("the merge takes the buckets in the order given, one whose refinement waits after it, and never drops a class", () => {
    const bucket = (id: string, n: number): Bucket<{ breadth: number; name: string }> => ({ list: Array.from({ length: n }, (_, i) => ({ breadth: i % 2, name: `${id}${n - i}` })) });
    const [a, b, c] = [bucket("a", 2), bucket("b", 2), bucket("c", 1)];
    a.before = [b]; // b must come first, though a was given first
    expect(mergeBuckets([a, b, c]).map((x) => x.name)).toEqual(["b1", "b2", "a1", "a2", "c1"]);
    b.before = [a];
    expect(() => mergeBuckets([a, b])).toThrow(/cycle/);
  });

  it("the work grows with n log n, not n squared: reads of the classes, counted", () => {
    // eight conditions of 2500 classes, five of them a chain
    let reads = 0;
    const buckets: Bucket<{ breadth: number; name: string }>[] = Array.from({ length: 8 }, (_, id) => ({
      list: Array.from({ length: 2500 }, (_, i) => new Proxy({ breadth: [1, 2, 4][(i * 7 + id) % 3]!, name: `${id}:p-${(i * 7919) % 2500}` }, { get: (t, k) => (reads++, Reflect.get(t, k) as unknown) })),
    }));
    buckets.forEach((b, i) => (b.before = i < 5 ? buckets.slice(0, i) : []));
    const n = 8 * 2500;
    expect(mergeBuckets(buckets)).toHaveLength(n);
    // a comparison reads at most 6 fields; the sorts make under log2(n) of them per class
    expect(reads).toBeLessThan(6 * n * Math.log2(n));
    expect(6 * n * Math.log2(n)).toBeLessThan((n * n) / 50); // the bound is far below a quadratic scan
  });
});

describe("3. what is built and what is not yet", () => {
  it("utilities gives no build.not-yet, mode and group- prefixes, keep and mixins included", async () => {
    const r = await build(
      {
        breakpoints: { md: 768 },
        modes: { size: ["sm", "lg"] },
        colors: { ...COLORS, mixins: { control: { css: { color: ref("colors.ink") } } } },
        layout: { spacing: SPACING },
        utilities: { colors: { states: ["hover", "group-hover"], modes: ["size=sm"] }, spacing: { modes: ["size=lg"], at: ["md"] }, radii: true, mixins: ["colors.mixins.control"], keep: ["p-lg"] },
      },
      NONE,
    );
    expect(errors(r)).toEqual([]);
    expect(notYet(r)).toEqual([]);
    const u = byName(r.model);
    expect(u("hover:bg-ink").band).toBe("interactive");
    expect(u("md:p-md").condition).toEqual({ at: { min: "md" } });
    // `sm` and `lg` are no breakpoints here: the value alone is the prefix
    expect(["group-hover:bg-ink", "sm:bg-ink", "lg:p-md"].map((n) => u(n).source)).toEqual(["utilities.colors.states[1]", "utilities.colors.modes[0]", "utilities.spacing.modes[0]"]);
    const plain = await build({ colors: COLORS, utilities: true }, NONE);
    expect(notYet(plain)).toEqual([]);
  });

  it("an entry listed twice makes its classes once", async () => {
    const r = await build({ colors: COLORS, utilities: { colors: { states: ["hover", "hover"], env: ["print", "print"] } } }, NONE);
    expect(errors(r)).toEqual([]);
    const names = utilityRules(r.model).map((x) => x.owner.name);
    expect(names.filter((n) => n === "df-hover:bg-ink")).toHaveLength(1);
    expect(names.filter((n) => n === "df-print:bg-ink")).toHaveLength(1);
  });

  it("an aria and a data prefix are the part's condition fields", async () => {
    const r = await build({ colors: COLORS, utilities: { colors: { states: ["aria-busy", "data-state=open", "data-loading"] } } }, NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    expect(u("aria-busy:bg-ink").condition).toEqual({ aria: { busy: "true" } });
    expect(u("data-state=open:bg-ink").condition).toEqual({ data: { state: "open" } });
    expect(u("data-loading:bg-ink").condition).toEqual({ data: { loading: "" } });
  });
});

describe("4. an adapter that prints no utilities", () => {
  const seen: Record<string, number> = {};
  const make = (name: string, capabilities: R = {}) =>
    defineAdapter({ name, capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", ...capabilities } as never, print: (m) => ((seen[name] = utilityRules(m).length), [{ path: `${name}.txt`, contents: name }]) });
  it("utilities: false gets one warning and no utility rules; absent means printed; skip: [\"utilities\"] leaves them out with the skip note", async () => {
    const t = { colors: COLORS, layout: { spacing: SPACING }, utilities: true };
    const r = await build(t, { prefix: "df", adapters: [{ use: make("none", { utilities: false }) }, { use: make("all") }, { use: make("skips"), skip: ["utilities"] }, { use: make("both", { utilities: false }), skip: ["utilities"] }] } as never);
    expect(errors(r)).toEqual([]);
    expect(Object.keys(r.outputs).sort()).toEqual(["all", "both", "none", "skips"]);
    const total = utilityRules(r.model).length;
    expect(total).toBeGreaterThan(0);
    expect(seen).toEqual({ none: 0, all: total, skips: 0, both: 0 });
    const said = r.messages.filter((m) => m.path.startsWith("adapters[") && m.code !== "config.adapter-unchecked");
    expect(said.map((m) => [m.level, m.code, m.path, m.problem])).toEqual([
      ["warning", "build.not-yet", "adapters[0]", `utilities are built but none doesn't print them yet: the instance none leaves out the theme's ${total} utility rules`],
      ["note", "adapter.skipped", "adapters[2]", `the instance skips leaves out what its skip names: ${total} rules (utilities)`],
      ["note", "adapter.skipped", "adapters[3]", `the instance both leaves out what its skip names: ${total} rules (utilities)`],
    ]);
    // a theme without utilities: nothing to say
    const plain = await build({ colors: COLORS }, { prefix: "df", adapters: [{ use: make("none", { utilities: false }) }] } as never);
    expect(plain.messages.filter((m) => m.path.startsWith("adapters[")).map((m) => m.code)).toEqual(["config.adapter-unchecked"]);
  });

  it("a brand's model carries the theme's utility rules, the same ones: the warning is said once, with the theme's count", async () => {
    const calls: [string, string | undefined, readonly Rule[]][] = [];
    const spy = (name: string, capabilities: R = {}) =>
      defineAdapter({ name, capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", ...capabilities } as never, print: (m, _core, ctx) => (calls.push([name, ctx.brand, utilityRules(m)]), []) });
    const t = { colors: COLORS, layout: { spacing: SPACING }, utilities: true, brands: { ocean: { colors: { ink: "#0369a1" } } } };
    const r = await build(t, { prefix: "df", brands: "island", adapters: [{ use: spy("none", { utilities: false }) }, { use: spy("all") }] } as never);
    expect(errors(r)).toEqual([]);
    const of = (name: string) => calls.filter((c) => c[0] === name).map((c) => [c[1], c[2].length]);
    const total = utilityRules(r.model).length;
    expect(of("all")).toEqual([["ocean", total], [undefined, total]]);
    expect(of("none")).toEqual([["ocean", 0], [undefined, 0]]);
    expect(r.messages.filter((m) => m.code === "build.not-yet").map((m) => m.path)).toEqual(["adapters[0]"]);
  });
});

describe("4b. mode and group- prefixes", () => {
  const T = (utilities: R, more: R = {}): R => ({ colors: { ...COLORS, surface: ["#ffffff", "#0b1020"] }, layout: { spacing: SPACING }, modes: { size: ["sm", "md"], dense: [true] }, breakpoints: { md: 768 }, utilities, ...more });
  it("a mode entry is the plain mode condition, in the parts' band and order; a value that is also a breakpoint keeps name=value; an on/off mode is true", async () => {
    const r = await build(T({ colors: { modes: ["dark"], states: ["hover"], at: ["md"] }, spacing: { modes: ["size=sm", "size=md", "dense", "sm"] } }), NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const dark = u("dark:bg-surface");
    expect([dark.condition, dark.band, dark.source, dark.owner.selector, "read" in dark]).toEqual([{ mode: { theme: "dark" } }, "base", "utilities.colors.modes[0]", ".df-dark\\:bg-surface", false]);
    expect(u("size=md:p-md").condition).toEqual({ mode: { size: "md" } });
    expect(u("dense:p-md").condition).toEqual({ mode: { dense: true } });
    // `size=sm` and `sm` are one condition: one class
    expect(utilityRules(r.model).filter((x) => x.owner.name === "df-sm:p-md").map((x) => x.source)).toEqual(["utilities.spacing.modes[0]"]);
    const order = ["bg-ink", "md:bg-ink", "dark:bg-ink", "hover:bg-ink"].map((n) => u(n).order);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("a group- entry is a within of the reserved part, in the band a part's read of that state gets; data and aria forms sit with the attributes no state owns", async () => {
    const r = await build(T({ colors: { states: ["hover", "group-hover", "group-busy", "group-data-state=open", "group-data-pinned", "group-aria-sort=ascending", "group-disabled"] } }, { states: { busy: { as: "pressed", members: [{ aria: "busy" }] } }, components: { card: { parts: { root: {}, icon: { when: [{ if: { within: { part: "root", state: "hover" } }, css: { opacity: 1 } }] } } } } }), NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const group = (n: string) => [u(`group-${n}:bg-ink`).condition, u(`group-${n}:bg-ink`).band];
    expect(group("hover")).toEqual([{ within: { part: "group", state: { all: ["hover"] } } }, "interactive"]);
    expect(u("group-hover:bg-ink").band).toBe(r.model!.rules.find((x) => x.part === "icon")!.band);
    expect(group("busy")).toEqual([{ within: { part: "group", state: { all: ["busy"] } } }, "selected"]);
    expect(group("disabled")[1]).toBe("invalid-disabled");
    expect(group("data-state=open")).toEqual([{ within: { part: "group", data: { state: "open" } } }, "base"]);
    expect(group("data-pinned")).toEqual([{ within: { part: "group", data: { pinned: "" } } }, "base"]);
    expect(group("aria-sort=ascending")).toEqual([{ within: { part: "group", aria: { sort: "ascending" } } }, "base"]);
    // the relation comes after the element's own state, as for parts
    expect(u("group-hover:bg-ink").order).toBeGreaterThan(u("hover:bg-ink").order);
  });

  it("two values of one attribute can both match (an element sits under two groups), and a bare attribute comes before its value", async () => {
    const r = await build(T({ colors: { states: ["group-data-side=a", "group-data-side=b", "group-data-side", "group-data-x"] } }), NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const c = (n: string) => u(`group-data-${n}:bg-ink`).condition;
    expect(canBothMatch(c("side=a"), c("side=b"), r.model!.context)).toBe(true);
    const last = Math.max(...utilityRules(r.model).filter((x) => x.source.endsWith("states[2]")).map((x) => x.order));
    expect(u("group-data-side=a:bg-ink").order).toBeGreaterThan(last);
    expect(conditionKey(c("side"))).not.toBe(conditionKey(c("side=a")));
  });

  it("the condition string writes the group as its prefix; a part called group, in a component and read by a mixin, stays a part read", async () => {
    const seen: Record<string, string> = {};
    const spy = defineAdapter({ name: "spy", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" } as never, print: (m, core) => (m.rules.forEach((x) => (seen[x.owner.kind === "utility" ? x.owner.name! : x.source] = core.conditionOf(m, x).key)), core.contexts(m, "card.icon"), [{ path: "a.txt", contents: "a" }]) });
    const theme = T(
      { colors: { states: ["group-data-state=open", "group-hover"], modes: ["dark"] } },
      { components: { mixins: { lit: { when: [{ if: { within: { part: "group", state: "hover" } }, css: { opacity: 1 } }] } }, card: { parts: { root: {}, group: {}, icon: { use: ["components.mixins.lit"], when: [{ if: { within: { part: "group", state: "active" } }, css: { opacity: 0.5 } }] } } } } },
    );
    const r = await build(theme, { prefix: "df", adapters: [{ use: spy }] } as never);
    expect(errors(r)).toEqual([]);
    expect([seen["df-group-data-state=open:bg-ink"], seen["df-group-hover:bg-ink"], seen["df-dark:bg-ink"]]).toEqual(["group-data-state=open", "group-hover", "mode.theme=dark"]);
    expect(seen["components.card.parts.icon.when[0]"]).toBe("within(group/active)");
    expect(seen["components.mixins.lit.when[0]"]).toBe("within(group/hover)");
    expect(r.model!.rules.find((x) => x.part === "icon" && x.condition.within)!.condition.within!.part).toBe("card.group");
  });

  it("a mode named group is refused, with utilities or without: its attribute is the group's mark", async () => {
    const at = async (raw: R) => (await build(raw, NONE)).messages.filter((m) => m.level === "error").map((m) => [m.code, m.path, m.problem, m.fix]);
    const want = [["name.reserved", "modes.group", '"group" is reserved: data-<prefix>-group marks an element for the group- utility prefixes (group-hover:)', "name the mode for what it is (cluster, team)"]];
    expect(await at({ colors: COLORS, modes: { group: ["a", "b"] } })).toEqual(want);
    expect(await at({ colors: COLORS, modes: { group: [true] } })).toEqual(want);
    expect(await at(T({ colors: { states: ["group-hover"] } }, { modes: { group: ["a", "b"] } }))).toEqual(want);
    // implied by a token's table alone, named and on/off
    expect(await at({ colors: { ink: { base: "#111111", modes: { group: { a: "#222222" } } } } })).toEqual(want);
    expect(await at({ colors: { ink: { base: "#111111", modes: { group: { true: "#222222" } } } } })).toEqual(want);
    // the printed form is compared
    expect((await at({ colors: COLORS, modes: { Group: ["a", "b"] } })).map((x) => x.slice(0, 2))).toEqual([["name.reserved", "modes.Group"]]);
    expect(await at({ colors: COLORS, modes: { groups: ["a", "b"] } })).toEqual([]);
  });

  it("the raw theme's within still refuses data", async () => {
    const r = await build({ components: { card: { parts: { root: {}, icon: { when: [{ if: { within: { part: "group", data: "open" } }, css: { opacity: 1 } }] } } } } }, NONE);
    expect(errors(r).length).toBeGreaterThan(0);
    expect(() => parseIf({ within: { part: "group", data: "open" } } as never)).toThrow(/data is not a condition key here/);
    // the canonical form: keys sorted, values strings, twice the same
    const c = canonicalize({ within: { part: "group", data: { b: "1", a: "" } } });
    expect(JSON.stringify(c)).toBe('{"within":{"part":"group","data":{"a":"","b":"1"}}}');
    expect(canonicalize(c)).toEqual(c);
  });
});

// ---- the utilities steps of the examples: the bundled copies always, and the reference corpus (read-only, in the notes repo) when it is there
describe("5. the utilities steps of the examples", () => {
  type Want = { has?: Record<string, [Rule["band"], R]>; not?: string[] };
  const WANT: Record<string, Want> = {
    "01-starter-set.ts:default": { has: { "p-md": ["base", {}], "m-auto": ["base", {}], "bg-brand-600": ["base", {}], "border-ink": ["base", {}], "hover:bg-brand-600": ["interactive", { state: { all: ["hover"] } }], "focus-visible:text-ink": ["interactive", { state: { all: ["focusVisible"] } }] }, not: ["fill-ink", "accent-ink", "outline-ink", "hover:p-md"] },
    "02-one-family.ts:default": { has: { "rounded-md": ["base", {}], "rounded-tl-sm": ["base", {}] } },
    "03-sizing-and-layout.ts:default": { has: { "w-page": ["base", {}], "w-full": ["base", {}], "z-modal": ["base", {}] }, not: ["p-md"] },
    "04-beating-the-part.ts:default": { has: { "bg-ink": ["base", {}], "hover:bg-ink": ["interactive", { state: { all: ["hover"] } }] } },
    "05-states.ts:default": { has: { "active:bg-ink": ["interactive", { state: { all: ["active"] } }], "pressed:bg-ink": ["selected", { state: { all: ["pressed"] } }], "current:text-ink": ["selected", { state: { all: ["current"] } }] }, not: ["hover:p-md"] },
    "06-environments.ts:default": { has: { "reduced-motion:opacity-faint": ["base", { env: ["reduced-motion"] }], "forced-colors:bg-ink": ["base", { env: ["forced-colors"] }], "print:bg-ink": ["base", { env: ["print"] }], "rtl:px-md": ["base", { env: [{ dir: "rtl" }] }] } },
    "07-attribute-and-group-forms.ts:default": { has: { "aria-busy:bg-ink": ["base", { aria: { busy: "true" } }], "data-state=open:bg-ink": ["base", { data: { state: "open" } }], "loading:bg-ink": ["base", { state: { all: ["loading"] } }], "group-hover:bg-brand-600": ["interactive", { within: { part: "group", state: { all: ["hover"] } } }], "group-expanded:text-ink": ["selected", { within: { part: "group", state: { all: ["expanded"] } } }] }, not: ["group-loading:bg-ink"] },
    "08-breakpoints.ts:default": { has: { "md:p-md": ["base", { at: { min: "md" } }], "lg:text-ink": ["base", { at: { min: "lg" } }] }, not: ["sm:text-ink"] },
    "09-containers.ts:default": { has: { "@card/md:p-md": ["base", { container: { card: { min: "md" } } }] }, not: ["@card/sm:p-md"] },
    "10-modes.ts:default": { has: { "bg-ink": ["base", {}], "p-md": ["base", {}], "dark:bg-surface": ["base", { mode: { theme: "dark" } }], "dark:text-ink": ["base", { mode: { theme: "dark" } }], "sm:p-lg": ["base", { mode: { size: "sm" } }], "size=md:p-xs": ["base", { mode: { size: "md" } }], "size=md:px-lg": ["base", { mode: { size: "md" } }] }, not: ["light:bg-ink", "lg:p-md"] },
    "11-include-and-exclude.ts:default": { has: { "bg-brand-600": ["base", {}], "p-sm": ["base", {}], "text-sm": ["base", {}], "rounded-md": ["base", {}] }, not: ["bg-muted", "border-ink", "p-xs", "m-md", "text-lg", "rounded-lg"] },
    "12-stacked-prefixes-and-keep.ts:default": { has: { "md:bg-brand-600": ["base", { at: { min: "md" } }], "hover:bg-brand-600": ["interactive", { state: { all: ["hover"] } }], "p-lg": ["base", {}], "md:hover:bg-brand-600": ["interactive", { state: { all: ["hover"] }, at: { min: "md" } }] } },
    "13-mixins-as-classes.ts:default": { has: { "colors-control": ["base", {}], "borders-focus-ring": ["base", {}] }, not: ["bg-ink"] },
    "14-brands-and-child-themes.ts:default": { has: { "focus-visible:bg-ink": ["interactive", { state: { all: ["focusVisible"] } }], "rounded-md": ["base", {}] }, not: ["md:p-md", "text-md"] },
    "14-brands-and-child-themes.ts:child": { has: { "md:p-md": ["base", { at: { min: "md" } }], "text-md": ["base", {}], "hover:bg-ink": ["interactive", { state: { all: ["hover"] } }] }, not: ["rounded-md", "focus-visible:bg-ink"] },
    "14-brands-and-child-themes.ts:overTrue": { has: { "p-md": ["base", {}], "bg-ink": ["base", {}], "rounded-md": ["base", {}], "hover:bg-ink": ["interactive", { state: { all: ["hover"] } }], "active:bg-ink": ["interactive", { state: { all: ["active"] } }] }, not: ["hover:p-md", "hover:rounded-md", "text-md"] },
    "15-beast-mode.ts:default": { has: { "colors-control": ["base", {}], "borders-focus-ring": ["base", {}], "pressed:bg-ink": ["selected", { state: { all: ["pressed"] } }], "@card/md:gap-md": ["base", { container: { card: { min: "md" } } }], "lg:p-md": ["base", { at: { min: "lg" } }], "dark:bg-ink": ["base", { mode: { theme: "dark" } }], "size=sm:p-md": ["base", { mode: { size: "sm" } }], "group-hover:bg-ink": ["interactive", { within: { part: "group", state: { all: ["hover"] } } }] }, not: ["p-xs", "bg-white", "lg:bg-ink"] },
    "15-beast-mode.ts:child": { has: { "colors-control": ["base", {}], "borders-focus-ring": ["base", {}], "lg:bg-ink": ["base", { at: { min: "lg" } }], "hover:shadow-md": ["interactive", { state: { all: ["hover"] } }] }, not: ["md:bg-ink"] },
  };
  const bundled = fileURLToPath(new URL("./fixtures/utilities", import.meta.url));
  const corpus = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url)), fileURLToPath(new URL("../../../../scratch/subsystem-examples", import.meta.url))].find((c) => c !== undefined && existsSync(join(c, "utilities")));
  it.each([["the bundled copies", bundled], ...(corpus === undefined ? [] : [["the corpus", join(corpus, "utilities")]])])("%s: each step's themes build the rules the step names", async (_name, dir) => {
    const done: string[] = [];
    for (const f of readdirSync(dir!).filter((x) => /^\d\d-.*\.ts$/.test(x)).sort()) {
      const mod = (await import(/* @vite-ignore */ pathToFileURL(join(dir!, f)).href)) as R;
      for (const [name, t] of Object.entries<R>(mod)) {
        const at = `${f}:${name}`;
        done.push(at);
        const r = await build(structuredClone(t), NONE);
        expect(errors(r), at).toEqual([]);
        const want = WANT[at] ?? {};
        expect(notYet(r), at).toEqual([]);
        const rules = new Map(utilityRules(r.model).map((x) => [x.owner.name!, x] as const));
        for (const [n, [band, condition]] of Object.entries(want.has ?? {})) expect([rules.get(`df-${n}`)?.band, rules.get(`df-${n}`)?.condition], `${at} ${n}`).toEqual([band, condition]);
        for (const n of want.not ?? []) expect(rules.has(`df-${n}`), `${at} ${n}`).toBe(false);
        if (want.has === undefined) expect(rules.size, at).toBe(0);
      }
    }
    // a step or a theme added to the examples needs its own row
    expect(done.sort()).toEqual(Object.keys(WANT).sort());
  });
});
