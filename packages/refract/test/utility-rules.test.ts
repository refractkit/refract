// M2.5.T1.S3 (step 113): utilities as rules (ADR 0007 decisions 1, 4, 6; ADR 0002 decision 13; ADR 0004 decision 7). Each class a family prints, plain and under each prefix it
// lists, is one `Rule` owned by `{ kind: "utility" }`, in its band (the env layer for an accessibility env), ranked among the utilities: key tuple, refinements, shorthand first, name.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import type { Rule, ThemeModel } from "../src/adapter";
import { build } from "../src/build";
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
    expect(u.length).toBeGreaterThan(0);
    expect(new Set(u.map((x) => x.band))).toEqual(new Set(["base", "interactive"]));
    expect(u.find((x) => x.owner.name === "df-p-md")!.condition).toEqual({});
    expect(u.find((x) => x.owner.name === "df-hover:bg-accent")!.condition).toEqual({ state: { all: ["hover"] } });
  });

  it("declarations: a keyword's value, a negative as calc(-1 * …), a CSS function around the token, a compound short's two properties, implied declarations", async () => {
    const r = await build({ layout: { spacing: SPACING, sizes: { page: 1152 } }, borders: { width: { thick: 2 } }, effects: { blur: { sm: 4 } }, utilities: { spacing: true, sizing: true, borders: true, filters: true } }, NONE);
    expect(errors(r)).toEqual([]);
    const u = byName(r.model);
    const lit = (value: string) => ({ kind: "literal", value: { kind: "string", value } });
    const css = (text: string) => ({ kind: "literal", value: { kind: "css", text } });
    expect(u("w-full").declarations.map((d) => [d.property, d.value])).toEqual([["width", lit("100%")]]);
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

describe("3. what is built and what is not yet", () => {
  it("utilities gives no build.not-yet; mode and group- prefixes give one per family and the rest builds; keep and mixins warn at their keys", async () => {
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
    expect(notYet(r)).toEqual(["utilities.colors", "utilities.spacing", "utilities.mixins", "utilities.keep"]); // document order
    const m = r.messages.find((x) => x.path === "utilities.colors")!;
    expect([m.level, m.problem]).toEqual(["warning", "mode and group- prefixes on utilities is not supported yet (arrives in a later 0.2 release)"]);
    const u = byName(r.model);
    expect(u("hover:bg-ink").band).toBe("interactive");
    expect(u("md:p-md").condition).toEqual({ at: { min: "md" } });
    expect(utilityRules(r.model).some((x) => /size|group/.test(x.owner.name!))).toBe(false);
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
  it("utilities: false gets one note and no utility rules; absent means printed; skip: [\"utilities\"] leaves them out with the skip note", async () => {
    const t = { colors: COLORS, layout: { spacing: SPACING }, utilities: true };
    const r = await build(t, { prefix: "df", adapters: [{ use: make("none", { utilities: false }) }, { use: make("all") }, { use: make("skips"), skip: ["utilities"] }] } as never);
    expect(errors(r)).toEqual([]);
    expect(Object.keys(r.outputs).sort()).toEqual(["all", "none", "skips"]);
    const total = utilityRules(r.model).length;
    expect(total).toBeGreaterThan(0);
    expect(seen).toEqual({ none: 0, all: total, skips: 0 });
    const notes = r.messages.filter((m) => m.code === "adapter.skipped");
    expect(notes.map((m) => [m.level, m.path, m.problem])).toEqual([
      ["note", "adapters[0]", `the adapter none prints no utilities, so the instance none leaves out ${total} utility rules`],
      ["note", "adapters[2]", `the instance skips leaves out what its skip names: ${total} rules (utilities)`],
    ]);
  });
});

// ---- the reference corpus (read-only, in the notes repo): every utilities step builds with no error
describe("5. the utilities steps of the examples corpus", () => {
  const candidates = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url)), fileURLToPath(new URL("../../../../scratch/subsystem-examples", import.meta.url))];
  const corpus = candidates.find((c) => c !== undefined && existsSync(join(c, "utilities")));
  (corpus ? it : it.skip)("each step's themes build: no error, utility rules (but step 13's mixins), no build.not-yet for utilities", async () => {
    const files = readdirSync(join(corpus!, "utilities")).filter((f) => /^\d\d-.*\.ts$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(15);
    for (const f of files) {
      const mod = (await import(/* @vite-ignore */ pathToFileURL(join(corpus!, "utilities", f)).href)) as R;
      for (const [name, t] of Object.entries<R>(mod)) {
        const r = await build(structuredClone(t), NONE);
        expect(errors(r), `${f}:${name}`).toEqual([]);
        expect(notYet(r), `${f}:${name}`).not.toContain("utilities");
        // step 13 lists mixins alone: mixins as classes are not built yet (a warning at utilities.mixins)
        if (!notYet(r).includes("utilities.mixins")) expect(utilityRules(r.model).length, `${f}:${name}`).toBeGreaterThan(0);
      }
    }
  });
});
