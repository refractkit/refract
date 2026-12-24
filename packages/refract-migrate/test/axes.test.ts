// Steps 215b (M1.T7.S7 part b): the axis map (`--axes`), its check, and the drafted map (`--draft-axes`, 203 §4; Q1180, Q1199-Q1204).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parseJson } from "@theme-registry/refract/build";
import { checkAxes, draftAxes, migrate, nearest, runMigrate } from "../src/index.ts";
import type { AxisMap, ReportItem } from "../src/index.ts";

const HERE = `${__dirname}/`;
const fixture = (name: string): string => readFileSync(join(HERE, "fixtures/0.1", `${name}.json`), "utf8");
const text = fixture("axes-rules");
const theme = JSON.parse(text) as Record<string, unknown>;
const made: string[] = [];
const temp = (files: Record<string, string> = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-axes-"));
  made.push(dir);
  for (const [name, t] of Object.entries(files)) writeFileSync(join(dir, name), t);
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const run = async (cwd: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> => {
  let out = "";
  let err = "";
  const code = await runMigrate(args, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const draft = draftAxes(theme);
const rulesOf = (component: string): string[] => draft.items.filter((i) => i.path === `components.${component}` || i.path.startsWith(`components.${component}.`)).map((i) => /^rule (\d|unmatched \(variants\)|unmatched)/.exec(i.what)![1]!);

const css = (o: Record<string, unknown>): { css: Record<string, unknown> } => ({ css: o });
/** A theme of components: `recipes` is { component: { recipe: node } }. */
const th = (recipes: Record<string, unknown>, more: Record<string, unknown> = {}): Record<string, unknown> => ({ ...more, components: { recipes } });
const mapOf = (recipes: Record<string, unknown>, more: Record<string, unknown> = {}): AxisMap => draftAxes(th(recipes, more)).map;

describe("1. each drafting rule, on its fixture", () => {
  it("rule 1: one recipe is root", () => {
    expect(draft.map["thing"]).toEqual({ root: "main" });
    expect(rulesOf("thing")).toEqual(["1"]);
  });
  it("rule 2: a recipe named root, base or the component's name is root", () => {
    expect(draft.map["named"]).toEqual({ root: "base" });
    expect(draft.map["cards"]).toEqual({ root: "cards" });
    expect(rulesOf("named")).toEqual(["2"]);
  });
  it("rule 3: alternatives with no root become a rootAxis, default the first, in source order", () => {
    expect(draft.map["buttons"]).toEqual({ rootAxis: { kind: ["solid", "soft", "outline"] }, defaults: { kind: "solid" } });
    expect(rulesOf("buttons")).toEqual(["3"]);
  });
  it("rule 4: a modifier recipe joins the recipe it is a subset of, and says which recipe", () => {
    expect(draft.map["avatar"]).toEqual({ root: "root", modifiers: { square: { part: "root" } } });
    expect(rulesOf("avatar").sort()).toEqual(["2", "4"]);
  });
  it("rule 5: one variant is an on/off axis named by it; several are `variant`, or `size` on a known scale; the list never holds the base", () => {
    expect(draft.map["list"]).toEqual({ root: "root", axes: { divided: ["divided"] } });
    expect(draft.map["spinner"]).toEqual({ root: "root", axes: { size: ["sm", "lg"] }, defaults: { size: "md" } });
    expect(draft.map["chip"]!.axes).toEqual({ variant: ["default", "filled"] });
  });
  it("rule 6: the base becomes the one missing member of the scale (sm, lg gives md), else plain", () => {
    expect(draft.map["spinner"]!.defaults).toEqual({ size: "md" });
    const v = (names: string[]): Record<string, unknown> => ({ root: { ...css({ a: 1, b: 2 }), variants: Object.fromEntries(names.map((n) => [n, css({ a: 2 })])) } });
    expect(mapOf({ x: v(["a", "b"]) })["x"]).toEqual({ root: "root", axes: { variant: ["a", "b"] }, defaults: { variant: "plain" } });
    expect(mapOf({ x: v(["sm", "md"]) })["x"]).toEqual({ root: "root", axes: { size: ["sm", "md"] }, defaults: { size: "plain" } });
    // a member outside the span of the present ones is not filled in: xs, sm leave md out only beyond them
    expect(mapOf({ x: v(["xs", "lg"]) })["x"]!.defaults).toEqual({ size: "plain" });
    expect(mapOf({ x: v(["xs", "sm", "lg"]) })["x"]!.defaults).toEqual({ size: "md" });
  });
  it("rule 7: a variant named default or base is renamed plain; the base then takes standard (and standard-2 ...), and the guess says so", () => {
    expect(draft.map["chip"]).toEqual({ root: "root", axes: { variant: ["default", "filled"] }, defaults: { variant: "standard" }, rename: { default: "plain" } });
    expect(rulesOf("chip")).toEqual(["1", "5", "6", "7"]);
    expect(draft.items.find((i) => i.path === "components.chip.parts.root" && i.what.startsWith("rule 6"))!.what).toContain("plain was taken");
    const v = (names: string[]): unknown => ({ root: { ...css({ a: 1, b: 2 }), variants: Object.fromEntries(names.map((n) => [n, css({ a: 2 })])) } });
    // two variants, both named like a base: neither takes the other's name
    const two = mapOf({ x: v(["base", "default", "x"]) })["x"]!;
    expect(Object.values(two.rename!).sort()).toEqual(["plain", "standard"]);
    expect(two.defaults).toEqual({ variant: "standard-2" });
    // a single variant named base is an axis of two values, not on/off
    expect(mapOf({ x: v(["base"]) })["x"]).toEqual({ root: "root", axes: { variant: ["base"] }, defaults: { variant: "standard" }, rename: { base: "plain" } });
    // alternatives named default or base are renamed too
    const alt = mapOf({ x: { default: css({ a: 1, b: 2, c: 3 }), soft: css({ a: 1, b: 2, c: 3 }) } })["x"]!;
    expect(alt).toEqual({ rootAxis: { kind: ["default", "soft"] }, defaults: { kind: "default" }, rename: { default: "plain" } });
    // an unmatched component's variants too
    const un = mapOf({ x: { a: { ...css({ p: 1 }), variants: { base: css({ p: 2 }), y: css({ p: 3 }) } }, b: css({ q: 1 }) } })["x"]!;
    expect(un).toEqual({ axes: { variant: ["base", "y"] }, defaults: { variant: "standard" }, rename: { base: "plain" } });
  });
  it("rule 8: a registry mode only one component reads is its axis, on the recipe that reads it most; tokens' modes are not", () => {
    expect(draft.map["tabs"]!.fromModes).toEqual({ position: { part: "root" }, density: { part: "root" } });
    const state = (mode: string): unknown => ({ mode, css: { a: 2 } });
    const tok = mapOf({ a: { root: { ...css({ a: 1, b: 1 }), states: [state("density.compact"), state("size.sm")] } } }, { colors: { x: { base: "#fff", modes: [{ mode: "density.compact", base: "#000" }] } } });
    expect(tok["a"]).toEqual({ root: "root", fromModes: { size: { part: "root" } } });
    const two = mapOf({ a: { root: { ...css({ a: 1, b: 1 }), states: [state("size.sm")] } }, b: { root: { ...css({ a: 1, b: 1 }), states: [state("size.sm")] } } });
    expect(two["a"]).toEqual({ root: "root" });
    // read by two parts: the part that reads it most, and the guess lists both
    const items: ReportItem[] = draftAxes(th({ a: { root: { ...css({ a: 1, b: 1 }), states: [state("size.sm")] }, body: { ...css({ c: 1, d: 1 }), states: [state("size.sm"), state("size.lg"), state("size.md")] } } })).items;
    expect(items.find((i) => i.what.startsWith("rule 8"))!.what).toContain("root 1x, body 3x");
    expect(mapOf({ a: { root: { ...css({ a: 1, b: 1 }), states: [state("size.sm")] }, body: { ...css({ c: 1, d: 1 }), states: [state("size.sm"), state("size.lg")] } } })["a"]!.fromModes).toEqual({ size: { part: "body" } });
    // a read inside a variant counts (form: layout is read only by root's lg variant)
    expect(draft.map["form"]!.fromModes).toEqual({ layout: { part: "root" } });
  });
  it("rule 9: a part of placement only is listed as an instance candidate, and instances is never drafted", () => {
    const scrim = draft.items.find((i) => i.what.startsWith("rule 9"));
    expect(scrim).toMatchObject({ kind: "axis-guess", path: "components.drawer.parts.scrim" });
    expect(Object.values(draft.map).some((e) => "instances" in e)).toBe(false);
    expect(draft.map["drawer"]).toEqual({ root: "root" });
  });
  it("a component no rule matched keeps one variant axis per part, and lists each of them and the component", () => {
    expect(draft.map["mess"]).toEqual({ axes: { variant: ["a", "b"] }, defaults: { variant: "plain" } });
    expect(rulesOf("mess")).toEqual(["unmatched (variants)", "unmatched"]);
    // an unmatched component that also reads a one-component mode lists both
    const m = draftAxes(th({ x: { a: { ...css({ p: 1 }), states: [{ mode: "size.sm", css: { p: 2 } }] }, b: css({ q: 1 }) } }));
    expect(m.items.map((i) => /^rule (\d|unmatched \(variants\)|unmatched)/.exec(i.what)![1])).toEqual(["8", "unmatched"]);
  });
  it("two parts with the same variant names are two axes, written recipe.variant; alternatives share one axis", () => {
    expect(draft.map["form"]).toEqual({
      axes: { size: ["root.sm", "root.lg"], "hint-size": ["hint.sm", "hint.lg"] },
      root: "root",
      modifiers: { required: { part: "hint" } },
      defaults: { size: "md", "hint-size": "md" },
      fromModes: { layout: { part: "root" } },
    });
    const alt = (v: string[]): Record<string, unknown> => ({ ...css({ a: 1, b: 2, c: 3 }), variants: Object.fromEntries(v.map((n) => [n, css({ a: 2 })])) });
    expect(mapOf({ x: { solid: alt(["sm", "lg"]), soft: alt(["sm", "lg"]) } })["x"]).toEqual({ rootAxis: { kind: ["solid", "soft"] }, axes: { size: ["solid.sm", "soft.sm", "solid.lg", "soft.lg"] }, defaults: { kind: "solid", size: "md" } }); // step 240 (Q1357): every alternative's pair is listed
  });
  it("every item is an axis-guess that names its rule and gives the one way to edit the map", () => {
    for (const i of draft.items) {
      expect(i.kind).toBe("axis-guess");
      expect(i.what).toMatch(/^rule (1|2|3|4|5|6|7|8|9|unmatched)/);
      expect(i.fix).toMatch(/^run refract migrate <file> --draft-axes, edit axes\.json \(.+\), then refract migrate <file> --axes axes\.json$/);
    }
  });
  it("an item's line is the 0.1 line of the recipe (with a locator), the component's for a component guess", () => {
    const at = (needle: string): number => text.split("\n").findIndex((l) => l.includes(needle)) + 1;
    const located = draftAxes(theme, { file: "t.json", locate: parseJson(text, "t.json").locate });
    const line = (path: string, rule: string): number | undefined => located.items.find((i) => i.path === path && i.what.startsWith(`rule ${rule}`))!.source.line;
    expect(line("components.avatar.parts.root", "4")).toBe(at('"square": {'));
    expect(line("components.thing", "1")).toBe(at('"main": {'));
    expect(line("components.buttons", "3")).toBe(at('"buttons": {'));
    expect(line("components.drawer.parts.scrim", "9")).toBe(at('"scrim": {'));
    expect(located.items.every((i) => i.source.file === "t.json" && typeof i.source.line === "number")).toBe(true);
  });
  it("the drafted map is a map checkAxes takes", () => {
    expect(checkAxes(draft.map, theme)).toEqual([]);
  });
});

describe("1b. the rules say no, too (Q1204)", () => {
  const a = { a: 1, b: 2, c: 3, d: 4 };
  it("rule 3: a Jaccard below 0.64, one-property and empty sets, a referring pair in each form", () => {
    const rm = (x: Record<string, unknown>): AxisMap[string] | undefined => mapOf({ x })["x"];
    // 3 of 5 shared = 0.6
    expect(rm({ p: css({ a: 1, b: 2, c: 3, d: 4 }), q: css({ a: 1, b: 2, c: 3, e: 5, f: 6 }) })).toEqual({});
    // 4 of 5 = 0.8
    expect(rm({ p: css({ a: 1, b: 2, c: 3, d: 4 }), q: css({ a: 1, b: 2, c: 3, d: 4, e: 5 }) })!.rootAxis).toEqual({ kind: ["p", "q"] });
    expect(rm({ p: css({ a: 1 }), q: css({ a: 1 }) })).toEqual({});
    expect(rm({ p: css({}), q: css({}) })).toEqual({});
    // kebab and camel are one property
    expect(rm({ p: css({ "border-radius": 1, color: 2 }), q: css({ borderRadius: 1, color: 2 }) })!.rootAxis).toEqual({ kind: ["p", "q"] });
    const same = css({ a: 1, b: 2, c: 3 });
    expect(rm({ p: same, q: { ...same, states: [{ within: "p", css: { a: 2 } }] } })).toEqual({});
    expect(rm({ p: same, q: { ...same, states: [{ within: "p.compact", css: { a: 2 } }] } })).toEqual({});
    expect(rm({ p: same, q: { ...same, states: [{ within: "components:x.p", css: { a: 2 } }] } })).toEqual({});
    expect(rm({ p: same, q: { ...same, responsive: [{ breakpoint: "sm", target: "p", css: { a: 2 } }] } })).toEqual({});
    expect(rm({ p: same, q: { ...same, responsive: [{ breakpoint: "sm", variant: "p", css: { a: 2 } }] } })).toEqual({});
    // another component's recipe is not a sibling; a `variantOf` is not a reference
    expect(rm({ p: same, q: { ...same, states: [{ within: "components:other.p", css: { a: 2 } }] } })!.rootAxis).toEqual({ kind: ["p", "q"] });
    expect(rm({ p: same, q: { ...same, variantOf: "p" } })!.rootAxis).toEqual({ kind: ["p", "q"] });
  });
  it("rule 3: the largest similar group is the axis, the rest stay parts", () => {
    const e = mapOf({ x: { p: css({ a: 1, b: 2, c: 3 }), q: css({ a: 1, b: 2, c: 3 }), r: css({ a: 1, b: 2, c: 3 }), z: css({ k: 1, l: 2 }) } })["x"]!;
    expect(e.rootAxis).toEqual({ kind: ["p", "q", "r"] });
    expect(draftAxes(th({ x: { p: css({ a: 1, b: 2, c: 3 }), q: css({ a: 1, b: 2, c: 3 }), z: css({ k: 1, l: 2 }) } })).items[0]!.what).toContain("z stay parts");
  });
  it("rule 4: a subset of two recipes, a subset that sets display, a mutual subset, an empty or one-property superset are not modifiers", () => {
    const m = (x: Record<string, unknown>): unknown => mapOf({ x })["x"]!.modifiers;
    const base = { root: css({ ...a, e: 5 }) };
    expect(m({ ...base, m: css({ a: 1 }) })).toEqual({ m: { part: "root" } });
    expect(m({ ...base, other: css({ ...a, f: 6 }), m: css({ a: 1 }) })).toBeUndefined(); // a subset of two
    expect(m({ ...base, m: css({ a: 1, display: "none" }) })).toBeUndefined();
    expect(m({ ...base, m: css({ a: 1, width: 1 }) })).toBeUndefined();
    // header and footer have the same properties: neither is the other's modifier, and neither joins the other in a cycle
    const hf = mapOf({ x: { header: css({ a: 1, b: 2 }), footer: css({ a: 1, b: 2 }) } })["x"]!;
    expect(hf.modifiers).toBeUndefined();
    expect(mapOf({ x: { root: css({ a: 1 }), m: css({ a: 1 }) } })["x"]!.modifiers).toBeUndefined(); // a one-property superset
    expect(mapOf({ x: { root: css({}), m: css({}) } })["x"]!.modifiers).toBeUndefined();
    // header ⊂ footer ⊂ ... never both ways
    const chain = mapOf({ x: { header: css({ a: 1, b: 2 }), footer: css({ a: 1, b: 2, c: 3, d: 4 }) } })["x"]!;
    expect(chain.modifiers).toEqual({ header: { part: "footer" } });
  });
});

describe("2. --draft-axes and --axes", () => {
  it("--draft-axes writes the map and the guesses beside it, and nothing else; --axes then lists no guess", async () => {
    const dir = temp({ "t.json": text });
    const d = await run(dir, "t.json", "--draft-axes");
    expect(d.code).toBe(0);
    expect(d.out).toContain("wrote axes.json");
    expect(JSON.parse(read(dir, "axes.json"))).toEqual(draft.map);
    const guesses = read(dir, "axes-guesses.md");
    expect(guesses.startsWith("# axes guesses: t.json (drafted axis map)\n\n- [ ] axis-guess: components.")).toBe(true);
    expect(guesses.split("\n").filter((l) => l.startsWith("- [ ] ")).length).toBe(draft.items.length);
    expect(() => read(dir, "theme.json")).toThrow();
    const plain = await run(dir, "t.json", "--json");
    const plainItems = (JSON.parse(plain.out) as { result: { items: ReportItem[] } }).result.items;
    expect(plainItems.filter((i) => i.kind === "axis-guess")).toHaveLength(draft.items.length);
    expect(read(dir, "migrate-report.md")).toContain("## Guesses to review (drafted axis map)");
    const given = await run(dir, "t.json", "--axes", "axes.json", "--json", "--force");
    const givenItems = (JSON.parse(given.out) as { result: { items: ReportItem[] } }).result.items;
    expect(givenItems.filter((i) => i.kind === "axis-guess")).toEqual([]);
    expect(read(dir, "migrate-report.md")).not.toContain("Guesses to review");
    // the map the run used is the map it was given (components are applied by a later step: here it is passed to the passes)
    expect(migrate(theme, { axes: draft.map }).axes).toEqual(draft.map);
    expect(migrate(theme).axes).toEqual(draft.map);
  });
  it("a given map applies per component: the components it leaves out are drafted and their guesses listed; a key left out means none (Q1201)", () => {
    const given: AxisMap = { avatar: { root: "root" } };
    const r = migrate(theme, { axes: given });
    expect(r.axes["avatar"]).toEqual({ root: "root" }); // the drafted modifier is not added
    expect(r.axes["buttons"]).toEqual(draft.map["buttons"]);
    expect(Object.keys(r.axes)).toEqual(Object.keys(draft.map));
    const guessed = new Set(r.items.filter((i) => i.kind === "axis-guess").map((i) => i.path.split(".")[1]));
    expect(guessed.has("avatar")).toBe(false);
    expect(guessed.has("buttons")).toBe(true);
  });
  it("--draft-axes honours --out and --force (both files), and is JSON only", async () => {
    const dir = temp({ "t.json": text });
    expect((await run(dir, "t.json", "--draft-axes", "--out", "m.json")).code).toBe(0);
    expect(JSON.parse(read(dir, "m.json"))).toEqual(draft.map);
    expect(read(dir, "axes-guesses.md")).toContain("axis-guess");
    expect((await run(dir, "t.json", "--draft-axes", "--out", "m.json")).code).toBe(2);
    expect((await run(dir, "t.json", "--draft-axes", "--out", "n.json")).err).toContain("axes-guesses.md exists");
    expect((await run(dir, "t.json", "--draft-axes", "--out", "m.json", "--force")).code).toBe(0);
    expect((await run(dir, "t.json", "--draft-axes", "--out", "m.ts")).code).toBe(2);
    expect((await run(dir, "t.json", "--draft-axes", "--format", "ts")).code).toBe(2);
    expect((await run(dir, "t.json", "--draft-axes", "--out", "t.json", "--force")).code).toBe(2);
    expect((await run(dir, "t.json", "--draft-axes", "--out", "axes-guesses.md", "--force")).code).toBe(2);
    const j = await run(dir, "t.json", "--draft-axes", "--force", "--json");
    const env = JSON.parse(j.out) as { ok: boolean; result: { out: string; guesses: string; axes: AxisMap; items: ReportItem[] } };
    expect(env).toMatchObject({ ok: true, result: { out: "axes.json", guesses: "axes-guesses.md" } });
    expect(env.result.axes).toEqual(draft.map);
  });
});

describe("3. a map with a fault is exit 2, with a message at the map's path, and nothing is written", () => {
  const faults: [string, unknown, string, RegExp][] = [
    ["an unknown key", { buttons: { rooot: "solid" } }, "buttons.rooot", /did you mean "root"/],
    ["a component the theme does not have", { avtar: {} }, "avtar", /did you mean "avatar"/],
    ["a recipe it does not have", { avatar: { root: "roo" } }, "avatar.root", /did you mean "root"/],
    ["a variant it does not have", { spinner: { axes: { size: ["sm", "xl"] }, defaults: { size: "md" } } }, "spinner.axes.size[1]", /variant of no recipe/],
    ["root and rootAxis", { buttons: { root: "solid", rootAxis: { kind: ["solid", "soft"] } } }, "buttons.rootAxis", /both/],
    ["a rootAxis of two axes", { buttons: { rootAxis: { kind: ["solid"], tone: ["soft"] } } }, "buttons.rootAxis", /exactly one/],
    ["a rootAxis recipe it does not have", { buttons: { rootAxis: { kind: ["solid", "sofft"] } } }, "buttons.rootAxis.kind[1]", /did you mean "soft"/],
    ["a rootAxis member twice", { buttons: { rootAxis: { kind: ["solid", "solid"] } } }, "buttons.rootAxis.kind[1]", /listed twice/],
    ["an axis of two values with no default", { spinner: { axes: { size: ["sm", "lg"] } } }, "spinner.defaults.size", /name the value the base class stands for/],
    ["a default that is a value of its axis", { spinner: { axes: { size: ["sm", "lg"] }, defaults: { size: "sm" } } }, "spinner.defaults.size", /already a value/],
    ["a defaults axis it does not have", { spinner: { defaults: { sizee: "md" } } }, "spinner.defaults.sizee", /no axis/],
    ["a bare variant of two parts", { form: { root: "root", axes: { size: ["sm", "lg"] }, defaults: { size: "md" } } }, "form.axes.size[0]", /declared by the recipes root, hint/],
    ["an axis of two parts", { form: { root: "root", axes: { size: ["root.sm", "hint.lg"] }, defaults: { size: "md" } } }, "form.axes.size", /two parts/],
    ["a variant in two axes", { spinner: { axes: { size: ["sm"], other: ["sm"] } } }, "spinner.axes.other[0]", /already in the axis size/],
    ["a value listed twice", { spinner: { axes: { size: ["sm", "sm"] }, defaults: { size: "md" } } }, "spinner.axes.size[1]", /listed twice/],
    ["two values with one name after rename", { chip: { axes: { variant: ["default", "filled"] }, defaults: { variant: "x" }, rename: { default: "filled" } } }, "chip.axes.variant", /both?|are named "filled"/],
    ["an axis name in axes and rootAxis", { buttons: { rootAxis: { kind: ["solid", "soft"] }, axes: { kind: ["x"] } } }, "buttons.axes.kind", /an axis of axes and the rootAxis/],
    ["a modifier whose part is itself", { avatar: { modifiers: { square: { part: "square" } } } }, "avatar.modifiers.square.part", /cannot join itself/],
    ["a modifier whose part is a modifier", { form: { modifiers: { required: { part: "hint" }, hint: { part: "root" } } } }, "form.modifiers.required.part", /is a modifier itself/],
    ["the root as a modifier", { avatar: { root: "root", modifiers: { root: { part: "square" } } } }, "avatar.modifiers.root", /is the root/],
    ["a recipe that is a modifier and an instance", { drawer: { modifiers: { scrim: { part: "root" } }, instances: { scrim: "avatar" } } }, "drawer.modifiers.scrim", /both a modifier and an instance/],
    ["a modifier part that is no recipe", { avatar: { modifiers: { square: { part: "rot" } } } }, "avatar.modifiers.square.part", /did you mean "root"/],
    ["a fromModes mode not in the registry", { tabs: { fromModes: { positon: { part: "root" } } } }, "tabs.fromModes.positon", /did you mean "position"/],
    ["a fromModes part that is no recipe", { tabs: { fromModes: { position: { part: "rot" } } } }, "tabs.fromModes.position.part", /did you mean "root"/],
    ["an instances child that is no component", { drawer: { instances: { scrim: "buton" } } }, "drawer.instances.scrim", /no component/],
    ["an instances recipe it does not have", { drawer: { instances: { scrm: "avatar" } } }, "drawer.instances.scrm", /did you mean "scrim"/],
    ["a rename of a variant it does not have", { chip: { rename: { nope: "plain" } } }, "chip.rename.nope", /variant of no recipe/],
    ["an entry that is not an object", { avatar: "root" }, "avatar", /must be an object/],
  ];
  for (const [name, map, path, problem] of faults)
    it(name, async () => {
      const ms = checkAxes(map, theme);
      const m = ms.find((x) => x.path === path);
      expect(m, JSON.stringify(ms)).toBeDefined();
      expect(m!.level).toBe("error");
      expect(`${m!.problem}; ${m!.fix}`).toMatch(problem);
      const dir = temp({ "t.json": text, "axes.json": JSON.stringify(map, null, 2) });
      const r = await run(dir, "t.json", "--axes", "axes.json");
      expect(r.code).toBe(2);
      expect(r.err).toContain("axes.json");
      expect(() => read(dir, "theme.json")).toThrow();
      expect(() => read(dir, "migrate-report.md")).toThrow();
    });
  it("the line of the fault is in the message; a missing or broken map file is a usage error", async () => {
    const dir = temp({ "t.json": text, "axes.json": '{\n  "avatar": {\n    "rooot": "root"\n  }\n}\n', "bad.json": "{ nope" });
    const r = await run(dir, "t.json", "--axes", "axes.json", "--json");
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out).messages[0]).toMatchObject({ code: "migrate.axes-unknown-key", path: "avatar.rooot", file: "axes.json", line: 3 });
    expect((await run(dir, "t.json", "--axes", "missing.json")).code).toBe(2);
    expect((await run(dir, "t.json", "--axes", "bad.json")).code).toBe(2);
  });
  it("a valid hand-written map is taken, and a partial one too", () => {
    expect(checkAxes({ spinner: { axes: { size: ["sm", "lg"] }, defaults: { size: "md" } }, buttons: { rootAxis: { kind: ["solid", "soft"] }, defaults: { kind: "soft" } }, tabs: { fromModes: { position: { part: "root" } } } }, theme)).toEqual([]);
    expect(checkAxes({ spinner: { axes: { size: ["sm"] } }, form: { axes: { s: ["root.sm", "root.lg"] }, defaults: { s: "md" }, rename: { "root.sm": "small" } } }, theme)).toEqual([]);
    expect(checkAxes({}, theme)).toEqual([]);
  });
  it("did you mean: one edit for a name of three letters or fewer", () => {
    expect(nearest("ab", ["ba", "xy"])).toBeUndefined();
    expect(nearest("xs", ["sm", "md"])).toBeUndefined();
    expect(nearest("sm", ["sn"])).toBe("sn");
    expect(nearest("buton", ["button"])).toBe("button");
  });
});

describe("4. the draft is deterministic and in the theme's source order", () => {
  it("the same bytes twice, components in source order, each entry's keys in the fixed order", async () => {
    const a = JSON.stringify(draftAxes(theme).map);
    expect(JSON.stringify(draftAxes(JSON.parse(JSON.stringify(theme))).map)).toBe(a);
    expect(Object.keys(draft.map)).toEqual(Object.keys((theme["components"] as { recipes: object }).recipes));
    const order = ["axes", "root", "rootAxis", "modifiers", "defaults", "rename", "fromModes", "instances"];
    for (const e of Object.values(draft.map)) expect(Object.keys(e)).toEqual(order.filter((k) => k in e));
    const dir = temp({ "t.json": text });
    await run(dir, "t.json", "--draft-axes");
    const first = [read(dir, "axes.json"), read(dir, "axes-guesses.md")];
    await run(dir, "t.json", "--draft-axes", "--force");
    expect([read(dir, "axes.json"), read(dir, "axes-guesses.md")]).toEqual(first);
    await run(dir, "t.json");
    const r1 = read(dir, "migrate-report.md");
    await run(dir, "t.json", "--force");
    expect(read(dir, "migrate-report.md")).toBe(r1);
  });
  it("the 0.1 fixtures draft a map checkAxes takes", () => {
    for (const name of ["reactSc", "layout", "responsiveComponents", "statesTheme", "axes-rules"]) {
      const t = JSON.parse(fixture(name)) as Record<string, unknown>;
      expect(checkAxes(draftAxes(t).map, t), name).toEqual([]);
    }
  });
});
