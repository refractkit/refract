// What an override of a part takes from the part's own rules, and the development warning that says so. Every claim is checked on the printed sheet with the cascade resolver (`cascade.ts`).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { build } from "@refractkit/core/build";
import { local, ref } from "@refractkit/core";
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
/** The warnings of one call of the module's helper. The helper from the manifest's data does not know what a part varies, and says nothing of it. */
const said = (m: Made, call: (helper: Helper) => unknown): string[] => {
  spy();
  const [a, b] = m.helpers.map((h) => (call(h), warnings.splice(0)));
  expect(b).toEqual(a!.filter((x) => x.includes("takes no")));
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

const open = (css_: R): R => ({ if: { data: { state: "open" } }, css: css_ });

describe("what an override takes from the part, one case each", () => {
  it("a state of the base band is lost, and named; hover is later, survives, and is not", async () => {
    const m = await made(button({ css: bg("brand"), when: [open(bg("soft")), { if: { state: "hover" }, css: bg("deep") }] }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual(['button.root: backgroundColor "surface" also replaces the part\'s own at data-state=open; to keep it, write backgroundColor: { "base": "surface", "data-state=open": ... }']);
    const [b] = m.helpers;
    expect(valueOf(m, b(), "background", ["data-state=open"])).toBe(colour(m, "soft"));
    const over = b({}, { backgroundColor: "surface" });
    expect(valueOf(m, over, "background", ["data-state=open"])).toBe(colour(m, "surface"));
    expect(valueOf(m, over, "background", ["hover"])).toBe(colour(m, "deep"));
  });
  it("the base of a map warns too, and the advice keeps what the map has", async () => {
    const m = await made(button({ css: bg("brand"), when: [open(bg("soft"))] }));
    expect(said(m, (b) => b({}, { backgroundColor: { base: "surface", hover: "ink" } }))).toEqual(['button.root: backgroundColor "surface" also replaces the part\'s own at data-state=open; to keep it, write backgroundColor: { "base": "surface", "hover": "ink", "data-state=open": ... }']);
  });
  it("a shorthand against a longhand: padding takes paddingInline's value; with no class for the condition the theme is the place", async () => {
    const m = await made(button({ css: { padding: 8, paddingInline: 12 }, when: [open({ paddingInline: 20 })] }));
    expect(said(m, (b) => b({}, { padding: "lg" }))).toEqual(['button.root: padding "lg" also replaces the part\'s own at data-state=open; change it in the theme instead']);
    expect(said(m, (b) => b({}, { marginInline: "lg", paddingBlock: "lg" }))).toEqual([]);
  });
  it("a variable that hover sets: the hover is lost", async () => {
    const m = await made(button({ vars: { bg: ref("colors.brand") }, css: { background: local("bg") }, when: [{ if: { state: "hover" }, vars: { bg: ref("colors.deep") } }] }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual(['button.root: backgroundColor "surface" also replaces the part\'s own at hover (it comes through --df-button-bg); to keep it, write backgroundColor: { "base": "surface", "hover": ... }']);
    expect(valueOf(m, m.helpers[0](), "background", ["hover"])).toBe(colour(m, "deep"));
    expect(valueOf(m, m.helpers[0]({}, { backgroundColor: "surface" }), "background", ["hover"])).toBe(colour(m, "surface"));
  });
  it("a value by width is lost at that width", async () => {
    const m = await made(button({ css: { padding: ref("layout.spacing.sm") }, when: [{ if: { at: "md" }, css: { padding: ref("layout.spacing.md") } }, { if: { at: "lg" }, css: { padding: 40 } }] }));
    expect(said(m, (b) => b({}, { padding: "lg" }))).toEqual(['button.root: padding "lg" also replaces the part\'s own at md, lg; to keep it, write padding: { "base": "lg", "md": ... }; for lg, change it in the theme instead']);
    expect(valueOf(m, m.helpers[0](), "padding", [], [MD])).not.toBe(valueOf(m, m.helpers[0](), "padding"));
    expect(valueOf(m, m.helpers[0]({}, { padding: "lg" }), "padding", [], [MD, LG])).toBe(valueOf(m, m.helpers[0]({}, { padding: "lg" }), "padding"));
  });
  it("a variable set from lg up is not lost where the part's own value from md up hides it", async () => {
    const m = await made(button({ vars: { pad: "4px" }, css: { padding: local("pad") }, when: [{ if: { at: "lg" }, vars: { pad: "6px" } }, { if: { at: "md" }, css: { padding: 20 } }] }));
    expect(said(m, (b) => b({}, { padding: "lg" }))).toEqual(['button.root: padding "lg" also replaces the part\'s own at md; to keep it, write padding: { "base": "lg", "md": ... }']);
    expect(valueOf(m, m.helpers[0](), "padding", [], [MD, LG])).toBe(valueOf(m, m.helpers[0](), "padding", [], [MD]));
  });
  it("a mode is named by its value", async () => {
    const m = await made(button({ css: bg("brand"), when: [{ if: { mode: { theme: "dark" } }, css: bg("deep") }] }, { colors: { ...BASE["colors"], night: ["#fafafa", "#101010"] } }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual(['button.root: backgroundColor "surface" also replaces the part\'s own at dark; change it in the theme instead']);
  });
  it("an axis: the value shows for all of it, unless the call passes the axis", async () => {
    const m = await made(button({ css: { padding: 4, ...bg("brand") }, axes: { kind: { solid: {}, soft: { css: bg("soft") } }, size: { sm: {}, lg: { css: { padding: 12 } } } } }));
    expect(said(m, (b) => b({ kind: "soft" }, { backgroundColor: "ink" }))).toEqual([]);
    expect(said(m, (b) => b({ size: "lg" }, { backgroundColor: "surface" }))).toEqual(['button.root: backgroundColor "surface" now shows for every kind; to use it again, add a value to kind in the theme']);
    expect(said(m, (b) => b({}, { padding: "lg" }))).toEqual(['button.root: padding "lg" now shows for every size; to use it again, add a value to size in the theme']);
    expect(valueOf(m, m.helpers[0]({ kind: "soft" }), "background")).toBe(colour(m, "soft"));
    expect(valueOf(m, m.helpers[0]({ kind: "soft" }, { backgroundColor: "surface" }), "background")).toBe(colour(m, "surface"));
  });
  it("a state and an axis: the state is told whether or not the axis is passed", async () => {
    const theme = button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } }, when: [open(bg("deep"))] });
    const state = 'button.root: backgroundColor "surface" also replaces the part\'s own at data-state=open; to keep it, write backgroundColor: { "base": "surface", "data-state=open": ... }';
    const m = await made(theme);
    expect(said(m, (b) => b({ kind: "soft" }, { backgroundColor: "surface" }))).toEqual([state]);
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual([`${state}; it now shows for every kind; to use it again, add a value to kind in the theme`]);
  });
});

describe("the other ways a part varies a property", () => {
  it("a variable that another part sets under a state, and by an axis", async () => {
    const m = await made(button({ axes: { kind: { $part: "root", solid: {}, soft: { vars: { ink: ref("colors.soft") } } } }, parts: { root: { vars: { ink: ref("colors.brand") }, when: [{ if: { state: "hover" }, vars: { ink: ref("colors.deep") } }] }, icon: { css: { color: local("ink") } } } }));
    expect(said(m, (b) => b.icon({}, { color: "surface" }))).toEqual(['button.icon: color "surface" also replaces the part\'s own at hover on root (it comes through --df-button-ink); change it in the theme instead; it now shows for every kind; to use it again, add a value to kind in the theme']);
    const [b] = m.helpers;
    const root = (is: R = {}): El => ({ classes: ["df-button"], attrs: is as Record<string, string> });
    for (const is of [{ "data-is-hover": "" }, { "data-df-button-kind": "soft" }]) {
      expect(valueOf(m, b.icon(), "color", [], [], [root(is)])).not.toBe(valueOf(m, b.icon(), "color", [], [], [root()]));
      expect(valueOf(m, b.icon({}, { color: "surface" }), "color", [], [], [root(is)])).toBe(colour(m, "surface"));
    }
  });
  it("an axis that fixes a mode the token varies by", async () => {
    const m = await made(button({ css: bg("tone"), axes: { kind: { solid: {}, danger: { sets: { tone: "danger" } } } } }, { modes: { tone: ["accent", "danger"] }, colors: { ...BASE["colors"], tone: { base: "#6d28d9", modes: { tone: { danger: "#b91c1c" } } } } }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual(['button.root: backgroundColor "surface" now shows for every kind; to use it again, add a value to kind in the theme']);
    const [b] = m.helpers;
    expect(valueOf(m, b({ kind: "danger" }), "background")).not.toBe(valueOf(m, b(), "background"));
    expect(valueOf(m, b({ kind: "danger" }, { backgroundColor: "surface" }), "background")).toBe(colour(m, "surface"));
  });
  it("a responsive axis is the axis, with no width of its own; a pseudo-element is another box", async () => {
    const m = await made(button({ axes: { size: { $responsive: ["md"], sm: {}, lg: { css: { padding: 12 } } } }, css: { padding: 4 }, pseudo: { before: { css: { content: '""', color: ref("colors.ink") }, when: [open({ color: ref("colors.deep") })] } } }));
    expect(said(m, (b) => b({}, { padding: "lg", color: "surface" }))).toEqual(['button.root: padding "lg" now shows for every size; to use it again, add a value to size in the theme']);
    expect(said(m, (b) => b({ size: { base: "sm", md: "lg" } }, { padding: "md" }))).toEqual([]);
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
  it("an override under a condition, whatever it replaces", async () => {
    const m = await made(button({ css: bg("brand"), when: [{ if: { state: "active" }, css: bg("soft") }, open(bg("deep"))] }));
    expect(said(m, (b) => b({}, { backgroundColor: { hover: "surface" } }))).toEqual([]);
    expect(valueOf(m, m.helpers[0]({}, { backgroundColor: { hover: "surface" } }), "background", ["hover", "active"])).toBe(colour(m, "surface"));
  });
  it("a condition the call states: in the same map, or through the properties that cover the loss together", async () => {
    const m = await made(button({ css: { ...bg("brand"), padding: 8 }, when: [open(bg("soft")), { if: { at: "md" }, css: { paddingInline: 20 } }] }));
    expect(said(m, (b) => b({}, { backgroundColor: { base: "surface", "data-state=open": "ink" } }))).toEqual([]);
    expect(said(m, (b) => b({}, { padding: "lg", paddingInline: { md: "sm" } }))).toEqual([]);
    expect(said(m, (b) => b({}, { padding: "lg", paddingLeft: { md: "sm" }, paddingRight: { md: "sm" } }))).toEqual([]);
    // one side of two, another condition, another property, a value with no class: not covered
    for (const o of [{ paddingLeft: { md: "sm" } }, { paddingInline: "sm" }, { paddingBlock: { md: "sm" } }, { paddingInline: { md: "nope" } }]) {
      const fresh = await made(button({ css: { padding: 8 }, when: [{ if: { at: "md" }, css: { paddingInline: 20 } }] }));
      expect(said(fresh, (b) => b({}, { padding: "lg", ...o }))[0], JSON.stringify(o)).toContain('padding "lg" also replaces the part\'s own at md');
    }
  });
  it("an override with no class, a className, an instance, and no override", async () => {
    const m = await made(button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } } }));
    expect(said(m, (b) => b({ className: "x" }, { instance: "y" }))).toEqual([]);
    expect(said(m, (b) => b({}, { backgroundColor: "nope" }))).toEqual([expect.stringContaining('backgroundColor takes no "nope"')]);
    expect(said(m, (b) => b())).toEqual([]);
  });
  it("once per part, property and what is lost: a later call that loses something else is told", async () => {
    const m = await made(button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } }, when: [open(bg("deep")), { if: { data: { state: "busy" } }, css: bg("ink") }] }));
    expect(said(m, (b) => (b({ kind: "soft" }, { backgroundColor: "surface" }), b({ kind: "solid" }, { backgroundColor: "ink" })))).toHaveLength(1);
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual([expect.stringContaining("for every kind")]);
    expect(said(m, (b) => b({ kind: "soft" }, { backgroundColor: { base: "surface", "data-state=open": "ink" } }))).toEqual([expect.stringContaining("own at data-state=busy; change it")]);
  });
  it("in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const m = await made(button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } } }));
    expect(said(m, (b) => b({}, { backgroundColor: "surface" }))).toEqual([]);
    expect(m.helpers[0].root.varies).toEqual({});
  });
  it("a production bundle of a one-button app is byte for byte the one without the warning", async () => {
    const { rollup } = await import("rollup");
    const terser = (await import("@rollup/plugin-terser")).default as unknown as () => import("rollup").Plugin;
    const m = await made(button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } } }));
    /** The code as it is with the warning taken out: its function, its call, what the call hands over and the module that fills its list. */
    const without = (code: string): string => {
      const out = code
        .replace(/export const varied =[^\n]*\n/, "")
        .replace(", varied }", " }")
        .replace("return varied.set(\"button\", {", "return {")
        .replace("}).get(\"button\");", "};")
        .replace(/const said = [^]*?\n};\n/, "")
        .replace(/\n[^\n]*warnLost\(who[^\n]*/, "")
        .replace("overrideClasses([component, part, props], ", "overrideClasses(`${component}.${part}`, ")
        .replaceAll("${who[0]}.${who[1]}", "${who}");
      expect(out).not.toMatch(/warnLost|said\.|who\[|varied\./);
      return out;
    };
    const bundled = async (change: (code: string) => string): Promise<string> => {
      const app = `import button from ${JSON.stringify(join(m.dir, "components/button.js"))}; console.log(button({ kind: "soft" }, { backgroundColor: "surface" }));`;
      const bundle = await rollup({ input: "\0entry", plugins: [{ name: "entry", resolveId: (id: string) => (id === "\0entry" ? id : null), load: (path: string) => (path === "\0entry" ? app : null) }, { name: "define", transform: (code: string) => change(code).replaceAll("process.env.NODE_ENV", '"production"') }, terser()] });
      return (await bundle.generate({ format: "es" })).output[0].code;
    };
    const code = await bundled((x) => x);
    expect(code).toBe(await bundled(without));
    for (const text of ["replaces", "now shows", ".loses", "said"]) expect(code, text).not.toContain(text);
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
  ])("%s: for an override with no condition a value is listed when some element has it without the override and loses it with it, and only then", async (_, theme, on) => {
    const m = await made(theme);
    const [b] = m.helpers;
    spy();
    const surface = colour(m, "surface");
    const at = (o: R, set: string[], property: string): string | undefined => {
      const f = set.map((x) => FACTORS[x] as string);
      return valueOf(m, b({}, o), property, f.filter((x) => !x.endsWith(")")), f.filter((x) => x.endsWith(")")));
    };
    // every element: each subset of the conditions (from lg up it is from md up too)
    const all = Array.from({ length: 2 ** on.length }, (_, i) => on.filter((_, j) => (i >> j) & 1)).filter((s) => !s.includes("lg") || s.includes("md"));
    for (const [css_, property] of [["background", "backgroundColor"], ["border-color", "borderColor"], ["color", "color"]] as const) {
      const none = new Map(all.map((s) => [s.join(), at({}, s, css_)]));
      const real = on.filter((x) =>
        all.some((s) => {
          const less = s.filter((y) => y !== x);
          if (!s.includes(x) || !none.has(less.join()) || none.get(s.join()) === none.get(less.join())) return false;
          const o = { [property]: "surface" };
          return at(o, s, css_) === surface && at(o, less, css_) === surface;
        }),
      );
      const listed = (b.root.varies[css_]["loses"] ?? []) as R[];
      expect(listed.map((x) => x["condition"] ?? x["axis"]).sort(), property).toEqual(real.sort());
    }
  }, 120_000);
});

describe("where the list is", () => {
  it("in the module, by name; the manifest has none of it, and a theme without utilities keeps its plain lists", async () => {
    const theme = button({ css: bg("brand"), axes: { kind: { solid: {}, soft: { css: bg("soft") } } }, when: [{ if: { state: "hover" }, css: bg("deep") }, { if: { at: "md" }, css: bg("ink") }] });
    const m = await made(theme);
    expect(m.helpers[0].root.varies).toEqual({ background: { on: ["hover", "kind"], to: { backgroundColor: ["backgroundColor"] }, loses: [{ condition: "md" }, { axis: "kind" }] } });
    expect(m.files["_runtime.d.ts"]).toContain("readonly varies: Readonly<Record<string, Varies | readonly string[]>>;");
    const { utilities: _u, ...bare } = theme;
    void _u;
    const none = await made(bare);
    expect(none.helpers[0].root.varies).toEqual({ background: ["hover", "kind"] });
    expect(m.manifest["components"]).toEqual(none.manifest["components"]);
  });
});
