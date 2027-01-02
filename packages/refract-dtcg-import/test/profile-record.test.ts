// Step 238 (M2.9): the profile lists every token each cell's files hold, so a deleted token or cell is said; an override of a removed token goes with it; and what reading a value changed is said with the profile too.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const exported = async (theme: R, profile = true): Promise<Record<string, string>> => {
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "dtcg", profile }] } as never, { adapters: { dtcg } } as never);
  return Object.fromEntries(Object.entries((r.outputs["dtcg"] ?? {}) as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};
/** The export with `change` applied to the token files `only` picks (all of them without it). */
const edited = (files: Record<string, string>, change: (d: R) => void, only: (name: string) => boolean = () => true): Record<string, string> =>
  Object.fromEntries(Object.entries(files).map(([name, text]) => {
    if (name === "theme.resolver.json" || !only(name)) return [name, text];
    const d = JSON.parse(text) as R;
    change(d);
    return [name, JSON.stringify(d)];
  }));
const deleted = (messages: readonly { code: string; problem: string }[]): string => messages.filter((m) => m.code === "import.deleted").map((m) => m.problem).join("\n");
const errors = async (raw: R): Promise<string[]> => {
  const r = await build(raw as never, { prefix: "df", adapters: [] } as never, {} as never).catch((e: { messages?: R[] }) => ({ messages: e.messages ?? [] }));
  return (r.messages as R[]).filter((m) => m["level"] === "error").map((m) => `${m["code"]} ${m["path"]}`);
};
const record = (files: Record<string, string>): R => (JSON.parse(files["theme.resolver.json"]!) as R)["sets"]["base"]["$extensions"]["com.refractkit.profile"]["tokens"];

const MODES = { theme: { values: ["light", "dark"] } };
const radius = { format: 2, modes: MODES, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } }, borders: { radius: { sm: "2px", md: 4 } } };

describe("1. the profile lists every token of every cell", () => {
  it("one tree per cell, plain tokens and the others, brands included", async () => {
    const theme = { ...radius, layout: { spacing: { sm: 4 } }, brands: { forest: { colors: { ink: "#0a3d20" } } } };
    const files = await exported(theme);
    expect(record(files)).toEqual({
      default: { colors: { $: ["ink"] }, layout: { spacing: { $px: ["sm"] } }, borders: { radius: { $px: ["sm", "md"] } } },
      "theme=dark": { colors: { $: ["ink"] } },
      "brand=forest": { colors: { $: ["ink"] } },
    });
    expect((await exported(theme, false))["theme.resolver.json"]).not.toContain('"tokens": {');
    expect(deleted((await fromDTCG({ files })).messages)).toBe("");
  });

  it("a deleted token that carries `written` is said, and that it leaves the theme", async () => {
    const files = await exported(radius);
    expect(JSON.parse(files["base.tokens.json"]!).borders.radius.sm.$extensions["com.refractkit.profile"].written).toBeDefined();
    const { messages, raw } = await fromDTCG({ files: edited(files, (d) => delete d["borders"]?.["radius"]?.["sm"]) });
    expect(deleted(messages)).toContain("no longer in the theme: borders.radius.sm (default)");
    expect(Object.keys((raw as R)["borders"]["radius"])).toEqual(["md"]);
  });

  it("a deleted mode cell of a plain token is said", async () => {
    const files = await exported(radius);
    const { messages, raw } = await fromDTCG({ files: edited(files, (d) => delete d["colors"]?.["ink"], (n) => n === "theme.dark.tokens.json") });
    expect(deleted(messages)).toContain("no longer in the theme: colors.ink (theme=dark)");
    expect((raw as R)["colors"]["ink"]).toBe("#111111");
  });

  it("a deleted generated step is rebuilt", async () => {
    const files = await exported({ format: 2, colors: { brand: { ladder: "#336699" } } });
    const { messages } = await fromDTCG({ files: edited(files, (d) => delete d["colors"]["brand"]["100"]) });
    expect(deleted(messages)).toContain("rebuilt from the profile: colors.brand.100 (default)");
    expect(deleted(messages)).not.toContain("no longer in the theme");
  });

  it("a deleted brand cell is said, and is rebuilt", async () => {
    const files = await exported({ format: 2, colors: { ink: "#111111" }, brands: { forest: { colors: { ink: "#0a3d20" } } } });
    const { messages, raw } = await fromDTCG({ files: edited(files, (d) => delete d["colors"], (n) => n === "brand.forest.tokens.json") });
    expect(deleted(messages)).toContain("rebuilt from the profile: colors.ink (brand=forest)");
    expect((raw as R)["brands"]["forest"]["colors"]["ink"]).toBe("#0a3d20");
  });
});

describe("4. a deleted token a brand still sets", () => {
  it("the brand's value goes with it, one note says so, and the theme builds", async () => {
    const theme = { format: 2, colors: { ink: "#111111", line: "#222222" }, brands: { forest: { colors: { ink: "#0a3d20", line: "#0a3d21" } } } };
    const files = await exported(theme);
    const { messages, raw } = await fromDTCG({ files: edited(files, (d) => delete d["colors"]["ink"], (n) => n === "base.tokens.json") });
    expect((raw as R)["brands"]).toEqual({ forest: { colors: { line: "#0a3d21" } } });
    expect(messages.filter((m) => m.code === "import.deleted")).toHaveLength(1);
    expect(deleted(messages)).toContain("colors.ink of the brand forest");
    expect(await errors(raw as R)).toEqual([]);
  });
  it("a brand that set nothing else is removed", async () => {
    const files = await exported({ format: 2, colors: { ink: "#111111", line: "#222222" }, brands: { forest: { colors: { ink: "#0a3d20" } }, sea: { colors: { line: "#003366" } } } });
    const { raw } = await fromDTCG({ files: edited(files, (d) => delete d["colors"]?.["ink"], (n) => n === "base.tokens.json") });
    expect(Object.keys((raw as R)["brands"])).toEqual(["sea"]);
    expect(await errors(raw as R)).toEqual([]);
  });
});

describe("5. what reading a value changed, with the profile", () => {
  const p3 = { colorSpace: "display-p3", components: [1, 0, 0] };
  it("a plain token's converted colour, base and mode", async () => {
    const files = await exported({ format: 2, modes: MODES, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } } });
    const { messages } = await fromDTCG({ files: edited(files, (d) => (d["colors"]["ink"].$value = p3)) });
    const said = messages.filter((m) => m.code === "import.colour-converted");
    expect(said).toHaveLength(1);
    expect(said[0]!.problem).toContain("colors.ink (display-p3)");
    expect(said[0]!.problem).toContain("colors.ink theme=dark (display-p3)");
  });
  it("a pinned edit's converted colour", async () => {
    const files = await exported({ format: 2, colors: { brand: { ladder: "#6d28d9" }, link: { ref: "colors.brand.600" } } });
    const { messages, pins } = await fromDTCG({ files: edited(files, (d) => (d["colors"]["link"].$value = { colorSpace: "display-p3", components: [0.4, 0.3, 0.2] }), (n) => n === "base.tokens.json") });
    expect(pins).toHaveLength(1);
    expect(messages.find((m) => m.code === "import.colour-converted")?.problem).toContain("colors.link default (display-p3)");
  });
  const gradient = { format: 2, colors: { a: "#000000" }, effects: { gradient: { g: { stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.a" }, position: 1 }] } } } };
  it("a clamped gradient position, with the profile and without", async () => {
    const change = (d: R): void => {
      const t = d["effects"]?.["gradient"]?.["g"];
      if (t !== undefined) t.$value[1].position = 1.4;
    };
    for (const profile of [true, false]) {
      const files = await exported(gradient, profile);
      const { messages } = await fromDTCG({ files: edited(files, change) });
      const said = messages.filter((m) => m.code === "import.value-adjusted");
      expect(said, String(profile)).toHaveLength(1);
      expect(said[0]!.problem).toContain("1.4 is outside 0 to 1: clamped");
    }
  });
});
