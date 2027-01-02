// Step 313 (0.2.2 P2): what the DTCG files carry. A live scale step is a dimension (R-08), a transition's `property` is said when the plain file cannot carry it, a partial export says its aliases resolve on the parent's export.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg, slotValue } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const go = async (theme: object, instance: object = {}, extra: object = {}) => {
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "dtcg", ...instance }] } as never, { adapters: { dtcg }, ...extra } as never);
  const files = (r.outputs["dtcg"] ?? {}) as Record<string, string>;
  return { r, tokens: JSON.parse(files["dtcg/base.tokens.json"] ?? "{}") as R, notes: (code: string) => r.messages.filter((m) => m.code === code) };
};

describe("1. a live scale step is a dimension (R-08)", () => {
  const spacing = { format: 2, layout: { spacing: { base: 4, scale: 1.5, live: true } } };
  it("plain: the steps are written, none left out", async () => {
    const { tokens, notes } = await go(spacing);
    expect(tokens.layout.spacing.lg).toEqual({ $type: "dimension", $value: { value: 6, unit: "px" } });
    expect(tokens.layout.spacing["2xl"].$value).toEqual({ value: 14, unit: "px" });
    expect(notes("dtcg.left-out")).toEqual([]);
  });
  it("with the profile: the steps, and the live note on the group's raw entry", async () => {
    const { tokens } = await go(spacing, { profile: true });
    expect(tokens.layout.spacing.lg.$value).toEqual({ value: 6, unit: "px" });
    expect(tokens.layout.spacing.$extensions["com.refractkit.profile"].raw).toEqual({ base: 4, scale: 1.5, live: true });
  });
  it("a rem slot: rem", async () => {
    const { tokens } = await go({ format: 2, typography: { fontSize: { base: 16, scale: 1.25, live: true, precision: 2 } } });
    expect(tokens.typography.fontSize.lg.$value).toEqual({ value: 1.25, unit: "rem" });
  });
});

describe("8. a step that rounds to 0 rem", () => {
  const slot = { kind: "length", unit: "rem", live: true };
  it("keeps its rem value, never the px number under rem", () => {
    expect(slotValue(slot, { kind: "number", value: 0.0004 } as never, 16)).toEqual({ kind: "length", value: 0.000025, unit: "rem" });
    expect(slotValue(slot, { kind: "number", value: 0 } as never, 16)).toEqual({ kind: "length", value: 0, unit: "rem" });
    expect(slotValue(slot, { kind: "number", value: 20 } as never, 16)).toEqual({ kind: "length", value: 1.25, unit: "rem" });
  });
});

describe("2. a transition's property", () => {
  const theme = { format: 2, animation: { transitions: { fade: { property: "opacity", duration: "200ms" } } } };
  it("plain: a note names the transition and the field the file cannot carry", async () => {
    const { notes } = await go(theme);
    const n = notes("dtcg.field-dropped");
    expect(n).toHaveLength(1);
    expect(n[0]!.problem).toContain("animation.transitions.fade");
    expect(n[0]!.problem).toContain("property");
    expect(n[0]!.level).toBe("note");
  });
  it("with the profile: carried, no note; a transition without a property: no note", async () => {
    const withProfile = await go(theme, { profile: true });
    expect(withProfile.notes("dtcg.field-dropped")).toEqual([]);
    expect(withProfile.tokens.animation.transitions.fade.$extensions["com.refractkit.profile"].property).toBe("opacity"); // carried, not lost
    expect(JSON.stringify((await go(theme)).tokens)).not.toContain("opacity");
    expect((await go({ format: 2, animation: { transitions: { fade: { duration: "200ms" } } } })).notes("dtcg.field-dropped")).toEqual([]);
  });
});

describe("6. a partial export", () => {
  const parent = { format: 2, colors: { brand: "#336699", ink: "#111111" } };
  const child = { extends: parent, colors: { accent: { ref: "colors.brand" }, ink: "#222222" } };
  const load = async () => parent;
  for (const instance of [{ partial: true }, { partial: true, profile: true }])
    it(`keeps the alias and says it resolves on the parent's export (${JSON.stringify(instance)})`, async () => {
      const { tokens, notes } = await go(child, instance, { load });
      expect(tokens.colors.accent.$value).toBe("{colors.brand}");
      expect(tokens.colors.brand).toBeUndefined();
      const n = notes("dtcg.partial-alias");
      expect(n).toHaveLength(1);
      expect(n[0]!.problem).toContain("colors.accent -> colors.brand");
    });
  it("no note when every alias target is in the files, or without partial", async () => {
    expect((await go({ extends: parent, colors: { ink: "#222222", soft: { ref: "colors.ink" } } }, { partial: true }, { load })).notes("dtcg.partial-alias")).toEqual([]);
    expect((await go(child, {}, { load })).notes("dtcg.partial-alias")).toEqual([]);
  });
});

describe("10. an island's partial file", () => {
  const parent = { format: 2, colors: { brand: "#336699", ink: "#111111", flat: "#445566" }, brands: { dusk: { route: "island", colors: { flat: "#223344" } } } };
  it("a child token aliasing a token the island's file lacks is reported, naming the island", async () => {
    const r = await build({ extends: parent, colors: { ink: { ref: "colors.brand" } } } as never, { prefix: "df", adapters: [{ use: "dtcg", partial: true }] } as never, { adapters: { dtcg }, load: async () => parent } as never);
    const n = r.messages.filter((m) => m.code === "dtcg.partial-alias");
    expect(n.map((m) => m.problem.split(" keeps")[0]).sort()).toEqual(["a partial export", "the island dusk's partial file"]);
  });
});
