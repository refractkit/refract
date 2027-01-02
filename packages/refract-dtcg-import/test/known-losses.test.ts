// Step 232 (M2.9, DTCG condition 5): a mode value the grammar reserves is renamed as a token name is, and with the profile a plain token deleted, or moved to another unit, in a tool is said.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const grey = (v: number): R => ({ $type: "color", $value: { colorSpace: "srgb", components: [v, v, v] } });
const bg = (v: number): R => ({ colors: { bg: grey(v) } });
const doc = (modifiers: R): { resolver: R; files: R } => ({
  resolver: { version: "2025.10", sets: { base: { sources: [bg(1)] } }, modifiers, resolutionOrder: [{ $ref: "#/sets/base" }, ...Object.keys(modifiers).map((m) => ({ $ref: `#/modifiers/${m}` }))] },
  files: {},
});
const errors = async (raw: R): Promise<string[]> => {
  const r = await build(raw as never, { prefix: "df", adapters: [{ use: "dtcg" }] } as never, { adapters: { dtcg } } as never).catch((e: { messages?: R[] }) => ({ messages: e.messages ?? [] }));
  return (r.messages as R[]).filter((m) => m["level"] === "error").map((m) => `${m["code"]} ${m["path"]}`);
};

describe("1. a mode value the grammar reserves (Figma's `default`)", () => {
  const mod = (def: string, other: string): R => ({ default: def, contexts: { [def]: [], [other]: [bg(0)] } });
  it("gets a trailing `_` everywhere it is used, with a note", async () => {
    const { raw, messages } = await fromDTCG(doc({ size: mod("default", "wide"), density: mod("cosy", "default") }));
    const r = raw as R;
    expect(r["modes"]).toEqual({ size: { values: ["default_", "wide"], default: "default_" }, density: { values: ["cosy", "default_"], default: "cosy" } });
    expect(r["colors"]["bg"]["modes"]["density"]).toEqual({ default_: "#000000" });
    expect(r["$extensions"]["com.refractkit.profile"]["modeNames"]["size"]["values"]).toEqual({ default_: "default" });
    const n = messages.filter((m) => m.code === "import.renamed");
    expect(n).toHaveLength(1);
    expect(n[0]!.problem).toContain("mode size value default → default_");
    expect(await errors(r)).toEqual([]);
  });
  it("in a combination of two modes too", async () => {
    const { raw } = await fromDTCG(doc({ size: mod("s", "default"), tone: mod("soft", "default") }));
    expect((raw as R)["colors"]["bg"]["modes"]["size"]["default_"]["modes"]["tone"]).toEqual({ default_: "#000000" });
    expect(await errors(raw as R)).toEqual([]);
  });
  it("two contexts that end up with one name: the later gets another `_`", async () => {
    const { raw } = await fromDTCG(doc({ size: mod("default_", "default") }));
    expect((raw as R)["modes"]["size"]["values"]).toEqual(["default_", "default__"]);
    expect((raw as R)["colors"]["bg"]["modes"]["size"]).toEqual({ default__: "#000000" });
    expect(await errors(raw as R)).toEqual([]);
  });
  it("a modifier's own name: `group`, `nesting`, an on/off `theme`, and two that end up alike", async () => {
    // each modifier changes a token of its own
    const own = (name: string, def: string, other: string): R => ({ default: def, contexts: { [def]: [{ colors: { [name]: grey(1) } }], [other]: [{ colors: { [name]: grey(0) } }] } });
    const { raw, messages } = await fromDTCG(doc({ group: own("a", "x", "y"), nesting: own("b", "x", "y"), theme: own("c", "false", "true"), Wide: own("d", "x", "y"), wide: own("e", "x", "y") }));
    expect(Object.keys((raw as R)["modes"])).toEqual(["group_", "nesting_", "theme_", "wide", "wide_"]);
    expect(messages.find((m) => m.code === "import.renamed")!.problem).toContain("mode group → group_");
    expect(await errors(raw as R)).toEqual([]);
  });
});

const exported = async (theme: R, profile = true): Promise<Record<string, string>> => {
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "dtcg", profile }] } as never, { adapters: { dtcg } } as never);
  return Object.fromEntries(Object.entries((r.outputs["dtcg"] ?? {}) as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};
/** The export with `change` applied to every token file. */
const edited = (files: Record<string, string>, change: (d: R) => void): Record<string, string> =>
  Object.fromEntries(Object.entries(files).map(([name, text]) => {
    if (name === "theme.resolver.json") return [name, text];
    const d = JSON.parse(text) as R;
    change(d);
    return [name, JSON.stringify(d)];
  }));

describe("2. a plain token deleted or moved to another unit, with the profile", () => {
  const theme = { format: 2, colors: { bg: ["#ffffff", "#000000"], ink: "#111111" }, layout: { spacing: { sm: 4, md: 8 } } };
  const change = (d: R): void => {
    delete d["colors"]?.["ink"];
    const sm = d["layout"]?.["spacing"]?.["sm"];
    if (sm !== undefined) sm.$value = { value: 0.25, unit: "rem" };
  };
  it("import.deleted names the first, import.unit-changed the second", async () => {
    const { messages, raw } = await fromDTCG({ files: edited(await exported(theme), change) });
    const gone = messages.filter((m) => m.code === "import.deleted");
    expect(gone).toHaveLength(1);
    expect(gone[0]!.problem).toContain("colors.ink (default)");
    const unit = messages.filter((m) => m.code === "import.unit-changed");
    expect(unit).toHaveLength(1);
    expect(unit[0]!.level).toBe("note");
    expect(unit[0]!.problem).toContain("layout.spacing.sm (default): px to rem");
    expect((raw as R)["colors"]["ink"]).toBeUndefined();
  });
  it("nothing is said for files as exported, also with a token that has children", async () => {
    const { messages } = await fromDTCG({ files: await exported({ format: 2, colors: { brand: { base: "#336699", soft: "#88aacc" } }, layout: { spacing: { base: 4, sm: 2 } } }) });
    expect(messages.filter((m) => m.code === "import.deleted" || m.code === "import.unit-changed")).toEqual([]);
  });
  it("the key: the tokens' names by cell, a dimension's under its unit; a file without it imports as it did", async () => {
    const files = await exported(theme);
    const resolver = JSON.parse(files["theme.resolver.json"]!) as R;
    const p = resolver["sets"]["base"]["$extensions"]["com.refractkit.profile"];
    expect(p["version"]).toBe(2);
    expect(p["tokens"]).toEqual({ default: { colors: { $: ["bg", "ink"] }, layout: { spacing: { $px: ["sm", "md"] } } }, "theme=dark": { colors: { $: ["bg"] } } });
    delete p["tokens"];
    const old = await fromDTCG({ files: { ...edited(files, change), "theme.resolver.json": JSON.stringify(resolver) } });
    expect(old.messages.filter((m) => m.code === "import.deleted" || m.code === "import.unit-changed")).toEqual([]);
    expect((await exported(theme, false))["theme.resolver.json"]).not.toContain('"tokens": {');
  });
});

describe("3. a step written over a live one with round()", () => {
  it("in a rem slot it is a rem dimension in the export, and comes back", async () => {
    const theme = { format: 2, typography: { fontSize: { base: 16, scale: 1.25, live: true, big: { ref: "typography.fontSize.lg", modifiers: [{ multiply: 1.1 }, { round: 1 }] } } } };
    const files = await exported(theme);
    expect((JSON.parse(files["base.tokens.json"]!) as R)["typography"]["fontSize"]["big"]["$value"]).toEqual({ value: 1.375, unit: "rem" });
    expect((await fromDTCG({ files })).raw).toEqual(theme);
  });
});
