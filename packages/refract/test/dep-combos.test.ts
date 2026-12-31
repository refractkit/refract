// `ValueEntry.dep` (the modes a token's printed text changes in) and `core.combos` (every combination of some modes' values).
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { createCore } from "../src/core/build/adapter-core";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import type { ThemeModel } from "../src/adapter";

const theme = {
  format: 2,
  modes: { theme: ["light", "dark"], tone: ["calm", "loud"], contrast: [true] },
  colors: {
    ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    paper: { base: "#ffffff", modes: { theme: { dark: "#000000" } } },
    t: { base: { ref: "colors.ink" }, modes: { tone: { loud: { ref: "colors.paper" } } } },
    plain: "#336699",
  },
};
const model = async (raw: object = theme): Promise<ThemeModel> => (await build(raw as never, { adapters: [] } as never)).model as ThemeModel;

describe("ValueEntry.dep and core.combos", () => {
  it("dep is the modes the printed text changes in: one combination per tone, and entryAt gives the reference printed there", async () => {
    const m = await model();
    const core = createCore();
    const e = core.values(m).find((x) => x.path === "colors.t")!;
    expect(m.tokens.find((x) => x.path === "colors.t")!.vary).toEqual(["theme", "tone"]);
    expect(e.dep).toEqual(["tone"]);
    expect(core.entryAt(m, "colors.t", { tone: "loud" })!.dep).toEqual(["tone"]);
    const combos = core.combos(m, e.dep!);
    expect(combos).toEqual([{ tone: "calm" }, { tone: "loud" }]);
    expect(combos.map((c) => core.entryAt(m, "colors.t", c)!.alias)).toEqual(["colors.ink", "colors.paper"]);
  });
  it("a token with no modes has the model's empty dep, and no mode is one empty combination", async () => {
    const m = await model();
    const core = createCore();
    expect(core.values(m).find((x) => x.path === "colors.plain")!.dep).toEqual([]);
    expect(core.combos(m, [])).toEqual([{}]);
  });
  it("an on/off mode gives false then true, and the last mode varies fastest", async () => {
    const m = await model();
    const core = createCore();
    expect(core.combos(m, ["contrast"])).toEqual([{ contrast: false }, { contrast: true }]);
    expect(core.combos(m, ["tone", "tone"])).toEqual([{ tone: "calm" }, { tone: "loud" }]);
    expect(core.combos(m, ["theme", "contrast"])).toEqual([
      { theme: "light", contrast: false }, { theme: "light", contrast: true },
      { theme: "dark", contrast: false }, { theme: "dark", contrast: true },
    ]);
  });
  it("an unknown mode throws as in valueAt, names the modes there are, and is noted", async () => {
    const m = await model();
    const missed: (Error & { fix?: string })[] = [];
    const core = createCore(new Set(), "tokens", {}, missed);
    expect(() => core.combos(m, ["theme", "nope"])).toThrow('the theme has no mode "nope"');
    expect(missed.map((e) => e.fix)).toEqual(['use one of: "theme", "tone", "contrast"']);
  });
  it("a brand's own model, whose tokens still list the brand mode: the mode changes nothing, so it does not empty the list", async () => {
    const asked: unknown[] = [];
    const probe = defineAdapter({
      name: "probe",
      capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" },
      print(main, core) {
        for (const own of Object.values(main.derivations?.brands ?? {})) {
          for (const e of core.values(own).filter((x) => x.dep?.includes("brand"))) asked.push([Object.keys(own.context.modes), e.path, core.combos(own, e.dep!)]);
        }
        return [];
      },
    });
    const colors = { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } };
    await build({ format: 2, modes: { theme: ["light", "dark"] }, colors, brands: { acme: { colors: { ink: "#993366" } } } } as never, { adapters: [{ use: probe }] } as never);
    // asserted outside `print`: the build turns what a printer throws into a message
    expect(asked).toEqual([[["theme"], "colors.ink", [{ theme: "light" }, { theme: "dark" }]]]);
  });
});
