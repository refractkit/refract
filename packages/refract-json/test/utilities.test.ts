// Step 113b: the JSON adapter prints the utility rules: per family, each rule with its class (`name`) and the class as a selector (`selector`), against the published schema.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden, validateSchema } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R; // vitest runs in the package root
const run = async (theme: R) => {
  const r = await build(theme, { prefix: "df", adapters: ["json"] } as never, { adapters: { json } });
  return { r, doc: JSON.parse((r.outputs["json"] as Record<string, string>)["theme.json"]!) as R };
};

describe("utility rules in theme.json", () => {
  it("a utility rule holds its class, selector, condition, band and order; the file validates", async () => {
    const { r, doc } = await run({ breakpoints: { md: 768 }, colors: { ink: "#0e1117" }, layout: { spacing: { md: 16 } }, utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"] } } });
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
    expect(validateSchema(schema, doc)).toEqual([]);
    const spacing = doc["rules"]["utilities.spacing"] as R;
    expect([spacing["kind"], "name" in spacing]).toEqual(["utility", false]);
    const md = (spacing["rules"] as R[]).find((x) => x["name"] === "df-md:p-md")!;
    expect(md).toEqual({ name: "df-md:p-md", selector: ".df-md\\:p-md", key: expect.any(String), condition: { at: { min: "md" } }, band: "base", order: expect.any(Number), declarations: [{ property: "padding", value: { ref: "layout.spacing.md" }, source: "utilities.spacing.at[0]" }], source: "utilities.spacing.at[0]" });
    const hover = (doc["rules"]["utilities.colors"]["rules"] as R[]).find((x) => x["name"] === "df-hover:bg-ink")!;
    expect([hover["selector"], hover["band"], hover["condition"]]).toEqual([".df-hover\\:bg-ink", "interactive", { state: { all: ["hover"] } }]);
    // every rule of the model is there, and `order` ranks them across the families
    const all = Object.values<R>(doc["rules"]).flatMap((o) => o["rules"] as R[]);
    const model = r.model!.rules.filter((x) => x.owner.kind === "utility");
    expect(all.sort((a, b) => (a["order"] as number) - (b["order"] as number)).map((x) => x["name"])).toEqual(model.map((x) => x.owner.name));
  });

  it("a mode and a group prefix print their conditions, with the group's data; the file validates, and a part's within takes no other key", async () => {
    const { r, doc } = await run({ breakpoints: { md: 768 }, modes: { size: ["sm", "md"], dense: [true] }, colors: { ink: ["#0e1117", "#f3f4f6"] }, utilities: { colors: { states: ["group-hover", "group-data-state=open", "group-data-pinned"], modes: ["dark", "size=md", "dense"] } } });
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
    expect(validateSchema(schema, doc)).toEqual([]);
    const rules = doc["rules"]["utilities.colors"]["rules"] as R[];
    const of = (n: string) => { const x = rules.find((y) => y["name"] === `df-${n}:bg-ink`)!; return [x["key"], x["condition"], x["band"]]; };
    expect(of("dark")).toEqual(["mode.theme=dark", { mode: { theme: "dark" } }, "base"]);
    expect(of("size=md")).toEqual(["mode.size=md", { mode: { size: "md" } }, "base"]);
    expect(of("dense")).toEqual(["mode.dense", { mode: { dense: true } }, "base"]);
    expect(of("group-hover")).toEqual(["group-hover", { within: { part: "group", state: { all: ["hover"] } } }, "interactive"]);
    expect(of("group-data-state=open")).toEqual(["group-data-state=open", { within: { part: "group", data: { state: "open" } } }, "base"]);
    expect(of("group-data-pinned")).toEqual(["group-data-pinned", { within: { part: "group", data: { pinned: "" } } }, "base"]);
    const wrong = structuredClone(doc);
    (wrong["rules"]["utilities.colors"]["rules"] as R[]).find((x) => x["condition"]["within"])!["condition"]["within"]["mark"] = "x";
    expect(validateSchema(schema, wrong).length).toBeGreaterThan(0);
  });

  it("a mixin's class has all its rules, under utilities.mixins, and validates", async () => {
    const mixins = { control: { css: { color: { ref: "colors.ink" } }, states: { hover: { css: { color: "red" } } }, when: [{ if: { within: { part: "card.root", state: "hover" } }, css: { color: "blue" } }] } };
    const { r, doc } = await run({ colors: { ink: "#0e1117", mixins }, components: { card: { css: { color: "red" } } }, utilities: { mixins: ["colors.mixins.control"] } });
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
    expect(validateSchema(schema, doc)).toEqual([]);
    const { kind, rules } = doc["rules"]["utilities.mixins"] as R;
    expect(kind).toBe("utility");
    expect((rules as R[]).map((x) => [x["name"], x["selector"], x["band"], x["condition"] ?? {}])).toEqual([
      ["df-colors-control", ".df-colors-control", "base", {}],
      ["df-colors-control", ".df-colors-control", "interactive", { state: { all: ["hover"] } }],
      ["df-colors-control", ".df-colors-control", "interactive", { within: { part: "card.root", state: { all: ["hover"] } } }],
    ]);
  });

  it.each(["07-attribute-and-group-forms", "10-modes", "12-stacked-prefixes-and-keep", "13-mixins-as-classes", "14-brands-and-child-themes", "15-beast-mode"])("the example %s validates, and says nothing of prefixes that are not built", async (name) => {
    const mod = (await import(new URL(`../../refract/test/fixtures/utilities/${name}.ts`, import.meta.url).href)) as Record<string, R>;
    for (const theme of Object.values(mod)) {
      const { r, doc } = await run(structuredClone(theme));
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      expect(r.messages.filter((m) => m.code === "build.not-yet")).toEqual([]);
      expect(validateSchema(schema, doc)).toEqual([]);
    }
  });

  it("the schema refuses an unknown owner kind and a selector that is no text", async () => {
    const { doc } = await run({ layout: { spacing: { md: 16 } }, utilities: { spacing: true } });
    const kind = structuredClone(doc);
    kind["rules"]["utilities.spacing"]["kind"] = "utilities";
    expect(validateSchema(schema, kind).length).toBeGreaterThan(0);
    const selector = structuredClone(doc);
    selector["rules"]["utilities.spacing"]["rules"][0]["selector"] = 1;
    expect(validateSchema(schema, selector).length).toBeGreaterThan(0);
  });
});

describe("the utilities golden in theme.json", () => {
  it("is what the build prints, and validates", async () => {
    const theme = ((await import(pathToFileURL(golden("utilities", "theme", "utilities.ts")).href)) as { default: R }).default;
    const { r, doc } = await run(structuredClone(theme));
    expect((r.outputs["json"] as Record<string, string>)["theme.json"]).toBe(readFileSync(golden("utilities", "expected", "theme.json"), "utf8"));
    expect(validateSchema(schema, doc)).toEqual([]);
  });
});
