// Step 239a (Q1353, Q1354): a `{ light, dark }` group names the pair in the errors that stop the build; T4's brand messages in the docs' words.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: () => [] });
const run = async (theme: R) => (await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: adapter }] } as never)).messages;
const of = (ms: readonly { code: string }[], code: string) => ms.filter((m) => m.code === code) as unknown as { path: string; problem: string; fix: string; level: string }[];

describe("ref.group on a group of one mode's values names the pair (Q1353)", () => {
  it("{ light, dark } read by globals", async () => {
    const m = of(await run({ colors: { text: { light: "#111111", dark: "#eeeeee" } }, globals: { themeSurface: { color: { ref: "colors.text" }, background: "#ffffff" } } }), "ref.group");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("colors.text has only the children light, dark");
    expect(m[0]!.fix).toBe("write text: [<light>, <dark>] (the pair)");
  });
  it("a declared mode's values: the modes form", async () => {
    const m = of(await run({ modes: { tone: { values: ["calm", "loud"], default: "calm" } }, colors: { accent: { calm: "#336699", loud: "#ff3300" }, ink: { ref: "colors.accent" } } }), "ref.group");
    expect(m[0]!.fix).toBe("write accent: { value: <calm>, modes: { tone: { loud: <loud> } } }");
  });
  it("three children or shades keep the read-one fix", async () => {
    const m = of(await run({ colors: { text: { light: "#111111", dark: "#eeeeee", muted: "#777777" }, ink: { ref: "colors.text" } } }), "ref.group");
    expect(m[0]!.fix).toContain("read one of them (colors.text.light)");
  });
  it("the colours warning keeps its own fix", async () => {
    const m = of(await run({ colors: { text: { light: "#111111", dark: "#eeeeee" } } }), "shape.mode-pair");
    expect(m[0]!.fix).toBe("write text: [<light>, <dark>] (the pair), or rename the children if they are shades");
  });
});

describe("a child theme writing { light, dark } over a parent pair (Q1353, the plan's mode-pair on a child's input)", () => {
  it("merge.removed-read names the pair", async () => {
    const parent = { format: 2, colors: { text: ["#111111", "#eeeeee"] }, globals: { themeSurface: { color: { ref: "colors.text" }, background: "#ffffff" } } };
    const m = of(await run({ extends: parent, colors: { text: { light: "#222222", dark: "#dddddd" } } }), "merge.removed-read");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("colors.text has only the children light, dark");
    expect(m[0]!.fix).toBe("write text: [<light>, <dark>] (the pair)");
  });
  it("another removal keeps its fix", async () => {
    const parent = { format: 2, colors: { text: ["#111111", "#eeeeee"] }, globals: { themeSurface: { color: { ref: "colors.text" }, background: "#ffffff" } } };
    const m = of(await run({ extends: parent, colors: { text: { soft: "#222222", hard: "#dddddd" } } }), "merge.removed-read");
    expect(m[0]!.fix).toContain("keep colors.text");
  });
});

describe("T4 brand messages in the docs' words (Q1354)", () => {
  it("a brand that adds a token", async () => {
    const m = of(await run({ colors: { brand: "#6d28d9" }, brands: { blue: { colors: { accent: "#2563eb" } } } }), "merge.scoped-structure");
    expect(m[0]!.problem).toBe("the brand blue sets colors.accent, which the theme doesn't have: a brand changes tokens the theme already has (a font family is the one exception)");
    expect(m[0]!.fix).toBe("add colors.accent to the theme first, or make a child theme in the config's themes for a brand with its own tokens");
  });
  it("a brand writing a literal over a role names the seed", async () => {
    const theme = { colors: { brand: { ladder: "#6d28d9" }, accent: { palette: "brand", base: [600, 400], hover: [700, 300] } }, brands: { blue: { colors: { accent: "#2563eb" } } } };
    const m = of(await run(theme), "merge.hidden-base");
    expect(m).toHaveLength(1);
    expect(m[0]!.fix.startsWith("a brand sets seeds: set brands.blue.colors.brand and the role follows")).toBe(true);
  });
});
