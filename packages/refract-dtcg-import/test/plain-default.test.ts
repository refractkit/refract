// Step 251 (M1.T9.S24): the plain default export imports as tokens only with no error, a leaf with no `$type` takes its group's (a colour with no `alpha` is opaque),
// and with `profile: true` an edit to a plain token is applied from its `$value`.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const exported = async (theme: R, instance: string | R): Promise<Record<string, string>> => {
  const r = await build(theme, { prefix: "df", adapters: [instance] } as never, { adapters: { dtcg } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return Object.fromEntries(Object.entries((r.outputs["dtcg"] ?? {}) as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};

describe("the plain default export", () => {
  it("imports as tokens only, with no error: the worked example", async () => {
    const files = await exported(await worked(), "dtcg");
    const { raw, messages } = await fromDTCG({ files });
    expect(messages.filter((m) => m.level === "error")).toEqual([]);
    expect(Object.keys(raw).length).toBeGreaterThan(3);
    expect(JSON.stringify(raw)).toContain("#"); // colours came through
  });

  it("a leaf takes the `$type` of the nearest group, and a colour with no `alpha` is opaque (tokens only)", async () => {
    const files = {
      "base.tokens.json": JSON.stringify({
        colors: { $type: "color", ink: { $value: { colorSpace: "srgb", components: [0.2, 0.4, 0.6], hex: "#336699" } }, soft: { $value: { colorSpace: "srgb", components: [0.2, 0.4, 0.6], alpha: 0.5, hex: "#336699" } } },
        layout: { sizes: { $type: "dimension", pad: { $value: { value: 12, unit: "px" } } } },
      }),
    };
    const { raw, messages } = await fromDTCG({ files });
    expect(messages.filter((m) => m.level === "error" || m.code === "import.unplaced")).toEqual([]);
    expect((raw["colors"] as R)["ink"]["base"]).toBe("#336699");
    expect((raw["colors"] as R)["soft"]["base"]).toContain("0.5");
    expect((raw["layout"] as R)["sizes"]["pad"]["base"]).toBe(12);
  });

  it("the same files with the profile give the same raw theme back (group types and missing alpha read on that path too)", async () => {
    const t = await worked();
    const back = await fromDTCG({ files: await exported(t, { use: "dtcg", profile: true }) });
    expect(back.raw).toEqual(JSON.parse(JSON.stringify(t)));
  });
});

describe("`profile: true`: a plain token", () => {
  it("is read from its `$value`: an edit is applied, with no `import.edited`", async () => {
    const files = await exported({ format: 2, layout: { sizes: { pad: 12 } }, colors: { flat: "#336699" } }, { use: "dtcg", profile: true });
    const doc = JSON.parse(files["base.tokens.json"]!) as R;
    expect(JSON.stringify(doc)).not.toContain('"written"'); // a plain token has none, and no source (its path)
    expect(JSON.stringify(doc)).not.toContain('"source"');
    const sizes = doc["layout"]["sizes"];
    sizes["pad"]["$value"] = { value: 14, unit: "px" };
    const r = await fromDTCG({ files: { ...files, "base.tokens.json": JSON.stringify(doc) } });
    expect((r.raw["layout"] as R)["sizes"]["pad"]).toBe(14);
    expect(r.messages.filter((m) => m.code === "import.edited" || m.code === "import.edit-unapplied")).toEqual([]);
  });
});
