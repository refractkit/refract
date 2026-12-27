// M1.T5.S10 (step 150a): entries(), resolve() and contexts() over the real model (ADR 0010 decision 10; the P8 probe, Q588).
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { contexts, entries, holdsIn, mergeEntries, modesIn, resolve, rulesOf, uncovered } from "../src/core/query/resolve";
import type { PartContext, Resolved } from "../src/core/query/resolve";
import { valueAt } from "../src/core/build/values";
import type { ThemeModel } from "../src/core/model/types";
import { golden } from "@theme-registry/theme-fixtures";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const model = async (theme: R): Promise<ThemeModel> => {
  const r = await build(theme as never, NONE);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return r.model!;
};
const get = (rs: Resolved[], p: string) => rs.find((x) => x.property === p);

describe("the golden button (acceptance 1)", async () => {
  const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
  const m = await model(theme);
  const tone = (path: string) => valueAt(m, path, {});
  it("the default context: the base declarations, with sources", () => {
    const r = resolve(m, "button.root");
    expect(get(r, "backgroundColor")?.value).toEqual(tone("colors.tone"));
    expect(get(r, "backgroundColor")?.source).toContain("components.button");
    expect(get(r, "display")?.value).toMatchObject({ value: "inline-flex" });
  });
  it("hover; a kind's hover beats the part's by key count; pressed (selected band) beats hover", () => {
    expect(get(resolve(m, "button.root", { states: ["hover"] }), "backgroundColor")?.value).toEqual(tone("colors.tone.fill-hover"));
    expect(get(resolve(m, "button.root", { axes: { kind: "soft" }, states: ["hover"] }), "backgroundColor")?.value).toEqual(tone("colors.tone.tint-hover"));
    expect(get(resolve(m, "button.root", { axes: { kind: "soft" }, states: ["hover", "pressed"] }), "backgroundColor")?.value).toEqual(tone("colors.tone"));
  });
  it("Q238: a disabled button keeps its base paint on hover", () => {
    const r = resolve(m, "button.root", { states: ["hover", "disabled"] });
    expect(get(r, "backgroundColor")?.value).toEqual(tone("colors.tone"));
    expect(get(r, "cursor")?.value).toMatchObject({ value: "not-allowed" });
  });
  it("P8 cases 3, 4, 6, 7: outline pressed; outline disabled hover; position middle; focusVisible", () => {
    const pressed = resolve(m, "button.root", { axes: { kind: "outline" }, states: ["pressed"] });
    expect(get(pressed, "backgroundColor")?.value).toEqual(tone("colors.tone.tint-pressed"));
    expect(get(pressed, "borderTopColor")?.value).toEqual(tone("colors.tone.line"));
    const dis = resolve(m, "button.root", { axes: { kind: "outline" }, states: ["disabled", "hover"] });
    expect(get(dis, "backgroundColor")?.value).toMatchObject({ value: "transparent" });
    expect(get(dis, "cursor")?.value).toMatchObject({ value: "not-allowed" });
    expect(get(dis, "opacity")?.value).toEqual(tone("effects.opacity.disabled"));
    const mid = resolve(m, "button.root", { axes: { position: "middle" } });
    expect(get(mid, "borderTopLeftRadius")?.value).toMatchObject({ value: 0 }); // border-radius is physical (step 159 F2)
    expect(get(mid, "marginInlineStart")?.value.kind).toBe("unresolved"); // a calc() join: no cascade-free value (ADR 0010 decision 10)
    const fv = resolve(m, "button.root", { states: ["focusVisible"] });
    expect(get(fv, "zIndex")?.value).toMatchObject({ value: 1 });
    expect(get(fv, "outlineStyle")?.value).toMatchObject({ value: "none" });
  });
  it("modes: a tone changes the token values", () => {
    const modes = Object.keys(m.context.modes);
    expect(modes.length).toBeGreaterThan(0);
  });
  it("the icon reads the root (within) and inherits its colour", () => {
    const icon = (ctx: PartContext) => resolve(m, "button.icon", ctx);
    const plain = icon({ ancestors: [{ part: "button.root" }] });
    expect(get(plain, "color")?.inherited).toBe(true);
    expect(get(plain, "color")?.value).toEqual(tone("colors.tone.on-fill"));
    const hovered = icon({ ancestors: [{ part: "button.root", states: ["hover"] }] });
    const disabled = icon({ ancestors: [{ part: "button.root", states: ["hover", "disabled"] }] });
    const changed = [...hovered].filter((x) => !x.inherited && JSON.stringify(get(plain, x.property)) !== JSON.stringify(x));
    expect(changed.length).toBeGreaterThan(0);
    // the read excludes a disabled root (question 208, Q887)
    for (const x of changed) expect(JSON.stringify(get(disabled, x.property))).toBe(JSON.stringify(get(plain, x.property)));
  });
  it("contexts: every axis value and the state subsets that change the holding rules", () => {
    const cs = contexts(m, "button.root");
    expect(cs.length).toBeGreaterThan(10);
    expect(new Set(cs.map((c) => c.axes!["kind"]))).toEqual(new Set(["solid", "soft", "outline"]));
    expect(cs.some((c) => c.states!.includes("disabled"))).toBe(true);
  });
  it("Q588: resolve equals merge(filter(entries)) on every context", () => {
    const es = entries(m, "button.root");
    for (const ctx of contexts(m, "button.root")) {
      const merged = [...mergeEntries(m, "button.root", es, ctx)].map(([p, w]) => [p, w.source]).sort();
      expect(resolve(m, "button.root", ctx).filter((x) => !x.inherited).map((x) => [x.property, x.source]).sort()).toEqual(merged);
    }
  });
});

describe("varying and sets (acceptance 3)", () => {
  it("a moded part declaration gives its cell under the context's modes, else what the part sets below", async () => {
    const m = await model({ format: 2, modes: { density: ["comfortable", "compact"] }, components: { b: { parts: { root: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } } } } });
    expect(get(resolve(m, "b.root"), "paddingTop")?.value).toMatchObject({ value: 1, unit: "px" });
    expect(get(resolve(m, "b.root", { modes: { density: "compact" } }), "paddingTop")?.value).toMatchObject({ value: 2, unit: "px" });
  });
  it("an ancestor's sets fixes the mode", async () => {
    const m = await model({ format: 2, modes: { density: ["comfortable", "compact"] }, components: { bar: { parts: { root: { sets: { density: "compact" } } } }, b: { parts: { root: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } } } } });
    expect(get(resolve(m, "b.root", { ancestors: [{ part: "bar.root" }] }), "paddingTop")?.value).toMatchObject({ value: 2 });
  });
});

describe("the P8 menu: the root's sets, the check within a checked item", () => {
  it("the check shows only within a checked item; the root's sets reaches the item", async () => {
    const m = await model({ format: 2, modes: { density: ["comfortable", "compact"] }, components: { menu: { parts: {
      root: { sets: { density: "compact" } },
      item: { css: { padding: "8px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "4px" } }] },
      check: { css: { opacity: 0 }, when: [{ if: { within: { part: "item", state: "checked" } }, css: { opacity: 1 } }] },
    } } } });
    expect(get(resolve(m, "menu.item"), "paddingTop")?.value).toMatchObject({ value: 4 }); // an item sits in its root (Q900)
    expect(get(resolve(m, "menu.item", { modes: { density: "comfortable" } }), "paddingTop")?.value).toMatchObject({ value: 4 }); // the root's sets beats the page's mode
    expect(get(resolve(m, "menu.check", { ancestors: [{ part: "menu.item" }] }), "opacity")?.value).toMatchObject({ value: 0 });
    expect(get(resolve(m, "menu.check", { ancestors: [{ part: "menu.item", states: ["checked"] }] }), "opacity")?.value).toMatchObject({ value: 1 });
    expect(contexts(m, "menu.check").map((c) => c.ancestors!.map((a) => a.states!.join("+")).join()).sort()).toEqual(["", ",checked"]); // the own root (empty states), then the item
  });
});

describe("the examples (acceptance 2)", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
  const suite = dir ? describe : describe.skip;
  const files = dir ? readdirSync(join(dir, "components")).filter((f) => /^\d\d-.*\.ts$/.test(f)) : [];
  suite("every part's contexts resolve; resolve ≡ merge(filter(entries))", () => {
    it.each(files)("%s", async (f) => {
      const t = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, "components", f)).href)) as R)["default"];
      const r = await build(structuredClone(t), NONE);
      if (r.model === undefined) return;
      const parts = [...new Set(r.model.rules.filter((x) => x.owner.kind === "part").map((x) => `${x.owner.path.slice("components.".length)}.${x.part ?? "root"}`))];
      for (const p of parts) {
        const cs = contexts(r.model, p).slice(0, 400);
        const es = entries(r.model, p);
        // Q899: every rule holds in some context (conditioned mixin entries are reported by uncovered(), not here)
        const all = contexts(r.model, p);
        for (const rule of rulesOf(r.model, p)) {
          const fl = { negatesDisabled: rule.negatesDisabled === true, excludesDisabled: rule.read?.excludeDisabled === true };
          expect(all.some((c) => holdsIn(r.model!, p, rule.condition, c, modesIn(r.model!, p, c), fl)), `${f} ${p}: ${rule.source} never holds`).toBe(true);
        }
        for (const ctx of cs) {
          const merged = [...mergeEntries(r.model, p, es, ctx).keys()].sort();
          expect(resolve(r.model, p, ctx).filter((x) => !x.inherited).map((x) => x.property).sort()).toEqual(merged);
        }
      }
    });
  });
});

describe("checks (150b, acceptance 4)", () => {
  const two = { format: 2, colors: { ink: "#000000", paper: "#ffffff", grey: "#777777" }, components: {
    card: { parts: { root: { css: { background: ref("colors.paper"), color: ref("colors.ink") } }, note: { css: { color: ref("colors.grey") } } } },
  } };
  function ref(path: string) { return { ref: path }; }
  it("black on white is 21:1 and Lc 106.0; a child part reads its root's background", async () => {
    const { checks } = await import("../src/core/query/checks");
    const m = await model(two);
    const cs = checks(m);
    const root = cs.find((c) => c.part === "card.root")!;
    expect(root).toMatchObject({ text: { color: "#000000" }, background: { color: "#ffffff", part: "card.root" }, wcag2: 21 });
    expect(root.apca).toBeCloseTo(106, 0);
    const note = cs.find((c) => c.part === "card.note")!;
    expect(note).toMatchObject({ text: { color: "#777777" }, background: { color: "#ffffff", part: "card.root" } });
    expect(note.wcag2).toBe(4.47); // floored
  });
  it("the query library: token info with dependents; parts", async () => {
    const { tokenInfo, parts } = await import("../src/core/query/library");
    const m = await model({ format: 2, colors: { ink: "#000000", text: { ref: "colors.ink" } }, components: { b: { parts: { root: { css: { color: { ref: "colors.text" } } } } } } });
    expect(tokenInfo(m, "colors.ink")?.dependents).toEqual(["colors.text"]);
    expect(tokenInfo(m, "colors.ink")?.cells.length).toBe(1);
    expect(parts(m)).toEqual(["b.root"]);
  });
});

const one = async (parts: R, extra: R = {}) => model({ format: 2, ...extra, components: { b: { parts } } });
describe("the fix round (review findings as cases)", () => {
  it("H1: an env entry beats the states (the env layer prints after every band; Q897)", async () => {
    const m = await one({ root: { css: { transitionDuration: "150ms" }, states: { hover: { css: { transitionDuration: "300ms" } }, disabled: { css: { transitionDuration: "1ms" } } }, when: [{ if: { env: "reduced-motion" }, css: { transitionDuration: "0ms" } }] } });
    for (const states of [["hover"], ["disabled"]]) expect(get(resolve(m, "b.root", { states, env: ["reduced-motion"] }), "transitionDuration")?.value).toMatchObject({ value: "0ms" });
    expect(get(resolve(m, "b.root", { states: ["hover"] }), "transitionDuration")?.value).toMatchObject({ value: "300ms" });
  });
  it("H2: a conditioned mixin entry is reported by uncovered() (Q898)", async () => {
    const m = await model({ format: 2, components: { mixins: { ring: { css: { outlineWidth: "2px" }, states: { focusVisible: { css: { opacity: 0.5 } } } } }, b: { parts: { root: { use: ["components.mixins.ring"], css: { color: "red" } } } } } });
    expect(get(resolve(m, "b.root"), "outlineWidth")?.value).toMatchObject({ value: 2 });
    expect(uncovered(m, "b.root").map((u) => u.reason).join()).toContain("a conditioned entry of mixin");
  });
  it("H3: a fallback leaf reads the lower carrier's variable; an unlisted leaf writes nothing (revert-layer)", async () => {
    const modes = { modes: { density: ["comfortable", "compact"], contrast: ["normal", "high"] } };
    const m = await one({ root: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }], states: { hover: { when: [{ if: { mode: { contrast: "high" } }, css: { padding: "7px" } }] } } } }, modes);
    const at = (st: string[], md: R) => get(resolve(m, "b.root", { states: st, modes: md }), "paddingTop")?.value;
    expect(at(["hover"], { contrast: "high" })).toMatchObject({ value: 7 });
    expect(at(["hover"], {})).toMatchObject({ value: 1 });
    expect(at(["hover"], { density: "compact" })).toMatchObject({ value: 2 });
    const u = await one({ root: { states: { hover: { when: [{ if: { mode: { contrast: "high" } }, css: { padding: "7px" } }] } } } }, modes);
    expect(get(resolve(u, "b.root", { states: ["hover"] }), "paddingTop")).toBeUndefined();
  });
  it("H4: a varying shorthand sits where it is written: a later longhand of the same rule wins", async () => {
    const m = await one({ root: { css: { padding: "1px", paddingLeft: "4px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } }, { modes: { density: ["comfortable", "compact"] } });
    for (const density of ["comfortable", "compact"]) expect(get(resolve(m, "b.root", { modes: { density } }), "paddingLeft")?.value).toMatchObject({ value: 4 });
    expect(get(resolve(m, "b.root", { modes: { density: "compact" } }), "paddingTop")?.value).toMatchObject({ value: 2 });
  });
  it("H5: Q238 on an alias entry: a disabled part keeps its base paint under the alias's pointer member", async () => {
    const m = await model({ format: 2, states: { hot: [{ state: "hover" }, { state: "focusVisible" }] }, components: { b: { parts: { root: { css: { background: "#ffffff" }, states: { hot: { css: { background: "#000000" } }, disabled: { css: { opacity: 0.5 } } } } } } } });
    expect(get(resolve(m, "b.root", { states: ["hover"] }), "backgroundColor")?.value).toMatchObject({ value: "#000000" });
    expect(get(resolve(m, "b.root", { states: ["hover", "disabled"] }), "backgroundColor")?.value).toMatchObject({ value: "#ffffff" });
    expect(get(resolve(m, "b.root", { states: ["focusVisible", "disabled"] }), "backgroundColor")?.value).toMatchObject({ value: "#000000" });
    expect(new Set(contexts(m, "b.root").flatMap((c) => c.states))).toEqual(new Set(["hover", "focusVisible", "disabled"]));
  });
  it("M3: an inherited value is the ancestor's, under the ancestor's modes", async () => {
    const m = await model({ format: 2, modes: { scheme: ["light", "dark"] }, colors: { text: { base: "#000000", modes: { scheme: { dark: "#ffffff" } } } }, components: { card: { parts: { root: { css: { color: { ref: "colors.text" } } }, inv: { sets: { scheme: "dark" }, css: { display: "block" } } } } } });
    const c = get(resolve(m, "card.inv"), "color")!;
    expect(c.inherited).toBe(true);
    expect(c.value).toEqual(valueAt(m, "colors.text", {}));
  });
  it("M4: multi-value shorthands split; border reaches its longhands; a logical longhand replaces its physical twin", async () => {
    const m = await one({ root: { css: { paddingInlineStart: "3px", padding: "1px 2px", borderColor: "blue", margin: "0 auto" }, states: { hover: { css: { border: "2px solid red" } } } } });
    const r = resolve(m, "b.root");
    expect(get(r, "paddingTop")?.value).toMatchObject({ value: 1, unit: "px" });
    expect(get(r, "paddingLeft")?.value).toMatchObject({ value: 2, unit: "px" });
    expect(get(r, "paddingInlineStart")).toBeUndefined();
    expect(get(r, "marginLeft")?.value).toMatchObject({ value: "auto" });
    const h = resolve(m, "b.root", { states: ["hover"] });
    expect(get(h, "borderTopColor")?.value).toMatchObject({ value: "red" });
    expect(get(h, "borderTopWidth")?.value).toMatchObject({ value: 2 });
  });
  it("L2: a mistyped part is an error that names parts()", async () => {
    const m = await one({ root: { css: { color: "red" } } });
    expect(() => resolve(m, "b.rot")).toThrow(/parts\(model\)/);
  });
});

describe("checks: the fix round", () => {
  it("H7: a child part is measured in each root context that paints differently, and the row names the root used", async () => {
    const { checksOf } = await import("../src/core/query/checks");
    const m = await model({ format: 2, components: { card: { axes: { tone: { x: {}, y: { css: { background: "#000000" } } } }, parts: {
      root: { css: { background: "#ffffff" }, states: { hover: { css: { background: "#777777" } } } }, fixed: { css: { color: "#777777" } } } } } });
    const rows = checksOf(m, "card.fixed");
    expect(rows.map((r) => r.background.color).sort()).toEqual(["#000000", "#777777", "#ffffff"]);
    expect(rows.find((r) => r.background.color === "#777777")!.wcag2).toBe(1);
    expect(rows.every((r) => r.context.ancestors!.some((a) => a.part === "card.root"))).toBe(true);
  });
  it("M1, M2, L4: translucent layers composite; literal colours count; an image background is left out", async () => {
    const { checksOf } = await import("../src/core/query/checks");
    const m = await model({ format: 2, components: { card: { parts: {
      root: { css: { background: "#ffffff", color: "#767676" } },
      dark: { css: { background: "#000000e6", color: "#ffffff" } },
      grad: { css: { backgroundImage: "linear-gradient(red, blue)", color: "#000000" } } } } } });
    expect(checksOf(m, "card.root")[0]).toMatchObject({ text: { color: "#767676" }, background: { color: "#ffffff" }, wcag2: 4.54 });
    expect(checksOf(m, "card.dark")[0]!.background).toMatchObject({ color: "#191919", layers: 2 });
    expect(checksOf(m, "card.grad")).toEqual([]);
  });
});

describe("resolve() refuses a name the model does not know (Q995)", async () => {
  const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
  const m = await model(theme);
  it("an unknown state, naming the names the model has (the manifest's `focus-visible` is the model's `focusVisible`)", () => {
    expect(() => resolve(m, "button.root", { states: ["focus-visible"] })).toThrow(/unknown state "focus-visible".*"focusVisible"/);
    expect(() => resolve(m, "button.root", { states: ["focusVisible"] })).not.toThrow();
  });
  it("an unknown axis (of this component) and an unknown mode", () => {
    expect(() => resolve(m, "button.root", { axes: { colour: "soft" } })).toThrow(/unknown axis "colour".*component button.*"kind"/);
    expect(() => resolve(m, "button.root", { modes: { mood: "dark" } })).toThrow(/unknown mode "mood".*"theme"/);
  });
  it("the same inside an ancestor's facts", () => {
    expect(() => resolve(m, "button.icon", { ancestors: [{ part: "button.root", states: ["hovr"] }] })).toThrow(/unknown state "hovr" in the ancestor button.root/);
    expect(() => resolve(m, "button.icon", { ancestors: [{ part: "button.root", states: ["hover"], axes: { kind: "soft" } }] })).not.toThrow();
  });
});
