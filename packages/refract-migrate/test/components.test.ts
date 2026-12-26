// Step 217 (M1.T7.S9): 0.1 recipes → 0.2 mixins and components, by the axis map. The fixture `components.json` is a theme 0.1 builds (checked with 0.1's dist when it was written); `components.axes.json`
// is its map, given as `--axes` would give it.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { migrate } from "../src/index.ts";
import type { AxisMap } from "../src/index.ts";

const fixture = (name: string): Record<string, unknown> => JSON.parse(readFileSync(`${__dirname}/fixtures/0.1/${name}`, "utf8")) as Record<string, unknown>;
const errorsOf = async (raw: unknown): Promise<string[]> => {
  const r = await build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
  return r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
};
type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("components (217)", () => {
  const theme = fixture("components.json");
  const axes = fixture("components.axes.json") as AxisMap;
  const r = migrate(theme, { axes });
  const c = (r.raw as Dict)["components"] as Dict;

  it("migrates the fixture to a theme that builds, with nothing 217 covers left unmigrated", async () => {
    expect(await errorsOf(r.raw)).toEqual([]);
    // (the breakpoints are written since step 221)
    expect(r.items.filter((i) => i.kind === "unmigrated").map((i) => i.path)).toEqual([]);
  });

  it("writes each domain recipe as a mixin, its fields as css with ref()", () => {
    const raw = r.raw as Dict;
    expect(raw["colors"]["mixins"]["solid"]["brand"]).toEqual({ css: { background: { ref: "colors.brand" }, color: { ref: "colors.white" } }, states: { hover: { css: { background: { ref: "colors.ink" } } } } });
    expect(raw["layout"]["mixins"]["padding"]["button"]).toEqual({ css: { paddingBlock: { ref: "layout.spacing.sm" }, paddingInline: { ref: "layout.spacing.lg" } } });
    expect(raw["colors"]["recipes"]).toBeUndefined();
  });

  it("a root with sm/lg variants and a base class: a size axis whose default is md, each value's composition its own", () => {
    const b = c["button"];
    // each value holds its own content (ADR 0004 decision 1, Q1274): no `when` entry for a single axis value
    const size = b["axes"]["size"];
    expect(size["$default"]).toBe("md");
    expect(size["md"]).toEqual({ use: ["colors.mixins.solid.brand", "typography.mixins.button.md", "layout.mixins.padding.button"] });
    expect(size["sm"]).toEqual({ use: ["colors.mixins.solid.brand", "typography.mixins.button.sm", "layout.mixins.padding.button"], css: { padding: "4px" } });
    expect(size["lg"]["css"]).toEqual({ padding: "12px" });
    const root = b["parts"]["root"];
    expect(root["use"]).toBeUndefined();
    expect((root["when"] ?? []).filter((w: Dict) => "size" in (w["if"]?.["axis"] ?? {}))).toEqual([]);
    // a value keeps only its delta: cursor equals the base's and is dropped from sm
    expect(size["sm"]["css"]["cursor"]).toBeUndefined();
  });

  it("a modifier recipe is an on/off axis on its part", () => {
    const b = c["button"];
    expect(b["axes"]["square"]).toEqual([true]);
    expect(b["parts"]["root"]["when"]).toContainEqual({ if: { axis: { square: true } }, css: { aspectRatio: "1" } });
    expect(b["parts"]["square"]).toBeUndefined();
  });

  it("three rootless alternatives are a root axis, what they share hoisted to the root", () => {
    const a = c["alert"];
    expect(a["axes"]["tone"]).toEqual({ $default: "info", info: { css: { background: "#eeeeff" } }, warning: { css: { background: "#ffee99" } }, danger: { css: { background: "#ffdddd" } } });
    expect(a["css"]).toEqual({ display: "flex", padding: "8px" });
    expect(a["when"]).toBeUndefined();
    expect(r.rewrites["hoist"]).toBeGreaterThan(0);
  });

  it("a base variant is renamed plain; the default names the base class", () => {
    expect(c["chip"]["axes"]["look"]).toEqual({ $default: "standard", standard: {}, plain: { css: { color: "black" } }, subtle: { css: { color: "gray" } } });
  });

  it("disabled and aria-disabled with equal declarations are one entry; one state written twice is one entry; each counted", () => {
    const states = c["button"]["parts"]["root"]["states"];
    expect(states["disabled"]).toEqual({ css: { opacity: "0.5" } });
    expect(states["hover"]).toEqual({ css: { outline: "none", transform: "translateY(-1px)" } });
    expect(r.rewrites["merge"]).toBe(2);
    expect(r.items.filter((i) => i.kind === "overlap")).toEqual([]);
  });

  it("an instances recipe is an instance part; responsive is at; a mode block is if mode; fromModes is an axis", () => {
    expect(c["rail"]["parts"]["item"]).toEqual({ instance: "button", css: { marginBlockStart: "auto" } });
    expect(c["button"]["parts"]["root"]["when"]).toContainEqual({ if: { at: "md" }, css: { gap: "8px" } });
    expect(c["step"]["when"]).toEqual([{ if: { mode: { size: "sm" } }, css: { padding: "4px" } }]);
    expect(c["tabs"]["axes"]["density"]).toEqual({ $default: "plain", plain: {}, compact: { css: { gap: "2px" } } });
    expect(c["tabs"]["when"]).toBeUndefined();
  });

  it("a within read is 0.2's within on the ancestor part (220a)", () => {
    const t = { components: { recipes: { box: { root: { css: { display: "flex" } }, tick: { css: { opacity: "0" }, states: [{ has: "checked", within: "root", css: { opacity: "1" } }] } } } } };
    const out = migrate(t, { axes: { box: { root: "root" } } });
    expect(out.items.filter((i) => i.kind === "unmigrated" && String(i.path).startsWith("components"))).toEqual([]);
    expect(((out.raw as Dict)["components"]["box"]["parts"]["tick"])).toEqual({ css: { opacity: "0" }, when: [{ if: { within: { part: "root", has: { state: "checked" } } }, css: { opacity: "1" } }] });
  });

  it("the drafted map gives a theme that builds for the 0.1 fixtures", async () => {
    for (const f of ["reactSc.json", "statesTheme.json", "responsiveComponents.json"]) {
      const out = migrate(fixture(f));
      const comps = Object.keys(((out.raw as Dict)["components"] ?? {}) as Dict);
      expect(comps.length, f).toBeGreaterThan(0);
      const at = (e: string): string => e.slice(0, e.indexOf(": "));
      expect((await errorsOf(out.raw)).filter((e) => at(e).startsWith("components") || at(e).includes(".mixins")), f).toEqual([]);
      expect(out.items.filter((i) => i.kind === "unmigrated" && (String(i.path).startsWith("components") || String(i.path).includes("recipes"))), f).toEqual([]);
    }
  });

  it("a root axis default named by its 0.1 recipe takes the recipe's new name", () => {
    const out = migrate({ components: { recipes: { cards: { default: { css: { padding: "8px" } }, elevated: { css: { padding: "16px" } } } } } }, { axes: { cards: { rootAxis: { kind: ["default", "elevated"] }, rename: { default: "plain" }, defaults: { kind: "default" } } } });
    expect(((out.raw as Dict)["components"]["cards"]["axes"]["kind"])).toEqual({ $default: "plain", plain: { css: { padding: "8px" } }, elevated: { css: { padding: "16px" } } });
  });

  it("a mode only a component condition names is declared in modes (Q1213); one a token declares is not", async () => {
    const out = migrate({ components: { recipes: { step: { root: { css: { padding: "8px" }, states: [{ mode: "size.sm", css: { padding: "4px" } }] } } } } }, { axes: { step: { root: "root" } } });
    expect((out.raw as Dict)["modes"]).toEqual({ size: ["normal", "sm"] });
    expect(await errorsOf(out.raw)).toEqual([]);
    expect((r.raw as Dict)["modes"]).toBeUndefined();
  });

  describe("the review's fixes (Q1214–Q1218)", () => {
    const one = (recipes: Dict, map: Dict, extra: Dict = {}) => migrate({ ...extra, components: { recipes: { x: recipes } } }, { axes: { x: map } });
    const rootOf = (o: ReturnType<typeof migrate>): Dict => {
      const x = (o.raw as Dict)["components"]["x"];
      return x["parts"]?.["root"] ?? x;
    };

    it("query max reaches up to the next breakpoint (0.1's max-width: next − 0.02px); the last one has no condition", () => {
      const bps = { breakpoints: { sm: 576, md: 768, lg: 992 } };
      const o = one({ root: { css: { gap: "1px" }, responsive: [{ breakpoint: "md", query: "max", css: { gap: "2px" } }, { breakpoint: "lg", query: "max", css: { color: "red" } }] } }, { root: "root" }, bps);
      expect(rootOf(o)["when"]).toEqual([{ if: { at: { max: "lg" } }, css: { gap: "2px" } }]);
      expect(rootOf(o)["css"]).toEqual({ gap: "1px", color: "red" });
    });

    it("a recipe's own css over a field a variant replaces still wins (it moves with the fields)", () => {
      const o = migrate({ typography: { recipes: { b: { md: { fontWeight: "700" }, sm: { fontWeight: "700" } } } }, components: { recipes: { x: { root: { typography: "b.md", css: { fontWeight: "500", display: "flex" }, variants: { sm: { typography: "b.sm" } } } } } } }, { axes: { x: { root: "root", axes: { size: ["sm"] }, defaults: { size: "md" } } } });
      const r = rootOf(o);
      expect(r["css"]).toEqual({ display: "flex" });
      const size = ((o.raw as Dict)["components"]["x"]["axes"]["size"]) as Dict;
      expect(size["md"]).toEqual({ use: ["typography.mixins.b.md"], css: { fontWeight: "500" } });
      expect(size["sm"]).toEqual({ use: ["typography.mixins.b.sm"], css: { fontWeight: "500" } });
    });

    it("a field replaced under an on/off axis is listed (0.2 keeps the base's mixin under it)", () => {
      const o = migrate({ colors: { a: "#000", recipes: { solid: { brand: { background: "a" }, ghost: { color: "a" } } } }, components: { recipes: { x: { root: { colors: "solid.brand", variants: { ghost: { colors: "solid.ghost" } } } } } } }, { axes: { x: { root: "root", axes: { ghost: ["ghost"] } } } });
      expect(o.items.filter((i) => i.kind === "changed-winner").map((i) => i.fix)).toEqual([expect.stringMatching(/two-value axis/)]);
    });

    it("an axis of two values with no default gets plain, listed as a guess", async () => {
      const o = one({ root: { css: { display: "flex" }, variants: { sm: { css: { gap: "1px" } }, lg: { css: { gap: "3px" } } } } }, { root: "root", axes: { size: ["sm", "lg"] } });
      expect((o.raw as Dict)["components"]["x"]["axes"]["size"]).toEqual({ $default: "plain", plain: {}, sm: { css: { gap: "1px" } }, lg: { css: { gap: "3px" } } });
      expect(o.items.some((i) => i.kind === "axis-guess" && i.path === "components.x.axes.size")).toBe(true);
      expect(await errorsOf(o.raw)).toEqual([]);
    });

    it("a mode only a domain recipe names is declared too; a value a token table lacks is listed", async () => {
      const o = migrate({ colors: { a: "#000", recipes: { solid: { brand: { background: "a", states: [{ mode: "size.sm", background: "a" }] } } } } });
      expect((o.raw as Dict)["modes"]).toEqual({ size: ["normal", "sm"] });
      expect(await errorsOf(o.raw)).toEqual([]);
      const t = migrate({ layout: { spacing: { base: "8px", modes: [{ mode: "size.sm", base: "4px" }] } }, components: { recipes: { x: { root: { states: [{ mode: "size.lg", css: { gap: "1px" } }] } } } } }, { axes: { x: { root: "root" } } });
      expect(t.items.filter((i) => i.path === "modes.size").map((i) => i.kind)).toEqual(["unmigrated"]);
    });

    it("null on a variant's pseudo block is listed; merges inside a domain mixin are counted and reported", () => {
      const o = one({ root: { pseudo: { after: { css: { content: '""' } } }, variants: { bare: { pseudo: { after: null } } } } }, { root: "root", axes: { look: ["bare"] }, defaults: { look: "full" } });
      expect(o.items.some((i) => i.kind === "unmigrated" && /::after/.test(i.what))).toBe(true);
      const m = migrate({ colors: { a: "#000", b: "#fff", recipes: { s: { p: { background: "a", states: [{ state: "disabled", background: "a" }, { state: "aria-disabled", background: "b" }] } } } } });
      expect(m.rewrites["merge"]).toBe(1);
      expect(m.items.filter((i) => i.kind === "overlap").map((i) => i.path)).toEqual(["colors.mixins.s.p"]);
    });

    it("S55 item 5: pseudo range-thumb and range-track are listed with the globals.elements way, never carried or dropped silently", () => {
      const o = one({ root: { css: { appearance: "none" }, pseudo: { "range-thumb": { css: { background: "red" } }, "range-track": { css: { height: "4px" } }, after: { css: { content: '""' } } } } }, { root: "root" });
      const hit = o.items.filter((i) => i.kind === "unmigrated" && /range-(thumb|track)/.test(i.what));
      expect(hit).toHaveLength(2);
      expect(JSON.stringify(o.raw)).not.toContain("range-thumb");
      expect(JSON.stringify(o.raw)).toContain("after");
    });

    it("the delta drop compares with the merged base", () => {
      const o = one({ root: { states: [{ state: "hover", css: { outline: "none" } }, { state: "hover", css: { outline: "1px solid" } }], variants: { sm: { states: [{ state: "hover", css: { outline: "none" } }] } } } }, { root: "root", axes: { size: ["sm"] }, defaults: { size: "md" } });
      expect(((o.raw as Dict)["components"]["x"]["axes"]["size"]["sm"])["states"]["hover"]).toEqual({ css: { outline: "none" } });
    });

    it("a base entry targeted at a variant prints after the variant's own", () => {
      const o = one({ root: { states: [{ state: "hover", target: "sm", css: { color: "blue" } }], variants: { sm: { states: [{ state: "hover", css: { color: "black" } }] } } } }, { root: "root", axes: { size: ["sm"] }, defaults: { size: "md" } });
      expect(((o.raw as Dict)["components"]["x"]["axes"]["size"]["sm"])["states"]["hover"]).toEqual({ css: { color: "blue" } });
    });
  });

  it("is deterministic", () => {
    expect(JSON.stringify(migrate(theme, { axes }).raw)).toBe(JSON.stringify(r.raw));
  });
});
