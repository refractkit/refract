// Step 145a (M1.T5.S5 part 1): the selector printers for state, aria, axis, data, mode and has, against the golden button and by hand.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import type { Condition, Context, Rule } from "@theme-registry/refract/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { printPartRule, type PrintedSelector } from "../src/selectors.ts";
import { selectorItems, specificityOf } from "../src/specificity.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ws = (s: string): string => s.replace(/\s+/g, " ").trim();
const key = (p: PrintedSelector): string => `${p.wrappers.join(" > ")}|${ws(p.selector)}`;
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
/** The rules of a stylesheet with the at-rules around each (outermost first, layers left out), for those in `layer`'s test. */
function goldenRules(text: string, layerOk: (layer: string) => boolean): PrintedSelector[] {
  const out: PrintedSelector[] = [];
  postcss.parse(text).walkRules((rule) => {
    const wrappers: string[] = [];
    let layer = "";
    for (let at = rule.parent; at && at.type !== "root"; at = at.parent) {
      const a = at as postcss.AtRule;
      if (a.name === "layer") layer = a.params;
      else wrappers.unshift(`@${a.name} ${a.params}`);
    }
    if (layerOk(layer)) out.push({ selector: rule.selector, wrappers });
  });
  return out;
}
const partRules = (rules: readonly Rule[], path: string): Rule[] => rules.filter((r) => r.owner.kind === "part" && r.owner.path === path);

describe("the golden button (acceptance 1 and 2)", () => {
  it("prints the selectors and wrappers of every part rule of button.css, env.parts included", async () => {
    const r = await build(await worked(), { prefix: "df", adapters: ["css"] } as never, { adapters: { css } });
    const rules = partRules(r.model!.rules, "components.button");
    const printed: PrintedSelector[] = [];
    const withinOrEnv: Rule[] = [];
    for (const rule of rules) {
      const p = printPartRule(rule, r.model!.context, "df");
      if (p === undefined) withinOrEnv.push(rule);
      else printed.push(...p);
    }
    const expected = goldenRules(readFileSync(golden("expected", "css-components", "components", "button.css"), "utf8"), () => true);
    // one rule of the golden is not a part rule of the model: the forced-colors fix, which an adapter option derives (ADR 0004 decision 7); the icon's `within` read prints (T5.S6)
    const within = expected.filter((e) => e.wrappers.includes("@media (forced-colors: active)"));
    expect(within.map(key)).toEqual(["@media (forced-colors: active)|.df-button:where(:focus-visible)"]);
    expect(withinOrEnv).toEqual([]);
    expect(printed.map(key)).toContain("@media (hover: hover)|:where(.df-button:hover:not(:disabled, [disabled], [aria-disabled=\"true\"])) .df-button-icon");
    const want = expected.filter((e) => !within.includes(e)).map(key).sort();
    expect(want.filter((k) => k.includes("prefers-reduced-motion"))).toHaveLength(2);
    expect(printed.map(key).sort()).toEqual(want);
    for (const p of printed) expect(specificityOf(p.selector)).toEqual([0, 1, 0]);
  });
});

describe("the extras golden (acceptance 2)", () => {
  it("every part rule of its components prints a selector and wrappers of expected/theme.css, per component", async () => {
    const dir = golden("extras", "theme", "extras.ts");
    const theme = (await import(pathToFileURL(dir).href)).default as R;
    const r = await build(theme, { prefix: "ex", adapters: [] } as never);
    const expected = goldenRules(readFileSync(golden("extras", "expected", "theme.css"), "utf8"), (l) => /^refract\.(base|interactive|selected|invalid-disabled|env)\.(parts|instances)$/.test(l));
    const comps = [...new Set(r.model!.rules.filter((x) => x.owner.kind === "part").map((x) => x.owner.path.replace(/^components\./, "")))];
    const lines: string[] = [];
    for (const c of comps) {
      // not part rules of the model: a `within` read (T5.S6) and a responsive axis's per-breakpoint attribute rules (`data-ex-badge-size-md`, derived from the axis, not in `model.rules`); a rule holding a `mode` prints its
      // declarations through generated variables (T5.S8), so the golden has no selector for it
      const notRules = (e: PrintedSelector): boolean => /\[data-ex-[a-z-]+-(sm|md|lg|xl)=/.test(e.selector);
      const printed = partRules(r.model!.rules, `components.${c}`).filter((x) => x.condition.mode === undefined).flatMap((x) => printPartRule(x, r.model!.context, "ex") ?? []);
      const mine = expected.filter((e) => !notRules(e)).filter((e) => new RegExp(`(^|[( ])\\.ex-${c}([^\\w-]|$)`).test(e.selector) || new RegExp(`^\\.ex-${c}-`).test(e.selector));
      const want = new Set(mine.map(key));
      const got = new Set(printed.map(key));
      lines.push(`${c}: printed ${got.size}, golden ${want.size}, missing ${[...want].filter((k) => !got.has(k)).join(" ; ")}, extra ${[...got].filter((k) => !want.has(k)).join(" ; ")}`);
    }
    console.log(lines.join("\n"));
    for (const l of lines) expect(l).toMatch(/missing , extra $/);
  });
});

// a context with an extended core state, an alias and two axes, from a real build
const theme = {
  format: 2,
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  containers: { card: { sizes: { sm: 320, md: 480 } } },
  states: { open: [{ data: { state: "open" } }], busy: [{ aria: "busy" }, { data: "loading" }, { state: "hover" }] },
  components: { b: { axes: { kind: ["solid", "soft"], size: ["sm", "md"] }, parts: { root: {}, icon: {} } } },
};
const ctx = async (): Promise<Context> => (await build(theme as never, { adapters: [] } as never)).model!.context;
const rule = (condition: Condition, part = "root"): Rule => ({ owner: { kind: "part", path: "components.b" }, part, condition, band: "base", order: 0, tier: 0, declarations: [], source: "x" }) as unknown as Rule;
const print = async (condition: Condition, part?: string): Promise<PrintedSelector[] | undefined> => printPartRule(rule(condition, part), await ctx(), "df");

describe("the printers", () => {
  it("the part class: the root and another part", async () => {
    expect(await print({})).toEqual([{ selector: ".df-b", wrappers: [] }]);
    expect(await print({}, "icon")).toEqual([{ selector: ".df-b-icon", wrappers: [] }]);
  });
  it("Q496 and Q884 from built themes: an any holding hover prints two items, disabled negated on the hover half only; an alias too", async () => {
    const built = async (state: R | string) => {
      const r = await build({ ...theme, components: { b: { css: { color: "red" }, states: { disabled: { css: { opacity: 0.5 } } }, when: [{ if: { state }, css: { color: "blue" } }] } } } as never, { adapters: [] } as never);
      if (r.model === undefined) throw new Error(JSON.stringify(r.messages.filter((m) => m.level === "error").map((m) => m.problem)));
      const found = partRules(r.model!.rules, "components.b").find((x) => x.condition.state !== undefined && !(x.condition.state.all ?? []).includes("disabled"));
      return printPartRule(found!, r.model!.context, "df");
    };
    const NOT = ':not(:disabled, [disabled], [aria-disabled="true"])';
    expect(await built({ any: ["hover", "checked"] })).toEqual([
      { selector: ".df-b:where(:checked, [aria-checked=\"true\"])", wrappers: [] },
      { selector: `.df-b:where(:hover${NOT})`, wrappers: ["@media (hover: hover)"] },
    ]);
    expect(await built({ any: ["active", "checked"] })).toEqual([{ selector: `.df-b:where(:active${NOT}, :checked, [aria-checked="true"])`, wrappers: [] }]);
    expect(await built("busy")).toEqual([
      { selector: ".df-b:where([aria-busy=\"true\"], [data-loading])", wrappers: [] },
      { selector: `.df-b:where(:hover${NOT})`, wrappers: ["@media (hover: hover)"] },
    ]);
  });
  it("an own hover with not: disabled (set by core) negates the whole compound", async () => {
    expect(await print({ state: { all: ["hover"], not: ["disabled"] } })).toEqual([{ selector: ".df-b:where(:hover:not(:disabled, [disabled], [aria-disabled=\"true\"]))", wrappers: ["@media (hover: hover)"] }]);
  });
  it("a core state a theme extends prints its native members and the added ones", async () => {
    expect(await print({ state: { all: ["open"] } })).toEqual([{ selector: ".df-b:where([open], :popover-open, [data-state=\"open\"])", wrappers: [] }]);
  });
  it("an alias prints its members, a state member expands, and hover inside it is the media half", async () => {
    expect(await print({ state: { all: ["busy"] } })).toEqual([
      { selector: ".df-b:where([aria-busy=\"true\"], [data-loading])", wrappers: [] },
      { selector: ".df-b:where(:hover)", wrappers: ["@media (hover: hover)"] },
    ]);
  });
  it("C20b: several-member states next to other keys are `:is()` compounds, a one-member state stays bare, an any is one `:is()`", async () => {
    expect(await print({ state: { all: ["checked", "disabled"] }, axis: { kind: "soft" } })).toEqual([
      { selector: ".df-b:where([data-df-b-kind=\"soft\"]:is(:checked, [aria-checked=\"true\"]):is(:disabled, [disabled], [aria-disabled=\"true\"]))", wrappers: [] },
    ]);
    expect(await print({ state: { all: ["pressed"] }, axis: { kind: "soft" } })).toEqual([{ selector: ".df-b:where([data-df-b-kind=\"soft\"][aria-pressed=\"true\"])", wrappers: [] }]);
    expect(await print({ state: { any: ["checked", "pressed"] }, axis: { kind: "soft" } })).toEqual([{ selector: ".df-b:where([data-df-b-kind=\"soft\"]:is(:checked, [aria-checked=\"true\"], [aria-pressed=\"true\"]))", wrappers: [] }]);
    expect(await print({ state: { any: ["checked", "pressed"] } })).toEqual([{ selector: ".df-b:where(:checked, [aria-checked=\"true\"], [aria-pressed=\"true\"])", wrappers: [] }]);
  });
  it("C10's key order: data, aria, axis, state, `:dir()`, has, then the negation", async () => {
    expect(await print({ data: { a: "" }, aria: { current: "page" }, axis: { kind: "soft" }, state: { all: ["pressed"], not: ["disabled"] }, env: [{ dir: "rtl" }], has: { part: "b.icon", state: { all: ["pressed"] } } } as Condition)).toEqual([
      { selector: ".df-b:where([data-a][aria-current=\"page\"][data-df-b-kind=\"soft\"][aria-pressed=\"true\"]:dir(rtl):has(.df-b-icon[aria-pressed=\"true\"]):not(:disabled, [disabled], [aria-disabled=\"true\"]))", wrappers: [] },
    ]);
  });
  it("an on/off axis (values [true]) is on when present and not false", async () => {
    const r = await build({ format: 2, components: { sw: { axes: { on: [true] }, css: { color: "red" }, when: [{ if: { axis: { on: true } }, css: { color: "blue" } }] } } } as never, { adapters: [] } as never);
    if (r.model === undefined) throw new Error(JSON.stringify(r.messages.filter((m) => m.level === "error").map((m) => m.problem)));
      const found = partRules(r.model!.rules, "components.sw").find((x) => x.condition.axis !== undefined)!;
    expect(printPartRule(found, r.model!.context, "df")).toEqual([{ selector: ".df-sw:where([data-df-sw-on]:not([data-df-sw-on=\"false\"]))", wrappers: [] }]);
  });
  it("the axis default is the attribute absent or equal; another value is the attribute", async () => {
    expect(await print({ axis: { kind: "solid" } })).toEqual([{ selector: ".df-b:where(:not([data-df-b-kind]), [data-df-b-kind=\"solid\"])", wrappers: [] }]);
    expect(await print({ axis: { kind: "soft" } })).toEqual([{ selector: ".df-b:where([data-df-b-kind=\"soft\"])", wrappers: [] }]);
  });
  it("data: a name with a value and a bare name; aria: a value", async () => {
    expect(await print({ data: { state: "open" } })).toEqual([{ selector: ".df-b:where([data-state=\"open\"])", wrappers: [] }]);
    expect(await print({ data: { active: "" } })).toEqual([{ selector: ".df-b:where([data-active])", wrappers: [] }]);
    expect(await print({ aria: { current: "page" } })).toEqual([{ selector: ".df-b:where([aria-current=\"page\"])", wrappers: [] }]);
  });
  it("a rule holding a mode returns undefined (modes print through variables, T5.S8)", async () => {
    expect(await print({ mode: { theme: "dark" } })).toBeUndefined();
    expect(await print({ mode: { dense: true }, state: { all: ["checked"] } })).toBeUndefined();
  });
  it("a pseudo-element box is (0,1,1), a part box (0,1,0)", async () => {
    const box = (await print({ pseudo: "before", state: { all: ["pressed"] } }))![0]!;
    expect(box.selector).toBe(".df-b:where([aria-pressed=\"true\"])::before");
    expect(specificityOf(box.selector)).toEqual([0, 1, 1]);
    expect(specificityOf((await print({ state: { all: ["pressed"] } }))![0]!.selector)).toEqual([0, 1, 0]);
    expect((await print({ pseudo: "before" }))![0]!.selector).toBe(".df-b::before");
  });
  it("has: with a part, without one (the component's root), another component's part, with its own keys", async () => {
    expect(await print({ has: { part: "b.icon", state: { all: ["checked"] } } })).toEqual([{ selector: ".df-b:where(:has(.df-b-icon:is(:checked, [aria-checked=\"true\"])))", wrappers: [] }]);
    expect(await print({ has: { state: { all: ["focusVisible"] } } })).toEqual([{ selector: ".df-b:where(:has(.df-b:focus-visible))", wrappers: [] }]);
    expect(await print({ has: { part: "card.root", aria: { expanded: "true" } } })).toEqual([{ selector: ".df-b:where(:has(.df-card[aria-expanded=\"true\"]))", wrappers: [] }]);
    expect(await print({ has: { part: "b.icon", axis: { size: "md" } } })).toEqual([{ selector: ".df-b:where(:has(.df-b-icon[data-df-b-size=\"md\"]))", wrappers: [] }]);
  });
  it("a hover inside a has puts the rule in the media", async () => {
    expect(await print({ has: { state: { all: ["hover"] } } })).toEqual([{ selector: ".df-b:where(:has(.df-b:hover))", wrappers: ["@media (hover: hover)"] }]);
  });
  it("an empty prefix drops the segment", async () => {
    expect(printPartRule(rule({ axis: { kind: "soft" } }), await ctx(), "")).toEqual([{ selector: ".b:where([data-b-kind=\"soft\"])", wrappers: [] }]);
  });
  // T5.S6: the read forms (ADR 0004 decision 4), with core's descriptor on the rule
  const read = (condition: Condition, r: R, part = "icon"): Rule => ({ ...rule(condition, part), read: r }) as unknown as Rule;
  const P = { form: "plain", excludeDisabled: false };
  const C = { form: "chain", depth: 2, excludeDisabled: false };
  it("within: the plain form", async () => {
    expect(printPartRule(read({ within: { part: "b.root", axis: { kind: "soft" } } }, P), await ctx(), "df")).toEqual([{ selector: ':where(.df-b[data-df-b-kind="soft"]) .df-b-icon', wrappers: [] }]);
  });
  it("within: the child chain at depth 2 and 3, then the plain fallback", async () => {
    const w = { within: { part: "b.root", axis: { kind: "soft" } } } as Condition;
    const S = ':where(.df-b[data-df-b-kind="soft"])';
    expect(printPartRule(read(w, C), await ctx(), "df")![0]!.selector).toBe(
      `${S} > .df-b-icon, ${S} > :where(:not(.df-b)) > .df-b-icon, ${S} .df-b-icon:where(:not(.df-b > .df-b-icon, .df-b > :where(:not(.df-b)) > .df-b-icon))`,
    );
    const three = printPartRule(read(w, { ...C, depth: 3 }), await ctx(), "df")![0]!.selector;
    expect(three.split(", ").length).toBe(4 + 2);
    expect(three).toContain(`${S} > :where(:not(.df-b)) > :where(:not(.df-b)) > .df-b-icon`);
  });
  it("within: hover with the disabled exclusion, in the hover media; the reader's own keys stay in its :where()", async () => {
    expect(printPartRule(read({ within: { part: "b.root", state: { all: ["hover"] } }, axis: { size: "md" } } as Condition, { ...P, excludeDisabled: true }), await ctx(), "df")).toEqual([
      { selector: ':where(.df-b:hover:not(:disabled, [disabled], [aria-disabled="true"])) .df-b-icon:where([data-df-b-size="md"])', wrappers: ["@media (hover: hover)"] },
    ]);
  });
  it("within: hover on both sides keeps every combination (Q496 over two sides)", async () => {
    const sel = async (sub: R, own: R) => printPartRule(read({ within: { part: "b.root", state: sub }, state: own } as Condition, P), await ctx(), "df")!.map((x) => `${x.wrappers.join(" ")}|${x.selector}`);
    expect(await sel({ all: ["hover"] }, { any: ["hover", "focusVisible"] })).toEqual(["@media (hover: hover)|:where(.df-b:hover) .df-b-icon:where(:hover, :focus-visible)"]);
    expect(await sel({ any: ["hover", "focusWithin"] }, { all: ["hover"] })).toEqual(["@media (hover: hover)|:where(.df-b:hover) .df-b-icon:where(:hover), :where(.df-b:focus-within) .df-b-icon:where(:hover)"]);
    expect(await sel({ any: ["hover", "focusWithin"] }, { any: ["hover", "focusVisible"] })).toEqual([
      "|:where(.df-b:focus-within) .df-b-icon:where(:focus-visible)",
      "@media (hover: hover)|:where(.df-b:hover) .df-b-icon:where(:hover, :focus-visible), :where(.df-b:focus-within) .df-b-icon:where(:hover)",
    ]);
  });
  it("within: the exclusion negates only the pointer alternatives (Q887)", async () => {
    expect(printPartRule(read({ within: { part: "b.root", state: { any: ["hover", "checked"] } } } as Condition, { ...P, excludeDisabled: true }), await ctx(), "df")!.map((x) => x.selector)).toEqual([
      ':where(.df-b:is(:checked, [aria-checked="true"])) .df-b-icon',
      ':where(.df-b:hover:not(:disabled, [disabled], [aria-disabled="true"])) .df-b-icon',
    ]);
  });
  it("within: a part rule without core's descriptor throws", async () => {
    const c = await ctx();
    expect(() => printPartRule(rule({ within: { part: "b.root", state: { all: ["hover"] } } } as Condition, "icon"), c, "df")).toThrow(/read descriptor/);
  });
  it("within: a has inside the subject stays inside its :where() in every hop (P11)", async () => {
    const s = printPartRule(read({ within: { part: "b.root", has: { part: "b.icon", state: { all: ["checked"] } } } } as Condition, C, "root"), await ctx(), "df")![0]!.selector;
    expect(s.startsWith(":where(.df-b:has(.df-b-icon:is(:checked, [aria-checked=\"true\"]))) > .df-b, ")).toBe(true);
  });
  it("within: every item keeps (0,1,0), a pseudo-element (0,1,1)", async () => {
    const w = { within: { part: "b.root", state: { all: ["checked"] } } } as Condition;
    for (const x of printPartRule(read(w, C), await ctx(), "df")!) for (const i of selectorItems(x.selector)) expect(specificityOf(i)).toEqual([0, 1, 0]);
    for (const x of printPartRule(read({ ...w, pseudo: "before" } as Condition, C), await ctx(), "df")!) for (const i of selectorItems(x.selector)) expect(specificityOf(i)).toEqual([0, 1, 1]);
  });
  it("at: min, max (exclusive), min and max, only (to the next breakpoint, the widest and up)", async () => {
    const w = async (at: R) => (await print({ at } as Condition))![0]!.wrappers;
    expect(await w({ min: "md" })).toEqual(["@media (width >= 768px)"]);
    expect(await w({ max: "md" })).toEqual(["@media (width < 768px)"]);
    expect(await w({ min: "sm", max: "lg" })).toEqual(["@media (640px <= width < 1024px)"]);
    expect(await w({ only: "md" })).toEqual(["@media (768px <= width < 1024px)"]);
    expect(await w({ only: "lg" })).toEqual(["@media (width >= 1024px)"]);
  });
  it("container: the name takes the prefix, sizes in px; an empty prefix is the plain name", async () => {
    expect(await print({ container: { card: { min: "md" } } } as Condition, "icon")).toEqual([{ selector: ".df-b-icon", wrappers: ["@container df-card (width >= 480px)"] }]);
    expect(await print({ container: { card: { max: "md" } } } as Condition)).toEqual([{ selector: ".df-b", wrappers: ["@container df-card (width < 480px)"] }]);
    expect(printPartRule(rule({ container: { card: { only: "sm" } } } as Condition), await ctx(), "")).toEqual([{ selector: ".b", wrappers: ["@container card (320px <= width < 480px)"] }]);
  });
  it("env: the media spellings, :dir inside the where, two env keys, and the wrapper order", async () => {
    expect(await print({ env: ["reduced-motion"] })).toEqual([{ selector: ".df-b", wrappers: ["@media (prefers-reduced-motion: reduce)"] }]);
    for (const [e, m] of [["motion-safe", "(prefers-reduced-motion: no-preference)"], ["forced-colors", "(forced-colors: active)"], ["more-contrast", "(prefers-contrast: more)"], ["print", "print"]] as const)
      expect((await print({ env: [e] }))![0]!.wrappers).toEqual([`@media ${m}`]);
    expect(await print({ env: [{ dir: "rtl" }] })).toEqual([{ selector: ".df-b:where(:dir(rtl))", wrappers: [] }]);
    expect(await print({ env: ["print", { dir: "ltr" }] })).toEqual([{ selector: ".df-b:where(:dir(ltr))", wrappers: ["@media print"] }]);
    expect(await print({ env: ["forced-colors", "print"] })).toEqual([{ selector: ".df-b", wrappers: ["@media (forced-colors: active)", "@media print"] }]);
    expect(await print({ at: { min: "md" }, container: { card: { min: "sm" } }, env: ["reduced-motion"], state: { all: ["hover"] } } as Condition)).toEqual([
      { selector: ".df-b:where(:hover)", wrappers: ["@media (hover: hover)", "@media (width >= 768px)", "@container df-card (width >= 320px)", "@media (prefers-reduced-motion: reduce)"] },
    ]);
  });
});

// ---- the reference examples: no throw; counts are in the progress file
describe("145a: the examples print", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = dir ? describe : describe.skip;
  const files = dir ? ["components", "states"].flatMap((d) => readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
  const counts = { printed: 0, undefinedOut: 0, files: 0, notWithin: 0, notZeroOneZero: [] as string[] };
  suite("built for real", () => {
    it.each(files)("%s", async (rel) => {
      const t = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R)["default"];
      const r = await build(structuredClone(t), { adapters: [] } as never);
      if (r.model === undefined) return;
      counts.files++;
      for (const x of r.model.rules.filter((x) => x.owner.kind === "part")) {
        const p = printPartRule(x, r.model.context, "df");
        if (p === undefined) {
          counts.undefinedOut++;
          if (x.condition.mode === undefined) counts.notWithin++;
        }
        else {
          counts.printed += p.length;
          for (const x2 of p) for (const i of selectorItems(x2.selector)) if (specificityOf(i).join() !== (i.includes("::") ? "0,1,1" : "0,1,0")) counts.notZeroOneZero.push(i);
        }
      }
    });
    it("counts", () => {
      console.log("145a counts", JSON.stringify(counts));
      expect(counts.notZeroOneZero).toEqual([]);
      expect(counts.notWithin).toBe(0);
    });
  });
});
