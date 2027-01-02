// Step 313 (0.2.2 P2) items 3 and 4: a plain export's `$root` is the slot's own token (not `layout.spacing["layout-spacing"]`), and a seed with steps beside it says what the import wrote instead of the ladder or scale.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const plain = async (theme: R): Promise<Record<string, string>> => {
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "dtcg" }] } as never, { adapters: { dtcg } } as never);
  return Object.fromEntries(Object.entries((r.outputs["dtcg"] ?? {}) as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};
const baseOf = (v: unknown): unknown => (v as R)["base"];

describe("4. $root", () => {
  it("a spacing scale's own token comes back as the slot's own value, the steps beside it as literals, with a note", async () => {
    const { raw, messages } = await fromDTCG({ files: await plain({ format: 2, layout: { spacing: { base: 4, scale: 1.5 } } }) });
    const spacing = (raw as R)["layout"]["spacing"] as R;
    expect(Object.keys(spacing)).not.toContain("layout-spacing");
    expect(baseOf(spacing)).toBe(4);
    expect(baseOf(spacing["lg"])).toBe(6);
    expect(spacing["$extensions"]["com.refractkit.profile"].source).toBe("layout.spacing");
    const n = messages.filter((m) => m.code === "import.root-steps");
    expect(n).toHaveLength(1);
    expect(n[0]!.level).toBe("note");
    expect(n[0]!.problem).toContain("layout.spacing (the seed, and 6 steps)");
    expect(n[0]!.problem).toMatch(/^if a scale or ladder made these steps/); // it does not say one did
  });
  it("a live scale's ratio and px helpers are not steps", async () => {
    const { messages } = await fromDTCG({ files: await plain({ format: 2, layout: { spacing: { base: 4, scale: 1.5, live: true } } }) });
    expect(messages.find((m) => m.code === "import.root-steps")!.problem).toContain("layout.spacing (the seed, and 6 steps)");
  });
  it("the imported raw theme builds: the seed is the token layout.spacing and the steps are its literals", async () => {
    const { raw } = await fromDTCG({ files: await plain({ format: 2, layout: { spacing: { base: 4, scale: 1.5 } } }) });
    const r = await build(raw as never, { prefix: "df", adapters: [] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const px = (p: string) => (r.model as R).tokens.find((t: R) => t.path === p)?.computed?.value;
    expect(px("layout.spacing")).toBe(4);
    expect(px("layout.spacing.lg")).toBe(6);
  });
  it("a brand ladder's seed comes back as the colour's own value, and the note names it with its steps", async () => {
    const { raw, messages } = await fromDTCG({ files: await plain({ format: 2, colors: { brand: { ladder: "#6d28d9" } } }) });
    expect(baseOf((raw as R)["colors"]["brand"])).toBe("#6d28d9");
    const n = messages.filter((m) => m.code === "import.root-steps");
    expect(n).toHaveLength(1);
    expect(n[0]!.problem).toContain("colors.brand (the seed, and 11 steps)");
  });
  it("a $root with nothing beside it says nothing", async () => {
    const files = { "base.tokens.json": JSON.stringify({ layout: { spacing: { $type: "dimension", $root: { $value: { value: 4, unit: "px" } } } } }) };
    const { raw, messages } = await fromDTCG({ files });
    expect(baseOf((raw as R)["layout"]["spacing"])).toBe(4);
    expect(messages.filter((m) => m.code === "import.root-steps")).toEqual([]);
  });
});

describe("4. two groups named like the slot, and a mapped group", () => {
  const dim = (v: number) => ({ $type: "dimension", $value: { value: v, unit: "px" } });
  const two = { acme: { spacing: { $type: "dimension", $root: { $value: { value: 4, unit: "px" } }, sm: dim(2) } }, beta: { spacing: { $type: "dimension", $root: { $value: { value: 8, unit: "px" } }, sm: dim(6) } } };
  it("the second group keeps the name it had (`beta-spacing`), with import.prefix-kept: all four tokens are placed", async () => {
    const { raw, messages } = await fromDTCG({ files: { "base.tokens.json": JSON.stringify(two) } });
    const spacing = (raw as R)["layout"]["spacing"] as R;
    expect(baseOf(spacing)).toBe(4);
    expect(baseOf(spacing["beta-spacing"])).toBe(8);
    expect(Object.keys(spacing).filter((k) => !k.startsWith("$"))).toHaveLength(4);
    expect(messages.filter((m) => m.code === "import.unplaced")).toEqual([]);
    expect(messages.find((m) => m.code === "import.prefix-kept")!.problem).toContain("beta.spacing");
    expect(messages.find((m) => m.code === "import.summary")!.problem).toContain("placed 4, unplaced 0");
  });
  it("a group placed with groupMapping lands as in 0.2.1: its $root is named by the group's last segment", async () => {
    const files = { "base.tokens.json": JSON.stringify({ layout: { spacing: { $type: "dimension", $root: { $value: { value: 4, unit: "px" } }, sm: dim(2) } } }) };
    const { raw, messages } = await fromDTCG({ files }, { groupMapping: { "layout.spacing": "layout.spacing" } });
    const spacing = (raw as R)["layout"]["spacing"] as R;
    expect(baseOf(spacing["spacing"])).toBe(4); // 0.2.1: layout.spacing.spacing
    expect(baseOf(spacing)).toBeUndefined();
    expect(baseOf(spacing["sm"])).toBe(2);
    expect(messages.filter((m) => m.code === "import.root-steps")).toEqual([]);
  });
});
