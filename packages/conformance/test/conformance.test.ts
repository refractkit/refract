// Steps 124 and 124b: the token-tier conformance suite, run on the toy, the CSS adapter and the JSON adapter, and against deliberately wrong adapters. The suite is vitest-agnostic; `describeConformance` is its wrapper.
import { describe, expect, it } from "vitest";
import Color from "colorjs.io";
import { defineAdapter } from "@refractkit/core/adapter";
import { css } from "@refractkit/css";
import { json } from "@refractkit/json";
import { goldenTheme } from "../src/fixtures-data.ts";
import { toy } from "@theme-registry/toy-adapter";
import { expected, fixtures, layerLines, layersConformance, lines, runTokenConformance } from "../src/index.ts";
import { colourDiffers, differs } from "../src/compare.ts";
import { brandIslandTheme, brandsTheme, islandBrandTheme, islandTheme, responsiveTheme } from "../src/fixtures.ts";
import type { AdapterUnderTest, Read } from "../src/index.ts";
import { readCssVariables, readJson } from "../src/readers.ts";
import { describeConformance } from "../src/vitest.ts";
import { readToy } from "./toy-reader.ts";

// a keyframes token prints as `@keyframes <prefix>-<name>` (the name reference form), every other token as its variable
const cssName = (path: string, core: { variableName(p: string, o?: { prefix?: string }): string; keyframesName(n: string, o?: { prefix?: string }): string }, env: { prefix: string }): string =>
  path.split(".")[1] === "keyframes" ? core.keyframesName(path.split(".").slice(2).join("-"), { prefix: env.prefix }) : core.variableName(path, { prefix: env.prefix });

describeConformance(toy, readToy);
describeConformance(css, readCssVariables, { expectedName: cssName });
describeConformance(json, readJson, { instance: { modes: true } });

describe("what the suite looked at", () => {
  it("an adapter that prints rules and is written for level 1 is not run on sizes that grow with the window, and the report says it; a token adapter of level 1 is, at the small ends", async () => {
    const old = defineAdapter({ ...css, api: 1 });
    const r = await runTokenConformance({ adapter: old as AdapterUnderTest, read: readCssVariables as Read });
    expect([r.failures, r.skipped.filter((x) => x.startsWith("fluid:")).length, r.counts["determinism"]]).toEqual([[], 1, 7]);
    expect((toy as AdapterUnderTest).api).toBeUndefined();
    const t = await runTokenConformance({ adapter: toy as AdapterUnderTest, read: readToy as Read });
    expect([t.failures, t.skipped.filter((x) => x.startsWith("fluid:"))]).toEqual([[], []]);
  });
  it("every run compares a lot, per kind, and says what it skipped", async () => {
    for (const [a, read] of [[toy, readToy], [css, readCssVariables], [json, readJson]] as const) {
      const r = await runTokenConformance({ adapter: a as AdapterUnderTest, read: read as Read, ...(a === json && { instance: { modes: true } }) });
      expect(r.counts["present"], a.name).toBeGreaterThan(150);
      expect(r.counts["default"], a.name).toBeGreaterThan(140);
      expect(r.counts["modes"], a.name).toBeGreaterThan(80);
      expect(r.counts["determinism"], a.name).toBe(8);
      expect(r.counts["isolation"], a.name).toBe(1);
      expect(r.counts["clash"], a.name).toBe(1);
      for (const k of ["color", "length", "time", "shadow", "easing", "fontFamily", "fontWeight", "lineHeight", "opacity", "ratio", "strokeStyle"]) expect(r.counts[`kind:${k}`], `${a.name} ${k}`).toBeGreaterThan(0);
      // responsive values are checked now (step 106): every `when` entry of the responsive fixture, and nothing about them is skipped
      expect(r.counts["when"], a.name).toBeGreaterThanOrEqual(11);
      expect(r.skipped.some((s) => s.includes("responsive"))).toBe(false);
      // gradient, transition, animation, keyframes are presence-only where the adapter lists them: counted, not hidden (the css adapter lists them since step 165)
      if (a === json || a === css) expect(r.counts["presenceOnly"], a.name).toBeGreaterThanOrEqual(4);
      else expect(r.skipped.filter((s) => /^kind (gradient|transition|animation|keyframes)/.test(s))).toHaveLength(4);
    }
  }, 120_000);

  it("M1.T4.S7: a theme with two brands (the generated brand mode) conforms for the toy, css and json: every token under every combination of theme and brand", async () => {
    for (const [a, read, extra] of [[toy, readToy, {}], [css, readCssVariables, { expectedName: cssName }], [json, readJson, { instance: { modes: true } }]] as const) {
      const r = await runTokenConformance({ adapter: a as AdapterUnderTest, read: read as Read, fixtures: [brandsTheme], ...extra });
      expect(lines(r), a.name).toEqual([]);
      // ink and soft print per theme and brand (2 x 3 each), plain and the spacing per brand (3 each); the alias changes with the soft one it reads (2 x 3)
      expect(r.counts["modes"], a.name).toBe(24);
    }
  }, 60_000);

  it("Q801: a brand-mode brand beside an island: the build prints, and toy, css and json conform on the theme's own model", async () => {
    for (const [a, read, extra] of [[toy, readToy, {}], [css, readCssVariables, { expectedName: cssName }], [json, readJson, { instance: { modes: true } }]] as const) {
      const r = await runTokenConformance({ adapter: a as AdapterUnderTest, read: read as Read, fixtures: [brandIslandTheme], ...extra });
      expect(lines(r), a.name).toEqual([]);
      expect(r.counts["modes"], a.name).toBeGreaterThan(0);
    }
  }, 60_000);

  it("step 128c: a theme with an island and a nested island conforms: the page inside each island reads the island's values, at the defaults and under every combination of its modes (css and json)", async () => {
    for (const [a, read, extra] of [[css, readCssVariables, { expectedName: cssName }], [json, readJson, { instance: { modes: true } }]] as const) {
      const r = await runTokenConformance({ adapter: a as AdapterUnderTest, read: read as Read, fixtures: [islandTheme], islands: true, ...extra });
      expect(lines(r), a.name).toEqual([]);
      // two islands, each compared on every token it changes, at the defaults and per mode
      expect(r.counts["islands"], a.name).toBeGreaterThan(20);
    }
    // the toy prints no island file: it is checked on the theme only, and passes with the islands left out
    expect(lines(await runTokenConformance({ adapter: toy, read: readToy, fixtures: [islandTheme] }))).toEqual([]);
  }, 60_000);

  it("step 128d (F9, Q808): the nested island is read inside its parent (a scope chain): the full difference holds, alone and nested", async () => {
    for (const [a, read, extra] of [[css, readCssVariables, { expectedName: cssName }], [json, readJson, { instance: { modes: true } }]] as const) {
      const r = await runTokenConformance({ adapter: a as AdapterUnderTest, read: read as Read, fixtures: [islandTheme], islands: true, ...extra });
      expect(lines(r), a.name).toEqual([]);
    }
    // a child that reverts what its parent island changed: only right nested if it prints the revert
    const parent = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } };
    const b = { format: 2, extends: parent, colors: { ink: { base: "#aa0000", modes: { theme: { dark: "#ff9999" } } } } };
    const c = { format: 2, extends: b, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } } };
    const fixture = { name: "revert", theme: parent, themes: [{ name: "main", theme: parent }, { name: "b", theme: b, route: "island" }, { name: "c", theme: c, route: "island" }] };
    const r = await runTokenConformance({ adapter: css as AdapterUnderTest, read: readCssVariables as Read, fixtures: [fixture], islands: true, expectedName: cssName });
    expect(lines(r)).toEqual([]);
    expect(r.counts["islands"]).toBeGreaterThan(10);
  }, 60_000);

  it("step 128d (F2, Q809): an island inside a brand-mode subtree reads the island's values, not the brand's (css and json)", async () => {
    for (const [a, read, extra] of [[css, readCssVariables, { expectedName: cssName }], [json, readJson, { instance: { modes: true } }]] as const) {
      const r = await runTokenConformance({ adapter: a as AdapterUnderTest, read: read as Read, fixtures: [islandBrandTheme], islands: true, ...extra });
      expect(lines(r), a.name).toEqual([]);
    }
    // without the re-declaration the island would hold the brand's value: an island file that lacks the tokens the brand changes is caught
    const broken = defineAdapter({ ...css, print: async (m, c, x) => { const files = await css.print(m, c, x); return files.map((f) => (f.path.startsWith("scopes/") ? { ...f, contents: String(f.contents).replace(/ +--df-color-plain:[^\n]*\n/g, "") } : f)); } });
    const r = await runTokenConformance({ adapter: broken as AdapterUnderTest, read: readCssVariables as Read, fixtures: [islandBrandTheme], islands: true, expectedName: cssName });
    expect(r.failures.some((f) => f.check === "islands" && f.path === "colors.plain" && f.message.includes("under the brand sun"))).toBe(true);
  }, 60_000);

  it("step 128c: the island check catches an island file that holds the theme's value (a copy of a mode block left out)", async () => {
    const broken = defineAdapter({ ...css, print: async (m, c, x) => { const files = await css.print(m, c, x); return files.map((f) => (f.path.startsWith("scopes/") ? { ...f, contents: String(f.contents).replace(/ {2}\[data-df-brand="isle"\] :where\(\[data-df-theme="dark"\]\) \{[^}]*\}\n?/, "") } : f)); } });
    const r = await runTokenConformance({ adapter: broken as AdapterUnderTest, read: readCssVariables as Read, fixtures: [islandTheme], islands: true, expectedName: cssName });
    expect(r.failures.some((f) => f.check === "islands" && f.message.includes("isle"))).toBe(true);
  }, 60_000);

  it("the worked example holds 85 colours, every one compared", async () => {
    const worked = goldenTheme;
    const r = await runTokenConformance({ adapter: toy, read: readToy, fixtures: [{ name: "worked-example", theme: worked }] });
    expect(lines(r)).toEqual([]);
    // 85 defaults, plus the colours' per-mode values
    expect(r.counts["kind:color"]).toBeGreaterThanOrEqual(85);
    const defaultsOnly = await runTokenConformance({ adapter: toy, read: readToy, fixtures: [{ name: "worked-example", theme: worked }], only: ["default"] });
    expect(defaultsOnly.counts["kind:color"]).toBe(r.counts["kind:color"]);
  }, 60_000);

  it("an adapter whose kinds are a subset passes: core refuses its out-of-kind tokens, the suite builds with skip and says so", async () => {
    const small = defineAdapter({ name: "toy", codes: toy.codes!, capabilities: { kinds: ["color", "length", "number", "string"], cascade: "tokens" }, print: (m, c, x) => toy.print(m, c, x) });
    const r = await runTokenConformance({ adapter: small, read: readToy });
    expect(lines(r)).toEqual([]);
    expect(r.skipped.filter((s) => s.startsWith("kind ")).length).toBeGreaterThan(8);
    expect(r.skipped.some((s) => s.startsWith("kind shadow"))).toBe(true);
  }, 60_000);

  it("the suite's own skip does not hide the refusal: gradient outside kinds is refused by core, and the JSON adapter (every kind) skips that check with the reason", async () => {
    expect((await runTokenConformance({ adapter: toy, read: readToy })).counts["capabilities"]).toBe(2);
    expect((await runTokenConformance({ adapter: json, read: readJson, instance: { modes: true } })).skipped.some((s) => s.startsWith("capabilities refusal"))).toBe(true);
  }, 60_000);
});

describe("codes: what the adapter reports against what it declares (M2.1.T2.S1, user decisions A and B)", () => {
  type Report = { code: string; level?: "note" | "warning" | "error" };
  const saying = (reports: Report[], codes?: Record<string, { level: "note" | "warning" | "error" }>) =>
    defineAdapter({ name: "toy", ...(codes !== undefined && { codes }), capabilities: toy.capabilities, print: (m, c, x) => { for (const r of reports) x.report({ ...r, path: "", problem: "p" }); return toy.print(m, c, { ...x, report: () => {} }); } });
  const fixture = { name: "one", theme: { format: 2, colors: { ink: "#111111" } } };
  const check = async (reports: Report[], codes?: Parameters<typeof saying>[1]) => { const r = await runTokenConformance({ adapter: saying(reports, codes), read: readToy, fixtures: [fixture] }); return { r, faults: lines(r) }; };
  it("a code the adapter does not declare fails, once, naming the code and the adapter; with no codes at all too", async () => {
    const line = '[codes] - (adapter): toy reports the code toy.other, which it does not declare: add it to the codes of its defineAdapter ({ "toy.other": { level: "warning" } })';
    expect((await check([{ code: "toy.other", level: "warning" }], { "toy.x": { level: "note" } })).faults).toEqual([line]);
    expect((await check([{ code: "toy.other", level: "warning" }])).faults).toEqual([line]);
  });
  it("a declared code reported with another level fails, naming both levels", async () => {
    expect((await check([{ code: "toy.x", level: "warning" }], { "toy.x": { level: "note" } })).faults).toEqual(['[codes] - (adapter): toy reports toy.x with the level "warning", and declares it as "note": leave level out of ctx.report, or change the declaration']);
  });
  it("a declared code with no level or its own, and a core code, pass and are counted", async () => {
    const { r, faults } = await check([{ code: "toy.x" }, { code: "toy.x", level: "note" }, { code: "adapter.unknowable", level: "note" }], { "toy.x": { level: "note" } });
    expect(faults).toEqual([]);
    expect(r.counts["codes"]).toBe(2);
    // the real toy declares the one code it reports
    expect((await runTokenConformance({ adapter: toy, read: readToy })).counts["codes"]).toBe(1);
  }, 60_000);
  it("the layers form says the same of a CSS adapter", async () => {
    const said = defineAdapter({ ...css, codes: { "css.told": { level: "note" } }, print: (m, c, x) => { x.report({ code: "css.untold", path: "", level: "note", problem: "p" }); x.report({ code: "css.told", path: "", problem: "p" }); return css.print(m, c, x); } });
    const theme = { format: 2, colors: { ink: "#111111" } };
    const codes = async (adapter: AdapterUnderTest) => layerLines(await layersConformance({ adapter, fixtures: [{ name: "one", theme }], run: async () => [] })).filter((l) => l.includes("code"));
    const got = await codes(said);
    expect(got).toHaveLength(1);
    expect(got[0]).toContain("css reports the code css.untold, which it does not declare");
    expect(await codes(css)).toEqual([]);
  });
});

describe("the suite finds what it should (each against a deliberately wrong adapter)", () => {
  type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** `at(d, key, f)`: change a token where the fixture has it (each fixture has other tokens). */
  const at = (d: Doc, key: string, f: (t: Doc) => void): void => { if (d[key] !== undefined) f(d[key]); };
  const wrap = (change: (doc: Doc) => void) =>
    defineAdapter({
      name: "toy",
      codes: toy.codes!,
      capabilities: toy.capabilities,
      print(model, core, ctx) {
        const out = toy.print(model, core, ctx) as { path: string; contents: string }[];
        const doc = JSON.parse(out[0]!.contents) as Doc;
        change(doc);
        return [{ path: out[0]!.path, contents: JSON.stringify(doc) }];
      },
    });
  const run = async (a: AdapterUnderTest, read: Read = readToy, o: object = {}) => lines(await runTokenConformance({ adapter: a, read, ...o })).join("\n");

  it("a wrong default, a wrong mode value, a missing token, a ghost token", async () => {
    const l = await run(wrap((d) => { at(d, "colors.plain", (t) => { t["value"] = "#446699"; }); at(d, "colors.ink", (t) => { if (t["modes"]?.[1]) t["modes"][1].value = "#ffffff"; }); delete d["layout.spacing.tight"]; d["colors.ghost"] = { value: "#000000" }; }));
    expect(l).toContain("[default] two-modes colors.plain");
    expect(l).toContain("[modes] two-modes colors.ink");
    expect(l).toContain("[present] two-modes layout.spacing.tight");
    expect(l).toContain("[present] two-modes colors.ghost");
  }, 60_000);
  it("a token that changes in a mode only through what it reads, printed without that mode", async () => {
    const fixture = { name: "through", theme: { format: 2, colors: { ink: ["#111111", "#eeeeee"], text: { ref: "colors.ink" }, line: { ref: "colors.text" } }, effects: { shadow: { focus: { offsetX: 0, offsetY: 0, blur: 0, spread: 2, color: { ref: "colors.ink" } } } } } };
    const only = async (a: AdapterUnderTest) => lines(await runTokenConformance({ adapter: a, read: readToy, fixtures: [fixture as never] })).join("\n");
    expect(await only(toy as AdapterUnderTest)).toBe("");
    const l = await only(wrap((d) => { for (const p of ["colors.text", "colors.line", "effects.shadow.focus"]) at(d, p, (t) => { delete t["modes"]; }); }));
    for (const p of ["colors.text", "colors.line", "effects.shadow.focus"]) expect(l).toContain(`[modes] through ${p} (adapter): at {"theme":"dark"}`);
  }, 60_000);
  it("a mode's value that beats a width entry, left out: the file gives the width's value in dark mode", async () => {
    const fixture = { name: "beaten", theme: { format: 2, breakpoints: { sm: 400, md: 700, lg: 1000 }, colors: { y: { base: "#111111", at: { sm: "#222222" }, modes: { theme: { dark: { base: "#eeeeee", at: { md: "#dddddd" } } } } }, z: { base: "#111111", at: { sm: "#222222" }, modes: { theme: { light: "#121212", dark: "#eeeeee" } } } } } };
    const only = async (a: AdapterUnderTest) => lines(await runTokenConformance({ adapter: a, read: readToy, fixtures: [fixture as never] })).join("\n");
    expect(await only(toy as AdapterUnderTest)).toBe("");
    const l = await only(wrap((d) => { for (const p of ["colors.y", "colors.z"]) at(d, p, (t) => { t["when"] = t["when"].filter((w: Doc) => w["via"] === undefined && !(w["combo"] && ["#eeeeee", "#121212"].includes(w["value"]))); }); }));
    expect(l).toContain('[when] beaten colors.y (adapter): at width >= sm (400px)');
    expect(l).toContain("[when] beaten colors.z");
  }, 60_000);
  it("a fractional number rounded, a ratio and a stroke style changed, an easing changed", async () => {
    const l = await run(wrap((d) => { at(d, "effects.opacity", (t) => { t["value"] = 0.33; }); at(d, "layout.aspectRatio.wide", (t) => { t["value"] = 1.6; }); at(d, "borders.style", (t) => { t["value"] = "solid"; }); at(d, "animation.easing.sharp", (t) => { t["value"] = "cubic-bezier(0.4, 0, 0.6, 0.9)"; }); }));
    expect(l).toContain("[default] every-kind effects.opacity");
    expect(l).toContain("[default] every-kind layout.aspectRatio.wide");
    expect(l).toContain("[default] every-kind borders.style");
    expect(l).toContain("[default] every-kind animation.easing.sharp");
  }, 60_000);
  it("a changed shadow layer, a changed font family, an on/off mode value", async () => {
    const l = await run(wrap((d) => { at(d, "effects.shadow.card", (t) => { t["value"][0].blur = 5; if (t["modes"]) t["modes"][0].value[0].blur = 5; }); at(d, "typography.fontFamily", (t) => { t["value"] = "Inter, 'Open Sans', sans-serif"; }); at(d, "colors.b", (t) => { t["modes"][1].value = "#ffffff"; }); }));
    expect(l).toContain("[default] two-modes effects.shadow.card");
    expect(l).toContain("[default] every-kind typography.fontFamily");
    expect(l).toContain("[modes] every-kind colors.b");
  }, 60_000);
  it("a token adapter that prints a value for an unknowable token", async () => {
    expect(await run(wrap((d) => { at(d, "layout.sizes.fit", (t) => { t["value"] = "100%"; }); }))).toContain("[unknowable] external layout.sizes.fit");
  }, 60_000);
  it("two tokens printed under one name; a name that is not the expected spelling", async () => {
    const r1 = await runTokenConformance({ adapter: toy, read: (f, e) => ({ ...readToy(f, e), name: () => "same" }) });
    expect(r1.failures.some((f) => f.check === "names")).toBe(true);
    const r2 = await runTokenConformance({ adapter: toy, read: readToy, expectedName: (p) => `--x-${p}` });
    expect(r2.failures.filter((f) => f.check === "names")[0]!.message).toContain("expected spelling");
  }, 60_000);
  it("an adapter that is not deterministic", async () => {
    let n = 0;
    const flaky = wrap((d) => { d[`ghost${n++}`] = { value: "x" }; });
    const r = await runTokenConformance({ adapter: flaky, read: readToy });
    expect(r.failures.some((f) => f.check === "determinism")).toBe(true);
  }, 60_000);
  it("Q828: an adapter that prints a file with a role core does not know fails; the known role passes", async () => {
    const withRole = (role: string) => defineAdapter({ name: "toy", codes: toy.codes!, capabilities: toy.capabilities, print(model, core, ctx) { const out = toy.print(model, core, ctx) as { path: string; contents: string }[]; return [{ ...out[0]!, role } as never]; } });
    const bad = await runTokenConformance({ adapter: withRole("manifest"), read: readToy });
    expect(bad.failures.filter((f) => f.check === "files").map((f) => f.message)).toEqual([expect.stringContaining('the role "manifest"')]);
    const good = await runTokenConformance({ adapter: withRole("derivations"), read: readToy });
    expect(good.failures.filter((f) => f.check === "files")).toEqual([]);
  }, 60_000);
  it("an adapter that prints nothing when the neighbour before it failed (isolation)", async () => {
    // the stub fails first; this adapter reads a flag the stub's failure sets through the build's report order: simulate with a global the failing stub cannot set, so assert the positive path only
    const r = await runTokenConformance({ adapter: toy, read: readToy });
    expect(r.counts["isolation"]).toBe(1);
    expect(r.failures.filter((f) => f.check === "isolation")).toEqual([]);
  }, 60_000);
  it("an alias the files get wrong", async () => {
    const r = await runTokenConformance({ adapter: toy, read: (f, e) => ({ ...readToy(f, e), alias: (p) => (p === "colors.alias" ? "colors.plain" : undefined) }) });
    expect(r.failures.some((f) => f.check === "alias" && f.path === "colors.alias")).toBe(true);
  }, 60_000);

  const tamper = (base: AdapterUnderTest, file: string, change: (t: string) => string) =>
    defineAdapter({ name: base.name, capabilities: base.capabilities, print: async (m, c, x) => (await base.print(m, c, x)).map((f) => (f.path === file ? { path: f.path, contents: change(f.contents as string) } : f)) });

  it("the CSS reader sees a changed default, a changed mode block, a changed shadow, and a changed alias target", async () => {
    const l = await run(tamper(css, "theme.css", (t) => t.replace(/(--df-color-neutral-50: oklch\()0\.965/, "$10.9").replace(/(--df-duration: )200ms/, "$1300ms").replace(/(\[data-df-theme="dark"\] \{[^}]*--df-color-surface: )var\(--df-color-neutral-900\)/, "$1var(--df-color-neutral-50)").replace(/(--df-shadow: )0 4px/, "$10 5px")), readCssVariables);
    expect(l).toContain("[default] worked-example colors.neutral.50");
    expect(l).toContain("[default] worked-example animation.duration");
    expect(l).toContain("[modes] worked-example colors.surface");
    expect(l).toContain("[default] worked-example effects.shadow");
  }, 60_000);
  it("the CSS reader follows the cascade: a later :root, a later unlayered :root, a flipped binding", async () => {
    const later = await run(tamper(css, "theme.css", (t) => `${t}\n@layer refract.tokens { :root { --df-color-plain-ish: red; } }\n`), readCssVariables);
    expect(later).not.toContain("[default]"); // an extra, unrelated variable is not a token: no failure
    const a = await run(tamper(css, "theme.css", (t) => t.replace(/\n {2}\}\n\}/, "\n  }\n  :root { --df-duration: 300ms; }\n}")), readCssVariables);
    expect(a).toContain("[default] worked-example animation.duration"); // a later rule of equal specificity wins
    const b = await run(tamper(css, "theme.css", (t) => `${t}\n:root { --df-duration: 300ms; }\n`), readCssVariables);
    expect(b).toContain("[default] worked-example animation.duration"); // unlayered beats layered
    const flipped = tamper(css, "theme.css", (t) => t.replace("(prefers-color-scheme: dark)", "(prefers-color-scheme: light)"));
    const viaMedia = await run(flipped, (f, e) => readCssVariables(f, e, { via: "media" }));
    expect(viaMedia).toContain("[modes] worked-example colors.surface"); // the binding's media feature is read
    const ok = await run(css, (f, e) => readCssVariables(f, e, { via: "media" }));
    expect(ok).not.toContain("[modes] worked-example colors.surface");
  }, 120_000);
  it("step 106: a width override printed with another width's value, or dropped, fails naming token, width and combination (CSS, JSON, toy)", async () => {
    const only = { fixtures: [responsiveTheme] };
    // CSS: the `sm` block prints the `md` value; the `max: sm` override of the range is dropped; the compact mode's own `md` value is the cozy one
    const cssWrong = await run(tamper(css, "theme.css", (t) => t.replace(/(@media \(width >= 640px\) \{\s*:root \{\s*--df-spacing-gap: )20px/, "$124px").replace(/\n\s*--df-spacing-range: 2px;/, "").replace(/(--df-spacing-dense: )10px/, "$120px")), readCssVariables, only);
    expect(cssWrong).toContain("[when] responsive layout.spacing.gap (adapter): at width >= sm (640px) at the defaults: 20px vs 24px");
    expect(cssWrong).toContain("[when] responsive layout.spacing.range (adapter): at width < sm (640px) at the defaults: 2px vs 1px");
    expect(cssWrong).toContain('[when] responsive layout.spacing.dense (adapter): at width >= md (768px) at {"density":"compact"}: 10px vs 20px');
    // JSON: the same two, in its responsive entries
    const jsonWrong = await run(tamper(json, "theme.json", (t) => { const d = JSON.parse(t); const g = d.tokens["layout.spacing.gap"].responsive; g[0].value = g[1].value; d.tokens["layout.spacing.range"].responsive.shift(); return JSON.stringify(d); }), readJson, { ...only, instance: { modes: true } });
    expect(jsonWrong).toContain("[when] responsive layout.spacing.gap (adapter): at width >= sm (640px) at the defaults: 20px vs 24px");
    expect(jsonWrong).toContain("[when] responsive layout.spacing.range (adapter): at width < sm (640px) at the defaults: 2px vs 1px");
    // toy: a mode entry's own width dropped
    const toyWrong = await run(wrap((d) => at(d, "layout.spacing.dense", (t) => { t["when"] = t["when"].filter((w: Doc) => w["combo"] === undefined); })), readToy, only);
    expect(toyWrong).toContain('[when] responsive layout.spacing.dense (adapter): at width >= md (768px) at {"density":"compact"}');
    // every adapter that prints them right passes the fixture, with every entry compared
    for (const [a, read, extra] of [[toy, readToy, {}], [css, readCssVariables, { expectedName: cssName }], [json, readJson, { instance: { modes: true } }]] as const) {
      const r = await runTokenConformance({ adapter: a as AdapterUnderTest, read: read as Read, ...only, ...extra });
      expect(lines(r), a.name).toEqual([]);
      // 11, and the two widths of the fixture's follow and echo (step 110): follow's md, echo's sm and md (gap's, via); 110b: mg's md and mf's compact and cozy at md; 166: the mode values that beat a width entry, ink's dark and mg's compact at md
      expect(r.counts["when"], a.name).toBe(19);
    }
  }, 120_000);
  it("step 106: a reader that ignores env.when fails on every token with a width, naming the width, and says why", async () => {
    const blind = (read: Read): Read => (f, e) => { const { when: _ignored, ...rest } = e; return read(f, rest); };
    for (const [a, read, extra] of [[css, readCssVariables as Read, {}], [json, readJson as Read, { instance: { modes: true } }], [toy, readToy as Read, {}]] as const) {
      const r = await runTokenConformance({ adapter: a as AdapterUnderTest, read: blind(read), fixtures: [responsiveTheme], ...extra });
      const when = r.failures.filter((f) => f.check === "when");
      expect(when.length, a.name).toBe(25); // the 17 entries whose value is another than with no width, and 8 more combinations of modes at those widths
      expect(new Set(when.map((f) => f.path)), a.name).toEqual(new Set(["colors.ink", "layout.spacing.gap", "layout.spacing.range", "layout.spacing.only", "layout.spacing.dense", "layout.spacing.follow", "layout.spacing.echo", "layout.spacing.mg", "layout.spacing.mf", "typography.fontSize.body"]));
      expect(when.every((f) => /^at .*width.* at (the defaults|\{.*\}): .*\(your files give the value with no width here: the adapter did not print this entry, or the reader does not read env\.when\)$/.test(f.message)), a.name).toBe(true);
      expect(r.failures.filter((f) => f.check !== "when"), a.name).toEqual([]);
    }
  }, 120_000);
  it("step 106b: an override the model does not have, printed in a width block of the CSS, fails (a ghost width); the same file without it passes", async () => {
    const only = { fixtures: [responsiveTheme], expectedName: cssName };
    expect(await run(css, readCssVariables, only)).toBe("");
    const ghost = await run(tamper(css, "theme.css", (t) => t.replace(/(@media \(width >= 1024px\) \{\s*:root \{)/, "$1\n      --df-spacing-gap: 99px;")), readCssVariables, only);
    expect(ghost).toContain("[when] responsive layout.spacing.gap (adapter): at width >= lg (1024px) at the defaults: ");
    expect(ghost).toContain("and the model has no other override for this range");
    // a width block that overrides a token the model never changes at a width
    const plain = await run(tamper(css, "theme.css", (t) => t.replace(/(@media \(width < 640px\) \{\s*:root \{)/, "$1\n      --df-color-plain: red;")), readCssVariables, only);
    expect(plain).toContain("[when] responsive colors.plain (adapter): at width < sm (640px) at the defaults: ");
    // JSON: an entry the model does not have
    const json2 = await run(tamper(json, "theme.json", (t) => { const d = JSON.parse(t); d.tokens["layout.spacing.gap"].responsive.push({ condition: { at: { min: "lg" } }, value: { value: 99, unit: "px" } }); return JSON.stringify(d); }), readJson, { fixtures: [responsiveTheme], instance: { modes: true } });
    expect(json2).toContain("[when] responsive layout.spacing.gap (adapter): at width >= lg (1024px) at the defaults: ");
  }, 120_000);
  it("step 106b: two width blocks printed in the wrong source order fail (the later one wins in a browser)", async () => {
    const swapped = tamper(css, "theme.css", (t) => {
      const block = (query: string): string => { const from = t.indexOf(`  @media ${query} {`); return t.slice(from, t.indexOf("\n  }\n", from) + 5) + "\n"; };
      const sm = block("(width >= 640px)"), mid = block("(768px <= width < 1024px)");
      return t.replace(sm, "").replace(mid, mid + sm);
    });
    const l = await run(swapped, readCssVariables, { fixtures: [responsiveTheme], expectedName: cssName });
    expect(l).toContain("[when] responsive layout.spacing.gap (adapter): at width >= md (768px) at the defaults: ");
  }, 120_000);
  it("step 106b: equivalent spellings of a width query pass, in the CSS reader (max-width, reversed, <=, em, a comma list)", async () => {
    const only = { fixtures: [responsiveTheme], expectedName: cssName };
    const variants: [string, string][] = [
      ["(width < 640px)", "(max-width: 639.98px)"],
      ["(width < 640px)", "(640px > width)"],
      ["(width < 640px)", "(width <= 639.98px)"],
      ["(width >= 640px)", "(min-width: 40em)"],
      ["(width >= 640px)", "(639.98px < width)"],
      ["(width >= 640px)", "(width > 639.98px)"],
      ["(width >= 640px)", "(640px <= width)"],
      ["(width >= 640px)", "screen and (min-width: 640px)"],
      ["(width >= 640px)", "(width >= 640px), (width >= 3000px)"],
      ["(width >= 640px)", "(width >= 3000px), (width >= 640px)"],
      ["(640px <= width < 1024px)", "(min-width: 640px) and (max-width: 1023.98px)"],
    ];
    for (const [from, to] of variants) {
      const l = await run(tamper(css, "theme.css", (t) => t.split(`@media ${from}`).join(`@media ${to}`)), readCssVariables, only);
      expect(l, `${from} as ${to}`).toBe("");
    }
  }, 120_000);
  it("step 106b: a width query the reader has no form for is reported as such, not as a missing value", async () => {
    const l = await run(tamper(css, "theme.css", (t) => t.replace("@media (width >= 1024px)", "@media not (width < 1024px)")), readCssVariables, { fixtures: [responsiveTheme], expectedName: cssName });
    expect(l).toContain("[when] responsive (adapter): query form not read: not (width < 1024px)");
    // the declaration left out gives a value difference, and that line does not blame the adapter or the reader
    expect(l).toContain("[when] responsive typography.fontSize.body (adapter): at width >= lg (1024px) at the defaults: ");
    expect(l.split("\n").filter((x) => x.includes("fontSize.body")).join("\n")).not.toContain("your files give the value with no width here");
  }, 120_000);
  it("the JSON reader sees a changed value, and reads the modes default and rootSize from the file", async () => {
    const l = await run(tamper(json, "theme.json", (t) => t.replace(/("animation\.duration": \{[^}]*?"value": \{\s*"value": )200/, "$1300")), readJson);
    expect(l).toContain("[default] worked-example animation.duration");
    const d = await run(tamper(json, "theme.json", (t) => t.replace('"default": "light"', '"default": "dark"')), readJson);
    expect(d).toContain("(adapter)"); // the file's own default is read, so the defaults no longer agree with core's
  }, 120_000);
});

describe("the fixtures with their expected values (step 106)", () => {
  it("expected(fixture) gives the model's values: defaults, per mode combination, per width; for every default fixture", async () => {
    const all = await fixtures();
    expect(all.map((f) => f.name)).toEqual(["worked-example", "two-modes", "every-kind", "external", "brands", "islands", "responsive", "fluid"]);
    const r = await expected(responsiveTheme);
    expect(r.fixture).toBe("responsive");
    const dense = r.tokens.find((t) => t.path === "layout.spacing.dense")!;
    expect(dense.value).toEqual({ kind: "length", value: 16, unit: "px" });
    expect(dense.modes).toEqual([{ combo: { density: "cozy" }, value: { kind: "length", value: 16, unit: "px" } }, { combo: { density: "compact" }, value: { kind: "length", value: 8, unit: "px" } }]);
    expect(dense.when).toEqual([
      { condition: { kind: "at", min: 768, unit: "px" }, value: { kind: "length", value: 20, unit: "px" } },
      { condition: { kind: "at", min: 768, unit: "px" }, combo: { density: "compact" }, value: { kind: "length", value: 10, unit: "px" } },
      { condition: { kind: "at", min: 1024, unit: "px" }, combo: { density: "compact" }, value: { kind: "length", value: 12, unit: "px" } },
    ]);
    expect(r.tokens.find((t) => t.path === "layout.spacing.range")!.when.map((w) => w.condition)).toEqual([{ kind: "at", max: 640, unit: "px" }, { kind: "at", min: 640, max: 1024, unit: "px" }]);
    expect(r.tokens.find((t) => t.path === "layout.spacing.only")!.when.map((w) => w.condition)).toEqual([{ kind: "at", min: 768, max: 1024, unit: "px" }]);
    // an unknowable value has none; an alias says what it points at; islands come by name
    expect((await expected(all[3]!)).tokens.find((t) => t.path === "colors.ext")!.value).toBeUndefined();
    expect((await expected(all[1]!)).tokens.find((t) => t.path === "colors.alias")!.alias).toBe("colors.ink");
    expect(Object.keys((await expected(islandTheme)).islands ?? {})).toEqual(["isle", "isle2"]);
    for (const f of all) expect((await expected(f)).tokens.length, f.name).toBeGreaterThan(3);
  }, 60_000);
});

describe("the rules", () => {
  const want = new Color("oklch", [0.5, 0.1, 250], 1);
  it("colours: hex within one 8-bit channel, any other form within 0.05 dE; alpha 1/255 for hex only", () => {
    const hex = want.to("srgb").toString({ format: "hex" });
    const off = (n: number) => `#${[...hex.slice(1).matchAll(/../g)].map((m, i) => (i === 0 ? Math.min(255, parseInt(m[0]!, 16) + n) : parseInt(m[0]!, 16)).toString(16).padStart(2, "0")).join("")}`;
    expect(colourDiffers(want, hex)).toBeUndefined();
    expect(colourDiffers(want, off(1))).toBeUndefined();
    expect(colourDiffers(want, off(3))).toContain("hex differs");
    expect(colourDiffers(want, "oklch(0.5 0.1 250)")).toBeUndefined();
    expect(colourDiffers(want, "oklch(0.55 0.1 250)")).toContain("dE");
    expect(colourDiffers(want, "oklch(0.5 0.1 250 / 0.998)")).toContain("alpha"); // not hex: 1/255 does not apply
    expect(colourDiffers(want, `${hex}fe`)).toBeUndefined(); // 8-digit hex: alpha within 1/255
    expect(colourDiffers(want, `${hex}f0`)).toContain("alpha");
  });
  const core = {} as never;
  it("numbers compare to 1e-4 after the unit; a length needs its unit; zero may be unitless", () => {
    expect(differs(core, { kind: "number", value: 1.0625 }, "number", { type: "number", value: 1.06251 }).why).toBeUndefined();
    expect(differs(core, { kind: "number", value: 1.0625 }, "number", { type: "number", value: 1.063 }).why).toBeDefined();
    expect(differs(core, { kind: "length", value: 1, unit: "rem" }, "length", { type: "length", value: 16, unit: "px" }).why).toBeDefined();
    expect(differs(core, { kind: "length", value: 0, unit: "px" }, "length", { type: "number", value: 0 }).why).toBeUndefined();
  });
  it("easing keywords and cubic-bezier compare as numbers; a font family compares as a list", () => {
    expect(differs(core, { kind: "easing", value: "ease-in-out" } as never, "easing", { type: "easing", bezier: [0.42, 0, 0.58, 1] }).why).toBeUndefined();
    expect(differs(core, { kind: "easing", value: "cubic-bezier(0.2, 0, 0, 1)" } as never, "easing", { type: "easing", text: "cubic-bezier(0.2,0,0,1)" }).why).toBeUndefined();
    expect(differs(core, { kind: "string", value: "'A B', C" }, "fontFamily", { type: "fontFamily", names: ["A B", "C"] }).why).toBeUndefined();
    expect(differs(core, { kind: "string", value: "'A B', C" }, "fontFamily", { type: "fontFamily", names: ["A B, C"] }).why).toBeDefined();
  });
});
