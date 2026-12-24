// Step 239a (Q1353, Q1354): a `{ light, dark }` group names the pair in the errors that stop the build; T4's brand messages in the docs' words.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: () => [] });
const run = async (theme: R, config: R = {}) => (await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: adapter }], ...config } as never, config["themes"] ? { theme: "child" } : undefined)).messages;
const of = (ms: readonly { code: string }[], code: string) => ms.filter((m) => m.code === code) as unknown as { path: string; problem: string; fix: string; level: string }[];
const SURFACE = { themeSurface: { color: { ref: "colors.text" }, background: "#ffffff" } };

describe("ref.group on a group of one mode's values names the pair (Q1353)", () => {
  it("{ light, dark } read by globals: the pair, and the way out for shades", async () => {
    const m = of(await run({ colors: { text: { light: "#111111", dark: "#eeeeee" } }, globals: SURFACE }), "ref.group");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toBe("\"colors.text\" has no value of its own: its children light, dark are the theme mode's values: two tokens, not one token with a dark value");
    expect(m[0]!.fix).toBe("write text: [<light>, <dark>] (the pair), or read one of them (colors.text.light)");
  });
  it("a declared mode's values: the modes form, with base, every value listed", async () => {
    const m = of(await run({ modes: { tone: { values: ["calm", "loud", "wild"], default: "calm" } }, colors: { accent: { calm: "#336699", loud: "#ff3300", wild: "#00ff00" }, ink: { ref: "colors.accent" } } }), "ref.group");
    expect(m[0]!.fix).toBe("write accent: { base: <calm>, modes: { tone: { loud: <loud>, wild: <wild> } } }, or read one of them (colors.accent.calm)");
  });
  it("the modes form it names builds", async () => {
    const ms = await run({ modes: { tone: { values: ["calm", "loud"], default: "calm" } }, colors: { accent: { base: "#336699", modes: { tone: { loud: "#ff3300" } } }, ink: { ref: "colors.accent" } } });
    expect(ms.filter((m) => (m as { level: string }).level === "error")).toEqual([]);
  });
  it("three children keep the read-one fix", async () => {
    const m = of(await run({ colors: { text: { light: "#111111", dark: "#eeeeee", muted: "#777777" }, ink: { ref: "colors.text" } } }), "ref.group");
    expect(m[0]!.fix).toContain("read one of them (colors.text.light), or give colors.text a base");
  });
  it("the colours warning keeps its own fix", async () => {
    const m = of(await run({ colors: { text: { light: "#111111", dark: "#eeeeee" } } }), "shape.mode-pair");
    expect(m[0]!.fix).toBe("write text: [<light>, <dark>] (the pair), or rename the children if they are shades");
  });
});

describe("a child theme writing a pair as children (Q1353, the plan's mode-pair on a child's input)", () => {
  const removed = async (parent: R, text: R) => of(await run({ extends: { format: 2, ...parent, globals: SURFACE }, colors: { text } }), "merge.removed-read");
  it("merge.removed-read leads with the cause and names the pair", async () => {
    const m = await removed({ colors: { text: ["#111111", "#eeeeee"] } }, { light: "#222222", dark: "#dddddd" });
    expect(m).toHaveLength(1);
    expect(m[0]!.problem.startsWith("colors.text is now a group, not one token (its children light, dark are the theme mode's values")).toBe(true);
    expect(m[0]!.fix).toBe("write text: [<light>, <dark>] (the pair)");
  });
  it("a declared theme mode without scheme, in either order, still gives [light, dark]", async () => {
    for (const values of [["light", "dark"], ["dark", "light"]]) {
      const m = await removed({ modes: { theme: { values, default: "light" } }, colors: { text: ["#111111", "#eeeeee"] } }, { dark: "#dddddd", light: "#222222" });
      expect(m[0]!.fix).toBe("write text: [<light>, <dark>] (the pair)");
    }
  });
  it("the list form of a mode and a $description child match", async () => {
    const list = await removed({ modes: { tone: ["calm", "loud"] }, colors: { text: ["#111111", "#eeeeee"] } }, { calm: "#222222", loud: "#dddddd" });
    expect(list[0]!.fix).toBe("write text: { base: <calm>, modes: { tone: { loud: <loud> } } }");
    const desc = await removed({ colors: { text: ["#111111", "#eeeeee"] } }, { $description: "ink", light: "#222222", dark: "#dddddd" });
    expect(desc[0]!.fix).toBe("write text: [<light>, <dark>] (the pair)");
  });
  it("another removal keeps its fix", async () => {
    const m = await removed({ colors: { text: ["#111111", "#eeeeee"] } }, { soft: "#222222", hard: "#dddddd" });
    expect(m[0]!.fix).toContain("keep colors.text");
  });
});

describe("T4 brand messages in the docs' words (Q1354)", () => {
  it("a brand that adds a token", async () => {
    const m = of(await run({ colors: { brand: "#6d28d9" }, brands: { blue: { colors: { accent: "#2563eb" } } } }), "merge.scoped-structure");
    expect(m[0]!.problem).toBe("the brand blue sets colors.accent, which the theme doesn't have: a brand changes tokens the theme already has (a font family is the one exception)");
    expect(m[0]!.fix).toBe("add colors.accent to the theme first, or make a child theme in the config's themes for a brand with its own tokens");
  });
  const role = (brand: R, palette: R = { ladder: "#6d28d9" }) => run({ colors: { brand: palette, accent: { palette: "brand", base: [600, 400], hover: [700, 300] } }, brands: { blue: { colors: brand } } });
  it("a brand writing a literal over a role names the seed", async () => {
    const m = of(await role({ accent: "#2563eb" }), "merge.hidden-base");
    expect(m).toHaveLength(1);
    expect(m[0]!.fix).toBe("a brand sets seeds: set brands.blue.colors.brand: \"<colour>\" and the role follows; or write the pair [light, dark] in the brand; write hover in the brand as well");
  });
  it("no seed hint for a step, or over a palette without a ladder", async () => {
    expect(of(await role({ accent: { base: 500 } }), "merge.hidden-base").every((m) => !m.fix.includes("a brand sets seeds"))).toBe(true);
    const hand = { 300: "#c4b5fd", 400: "#a78bfa", 600: "#7c3aed", 700: "#6d28d9", 800: "#5b21b6", 200: "#ddd6fe" };
    expect(of(await role({ accent: "#2563eb" }, hand), "merge.hidden-base").every((m) => !m.fix.includes("a brand sets seeds"))).toBe(true);
  });
});
