// What an override of a part takes from the part's own rules, and the development warning that says so. Every claim is checked on the printed sheet with the cascade resolver (`cascade.ts`).
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { build } from "@refractkit/core/build";
import { local, ref } from "@refractkit/core";
import { validateSchema as validate } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { El, Sheet } from "./cascade.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Part = (props?: R | null, overrides?: R) => R;
type Helper = Part & { root: Part & { varies: R }; icon: Part };

const dirs: string[] = [];
const warnings: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  warnings.length = 0;
});
const spy = () => vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m.replace("[refract] ", "")));

/** The sheet as `cascade.ts` reads it: a property as a custom property (`background-color` as the `background` it is a longhand of), a pseudo-class as an attribute, a container query as a media query, a class with no escapes. */
const readable = (text: string): string =>
  text
    .replace(/\\(.)/g, "_")
    .replace(/([{;]\s*)([a-z][a-z-]*):/g, "$1--p-$2:")
    .replace(/--p-background-color:/g, "--p-background:")
    .replace(/(?<![:\w-]):(hover|focus-visible|focus|active|disabled|checked|first-child)\b/g, "[data-is-$1]")
    .replace(/@container/g, "@media");

interface Made { files: Record<string, string>; helpers: [module: Helper, data: Helper]; manifest: R; sheet: Sheet; dir: string }
const made = async (theme: R, component = "button"): Promise<Made> => {
  const r = await build(structuredClone(theme) as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const files = r.outputs["css"] as Record<string, string>;
  const dir = mkdtempSync(join(tmpdir(), "refract-override-warning-"));
  dirs.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const load = async (path: string): Promise<R> => (await import(pathToFileURL(join(dir, path)).href)) as R;
  const manifest = JSON.parse(r.files["manifest.json"] as string) as R;
  return { files, dir, manifest, helpers: [(await load(`components/${component}.js`))["default"], (await load("_runtime.js"))["createHelpers"](manifest).components[component]] as unknown as [Helper, Helper], sheet: parseSheets(readable(files["theme.css"]!)) };
};
/** A property's value on an element that a helper's result is spread on. `is`: the states and attributes it is in; `media`: the queries that hold; `around`: the elements around it. */
const valueOf = (m: Made, result: R, property: string, is: string[] = [], media: string[] = [], around: El[] = []): string | undefined => {
  const { className, ...attrs } = result;
  const on = Object.fromEntries(is.map((x) => (x.includes("=") ? (x.split("=") as [string, string]) : [`data-is-${x}`, ""])));
  const el: El = { classes: (className as string).split(" ").map((c) => c.replace(/[^\w-]/g, "_")), attrs: { ...attrs, ...on } };
  return resolve(m.sheet, [{ attrs: {} }, ...around, el], { media: ["(hover: hover)", ...media] }).get(`--p-${property}`);
};
/** The warnings of one call, from the module and from the manifest's data: the same ones. */
const said = (m: Made, call: (helper: Helper) => unknown): string[] => {
  spy();
  const [a, b] = m.helpers.map((h) => (call(h), warnings.splice(0)));
  expect(b).toEqual(a);
  return a!;
};

const BASE: R = {
  breakpoints: { md: 768, lg: 1024 },
  colors: { ink: "#0e1117", surface: "#ffffff", brand: "#6d28d9", deep: "#4c1d95", soft: "#ede9fe" },
  layout: { spacing: { sm: 8, md: 16, lg: 24 } },
  utilities: { spacing: { at: ["md"] }, colors: { states: ["hover", "data-state=open"] } },
};
const MD = "(width >= 768px)";
const LG = "(width >= 1024px)";
const button = (b: R, more: R = {}): R => ({ ...BASE, ...more, components: { button: b } });
const bg = (c: string): R => ({ background: ref(`colors.${c}`) });
/** A colour token as the sheet has it. */
const colour = (m: Made, name: string): string | undefined => resolve(m.sheet, [{ attrs: {} }], { media: [] }).get(`--df-color-${name}`);

describe("what an override takes from the part, one case each", () => {
  it("1. a state of the base band is lost, and named; hover is later, survives, and is not", async () => {
    const m = await made(button({ css: bg("brand"), when: [{ if: { data: { state: "open" } }, css: bg("soft") }, { if: { state: "hover" }, css: bg("deep") }] }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual(['button.root: this backgroundColor replaces the part\'s own for data-state=open too; write backgroundColor: { "base": "surface", "data-state=open": ... }']);
    const [b] = m.helpers;
    expect(valueOf(m, b(), "background", ["data-state=open"])).toBe(colour(m, "soft"));
    const over = b({}, { backgroundColor: "surface" });
    expect(valueOf(m, over, "background", ["data-state=open"])).toBe(colour(m, "surface"));
    expect(valueOf(m, over, "background", ["hover"])).toBe(colour(m, "deep"));
  });
  it("1. stated by the override, nothing is lost and nothing is said", async () => {
    const m = await made(button({ css: bg("brand"), when: [{ if: { data: { state: "open" } }, css: bg("soft") }] }));
    expect(said(m, (b) => b({}, { backgroundColor: { base: "surface", "data-state=open": "ink" } }))).toEqual([]);
  });
  it("1. a hover override also beats active, in the same band; pressed is later and survives", async () => {
    const m = await made(button({ css: bg("brand"), when: [{ if: { state: "active" }, css: bg("soft") }, { if: { state: "pressed" }, css: bg("deep") }] }));
    expect(said(m, (b) => b({}, { backgroundColor: { hover: "surface" } }))).toEqual(["button.root: this backgroundColor replaces the part's own for active too; the theme has no backgroundColor class for active: list it in utilities, or change button in the theme"]);
    const over = m.helpers[0]({}, { backgroundColor: { hover: "surface" } });
    expect(valueOf(m, over, "background", ["active"])).toBe(colour(m, "soft"));
    expect(valueOf(m, over, "background", ["hover", "active"])).toBe(colour(m, "surface"));
    expect(valueOf(m, over, "background", ["hover", "aria-pressed=true"])).toBe(colour(m, "deep"));
  });
  it("1. a shorthand against a longhand: padding takes paddingInline's value", async () => {
    const m = await made(button({ css: { padding: 8, paddingInline: 12 }, when: [{ if: { data: { state: "open" } }, css: { paddingInline: 20 } }] }));
    expect(said(m, (b) => b({}, { padding: "lg" }))).toEqual(["button.root: this padding replaces the part's own for data-state=open too; the theme has no padding class for data-state=open: list it in utilities, or change button in the theme"]);
    expect(said(m, (b) => b({}, { marginInline: "lg", paddingBlock: "lg" }))).toEqual([]);
  });
  it("2. a variable that hover sets: the hover is lost to a base override", async () => {
    const m = await made(button({ vars: { bg: ref("colors.brand") }, css: { background: local("bg") }, when: [{ if: { state: "hover" }, vars: { bg: ref("colors.deep") } }] }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual(['button.root: this backgroundColor replaces the part\'s own for hover (set through --df-button-bg) too; write backgroundColor: { "base": "surface", "hover": ... }']);
    expect(valueOf(m, m.helpers[0](), "background", ["hover"])).toBe(colour(m, "deep"));
    expect(valueOf(m, m.helpers[0]({}, { backgroundColor: "surface" }), "background", ["hover"])).toBe(colour(m, "surface"));
  });
  it("3. a value by width is lost at that width", async () => {
    const m = await made(button({ css: { padding: ref("layout.spacing.sm") }, when: [{ if: { at: "md" }, css: { padding: ref("layout.spacing.md") } }, { if: { at: "lg" }, css: { padding: 40 } }] }));
    expect(said(m, (b) => b({}, { padding: "lg" }))).toEqual(['button.root: this padding replaces the part\'s own for md, lg too; write padding: { "base": "lg", "md": ... }; the theme has no padding class for lg: list it in utilities, or change button in the theme']);
    expect(valueOf(m, m.helpers[0](), "padding", [], [MD])).not.toBe(valueOf(m, m.helpers[0](), "padding"));
    expect(valueOf(m, m.helpers[0]({}, { padding: "lg" }), "padding", [], [MD, LG])).toBe(valueOf(m, m.helpers[0]({}, { padding: "lg" }), "padding"));
  });
  it("4. an axis: a pointer to it", async () => {
    const m = await made(button({ css: { padding: 4, ...bg("brand") }, axes: { kind: { solid: {}, soft: { css: bg("soft") } }, size: { sm: {}, lg: { css: { padding: 12 } } } } }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual(["button.root: this backgroundColor replaces the part's own; button changes backgroundColor by kind; to recolour it, use kind or add a value"]);
    expect(said(m, (b) => b({}, { padding: "lg" }))).toEqual(["button.root: this padding replaces the part's own; button changes padding by size; to change it, use size or add a value"]);
    expect(valueOf(m, m.helpers[0]({ kind: "soft" }), "background")).toBe(colour(m, "soft"));
    expect(valueOf(m, m.helpers[0]({ kind: "soft" }, { backgroundColor: "surface" }), "background")).toBe(colour(m, "surface"));
  });
});

describe("the other ways a part varies a property", () => {
  it("a variable that another part sets under a state, and by an axis", async () => {
    const m = await made(button({ axes: { kind: { $part: "root", solid: {}, soft: { vars: { ink: ref("colors.soft") } } } }, parts: { root: { vars: { ink: ref("colors.brand") }, when: [{ if: { state: "hover" }, vars: { ink: ref("colors.deep") } }] }, icon: { css: { color: local("ink") } } } }));
    expect(said(m, (b) => b.icon({}, { color: "surface" }))).toEqual(["button.icon: this color replaces the part's own for within(root/hover) (set through --df-button-ink) too; the theme has no color class for within(root/hover): list it in utilities, or change button in the theme; button changes color by kind; to recolour it, use kind or add a value"]);
    const [b] = m.helpers;
    const root = (is: R = {}): El => ({ classes: ["df-button"], attrs: is as Record<string, string> });
    for (const is of [{ "data-is-hover": "" }, { "data-df-button-kind": "soft" }]) {
      expect(valueOf(m, b.icon(), "color", [], [], [root(is)])).not.toBe(valueOf(m, b.icon(), "color", [], [], [root()]));
      expect(valueOf(m, b.icon({}, { color: "surface" }), "color", [], [], [root(is)])).toBe(colour(m, "surface"));
    }
  });
  it("an axis that fixes a mode the token varies by", async () => {
    const m = await made(button({ css: bg("tone"), axes: { kind: { solid: {}, danger: { sets: { tone: "danger" } } } } }, { modes: { tone: ["accent", "danger"] }, colors: { ...BASE["colors"], tone: { base: "#6d28d9", modes: { tone: { danger: "#b91c1c" } } } } }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual(["button.root: this backgroundColor replaces the part's own; button changes backgroundColor by kind; to recolour it, use kind or add a value"]);
    const [b] = m.helpers;
    expect(valueOf(m, b({ kind: "danger" }), "background")).not.toBe(valueOf(m, b(), "background"));
    expect(valueOf(m, b({ kind: "danger" }, { backgroundColor: "surface" }), "background")).toBe(colour(m, "surface"));
  });
  it("a responsive axis is the axis, with no width of its own; a pseudo-element is another box", async () => {
    const m = await made(button({ axes: { size: { $responsive: ["md"], sm: {}, lg: { css: { padding: 12 } } } }, css: { padding: 4 }, pseudo: { before: { css: { content: '""', color: ref("colors.ink") }, when: [{ if: { state: "hover" }, css: { color: ref("colors.deep") } }] } } }));
    expect(said(m, (b) => b({ size: { base: "sm", md: "lg" } }, { padding: "lg", color: "surface" }))).toEqual(["button.root: this padding replaces the part's own; button changes padding by size; to change it, use size or add a value"]);
  });
});

describe("what stays quiet", () => {
  const quiet = button(
    { css: { ...bg("brand"), padding: 8, borderRadius: 4, fontSize: 14, width: 40 }, axes: { kind: { solid: {}, soft: { css: { color: ref("colors.ink") } } } }, when: [{ if: { state: "hover" }, css: bg("deep") }, { if: { state: "disabled" }, css: { opacity: 0.5, ...bg("soft") } }] },
    { borders: { radius: { md: 8 } }, typography: { fontSize: { lg: 20 } }, utilities: { ...BASE["utilities"], colors: { states: ["hover", "disabled"] }, sizing: true, radii: true, typography: true } },
  );
  it("spacing, size, radius and type the part does not vary; a background whose only other values are later states", async () => {
    const m = await made(quiet);
    for (const o of [{ padding: "lg" }, { padding: { base: "lg", md: "sm" } }, { paddingInline: "lg" }, { width: "full" }, { borderRadius: "md" }, { fontSize: "lg" }, { backgroundColor: "surface" }]) expect(said(m, (b) => b({}, o)), JSON.stringify(o)).toEqual([]);
    const over = m.helpers[0]({}, { backgroundColor: "surface" });
    expect(valueOf(m, over, "background")).toBe(colour(m, "surface"));
    expect(valueOf(m, over, "background", ["hover"])).toBe(colour(m, "deep"));
    expect(valueOf(m, over, "background", ["disabled"])).toBe(colour(m, "soft"));
  });
  it("a disabled override: the part's hover is not printed for a disabled button, so nothing is lost", async () => {
    const m = await made(quiet);
    expect(said(m, (b) => b({}, { backgroundColor: { disabled: "surface" } }))).toEqual([]);
    expect(valueOf(m, m.helpers[0](), "background", ["disabled", "hover"])).toBe(colour(m, "soft"));
  });
  it("an override with no class, a className, an instance, and no override", async () => {
    const m = await made(button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } } }));
    expect(said(m, (b) => b({ kind: "soft", className: "x" }, { instance: "y" }))).toEqual([]);
    expect(said(m, (b) => b({}, { backgroundColor: "nope" }))).toEqual([expect.stringContaining('backgroundColor takes no "nope"')]);
    expect(said(m, (b) => b())).toEqual([]);
  });
  it("once per part and property", async () => {
    const m = await made(button({ css: { ...bg("brand"), padding: 4 }, axes: { kind: { solid: {}, soft: { css: { ...bg("soft"), padding: 8 } } } } }));
    expect(said(m, (b) => (b({}, { backgroundColor: "surface" }), b({ kind: "soft" }, { backgroundColor: "ink", padding: "lg" })))).toHaveLength(2);
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual([]);
  });
  it("in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const m = await made(button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } } }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual([]);
    expect(m.helpers[0].root.varies).toEqual({});
  });
  it("a production bundle holds neither the warning nor its data", async () => {
    const { rollup } = await import("rollup");
    const terser = (await import("@rollup/plugin-terser")).default as unknown as () => import("rollup").Plugin;
    const m = await made(button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } } }));
    for (const file of ["components/button.js", "_runtime.js"]) {
      const bundle = await rollup({ input: "\0entry", plugins: [{ name: "entry", resolveId: (id: string) => (id === "\0entry" ? id : null), load: (id: string) => (id === "\0entry" ? `export { ${file === "_runtime.js" ? "createHelpers" : "default"} } from ${JSON.stringify(join(m.dir, file))};` : null) }, { name: "define", transform: (code: string) => code.replaceAll("process.env.NODE_ENV", '"production"') }, terser()] });
      const { code } = (await bundle.generate({ format: "es" })).output[0];
      for (const text of ["replaces", "recolour", ".loses", "overridden", "said"]) expect(code, `${file}: ${text}`).not.toContain(text);
    }
  });
});

describe("the list is the cascade's", () => {
  /** Every condition the parts below use: what puts an element in it. */
  const FACTORS: R = {
    hover: "hover", "focus-visible": "focus-visible", active: "active", disabled: "disabled", pressed: "aria-pressed=true", "data-state=open": "data-state=open", first: "first-child", md: MD, lg: LG, "@card/md": "df-card (width >= 440px)", dark: "data-df-theme=dark", kind: "data-df-button-kind=soft",
  };
  const THEME: R = {
    ...BASE,
    containers: { card: { sizes: { md: 440 } } },
    colors: { ...BASE["colors"], night: ["#fafafa", "#101010"] },
    utilities: { colors: { include: { properties: ["backgroundColor", "color", "borderColor"] }, states: ["hover", "focusVisible", "active", "disabled", "pressed", "data-state=open", "first"], modes: ["dark"], at: ["md", "lg"], containers: ["card/md"] } },
    components: {
      button: {
        vars: { edge: "#000001", ink: "#000002" },
        css: { background: "#100000", borderColor: local("edge"), color: "#200000" },
        axes: { kind: { solid: {}, soft: { css: { background: "#100001" }, vars: { edge: "#000003" } } } },
        when: [
          { if: { state: "hover" }, css: { background: "#100002" }, vars: { edge: "#000004" } },
          { if: { state: "focusVisible" }, css: { background: "#100003" } },
          { if: { state: "active" }, css: { background: "#100004" }, vars: { edge: "#000005" } },
          { if: { state: "disabled" }, css: { background: "#100005", color: local("ink") }, vars: { edge: "#000006" } },
          { if: { state: "pressed" }, css: { background: "#100006", borderColor: "#300000" }, vars: { edge: "#000007", ink: "#000008" } },
          { if: { data: { state: "open" } }, css: { background: "#100007", color: "#200001" } },
          { if: { at: "md" }, css: { color: "#200002" }, vars: { edge: "#000009" } },
          { if: { at: "lg" }, css: { color: "#200003" } },
        ],
      },
    },
  };
  const SECOND: R = {
    ...THEME,
    components: {
      button: {
        vars: { edge: "#000001", ink: local("edge") },
        css: { background: "#100000", color: local("ink"), borderColor: "#300000" },
        axes: { kind: { solid: {}, soft: { css: { background: "#100001" }, vars: { edge: "#000003" } } } },
        when: [
          { if: { state: { any: ["hover", "focusVisible"] } }, css: { background: "#100002" } },
          { if: { state: "first" }, css: { background: "#100003" }, vars: { edge: "#000004" } },
          { if: { mode: { theme: "dark" } }, css: { borderColor: "#300001" } },
          { if: { container: { card: "md" } }, css: { background: "#100005", borderColor: "#300002" }, vars: { edge: "#000005" } },
          { if: { axis: { kind: "soft" }, state: "hover" }, css: { borderColor: "#300003", background: "#100006" } },
        ],
      },
    },
  };
  it.each([
    ["states, widths, an axis, variables", THEME, ["hover", "focus-visible", "active", "disabled", "pressed", "data-state=open", "md", "lg", "kind"]],
    ["a list of states, a mode, a container, a variable through a variable", SECOND, ["hover", "focus-visible", "first", "dark", "@card/md", "kind"]],
  ])("%s: for each override condition a value is listed when some element has it without the override and loses it with it, and only then", async (_, theme, on) => {
    const m = await made(theme);
    const [b] = m.helpers;
    spy();
    const surface = colour(m, "surface");
    const props = m.manifest["components"]["button"]["parts"]["root"]["styles"]["properties"] as R;
    const at = (o: R, set: string[], property: string): string | undefined => {
      const f = set.map((x) => FACTORS[x] as string);
      return valueOf(m, b({}, o), property, f.filter((x) => !x.endsWith(")")), f.filter((x) => x.endsWith(")")));
    };
    // every element: each subset of the conditions (from lg up it is from md up too)
    const all = Array.from({ length: 2 ** on.length }, (_, i) => on.filter((_, j) => (i >> j) & 1)).filter((s) => !s.includes("lg") || s.includes("md"));
    for (const [css_, property] of [["background", "backgroundColor"], ["border-color", "borderColor"], ["color", "color"]] as const) {
      const none = new Map(all.map((s) => [s.join(), at({}, s, css_)]));
      const listed = (props[css_]["overridden"]?.["loses"] ?? []) as R[];
      for (const when of ["base", ...on.filter((x) => x !== "kind")]) {
        const real = on.filter((x) => {
          if (x === when) return false;
          return all.some((s) => {
            const less = s.filter((y) => y !== x);
            if (!s.includes(x) || (when !== "base" && !less.includes(when)) || !none.has(less.join()) || none.get(s.join()) === none.get(less.join())) return false;
            const o = { [property]: { [when]: "surface" } };
            return at(o, s, css_) === surface && at(o, less, css_) === surface;
          });
        });
        expect(listed.filter((x) => x["under"].includes(when)).map((x) => x["condition"] ?? x["axis"]).sort(), `${property} under ${when}`).toEqual(real.sort());
      }
    }
  }, 120_000);
});

describe("the manifest", () => {
  it("holds what the module does, and fits its schema; a theme without utilities has neither", async () => {
    const theme = button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } }, when: [{ if: { state: "hover" }, css: bg("deep") }, { if: { at: "md" }, css: bg("ink") }] });
    const m = await made(theme);
    // under hover the part's own hover shows, not the axis or the width
    const lost = { by: ["backgroundColor"], loses: [{ condition: "md", under: ["base", "data-state=open"] }, { axis: "kind", under: ["base", "md", "data-state=open"] }] };
    expect(m.helpers[0].root.varies["background"]).toEqual(["hover", "kind", lost]);
    expect(m.manifest["components"]["button"]["parts"]["root"]["styles"]["properties"]["background"]["overridden"]).toEqual(lost);
    const schema = JSON.parse(readFileSync(new URL("../../refract/schema/manifest.v1.schema.json", import.meta.url), "utf8")) as R;
    expect(validate(schema, m.manifest)).toEqual([]);
    const { utilities: _u, ...bare } = theme;
    void _u;
    const none = await made(bare);
    expect(none.helpers[0].root.varies).toEqual({ background: ["hover", "kind"] });
    expect(JSON.stringify(none.manifest)).not.toContain('"overridden"');
  });
});
