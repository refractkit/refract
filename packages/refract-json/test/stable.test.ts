// Step 207 (M2.3.T6.S3): the package is stable. What is promised within 0.2.x is held here: the version, `unknown` and what names it, the shape of each kind's value by example (the shapes are the DTCG adapter's code: a change made for
// DTCG fails here first), the docs' reader skipping what it does not know, and a package that stands alone.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import { validateSchema } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R; // vitest runs in the package root
const run = async (theme: R, options: R = {}) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: "json", ...options }] } as never, { adapters: { json } });
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  const doc = JSON.parse(r.outputs["json"]!["theme.json"] as string) as R;
  expect(validateSchema(schema, doc)).toEqual([]);
  return doc;
};

describe("what stands in place of a value the build does not have", () => {
  const css = "calc(100% - 2px)";
  const theme = {
    external: { prefix: "par" },
    colors: { kw: "currentColor", kwAlias: { ref: "colors.kw" }, kwDerived: { ref: "colors.kw", modifiers: [{ alpha: 0.5 }] }, v: { var: "--host" }, vAlias: { ref: "colors.v" }, ext: { external: "brand" } },
    layout: { sizes: { c: css, cAlias: { ref: "layout.sizes.c" } } },
  };
  const names = {
    "colors.kw": { unknown: "keyword", keyword: "currentColor" },
    "colors.kwAlias": { unknown: "keyword", keyword: "currentColor" },
    "colors.kwDerived": { unknown: "keyword" },
    "colors.v": { unknown: "var", var: "--host" },
    "colors.vAlias": { unknown: "var", var: "--host" },
    "colors.ext": { unknown: "external" },
    "layout.sizes.c": { unknown: "css", css },
    "layout.sizes.cAlias": { unknown: "css", css },
  };
  it("says why, and names the variable, the CSS text or the keyword the token is; `derivation` is a derivation only", async () => {
    expect((await run(theme)).tokens).toEqual(names);
    const meta = (await run(theme, { meta: true })).tokens as R;
    for (const [path, want] of Object.entries(names)) expect(meta[path], path).toMatchObject(want);
    expect(Object.keys(meta).filter((p) => "derivation" in meta[p])).toEqual(["colors.kwDerived", "colors.v", "colors.ext"]); // a `{ var }` or `{ external }` is a node of the model, so `meta` shows it
  });
  it("the same in `values` and `responsive`", async () => {
    const t = (await run(
      { modes: { theme: ["light", "dark"] }, breakpoints: { md: 768, lg: 1024 }, colors: { m: { base: "#000000", modes: { theme: { dark: "currentColor" } } }, w: { base: "#000000", at: { md: "currentColor" } } }, layout: { sizes: { s: { base: 4, at: { md: css } }, follow: { ref: "layout.sizes.s" } } } },
      { modes: true },
    )).tokens as R;
    expect(t["colors.m"].values).toEqual([{ unknown: "keyword", keyword: "currentColor", in: [{ theme: "dark" }] }]);
    expect(t["colors.w"].responsive).toEqual([{ condition: { at: { min: "md" } }, unknown: "keyword", keyword: "currentColor" }]);
    expect(t["layout.sizes.s"].responsive).toEqual([{ condition: { at: { min: "md" } }, unknown: "css", css }]);
    // a token that reads it at a width it has no entry of its own for
    expect(t["layout.sizes.follow"].responsive).toEqual([{ condition: { at: { min: "md" } }, unknown: "css", css }]);
  });
  it("a value that only holds CSS text or a keyword says which, and names none", async () => {
    const t = (await run({ colors: { ink: "#000000", kw: "currentColor" }, effects: { shadow: { s: { offsetY: 1, blur: css, color: { ref: "colors.ink" } } }, gradient: { g: { type: "linear", angle: 90, stops: [{ color: { ref: "colors.kw" } }, { color: { ref: "colors.ink" } }] } } } })).tokens as R;
    expect(t["effects.shadow.s"]).toEqual({ unknown: "css" });
    expect(t["effects.gradient.g"]).toEqual({ unknown: "keyword" });
  });
});

describe("the shape of a value, by kind", () => {
  const colour = { colorSpace: "srgb", components: [0.2, 0.4, 0.6], alpha: 1, hex: "#336699" };
  const px = (value: number) => ({ value, unit: "px" });
  const ms = (value: number) => ({ value, unit: "ms" });
  const frames = [{ selector: "from", declarations: [{ opacity: 0 }] }, { selector: "to", declarations: [{ opacity: 1 }] }];
  /** kind, the token's path, its `value`. */
  const examples: [string, string, unknown][] = [
    ["color", "colors.ink", colour],
    ["length", "layout.sizes.px8", px(8)],
    ["length", "layout.sizes.rem", { value: 1.5, unit: "rem" }],
    ["length", "layout.sizes.pct", { value: 50, unit: "%" }],
    ["length", "layout.sizes.auto", "auto"],
    ["ratio", "layout.aspectRatio.video", "16/9"],
    ["ratio", "layout.aspectRatio.one", 1],
    ["fontFamily", "typography.fontFamily", ["Inter", "sans-serif"]],
    ["fontWeight", "typography.fontWeight.b", 700],
    ["fontWeight", "typography.fontWeight.w", "bolder"],
    ["lineHeight", "typography.lineHeight.n", 1.5],
    ["lineHeight", "typography.lineHeight.t", "normal"],
    ["textTransform", "typography.textTransform.u", "uppercase"],
    ["strokeStyle", "borders.style.s", "solid"],
    ["integer", "effects.zIndex.top", 10],
    ["opacity", "effects.opacity.half", 0.5],
    ["shadow", "effects.shadow.s", [{ offsetX: px(1), offsetY: px(2), blur: px(3), spread: px(4), color: colour, inset: true }]],
    ["shadow", "effects.shadow.k", [{ offsetY: px(1), blur: px(0), color: "currentColor" }]],
    ["shadow", "effects.shadow.off", "none"],
    ["gradient", "effects.gradient.g", [{ type: "linear", angle: 90, stops: [{ color: colour, position: 0 }, { color: colour }] }]],
    ["time", "animation.duration.f", ms(120)],
    ["time", "animation.duration.s", ms(2000)],
    ["easing", "animation.easing.c", [0.2, 0, 0, 1]],
    ["easing", "animation.easing.k", [0.25, 0.1, 0.25, 1]],
    ["easing", "animation.easing.st", "steps(4, end)"],
    ["transition", "animation.transitions.t", [{ property: "opacity", duration: ms(200), delay: ms(10), timingFunction: [0.25, 0.1, 0.25, 1] }]],
    ["transition", "animation.transitions.curve", [{ property: "opacity", duration: ms(200), timingFunction: [0.2, 0, 0, 1] }]],
    ["transition", "animation.transitions.read", [{ property: "opacity", duration: ms(200), timingFunction: [0.2, 0, 0, 1] }]],
    ["transition", "animation.transitions.steps", [{ property: "opacity", duration: ms(200), timingFunction: "steps(4, end)" }]],
    ["keyframes", "animation.keyframes.k", frames],
    ["animation", "animation.animations.a", [{ keyframes: frames, duration: ms(100) }]],
  ];
  const theme = {
    colors: { ink: "#336699" },
    layout: { sizes: { px8: 8, rem: "1.5rem", pct: "50%", auto: "auto" }, aspectRatio: { video: "16/9", one: 1 } },
    typography: { fontFamily: "Inter, sans-serif", fontWeight: { b: 700, w: "bolder" }, lineHeight: { n: 1.5, t: "normal" }, textTransform: { u: "uppercase" } },
    borders: { style: { s: "solid" } },
    effects: {
      zIndex: { top: 10 },
      opacity: { half: 0.5 },
      shadow: { s: { offsetX: 1, offsetY: 2, blur: 3, spread: 4, color: { ref: "colors.ink" }, inset: true }, k: { offsetY: 1, blur: 0, color: "currentColor" }, off: "none" },
      gradient: { g: { type: "linear", angle: 90, stops: [{ color: { ref: "colors.ink" }, position: 0 }, { color: { ref: "colors.ink" } }] } },
    },
    animation: {
      duration: { f: 120, s: "2s" },
      easing: { c: "cubic-bezier(0.2, 0, 0, 1)", k: "ease", st: "steps(4, end)" },
      transitions: { t: { property: "opacity", duration: 200, delay: 10, timingFunction: "ease" }, curve: { property: "opacity", duration: 200, timingFunction: "cubic-bezier(0.2, 0, 0, 1)" }, read: { property: "opacity", duration: 200, timingFunction: { ref: "animation.easing.c" } }, steps: { property: "opacity", duration: 200, timingFunction: "steps(4, end)" } },
      keyframes: { k: { from: { opacity: 0 }, to: { opacity: 1 } } },
      animations: { a: { keyframes: "k", duration: 100 } },
    },
  };
  it("each kind prints as its example", async () => {
    const t = (await run(theme, { meta: true })).tokens as R;
    for (const [kind, path, value] of examples) expect([path, t[path]?.kind, t[path]?.value]).toEqual([path, kind, value]);
  });
  it("and every kind the adapter prints has an example, `string` and `number` aside: no first-party slot makes a token of them", () => {
    expect(FIRST_PARTY_KINDS.filter((k) => !examples.some(([kind]) => kind === k))).toEqual(["number", "string"]);
  });
});

describe("the docs' reader skips what it does not know", () => {
  const page = readFileSync(new URL("../../../docs/adapters/json.md", import.meta.url), "utf8");
  const code = /```js\nimport theme from[^\n]*\n([\s\S]*?)\nconsole\.log/.exec(page)![1]!.replaceAll("export function", "function");
  const reader = (theme: R) => new Function("theme", `${code}\nreturn { tokenAt, styleOf };`)(theme) as { tokenAt: (path: string, combo?: R, width?: number) => unknown; styleOf: (owner: string, part: string, axes?: R) => R };
  const theme = {
    breakpoints: { md: 768 },
    layout: { sizes: { s: { base: 4, at: { md: 8 } } } },
    components: { chip: { parts: { root: { css: { display: "flex" } } }, axes: { tone: { loud: { css: { display: "grid" } } } } } },
  };
  const file = async (): Promise<R> => run(theme);
  it("a rule under a condition key of a later release, at any depth, is skipped", async () => {
    const doc = await file();
    const list = doc["rules"]["components.chip"].parts.root as R[];
    expect(reader(doc).styleOf("components.chip", "root", { tone: "loud" })).toEqual({ display: "grid" });
    const later = (condition: R) => ({ ...list[0]!, condition, declarations: [{ property: "display", value: "none", source: "x" }] });
    list.push(later({ scroll: "snapped" }), later({ axis: { tone: "loud" }, scroll: "snapped" }), later({ at: { min: "md", orientation: "portrait" } }), later({ env: ["a-later-environment"] }));
    expect(reader(doc).styleOf("components.chip", "root", { tone: "loud" })).toEqual({ display: "grid" });
  });
  it("so is an entry of `responsive`, whose other keys would have held", async () => {
    const doc = await file();
    const entries = doc["tokens"]["layout.sizes.s"].responsive as R[];
    entries.push({ condition: { at: { min: "md" }, scroll: "snapped" }, value: { value: 99, unit: "px" } }, { condition: { at: { min: "md", orientation: "portrait" } }, value: { value: 98, unit: "px" } });
    expect(reader(doc).tokenAt("layout.sizes.s", {}, 800)).toEqual({ value: 8, unit: "px" });
  });
  it("and a field it does not know changes nothing", async () => {
    const doc = await file();
    doc["tokens"]["layout.sizes.s"].fluid = { to: 12 };
    (doc["rules"]["components.chip"].parts.root as R[]).forEach((r) => (r["atom"] = "_a"));
    expect(reader(doc).tokenAt("layout.sizes.s")).toEqual({ value: 4, unit: "px" });
    expect(reader(doc).styleOf("components.chip", "root")).toEqual({ display: "flex" });
    expect(validateSchema(schema, doc).length).toBeGreaterThan(0); // the schema of this version lists neither: validate with the one installed
  });
});

describe("the package stands alone", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as R;
  it("depends on nothing but core, as a peer", () => {
    expect(pkg["dependencies"]).toBeUndefined();
    expect(Object.keys(pkg["peerDependencies"])).toEqual(["@refractkit/core"]);
  });
  it("the built files name no other adapter", () => {
    for (const f of ["index.esm.js", "index.cjs", "index.d.ts", "index.d.cts"]) expect(readFileSync(`dist/${f}`, "utf8"), f).not.toContain("@refractkit/dtcg");
  });
});
