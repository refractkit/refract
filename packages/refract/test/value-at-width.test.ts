// Step 110 (M2.1.T3.S2b): a token's value at a viewport width. `valueAt(model, path, modes?, { width })` applies the token's `at` entries (min inclusive, max exclusive) in the winner order of `Override`
// and reads what it reads at the same width; `core.values()` gives each `when` entry its value at its width, and the widths of a token it reads (`via`); `resolve` reads tokens at the context's width.
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import { resolve, valueAt } from "../src/query";
import { defineAdapter } from "../src/adapter";
import type { Core, ThemeModel, ValueEntry } from "../src/adapter";

vi.mock("@refractkit/core", async () => await import("../src/index"));

const theme = {
  format: 2,
  modes: { density: ["cozy", "compact"] },
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  layout: {
    spacing: {
      base: 16,
      gap: { base: 16, at: { sm: 20, md: 24 } },
      follow: { base: 4, at: { md: { ref: "layout.spacing.gap" } } },
      echo: { ref: "layout.spacing.gap" },
      echo2: { ref: "layout.spacing.echo" },
      range: { base: 1, when: [{ if: { at: { max: "sm" } }, value: 2 }, { if: { at: { min: "sm", max: "lg" } }, value: 3 }] },
      only: { base: 4, when: [{ if: { at: { only: "md" } }, value: 5 }] },
      dense: { base: 16, at: { md: 20 }, modes: { density: { compact: { base: 8, at: { md: 10, lg: 12 } } } } },
    },
  },
  components: { card: { parts: { root: { css: { paddingLeft: { ref: "layout.spacing.gap" }, paddingRight: { ref: "layout.spacing.echo" } } } } } },
};

const built = async (): Promise<{ model: ThemeModel; core: Core }> => {
  let kept: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({ name: "spy", capabilities: { kinds: ["length", "number"], cascade: "tokens" }, print: (model, core) => { kept = { model, core }; return []; } });
  const r = await build(theme as never, { adapters: [{ use: spy }] } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return kept!;
};
const px = (model: ThemeModel, path: string, width?: number, modes: Record<string, string> = {}): unknown => (valueAt(model, `layout.spacing.${path}`, modes, width === undefined ? undefined : { width }) as { value?: unknown } | undefined)?.value;

describe("valueAt(model, path, modes, { width })", () => {
  it("a direct at: each entry from its min (inclusive), the narrower one winning where both hold", async () => {
    const { model } = await built();
    expect([undefined, 0, 639, 640, 767, 768, 1280].map((w) => px(model, "gap", w))).toEqual([16, 16, 16, 20, 20, 24, 24]);
  });
  it("max is exclusive; a range and an only hold inside their window only", async () => {
    const { model } = await built();
    expect([0, 639, 640, 1023, 1024].map((w) => px(model, "range", w))).toEqual([2, 2, 3, 3, 1]);
    expect([767, 768, 1023, 1024].map((w) => px(model, "only", w))).toEqual([4, 5, 5, 4]);
  });
  it("a width entry that reads a responsive token reads it at the same width (the step 106 bug: 16 at md)", async () => {
    const { model } = await built();
    expect([767, 768, 1280].map((w) => px(model, "follow", w))).toEqual([4, 24, 24]);
  });
  it("a base that reads a responsive token, at any depth, follows its widths", async () => {
    const { model } = await built();
    expect([undefined, 639, 640, 768].map((w) => px(model, "echo", w))).toEqual([16, 16, 20, 24]);
    expect([639, 640, 768].map((w) => px(model, "echo2", w))).toEqual([16, 20, 24]);
  });
  it("mode x width: a mode entry beats a top-level width entry; inside a mode, its own narrower width wins", async () => {
    const { model } = await built();
    expect([767, 768, 1024].map((w) => px(model, "dense", w))).toEqual([16, 20, 20]);
    expect([767, 768, 1023, 1024].map((w) => px(model, "dense", w, { density: "compact" }))).toEqual([8, 10, 10, 12]);
    expect(px(model, "dense", undefined, { density: "compact" })).toBe(8);
  });
  it("without a width it is today's value (the base, no at entry holds); core.valueAt takes the same option", async () => {
    const { model, core } = await built();
    expect(px(model, "gap")).toBe(16);
    expect((core.valueAt(model, "layout.spacing.follow", {}, { width: 800 }) as { value: number }).value).toBe(24);
    expect((core.valueAt(model, "layout.spacing.follow") as { value: number }).value).toBe(4);
  });
});

describe("core.values() at widths", () => {
  const entry = (list: ValueEntry[], path: string) => list.find((e) => e.path === `layout.spacing.${path}`)!;
  const brief = (e: ValueEntry) => e.when.map((w) => ({ min: w.condition.min, max: w.condition.max, combo: w.combo, value: (w.value as { value?: number } | undefined)?.value, via: w.via }));
  it("a when entry's value is computed at its width: follow at md is gap's 24, not gap's base", async () => {
    const { model, core } = await built();
    expect(brief(entry(core.values(model), "follow"))).toEqual([{ min: 768, max: undefined, combo: undefined, value: 24, via: undefined }]);
  });
  it("a token whose base reads a responsive token gets an entry per width of what it reads (via), its value there", async () => {
    const { model, core } = await built();
    const list = core.values(model);
    expect(brief(entry(list, "echo"))).toEqual([
      { min: 640, max: undefined, combo: undefined, value: 20, via: "layout.spacing.gap" },
      { min: 768, max: undefined, combo: undefined, value: 24, via: "layout.spacing.gap" },
    ]);
    expect(brief(entry(list, "echo2")).map((w) => w.value)).toEqual([20, 24]);
    expect(entry(list, "echo").when[0]!.derivation).toEqual({ kind: "ref", path: "layout.spacing.gap" });
    // a token with its own entries only, and one that reads nothing responsive, are as before
    expect(brief(entry(list, "gap")).map((w) => w.via)).toEqual([undefined, undefined]);
    expect(list.find((e) => e.path === "layout.spacing")!.when).toEqual([]);
  });
});

describe("resolve reads a token at the context's width", () => {
  it("a part's padding reading gap and echo is the token's value at the width", async () => {
    const { model } = await built();
    const at = (width?: number) => Object.fromEntries(resolve(model, "card.root", width === undefined ? {} : { width }).map((r) => [r.property, (r.value as { value?: number }).value]));
    expect(at()).toEqual({ paddingLeft: 16, paddingRight: 16 });
    expect(at(700)).toEqual({ paddingLeft: 20, paddingRight: 20 });
    expect(at(1280)).toEqual({ paddingLeft: 24, paddingRight: 24 });
  });
});
